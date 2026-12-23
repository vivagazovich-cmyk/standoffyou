(() => {
  'use strict';

  // --- Константы конфигурации модуля ---
  const TABLE_MARKET = 'so2_market';
  const TABLE_PROFILES = 'profiles';
  const REALTIME_CHANNEL = 'sy_so2_market_pg_v20';

  const OPEN_BTN_ID = 'sy-m20-open-btn';
  const OVERLAY_ID = 'sy-m20-overlay';
  const DIALOG_ID = 'sy-m20-dialog';
  const PICKER_ID = 'sy-m20-picker';
  const STYLE_ID = 'sy-m20-style';

  const LS_DELIVERED = 'sy_m20_delivered_trades_v1';
  const LS_LAST_PRICES = 'sy_m20_last_prices_v1';

  const MARKET_FEE = 0.2; // Комиссия торговой площадки 20%
  const PAGE_SIZE = 48;
  const MAX_PRICE = 100000000;
  const MAX_ORDER_QTY = 50;
  const MAX_DELIVERED_CACHE = 300;
  const MAX_SB_RETRIES = 15;

  const RARITY_META = {
    common: { label: 'Common', color: '#b0c3d9', order: 1 },
    uncommon: { label: 'Uncommon', color: '#5e98d9', order: 2 },
    rare: { label: 'Rare', color: '#4b69ff', order: 3 },
    epic: { label: 'Epic', color: '#8847ff', order: 4 },
    legendary: { label: 'Legendary', color: '#d32ce6', order: 5 },
    arcane: { label: 'Arcane', color: '#eb4b4b', order: 6 },
    nameless: { label: 'Nameless', color: '#f5c518', order: 7 }
  };

  const TYPE_FILTERS = [
    { id: 'all', label: 'Все типы' },
    { id: 'pistol', label: 'Пистолеты' },
    { id: 'smg', label: 'ПП' },
    { id: 'rifle', label: 'Винтовки' },
    { id: 'sniper', label: 'Снайперские' },
    { id: 'heavy', label: 'Тяжёлое' },
    { id: 'knife', label: 'Ножи' },
    { id: 'gloves', label: 'Перчатки' }
  ];

  // Поля, которые используются при автоадаптации к схеме таблиц
  const PROFILE_GOLD_COLS = ['gold', 'balance', 'coins', 'money'];
  const PROFILE_INV_COLS = ['inventory', 'skins', 'items'];
  const PROFILE_JSON_COLS = ['state', 'data', 'save_data', 'game_state', 'profile_data'];

  const tabInstanceId = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  // --- Состояние модуля ---
  const state = {
    isOpen: false,
    activeTab: 'market', // 'market' | 'orders' | 'sales'
    filtersOpenMobile: false,
    page: 1,
    search: '',
    typeFilter: 'all',
    rarityFilter: 'all',
    collectionFilter: 'all',
    stattrackOnly: false,
    sortBy: 'popular',

    // Каталог из CATALOG_SKINS
    catalog: [],
    catalogById: new Map(),
    catalogByName: new Map(),

    // Облачные данные public.so2_market (без локальных заглушек)
    rowsById: new Map(),
    listings: [], // type === 'sell'
    orders: [],   // type === 'buy'
    detectedMarketCols: null, // Set<string> обнаруженных колонок so2_market
    dbStatus: 'idle', // 'idle' | 'loading' | 'live' | 'error'
    dbError: '',
    isFetching: false,
    lastPrices: {},

    // Идентификация игрока
    userId: '',
    email: '',
    nick: 'STANDOFFYOU',

    // Supabase Realtime
    supabase: null,
    channel: null,
    realtimeReady: false,
    sbRetryCount: 0,
    sbRetryTimer: null,

    // Стакан заявок
    activeBookItemId: null,
    activeBookStatTrack: false,
    activeBookAction: 'none', // 'none' | 'order' | 'sell'
    selectedSellUid: '',

    // Блокировка повторных кликов и дедупликация доставок
    busyKeys: new Set(),
    deliveredTrades: new Set(),

    searchTimer: null,
    rtRefreshTimer: null,
    booted: false
  };

  // --- Утилиты ---
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m]));
  }

  function norm(str) {
    return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function normEmail(str) {
    return String(str || '').trim().toLowerCase();
  }

  function roundGold(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(n * 100) / 100;
  }

  function calcSellerNet(price) {
    const p = roundGold(price);
    if (p <= 0) return 0;
    return Math.round(p * (1 - MARKET_FEE) * 100) / 100;
  }

  function fmtGold(val) {
    const n = roundGold(val);
    if (Number.isInteger(n)) {
      return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    }
    const parts = n.toFixed(2).replace(/0$/, '').split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return parts.join('.');
  }

  function genId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function parsePrice(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string') {
      const cleaned = raw.replace(/\s+/g, '').replace(/g$/i, '').replace(/[^\d.,-]/g, '').replace(',', '.');
      const n = parseFloat(cleaned);
      return Number.isFinite(n) ? n : 0;
    }
    return 0;
  }

  function safeToast(msg, type = 'info') {
    if (type === 'win') type = 'info';
    if (typeof window.showToast === 'function') {
      try {
        window.showToast(msg, type);
      } catch (_) {}
    }
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function loadCaches() {
    const delivered = loadJson(LS_DELIVERED, []);
    state.deliveredTrades = new Set(Array.isArray(delivered) ? delivered.slice(-MAX_DELIVERED_CACHE) : []);
    const lastPrices = loadJson(LS_LAST_PRICES, {});
    state.lastPrices = lastPrices && typeof lastPrices === 'object' ? lastPrices : {};
  }

  function markTradeDelivered(tradeId) {
    if (!tradeId) return false;
    if (state.deliveredTrades.has(tradeId)) return false;
    state.deliveredTrades.add(tradeId);
    const arr = Array.from(state.deliveredTrades).slice(-MAX_DELIVERED_CACHE);
    state.deliveredTrades = new Set(arr);
    saveJson(LS_DELIVERED, arr);
    return true;
  }

  function recordLastPrice(itemId, stattrack, price) {
    if (!itemId || !(price > 0)) return;
    const key = `${itemId}|${stattrack ? 1 : 0}`;
    state.lastPrices[key] = roundGold(price);
    saveJson(LS_LAST_PRICES, state.lastPrices);
  }

  // --- Поиск инициализированного клиента Supabase ---
  function isValidSupabaseClient(obj) {
    return Boolean(
      obj &&
      typeof obj === 'object' &&
      typeof obj.from === 'function' &&
      typeof obj.channel === 'function'
    );
  }

  function resolveSupabaseClient() {
    if (isValidSupabaseClient(state.supabase)) return state.supabase;
    if (isValidSupabaseClient(window.supabaseClient)) return window.supabaseClient;
    if (isValidSupabaseClient(window.sb)) return window.sb;
    if (isValidSupabaseClient(window.supabase)) return window.supabase;

    for (const k of Object.keys(window)) {
      if (k === 'supabase') continue;
      try {
        const val = window[k];
        if (isValidSupabaseClient(val) && val.realtime) return val;
      } catch (_) {}
    }
    return null;
  }

  // --- Определение личности игрока (email, userId, nick) ---
  function isJwtValid(token) {
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    try {
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded));
      if (typeof payload.exp === 'number' && payload.exp <= Math.floor(Date.now() / 1000)) {
        return false;
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function getGameState() {
    return window.state || window.gameState || window.USER_DATA || null;
  }

  function readAuthFromStorage() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !/auth-token/i.test(key)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch (_) {
          continue;
        }
        const sess = parsed && (parsed.currentSession || parsed.session || parsed);
        const user = sess && (sess.user || parsed.user);
        const token = sess && (sess.access_token || sess.accessToken);
        if (user && (!token || isJwtValid(token))) {
          const meta = user.user_metadata || {};
          const metaNick = typeof (meta.nick || meta.username || meta.nickname || meta.name) === 'string'
            ? (meta.nick || meta.username || meta.nickname || meta.name).trim()
            : '';
          return {
            email: normEmail(user.email),
            userId: String(user.id || normEmail(user.email) || ''),
            metaNick
          };
        }
      }
    } catch (_) {}
    return null;
  }

  async function resolveIdentityAsync() {
    let email = '';
    let userId = '';
    let metaNick = '';

    const sb = resolveSupabaseClient();
    if (sb && sb.auth) {
      try {
        if (typeof sb.auth.getUser === 'function') {
          const { data, error } = await sb.auth.getUser();
          if (!error && data && data.user) {
            email = normEmail(data.user.email);
            userId = String(data.user.id || email || '');
            const m = data.user.user_metadata || {};
            metaNick = String(m.nick || m.username || m.nickname || m.name || '').trim();
          }
        }
        if (!email && typeof sb.auth.getSession === 'function') {
          const { data, error } = await sb.auth.getSession();
          const sess = data && data.session;
          if (!error && sess && sess.user) {
            email = normEmail(sess.user.email);
            userId = String(sess.user.id || email || '');
            const m = sess.user.user_metadata || {};
            metaNick = String(m.nick || m.username || m.nickname || m.name || '').trim();
          }
        }
      } catch (_) {}
    }

    if (!email) {
      const storageAuth = readAuthFromStorage();
      if (storageAuth) {
        email = storageAuth.email;
        userId = storageAuth.userId;
        metaNick = metaNick || storageAuth.metaNick;
      }
    }

    resolveLocalProfileFallback(email, userId, metaNick);
  }

  function resolveIdentitySync() {
    const auth = readAuthFromStorage();
    resolveLocalProfileFallback(
      auth ? auth.email : '',
      auth ? auth.userId : '',
      auth ? auth.metaNick : ''
    );
  }

  function resolveLocalProfileFallback(authEmail, authUserId, authMetaNick) {
    let cacheNick = '';
    let cacheEmail = '';

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || key.startsWith('sy_m20_') || /auth-token/i.test(key)) continue;
        const raw = localStorage.getItem(key);
        if (!raw || (!raw.trim().startsWith('{') && !raw.trim().startsWith('['))) continue;
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch (_) {
          continue;
        }
        const cNick =
          (parsed && (parsed.nick || parsed.username || parsed.nickname)) ||
          (parsed && parsed.profile && (parsed.profile.nick || parsed.profile.username || parsed.profile.nickname)) ||
          (parsed && parsed.state && (parsed.state.nick || parsed.state.username || parsed.state.nickname));
        if (!cacheNick && typeof cNick === 'string' && cNick.trim()) cacheNick = cNick.trim();

        const cEmail =
          (parsed && parsed.email) ||
          (parsed && parsed.profile && parsed.profile.email) ||
          (parsed && parsed.user && parsed.user.email);
        if (!cacheEmail && typeof cEmail === 'string' && cEmail.includes('@')) cacheEmail = normEmail(cEmail);
      }
    } catch (_) {}

    let headerNick = '';
    const header = document.querySelector('body > header') || document.querySelector('header');
    if (header) {
      const profileEl = header.querySelector(
        '[data-profile-nick], [data-user-nick], #header-nick, #profile-nick, .profile-nick, .user-nick'
      );
      if (profileEl && profileEl.textContent) {
        headerNick = profileEl.textContent.replace(/[🟢🔴👑🛠💬⚡]/g, '').trim();
      } else {
        for (const el of header.querySelectorAll('button, a, span')) {
          if (el.id === OPEN_BTN_ID || el.closest(`#${OVERLAY_ID}`)) continue;
          const t = (el.textContent || '').replace(/[🟢🔴👑🛠💬⚡]/g, '').trim();
          if (t && t.length >= 2 && t.length <= 24 && !/баланс|gold|рынок|кейс|апгрейд|чат|абьюз|^\d+$/i.test(t)) {
            if (t.toUpperCase() === 'STANDOFFYOU' || el.matches('[class*="profile"], [id*="profile"]')) {
              headerNick = t;
              break;
            }
          }
        }
      }
    }

    const gs = getGameState();
    const gsNick = gs && typeof (gs.nick || gs.username || gs.nickname) === 'string'
      ? (gs.nick || gs.username || gs.nickname).trim()
      : '';
    const gsEmail = gs && typeof gs.email === 'string' && gs.email.includes('@')
      ? normEmail(gs.email)
      : '';

    state.email = authEmail || gsEmail || cacheEmail || '';
    state.userId = authUserId || state.email || '';
    state.nick = (headerNick || gsNick || cacheNick || authMetaNick || (state.email ? state.email.split('@')[0] : 'Игрок')).slice(0, 28);
  }

  function ensureTradingEmail() {
    resolveIdentitySync();
    if (!state.email) {
      safeToast('Войдите в аккаунт (нужен email), чтобы торговать на глобальном рынке', 'info');
      return false;
    }
    return true;
  }

  // --- Работа с локальным балансом и инвентарём ---
  function isLiveFeedEl(el) {
    if (!el || !el.closest) return false;
    return Boolean(
      el.closest('[class*="live"], [id*="live"], [class*="ticker"], [id*="ticker"], [class*="feed"], [id*="feed"], [class*="marquee"], [id*="marquee"]')
    );
  }

  function findHeaderBalanceEl() {
    const header = document.querySelector('body > header') || document.querySelector('header');
    if (!header) return null;
    for (const el of header.querySelectorAll('span, strong, b, div, button')) {
      if (isLiveFeedEl(el) || el.closest(`#${OVERLAY_ID}`) || el.children.length > 0) continue;
      const txt = (el.textContent || '').trim();
      if (/^[\d\s.,]+\s*G$/i.test(txt)) return el;
    }
    return null;
  }

  function getGold() {
    const gs = getGameState();
    if (gs && typeof gs.gold === 'number' && Number.isFinite(gs.gold)) return roundGold(Math.max(0, gs.gold));
    if (typeof window.gold === 'number' && Number.isFinite(window.gold)) return roundGold(Math.max(0, window.gold));
    const el = findHeaderBalanceEl();
    if (el) return roundGold(Math.max(0, parsePrice(el.textContent || '')));
    return 0;
  }

  function setGold(nextVal) {
    const next = roundGold(Math.max(0, Number(nextVal) || 0));
    const gs = getGameState();
    if (gs && typeof gs === 'object') gs.gold = next;
    if (typeof window.gold === 'number') window.gold = next;

    const el = findHeaderBalanceEl();
    if (el) {
      const hadG = /g$/i.test((el.textContent || '').trim());
      el.textContent = hadG ? `${fmtGold(next)} G` : fmtGold(next);
    }

    const marketBal = document.getElementById('sy-m20-balance-val');
    if (marketBal) marketBal.textContent = `${fmtGold(next)} G`;

    saveGame();
    if (typeof window.renderHeader === 'function') {
      try {
        window.renderHeader();
      } catch (_) {}
    }
  }

  function saveGame() {
    if (typeof window.saveState === 'function') {
      try {
        window.saveState();
      } catch (_) {}
    } else if (typeof window.saveGame === 'function') {
      try {
        window.saveGame();
      } catch (_) {}
    }
    if (typeof window.renderInventory === 'function') {
      try {
        window.renderInventory();
      } catch (_) {}
    }
  }

  function getInventoryRef() {
    const gs = getGameState();
    if (gs && Array.isArray(gs.inventory)) return gs.inventory;
    if (Array.isArray(window.inventory)) return window.inventory;
    if (Array.isArray(window.USER_INVENTORY)) return window.USER_INVENTORY;
    if (gs && typeof gs === 'object') {
      gs.inventory = [];
      return gs.inventory;
    }
    window.inventory = [];
    return window.inventory;
  }

  // --- Работа с таблицей public.profiles (начисление продавцу и синхронизация) ---
  function findGoldTargetInProfile(row) {
    if (!row || typeof row !== 'object') return null;
    for (const col of PROFILE_GOLD_COLS) {
      if (col in row && (typeof row[col] === 'number' || typeof row[col] === 'string')) {
        const parsed = parsePrice(row[col]);
        if (Number.isFinite(parsed)) return { mode: 'col', col, value: roundGold(parsed) };
      }
    }
    for (const jCol of PROFILE_JSON_COLS) {
      const obj = row[jCol];
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const key of PROFILE_GOLD_COLS) {
          if (key in obj && (typeof obj[key] === 'number' || typeof obj[key] === 'string')) {
            return { mode: 'json', col: jCol, key, value: roundGold(parsePrice(obj[key])) };
          }
        }
      }
    }
    return null;
  }

  function findInventoryTargetInProfile(row) {
    if (!row || typeof row !== 'object') return null;
    for (const col of PROFILE_INV_COLS) {
      if (col in row && Array.isArray(row[col])) {
        return { mode: 'col', col, items: row[col].slice() };
      }
    }
    for (const jCol of PROFILE_JSON_COLS) {
      const obj = row[jCol];
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const key of PROFILE_INV_COLS) {
          if (key in obj && Array.isArray(obj[key])) {
            return { mode: 'json', col: jCol, key, items: obj[key].slice() };
          }
        }
      }
    }
    return null;
  }

  async function fetchProfileByEmail(email) {
    const sb = resolveSupabaseClient();
    const target = normEmail(email);
    if (!sb || !target) return null;

    try {
      const { data, error } = await sb
        .from(TABLE_PROFILES)
        .select('*')
        .eq('email', target)
        .maybeSingle();
      if (!error && data) return { row: data, matchCol: 'email', matchVal: data.email || target };

      // Попробуем без учёта регистра, если email сохранён с заглавными буквами
      const resIlike = await sb
        .from(TABLE_PROFILES)
        .select('*')
        .ilike('email', target)
        .maybeSingle();
      if (!resIlike.error && resIlike.data) {
        return { row: resIlike.data, matchCol: 'email', matchVal: resIlike.data.email };
      }
    } catch (err) {
      console.warn('[Module20] Ошибка чтения profiles по email:', err);
    }
    return null;
  }

  async function creditSellerInProfiles(sellerEmail, netAmount) {
    const sb = resolveSupabaseClient();
    const target = normEmail(sellerEmail);
    const amount = roundGold(netAmount);
    if (!sb || !target || !(amount > 0)) return { ok: false, reason: 'invalid' };

    try {
      const found = await fetchProfileByEmail(target);
      if (!found) {
        console.warn('[Module20] Профиль продавца не найден в public.profiles:', target);
        return { ok: false, reason: 'not_found' };
      }

      const goldTarget = findGoldTargetInProfile(found.row);
      if (!goldTarget) {
        console.warn('[Module20] В public.profiles не найдено поле баланса (gold/balance/coins).');
        return { ok: false, reason: 'no_gold_column' };
      }

      const nextGold = roundGold(goldTarget.value + amount);
      let patch = {};
      if (goldTarget.mode === 'col') {
        patch[goldTarget.col] = nextGold;
      } else {
        patch[goldTarget.col] = Object.assign({}, found.row[goldTarget.col], { [goldTarget.key]: nextGold });
      }

      const { data: updated, error } = await sb
        .from(TABLE_PROFILES)
        .update(patch)
        .eq(found.matchCol, found.matchVal)
        .select()
        .maybeSingle();

      if (error || !updated) {
        console.warn('[Module20] Не удалось начислить Gold продавцу в profiles (проверьте RLS):', error);
        return { ok: false, reason: error ? error.message : 'rls_blocked' };
      }
      return { ok: true, nextGold };
    } catch (err) {
      console.warn('[Module20] Исключение при начислении продавцу:', err);
      return { ok: false, reason: String(err && err.message || err) };
    }
  }

  async function deliverSkinToBuyerInProfiles(buyerEmail, skinObj) {
    const sb = resolveSupabaseClient();
    const target = normEmail(buyerEmail);
    if (!sb || !target || !skinObj) return { ok: false, reason: 'invalid' };

    try {
      const found = await fetchProfileByEmail(target);
      if (!found) return { ok: false, reason: 'not_found' };

      const invTarget = findInventoryTargetInProfile(found.row);
      if (!invTarget) return { ok: false, reason: 'no_inv_column' };

      invTarget.items.push(skinObj);
      let patch = {};
      if (invTarget.mode === 'col') {
        patch[invTarget.col] = invTarget.items;
      } else {
        patch[invTarget.col] = Object.assign({}, found.row[invTarget.col], { [invTarget.key]: invTarget.items });
      }

      const { data: updated, error } = await sb
        .from(TABLE_PROFILES)
        .update(patch)
        .eq(found.matchCol, found.matchVal)
        .select()
        .maybeSingle();

      if (error || !updated) {
        console.warn('[Module20] Не удалось записать скин покупателю в profiles (проверьте RLS):', error);
        return { ok: false, reason: error ? error.message : 'rls_blocked' };
      }
      return { ok: true };
    } catch (err) {
      console.warn('[Module20] Исключение при доставке скина покупателю:', err);
      return { ok: false, reason: String(err && err.message || err) };
    }
  }

  async function syncOwnProfileState() {
    const sb = resolveSupabaseClient();
    if (!sb || !state.email) return;
    try {
      const found = await fetchProfileByEmail(state.email);
      if (!found) return;

      const patch = {};
      const goldTarget = findGoldTargetInProfile(found.row);
      const currentGold = getGold();
      if (goldTarget) {
        if (goldTarget.mode === 'col') {
          patch[goldTarget.col] = currentGold;
        } else {
          patch[goldTarget.col] = Object.assign({}, found.row[goldTarget.col], { [goldTarget.key]: currentGold });
        }
      }

      const invTarget = findInventoryTargetInProfile(found.row);
      const currentInv = getInventoryRef();
      if (invTarget) {
        if (invTarget.mode === 'col') {
          patch[invTarget.col] = currentInv;
        } else {
          const base = patch[invTarget.col] || Object.assign({}, found.row[invTarget.col]);
          base[invTarget.key] = currentInv;
          patch[invTarget.col] = base;
        }
      }

      if (Object.keys(patch).length === 0) return;
      await sb.from(TABLE_PROFILES).update(patch).eq(found.matchCol, found.matchVal);
    } catch (err) {
      console.warn('[Module20] Ошибка синхронизации своего профиля:', err);
    }
  }

  // --- Нормализация каталога CATALOG_SKINS ---
  function inferType(item) {
    if (!item) return 'rifle';
    const rawCat = norm(item.category);
    const rawType = norm(item.type || item.filter_type);
    const name = norm(`${item.weapon || ''} ${item.name || item.item_name || ''}`);

    if (rawCat === 'knife' || rawType === 'knife') return 'knife';
    if (rawCat === 'gloves' || rawType === 'gloves') return 'gloves';
    if (rawType === 'pistol' || rawType === 'smg' || rawType === 'rifle' || rawType === 'sniper') return rawType;
    if (rawType === 'shotgun' || rawType === 'lmg' || rawType === 'heavy') return 'heavy';

    if (/butterfly|karambit|bayonet|kunai|scorpion|stiletto|tanto|kukri|fang|flip|jkommando|ka-bar|mantis|sting|daggers/.test(name)) return 'knife';
    if (/дракон|липучка|обмотки|панцирь|пупырки|хамелеон|шахматы|gloves|перчат/.test(name)) return 'gloves';
    if (/g22|usp|p350|f\/s|tec-9|desert eagle|berettas/.test(name)) return 'pistol';
    if (/uzi|mac10|mp5|mp7|p90|ump45/.test(name)) return 'smg';
    if (/awm|mallard|m40|m110/.test(name)) return 'sniper';
    if (/fabm|sm1014|spas|m60/.test(name)) return 'heavy';
    return 'rifle';
  }

  function normRarity(raw) {
    const r = norm(raw);
    if (RARITY_META[r]) return r;
    if (r === 'gold' || r === 'contraband') return 'nameless';
    if (r === 'red' || r === 'covert') return 'arcane';
    if (r === 'pink' || r === 'classified') return 'legendary';
    if (r === 'purple' || r === 'restricted') return 'epic';
    if (r === 'blue' || r === 'mil-spec') return 'rare';
    if (r === 'light-blue' || r === 'industrial') return 'uncommon';
    return 'common';
  }

  function loadCatalog() {
    const raw = window.CATALOG_SKINS;
    const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? Object.values(raw) : [];
    const seen = new Set();
    const out = [];

    state.catalogById.clear();
    state.catalogByName.clear();

    for (const s of list) {
      if (!s || typeof s !== 'object') continue;
      const name = String(s.name || s.title || '').trim();
      if (!name) continue;
      const id = String(s.id != null ? s.id : `skin_${norm(name).replace(/[^a-z0-9]+/g, '_')}`);
      if (seen.has(id)) continue;
      seen.add(id);

      const rarity = normRarity(s.rarity);
      const price = roundGold(parsePrice(s.price ?? s.value ?? 10) || 10);
      const filterType = inferType(s);
      const imgUrl = s.img || s.image || s.imageUrl || s.icon || '';
      const validImg = typeof imgUrl === 'string' && /^(https?:|data:|\/)/i.test(imgUrl.trim()) ? imgUrl.trim() : '';

      const item = {
        id,
        name,
        weapon: String(s.weapon || name.split('"')[0].trim() || name),
        skin: String(s.skin || ''),
        category: filterType === 'knife' ? 'knife' : filterType === 'gloves' ? 'gloves' : 'weapon',
        filterType,
        rarity,
        color: RARITY_META[rarity].color,
        rarityOrder: RARITY_META[rarity].order,
        price,
        collection: String(s.collection || 'Standard').trim() || 'Standard',
        stattrackEligible: filterType !== 'gloves' && s.stattrackEligible !== false,
        stattrackPrice: roundGold(s.stattrackPrice || price * 1.6),
        img: validImg
      };

      out.push(item);
      state.catalogById.set(id, item);
      state.catalogByName.set(norm(name), item);
    }

    state.catalog = out;
  }

  function resolveCatalogItem(raw) {
    if (!raw) return null;
    if (typeof raw === 'string' || typeof raw === 'number') {
      const str = String(raw);
      return state.catalogById.get(str) || state.catalogByName.get(norm(str)) || null;
    }
    if (typeof raw === 'object') {
      const candidateId = raw.item_id ?? raw.skin_id ?? raw.itemId ?? raw.id;
      if (candidateId != null && state.catalogById.has(String(candidateId))) {
        return state.catalogById.get(String(candidateId));
      }
      const candidateName = raw.item_name ?? raw.skin_name ?? raw.name ?? raw.title;
      if (candidateName && state.catalogByName.has(norm(candidateName))) {
        return state.catalogByName.get(norm(candidateName));
      }
      const fType = inferType(raw);
      const rarity = normRarity(raw.rarity);
      const fallbackName = String(candidateName || candidateId || 'Skin');
      return {
        id: String(candidateId || `custom_${norm(fallbackName).replace(/[^a-z0-9]+/g, '_')}`),
        name: fallbackName,
        weapon: String(raw.weapon || fallbackName),
        skin: String(raw.skin || ''),
        category: fType === 'knife' ? 'knife' : fType === 'gloves' ? 'gloves' : 'weapon',
        filterType: fType,
        rarity,
        color: RARITY_META[rarity].color,
        rarityOrder: RARITY_META[rarity].order,
        price: roundGold(parsePrice(raw.price ?? raw.value ?? 10) || 10),
        collection: String(raw.collection || 'Standard'),
        stattrackEligible: fType !== 'gloves',
        stattrackPrice: roundGold(parsePrice(raw.price ?? raw.value ?? 10) * 1.6),
        img: typeof raw.img === 'string' && /^(https?:|data:|\/)/i.test(raw.img) ? raw.img : ''
      };
    }
    return null;
  }

  function readInventoryEntries() {
    const inv = getInventoryRef();
    const out = [];
    for (let i = 0; i < inv.length; i++) {
      const raw = inv[i];
      if (!raw) continue;
      const cat = resolveCatalogItem(raw);
      if (!cat) continue;
      const isObj = typeof raw === 'object';
      const isST = Boolean(isObj && (raw.stattrack || raw.statTrak || /^stattrack/i.test(String(raw.name || ''))));
      out.push({
        invIndex: i,
        uid: isObj && raw.uid ? String(raw.uid) : `idx_${i}_${cat.id}`,
        hasRealUid: Boolean(isObj && raw.uid),
        raw,
        itemId: cat.id,
        name: cat.name,
        weapon: cat.weapon,
        rarity: cat.rarity,
        color: cat.color,
        collection: cat.collection,
        filterType: cat.filterType,
        stattrack: isST,
        kills: isObj ? Math.max(0, Math.floor(Number(raw.kills) || 0)) : 0,
        pattern: isObj && Number.isFinite(Number(raw.pattern)) ? Math.floor(Number(raw.pattern)) : 0,
        patternName: isObj && raw.patternName ? String(raw.patternName) : 'Standard',
        refPrice: roundGold(isObj ? (parsePrice(raw.price ?? raw.value) || (isST ? cat.stattrackPrice : cat.price)) : cat.price)
      });
    }
    return out;
  }

  function buildInventorySkinObject(skinData) {
    const cat = resolveCatalogItem(skinData);
    const baseName = (cat && cat.name) || skinData.name || 'Skin';
    const isST = Boolean(skinData.stattrack);
    const execPrice = roundGold(skinData.execPrice || skinData.price || (isST && cat ? cat.stattrackPrice : cat ? cat.price : 10));
    return {
      uid: genId('inv'),
      id: (cat && cat.id) || skinData.itemId || `skin_${Date.now()}`,
      name: baseName,
      displayName: isST ? `StatTrack™ ${baseName}` : baseName,
      weapon: (cat && cat.weapon) || skinData.weapon || baseName,
      skin: (cat && cat.skin) || '',
      category: (cat && cat.category) || 'weapon',
      type: (cat && cat.filterType) || 'rifle',
      rarity: (cat && cat.rarity) || normRarity(skinData.rarity),
      color: (cat && cat.color) || RARITY_META[normRarity(skinData.rarity)].color,
      collection: (cat && cat.collection) || skinData.collection || 'Standard',
      price: execPrice,
      value: execPrice,
      stattrack: isST,
      kills: Math.max(0, Math.floor(Number(skinData.kills) || 0)),
      pattern: Number.isFinite(Number(skinData.pattern)) ? Math.floor(Number(skinData.pattern)) : Math.floor(Math.random() * 1000),
      patternName: String(skinData.patternName || 'Standard')
    };
  }

  function addSkinToInventory(skinData) {
    const inv = getInventoryRef();
    const entry = buildInventorySkinObject(skinData);
    inv.push(entry);
    saveGame();
    return entry;
  }

  function removeInventoryEntry(invEntry) {
    const inv = getInventoryRef();
    if (!invEntry) return false;

    if (invEntry.hasRealUid) {
      const idx = inv.findIndex((x) => x && typeof x === 'object' && String(x.uid) === invEntry.uid);
      if (idx !== -1) {
        inv.splice(idx, 1);
        saveGame();
        return true;
      }
    }
    if (invEntry.invIndex >= 0 && invEntry.invIndex < inv.length && inv[invEntry.invIndex] === invEntry.raw) {
      inv.splice(invEntry.invIndex, 1);
      saveGame();
      return true;
    }
    const fallbackIdx = inv.findIndex((x) => {
      if (!x) return false;
      const c = resolveCatalogItem(x);
      if (!c || c.id !== invEntry.itemId) return false;
      const st = Boolean(typeof x === 'object' && (x.stattrack || x.statTrak));
      return st === invEntry.stattrack;
    });
    if (fallbackIdx !== -1) {
      inv.splice(fallbackIdx, 1);
      saveGame();
      return true;
    }
    return false;
  }

  // --- SVG превью оружия ---
  function buildWeaponSvg(filterType, color) {
    const c = esc(color || '#94a3b8');
    let path = '';
    if (filterType === 'knife') {
      path = `<path d="M16 42 L34 26 L56 14 L52 24 L36 33 L20 46 Z" fill="${c}" fill-opacity="0.88" stroke="#f8fafc" stroke-width="1.2"/><rect x="10" y="40" width="12" height="5" rx="2" transform="rotate(-40 16 42)" fill="#1e293b" stroke="${c}" stroke-width="1"/>`;
    } else if (filterType === 'gloves') {
      path = `<path d="M18 46 V24 C18 20 23 20 23 24 V28 V18 C23 14 28 14 28 18 V27 V16 C28 12 33 12 33 16 V27 V20 C33 16 38 16 38 20 V30 L42 26 C45 23 49 27 46 31 L38 41 V46 Z" fill="${c}" fill-opacity="0.82" stroke="#f8fafc" stroke-width="1.2"/>`;
    } else if (filterType === 'pistol') {
      path = `<path d="M14 22 H48 V30 H30 L26 44 H17 L21 30 H14 Z" fill="${c}" fill-opacity="0.85" stroke="#f8fafc" stroke-width="1.2"/><rect x="44" y="24" width="6" height="3" fill="#e2e8f0"/>`;
    } else if (filterType === 'smg') {
      path = `<path d="M10 24 H44 V32 H34 L31 44 H26 L28 32 H20 L18 42 H12 L15 32 H10 Z" fill="${c}" fill-opacity="0.85" stroke="#f8fafc" stroke-width="1.2"/><rect x="44" y="26" width="10" height="3" fill="#e2e8f0"/>`;
    } else if (filterType === 'sniper') {
      path = `<path d="M6 28 H56 V32 H38 L34 42 H29 L31 32 H18 L12 40 H6 Z" fill="${c}" fill-opacity="0.85" stroke="#f8fafc" stroke-width="1.2"/><rect x="20" y="21" width="18" height="4.5" rx="1.5" fill="#1e293b" stroke="${c}" stroke-width="1.2"/><rect x="54" y="28.5" width="7" height="2" fill="#e2e8f0"/>`;
    } else if (filterType === 'heavy') {
      path = `<path d="M8 25 H48 V34 H32 L29 44 H23 L25 34 H16 L10 42 H6 Z" fill="${c}" fill-opacity="0.85" stroke="#f8fafc" stroke-width="1.2"/><rect x="48" y="27" width="10" height="4" rx="1" fill="#cbd5e1"/><rect x="33" y="21" width="10" height="4" fill="#1e293b"/>`;
    } else {
      path = `<path d="M8 24 H50 V31 H36 L34 43 H28 L30 31 H21 L18 42 H12 L15 31 H8 Z" fill="${c}" fill-opacity="0.85" stroke="#f8fafc" stroke-width="1.2"/><path d="M35 31 L39 42 H44 L40 31 Z" fill="#1e293b" stroke="${c}" stroke-width="1"/><rect x="50" y="26" width="10" height="2.5" fill="#e2e8f0"/>`;
    }
    return `<svg viewBox="0 0 64 56" class="m20-svg" aria-hidden="true">${path}</svg>`;
  }

  function renderItemArt(item) {
    if (item.img) {
      return `<img class="m20-art-img" src="${esc(item.img)}" alt="${esc(item.name)}" loading="lazy" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='block';" /><div style="display:none">${buildWeaponSvg(item.filterType, item.color)}</div>`;
    }
    return buildWeaponSvg(item.filterType, item.color);
  }

  // --- Слой работы с таблицей Supabase public.so2_market ---
  function learnColumnsFromRow(row) {
    if (!row || typeof row !== 'object') return;
    if (!state.detectedMarketCols) state.detectedMarketCols = new Set();
    for (const k of Object.keys(row)) state.detectedMarketCols.add(k);
  }

  function getQtyColName() {
    if (state.detectedMarketCols) {
      if (state.detectedMarketCols.has('quantity')) return 'quantity';
      if (state.detectedMarketCols.has('qty')) return 'qty';
    }
    return 'quantity';
  }

  function normalizeMarketRow(raw) {
    if (!raw || typeof raw !== 'object' || raw.id == null) return null;
    learnColumnsFromRow(raw);

    const type = norm(raw.type);
    if (type !== 'sell' && type !== 'buy') return null;

    const price = roundGold(parsePrice(raw.price ?? raw.cost ?? raw.amount));
    if (!(price > 0)) return null;

    const rawQty = raw.quantity ?? raw.qty ?? raw.count ?? 1;
    const qty = Math.max(0, Math.floor(Number(rawQty) || 0));
    if (qty <= 0) return null;

    const sd = raw.skin_data && typeof raw.skin_data === 'object' ? raw.skin_data : {};
    const cat = resolveCatalogItem(Object.assign({}, sd, raw));
    const itemId = String(
      raw.item_id ?? raw.skin_id ?? raw.itemId ?? sd.id ?? (cat ? cat.id : '')
    ).trim();
    const itemName = String(
      raw.item_name ?? raw.skin_name ?? raw.name ?? sd.name ?? (cat ? cat.name : 'Skin')
    ).trim();

    if (!itemId && !itemName) return null;

    const sellerEmail = normEmail(raw.seller_email ?? raw.owner_email ?? (type === 'sell' ? raw.email : ''));
    const buyerEmail = normEmail(raw.buyer_email ?? (type === 'buy' ? (raw.email ?? raw.seller_email ?? raw.owner_email) : ''));

    return {
      id: raw.id,
      idKey: String(raw.id),
      type,
      itemId: itemId || (cat ? cat.id : norm(itemName)),
      name: itemName,
      rarity: normRarity(raw.rarity ?? sd.rarity ?? (cat ? cat.rarity : 'common')),
      collection: String(raw.collection ?? sd.collection ?? (cat ? cat.collection : 'Standard')),
      filterType: inferType(Object.assign({}, cat || {}, raw)),
      stattrack: Boolean(raw.stattrack ?? raw.stat_track ?? raw.is_stattrack ?? sd.stattrack),
      kills: Math.max(0, Math.floor(Number(raw.kills ?? sd.kills ?? 0) || 0)),
      pattern: Math.max(0, Math.min(999, Math.floor(Number(raw.pattern ?? sd.pattern ?? 0) || 0))),
      patternName: String(raw.pattern_name ?? raw.patternName ?? sd.patternName ?? 'Standard'),
      price,
      qty,
      qtyCol: 'quantity' in raw ? 'quantity' : 'qty' in raw ? 'qty' : null,
      sellerEmail,
      sellerNick: String(raw.seller_nick ?? raw.seller_name ?? raw.nick ?? (sellerEmail ? sellerEmail.split('@')[0] : 'Игрок')).slice(0, 28),
      buyerEmail,
      buyerNick: String(raw.buyer_nick ?? raw.buyer_name ?? raw.nick ?? (buyerEmail ? buyerEmail.split('@')[0] : 'Игрок')).slice(0, 28),
      createdAt: raw.created_at ? Date.parse(raw.created_at) || Date.now() : Date.now(),
      raw
    };
  }

  function rebuildMarketArrays() {
    const sells = [];
    const buys = [];
    for (const row of state.rowsById.values()) {
      if (row.type === 'sell') sells.push(row);
      else if (row.type === 'buy' && row.qty > 0) buys.push(row);
    }
    sells.sort((a, b) => a.price - b.price || a.createdAt - b.createdAt);
    buys.sort((a, b) => b.price - a.price || a.createdAt - b.createdAt);
    state.listings = sells;
    state.orders = buys;
  }

  function upsertRawRow(raw) {
    const normalized = normalizeMarketRow(raw);
    if (!normalized) {
      if (raw && raw.id != null) state.rowsById.delete(String(raw.id));
      rebuildMarketArrays();
      return false;
    }
    state.rowsById.set(normalized.idKey, normalized);
    rebuildMarketArrays();
    return true;
  }

  function removeRowById(id) {
    if (id == null) return false;
    const deleted = state.rowsById.delete(String(id));
    if (deleted) rebuildMarketArrays();
    return deleted;
  }

  function matchesItem(row, itemId, itemName, isST) {
    const sameItem =
      row.itemId === itemId ||
      (itemName && norm(row.name) === norm(itemName));
    if (!sameItem) return false;
    if (typeof isST === 'boolean' && Boolean(row.stattrack) !== isST) return false;
    return true;
  }

  function getActiveListingsFor(itemId, itemName, isST) {
    return state.listings.filter((l) => matchesItem(l, itemId, itemName, isST));
  }

  function getActiveOrdersFor(itemId, itemName, isST) {
    return state.orders.filter((o) => matchesItem(o, itemId, itemName, isST));
  }

  function getItemStatsMap() {
    const mapById = new Map();
    const mapByName = new Map();
    for (const l of state.listings) {
      if (state.stattrackOnly && !l.stattrack) continue;

      let st = mapById.get(l.itemId);
      if (!st) {
        st = { minPrice: Infinity, count: 0 };
        mapById.set(l.itemId, st);
      }
      st.count += 1;
      if (l.price < st.minPrice) st.minPrice = l.price;

      const nk = norm(l.name);
      if (nk) {
        let stN = mapByName.get(nk);
        if (!stN) {
          stN = { minPrice: Infinity, count: 0 };
          mapByName.set(nk, stN);
        }
        stN.count += 1;
        if (l.price < stN.minPrice) stN.minPrice = l.price;
      }
    }
    return { mapById, mapByName };
  }

  // Загрузка всех актуальных лотов и запросов из public.so2_market
  async function fetchAllMarketRows(silent = false) {
    const sb = resolveSupabaseClient();
    if (!sb) {
      state.dbStatus = 'error';
      state.dbError = 'Клиент Supabase не найден на странице.';
      updateStatusBadge();
      if (!silent && state.isOpen) refreshActiveViews();
      return false;
    }
    if (state.isFetching) return false;
    state.isFetching = true;

    if (!silent) {
      state.dbStatus = 'loading';
      updateStatusBadge();
    }

    try {
      const { data, error } = await sb
        .from(TABLE_MARKET)
        .select('*')
        .order('created_at', { ascending: true });

      if (error) {
        // Повтор без order('created_at'), если в схеме нет created_at
        if (/created_at/i.test(error.message || '')) {
          const retry = await sb.from(TABLE_MARKET).select('*');
          if (retry.error) throw retry.error;
          applyFetchedRows(retry.data || []);
        } else {
          throw error;
        }
      } else {
        applyFetchedRows(data || []);
      }

      state.dbStatus = state.realtimeReady ? 'live' : 'idle';
      state.dbError = '';
      updateStatusBadge();
      if (state.isOpen) refreshActiveViews();
      return true;
    } catch (err) {
      const msg = String((err && err.message) || err || 'Ошибка загрузки so2_market');
      state.dbStatus = 'error';
      state.dbError = msg;
      console.warn('[Module20] Ошибка запроса public.so2_market:', err);
      updateStatusBadge();
      if (state.isOpen) refreshActiveViews();
      return false;
    } finally {
      state.isFetching = false;
    }
  }

  function applyFetchedRows(rows) {
    state.rowsById.clear();
    if (Array.isArray(rows)) {
      for (const r of rows) {
        const normRow = normalizeMarketRow(r);
        if (normRow) state.rowsById.set(normRow.idKey, normRow);
      }
    }
    rebuildMarketArrays();
  }

  // Адаптивная вставка в public.so2_market (обрабатывает различия имён колонок)
  async function insertMarketRowAdaptive(basePayload, fallbackEmail) {
    const sb = resolveSupabaseClient();
    if (!sb) return { data: null, error: new Error('Supabase не подключён') };

    const payload = Object.assign({}, basePayload);
    if (state.detectedMarketCols && state.detectedMarketCols.size > 0) {
      if (!state.detectedMarketCols.has('quantity') && state.detectedMarketCols.has('qty') && 'quantity' in payload) {
        payload.qty = payload.quantity;
        delete payload.quantity;
      }
      if (!state.detectedMarketCols.has('item_name') && state.detectedMarketCols.has('name') && 'item_name' in payload) {
        payload.name = payload.item_name;
        delete payload.item_name;
      }
      if (!state.detectedMarketCols.has('item_id') && state.detectedMarketCols.has('skin_id') && 'item_id' in payload) {
        payload.skin_id = payload.item_id;
        delete payload.item_id;
      }
      for (const k of Object.keys(payload)) {
        if (!state.detectedMarketCols.has(k)) delete payload[k];
      }
    }

    let missingQtyColumn = false;
    for (let attempt = 0; attempt < 8; attempt++) {
      const { data, error } = await sb.from(TABLE_MARKET).insert(payload).select().maybeSingle();
      if (!error && data) {
        learnColumnsFromRow(data);
        return { data, error: null, missingQtyColumn };
      }
      if (!error) return { data: null, error: new Error('Пустой ответ от so2_market'), missingQtyColumn };

      const errMsg = String(error.message || '');
      const missingColMatch =
        errMsg.match(/Could not find the '([^']+)' column/i) ||
        errMsg.match(/column "([^"]+)" of relation .* does not exist/i);

      if (missingColMatch && missingColMatch[1]) {
        const col = missingColMatch[1];
        if (col === 'quantity' && 'quantity' in payload && !('qty' in payload)) {
          payload.qty = payload.quantity;
          delete payload.quantity;
          continue;
        }
        if (col === 'qty') {
          missingQtyColumn = true;
          delete payload.qty;
          continue;
        }
        if (col === 'item_name' && 'item_name' in payload && !('name' in payload)) {
          payload.name = payload.item_name;
          delete payload.item_name;
          continue;
        }
        if (col === 'item_id' && 'item_id' in payload && !('skin_id' in payload)) {
          payload.skin_id = payload.item_id;
          delete payload.item_id;
          continue;
        }
        if (col in payload) {
          delete payload[col];
          continue;
        }
      }

      const nullMatch = errMsg.match(/null value in column "([^"]+)"/i);
      if (nullMatch && nullMatch[1]) {
        const ncol = nullMatch[1];
        if (ncol === 'seller_email' && fallbackEmail) {
          payload.seller_email = fallbackEmail;
          continue;
        }
        if (ncol === 'buyer_email' && fallbackEmail) {
          payload.buyer_email = fallbackEmail;
          continue;
        }
        if (ncol === 'seller_nick') {
          payload.seller_nick = state.nick;
          continue;
        }
        if (ncol === 'buyer_nick') {
          payload.buyer_nick = state.nick;
          continue;
        }
      }

      return { data: null, error, missingQtyColumn };
    }

    return { data: null, error: new Error('Не удалось согласовать схему колонок public.so2_market'), missingQtyColumn };
  }

  // --- Подписка Supabase Realtime (postgres_changes + broadcast мгновенной доставки) ---
  function scheduleRealtimeRefresh() {
    if (!state.isOpen) return;
    clearTimeout(state.rtRefreshTimer);
    state.rtRefreshTimer = setTimeout(() => {
      updateTabCounts();
      if (state.activeTab === 'market') renderMarketGrid();
      else if (state.activeTab === 'orders') renderMyOrders();
      else if (state.activeTab === 'sales') renderMySales();

      const dlg = document.getElementById(DIALOG_ID);
      if (dlg && dlg.classList.contains('is-open') && state.activeBookItemId) {
        // Не перетираем форму ввода, если игрок сейчас печатает цену/количество
        if (state.activeBookAction === 'none') {
          renderOrderBook();
        } else {
          refreshOrderBookListsOnly();
        }
      }
    }, 60);
  }

  function handlePostgresChange(payload) {
    if (!payload || !payload.eventType) return;
    if (payload.eventType === 'DELETE') {
      const oldId = payload.old && payload.old.id;
      if (oldId != null) removeRowById(oldId);
    } else if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
      if (payload.new) upsertRawRow(payload.new);
    }
    scheduleRealtimeRefresh();
  }

  function connectRealtime() {
    const sb = resolveSupabaseClient();
    if (!sb) {
      if (state.sbRetryCount < MAX_SB_RETRIES && !state.sbRetryTimer) {
        state.sbRetryCount += 1;
        state.sbRetryTimer = setTimeout(() => {
          state.sbRetryTimer = null;
          connectRealtime();
        }, 1000);
      }
      return;
    }

    state.supabase = sb;
    if (state.channel) return;

    const ch = sb.channel(REALTIME_CHANNEL);

    ch.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_MARKET },
      handlePostgresChange
    );

    // Доп. broadcast только для мгновенной доставки скина онлайн-покупателю при закрытии его buy-ордера
    ch.on('broadcast', { event: 'so2_market_buyer_delivery' }, ({ payload }) => {
      if (!payload || payload.originTab === tabInstanceId) return;
      resolveIdentitySync();
      if (!state.email || normEmail(payload.buyerEmail) !== state.email) return;
      if (!markTradeDelivered(String(payload.tradeId || ''))) return;

      if (payload.skin) {
        addSkinToInventory(Object.assign({}, payload.skin, { execPrice: payload.execPrice }));
        recordLastPrice(payload.skin.itemId, Boolean(payload.skin.stattrack), Number(payload.execPrice));
        safeToast(
          `Ваш запрос сработал! Получен ${payload.skin.stattrack ? 'StatTrack™ ' : ''}${payload.skin.name} (${fmtGold(payload.execPrice)} G)`,
          'info'
        );
      }
      scheduleRealtimeRefresh();
    });

    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        state.realtimeReady = true;
        if (state.dbStatus !== 'error') state.dbStatus = 'live';
        updateStatusBadge();
      } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        state.realtimeReady = false;
        updateStatusBadge();
      }
    });

    state.channel = ch;
    fetchAllMarketRows(true);
  }

  function sendOnlineDeliverySignal(buyerEmail, tradeId, execPrice, skinObj) {
    if (!state.channel || !state.realtimeReady) return;
    try {
      state.channel.send({
        type: 'broadcast',
        event: 'so2_market_buyer_delivery',
        payload: {
          originTab: tabInstanceId,
          buyerEmail: normEmail(buyerEmail),
          tradeId,
          execPrice,
          skin: skinObj
        }
      });
    } catch (_) {}
  }

  // --- Торговые операции (атомарно через public.so2_market) ---
  async function executeBuyListing(listingIdKey) {
    if (!ensureTradingEmail()) return;
    const sb = resolveSupabaseClient();
    if (!sb) {
      safeToast('Нет подключения к Supabase', 'info');
      return;
    }
    const busyKey = `buy_${listingIdKey}`;
    if (state.busyKeys.has(busyKey)) return;

    const lot = state.rowsById.get(String(listingIdKey));
    if (!lot || lot.type !== 'sell') {
      safeToast('Лот уже продан или снят с продажи', 'info');
      fetchAllMarketRows(true);
      return;
    }
    if (lot.sellerEmail && lot.sellerEmail === state.email) {
      safeToast('Нельзя купить свой лот — снимите его в «Мои продажи»', 'info');
      return;
    }
    const bal = getGold();
    if (bal < lot.price) {
      safeToast(`Недостаточно голды! Нужно ${fmtGold(lot.price)} G`, 'info');
      return;
    }

    state.busyKeys.add(busyKey);
    refreshOrderBookListsOnly();

    try {
      // 1. Атомарно забираем/удаляем лот из таблицы so2_market (защита от двойной покупки)
      const { data: claimed, error: delErr } = await sb
        .from(TABLE_MARKET)
        .delete()
        .eq('id', lot.id)
        .eq('type', 'sell')
        .select()
        .maybeSingle();

      if (delErr) {
        safeToast(`Ошибка покупки: ${delErr.message}`, 'info');
        return;
      }
      if (!claimed) {
        removeRowById(lot.id);
        safeToast('Лот уже успел выкупить другой игрок', 'info');
        refreshActiveViews();
        return;
      }

      removeRowById(lot.id);

      // 2. Списываем Gold у покупателя и выдаём скин на склад
      setGold(getGold() - lot.price);
      addSkinToInventory(Object.assign({}, lot, { execPrice: lot.price }));
      recordLastPrice(lot.itemId, lot.stattrack, lot.price);
      await syncOwnProfileState();

      // 3. Начисляем продавцу в public.profiles сумму за вычетом 20% комиссии
      const sellerNet = calcSellerNet(lot.price);
      let creditNote = '';
      if (lot.sellerEmail) {
        const creditRes = await creditSellerInProfiles(lot.sellerEmail, sellerNet);
        if (!creditRes.ok) {
          creditNote = ' (выплата продавцу ожидает прав RLS profiles)';
        }
      }

      safeToast(
        `Куплено: ${lot.stattrack ? 'StatTrack™ ' : ''}${lot.name} за ${fmtGold(lot.price)} G${creditNote}`,
        'info'
      );
      refreshActiveViews();
    } catch (err) {
      safeToast(`Сбой покупки: ${String(err && err.message || err)}`, 'info');
    } finally {
      state.busyKeys.delete(busyKey);
      refreshActiveViews();
    }
  }

  async function executePlaceBuyOrder(item, isST, priceRaw, qtyRaw) {
    if (!ensureTradingEmail() || !item) return false;
    const sb = resolveSupabaseClient();
    if (!sb) {
      safeToast('Нет подключения к Supabase', 'info');
      return false;
    }

    const price = roundGold(parsePrice(priceRaw));
    const qty = Math.floor(Number(qtyRaw));
    if (!(price > 0) || price > MAX_PRICE) {
      safeToast('Введите корректную цену запроса', 'info');
      return false;
    }
    if (!(qty >= 1 && qty <= MAX_ORDER_QTY)) {
      safeToast(`Количество должно быть от 1 до ${MAX_ORDER_QTY}`, 'info');
      return false;
    }

    const busyKey = `order_${item.id}`;
    if (state.busyKeys.has(busyKey)) return false;

    const totalFreeze = roundGold(price * qty);
    if (getGold() < totalFreeze) {
      safeToast(`Недостаточно голды! Для заморозки нужно ${fmtGold(totalFreeze)} G`, 'info');
      return false;
    }

    state.busyKeys.add(busyKey);
    let frozenRemaining = totalFreeze;

    try {
      // Замораживаем полную сумму на балансе
      setGold(getGold() - totalFreeze);

      let remainingQty = qty;
      let instantBought = 0;
      let diffRefund = 0;

      // Проверяем, есть ли в базе so2_market подходящие лоты по цене <= цены запроса
      const candidates = getActiveListingsFor(item.id, item.name, isST).filter(
        (l) => l.sellerEmail !== state.email && l.price <= price
      );

      for (const lot of candidates) {
        if (remainingQty <= 0) break;
        const { data: claimed, error: delErr } = await sb
          .from(TABLE_MARKET)
          .delete()
          .eq('id', lot.id)
          .eq('type', 'sell')
          .select()
          .maybeSingle();

        if (delErr || !claimed) {
          if (!delErr && !claimed) removeRowById(lot.id);
          continue;
        }

        removeRowById(lot.id);
        addSkinToInventory(Object.assign({}, lot, { execPrice: lot.price }));
        recordLastPrice(item.id, isST, lot.price);

        const net = calcSellerNet(lot.price);
        if (lot.sellerEmail) {
          await creditSellerInProfiles(lot.sellerEmail, net);
        }

        const refundOne = roundGold(Math.max(0, price - lot.price));
        diffRefund = roundGold(diffRefund + refundOne);
        frozenRemaining = roundGold(Math.max(0, frozenRemaining - price));
        remainingQty -= 1;
        instantBought += 1;
      }

      if (diffRefund > 0) {
        setGold(getGold() + diffRefund);
      }

      // Создаём ордер type: 'buy' в public.so2_market на оставшееся количество
      if (remainingQty > 0) {
        const orderPayload = {
          type: 'buy',
          item_id: item.id,
          item_name: item.name,
          price,
          quantity: remainingQty,
          stattrack: Boolean(isST),
          pattern: 0,
          pattern_name: 'Any',
          kills: 0,
          rarity: item.rarity,
          collection: item.collection,
          filter_type: item.filterType,
          buyer_email: state.email,
          buyer_nick: state.nick
        };

        const ins = await insertMarketRowAdaptive(orderPayload, state.email);
        if (ins.error || !ins.data) {
          // Откат замороженной суммы за несозданные ордера
          setGold(getGold() + frozenRemaining);
          await syncOwnProfileState();
          safeToast(`Не удалось создать запрос: ${ins.error ? ins.error.message : 'ошибка БД'}`, 'info');
          return false;
        }

        upsertRawRow(ins.data);

        // Если в таблице нет колонки quantity/qty — дописываем оставшиеся ордера по 1 шт.
        if (ins.missingQtyColumn && remainingQty > 1) {
          for (let extra = 1; extra < remainingQty; extra++) {
            const extraIns = await insertMarketRowAdaptive(Object.assign({}, orderPayload, { quantity: 1 }), state.email);
            if (extraIns.data) upsertRawRow(extraIns.data);
            else setGold(getGold() + price);
          }
        }
      }

      await syncOwnProfileState();

      if (instantBought > 0 && remainingQty > 0) {
        safeToast(
          `Мгновенно куплено: ${instantBought} шт.${diffRefund > 0 ? ` (возврат ${fmtGold(diffRefund)} G)` : ''}, ещё ${remainingQty} шт. в «Мои запросы»`,
          'info'
        );
      } else if (instantBought > 0) {
        safeToast(
          `Мгновенная покупка: ${instantBought} шт. по запросу!${diffRefund > 0 ? ` Возврат разницы: ${fmtGold(diffRefund)} G` : ''}`,
          'info'
        );
      } else {
        safeToast(
          `Запрос добавлен в базу: ${remainingQty}× ${item.name} по ${fmtGold(price)} G (заморожено ${fmtGold(price * remainingQty)} G)`,
          'info'
        );
      }

      refreshActiveViews();
      return true;
    } catch (err) {
      if (frozenRemaining > 0) setGold(getGold() + frozenRemaining);
      safeToast(`Ошибка создания запроса: ${String(err && err.message || err)}`, 'info');
      return false;
    } finally {
      state.busyKeys.delete(busyKey);
      refreshActiveViews();
    }
  }

  async function executeListOrSellSkin(invEntry, priceRaw) {
    if (!ensureTradingEmail() || !invEntry) return false;
    const sb = resolveSupabaseClient();
    if (!sb) {
      safeToast('Нет подключения к Supabase', 'info');
      return false;
    }

    const price = roundGold(parsePrice(priceRaw));
    if (!(price > 0) || price > MAX_PRICE) {
      safeToast('Введите корректную цену продажи', 'info');
      return false;
    }

    const busyKey = `sell_${invEntry.uid}`;
    if (state.busyKeys.has(busyKey)) return false;
    state.busyKeys.add(busyKey);

    try {
      // 1. Проверяем в so2_market встречные buy-ордера с ценой >= цены продажи
      const matchingOrders = getActiveOrdersFor(invEntry.itemId, invEntry.name, invEntry.stattrack).filter(
        (o) => o.buyerEmail !== state.email && o.price >= price && o.qty > 0
      );

      for (const order of matchingOrders) {
        let claimed = false;
        if (order.qty <= 1) {
          const { data, error } = await sb
            .from(TABLE_MARKET)
            .delete()
            .eq('id', order.id)
            .eq('type', 'buy')
            .select()
            .maybeSingle();
          if (!error && data) {
            claimed = true;
            removeRowById(order.id);
          }
        } else {
          const qCol = order.qtyCol || getQtyColName();
          const { data, error } = await sb
            .from(TABLE_MARKET)
            .update({ [qCol]: order.qty - 1 })
            .eq('id', order.id)
            .eq('type', 'buy')
            .eq(qCol, order.qty)
            .select()
            .maybeSingle();
          if (!error && data) {
            claimed = true;
            upsertRawRow(data);
          }
        }

        if (!claimed) continue;

        // Забираем скин со склада продавца
        const removed = removeInventoryEntry(invEntry);
        if (!removed) {
          safeToast('Скин не найден на складе', 'info');
          return false;
        }

        const execPrice = order.price;
        const net = calcSellerNet(execPrice);
        const tradeId = genId('trd');

        // Начисляем продавцу сумму за вычетом 20% комиссии
        setGold(getGold() + net);
        recordLastPrice(invEntry.itemId, invEntry.stattrack, execPrice);
        await syncOwnProfileState();

        // Доставляем скин покупателю в public.profiles + broadcast на случай если он онлайн
        const skinPayload = buildInventorySkinObject(Object.assign({}, invEntry, { execPrice }));
        if (order.buyerEmail) {
          await deliverSkinToBuyerInProfiles(order.buyerEmail, skinPayload);
          sendOnlineDeliverySignal(order.buyerEmail, tradeId, execPrice, skinPayload);
        }

        safeToast(
          `Мгновенная продажа по запросу (${fmtGold(execPrice)} G)! Вы получили: +${fmtGold(net)} G (комиссия 20%)`,
          'info'
        );
        refreshActiveViews();
        return true;
      }

      // 2. Если встречных запросов нет — публикуем новый лот type: 'sell' в public.so2_market
      const sellPayload = {
        type: 'sell',
        item_id: invEntry.itemId,
        item_name: invEntry.name,
        price,
        quantity: 1,
        stattrack: Boolean(invEntry.stattrack),
        pattern: invEntry.pattern,
        pattern_name: invEntry.patternName,
        kills: invEntry.kills,
        rarity: invEntry.rarity,
        collection: invEntry.collection,
        filter_type: invEntry.filterType,
        seller_email: state.email,
        seller_nick: state.nick
      };

      const ins = await insertMarketRowAdaptive(sellPayload, state.email);
      if (ins.error || !ins.data) {
        safeToast(`Не удалось выставить лот: ${ins.error ? ins.error.message : 'ошибка БД'}`, 'info');
        return false;
      }

      const removed = removeInventoryEntry(invEntry);
      if (!removed) {
        // Откат лота, если скин исчез из инвентаря во время запроса
        await sb.from(TABLE_MARKET).delete().eq('id', ins.data.id);
        safeToast('Скин не найден на складе — лот отменён', 'info');
        return false;
      }

      upsertRawRow(ins.data);
      await syncOwnProfileState();

      safeToast(
        `Лот выставлен за ${fmtGold(price)} G · Вы получите: ${fmtGold(calcSellerNet(price))} G (комиссия 20%)`,
        'info'
      );
      refreshActiveViews();
      return true;
    } catch (err) {
      safeToast(`Ошибка продажи: ${String(err && err.message || err)}`, 'info');
      return false;
    } finally {
      state.busyKeys.delete(busyKey);
      refreshActiveViews();
    }
  }

  async function executeCancelListing(listingIdKey) {
    if (!ensureTradingEmail()) return;
    const sb = resolveSupabaseClient();
    if (!sb) return;
    const busyKey = `cancel_sell_${listingIdKey}`;
    if (state.busyKeys.has(busyKey)) return;

    const lot = state.rowsById.get(String(listingIdKey));
    if (!lot || lot.type !== 'sell') {
      fetchAllMarketRows(true);
      return;
    }

    state.busyKeys.add(busyKey);
    try {
      const { data: deleted, error } = await sb
        .from(TABLE_MARKET)
        .delete()
        .eq('id', lot.id)
        .eq('type', 'sell')
        .select()
        .maybeSingle();

      if (error) {
        safeToast(`Не удалось снять лот: ${error.message}`, 'info');
        return;
      }
      if (!deleted) {
        removeRowById(lot.id);
        safeToast('Лот уже продан или снят', 'info');
        refreshActiveViews();
        return;
      }

      removeRowById(lot.id);
      addSkinToInventory(lot);
      await syncOwnProfileState();
      safeToast(`Скин ${lot.name} снят с продажи и возвращён на склад`, 'info');
      refreshActiveViews();
    } catch (err) {
      safeToast(`Ошибка снятия лота: ${String(err && err.message || err)}`, 'info');
    } finally {
      state.busyKeys.delete(busyKey);
      refreshActiveViews();
    }
  }

  async function executeCancelOrder(orderIdKey) {
    if (!ensureTradingEmail()) return;
    const sb = resolveSupabaseClient();
    if (!sb) return;
    const busyKey = `cancel_buy_${orderIdKey}`;
    if (state.busyKeys.has(busyKey)) return;

    const ord = state.rowsById.get(String(orderIdKey));
    if (!ord || ord.type !== 'buy') {
      fetchAllMarketRows(true);
      return;
    }

    state.busyKeys.add(busyKey);
    try {
      const { data: deleted, error } = await sb
        .from(TABLE_MARKET)
        .delete()
        .eq('id', ord.id)
        .eq('type', 'buy')
        .select()
        .maybeSingle();

      if (error) {
        safeToast(`Не удалось отменить запрос: ${error.message}`, 'info');
        return;
      }
      if (!deleted) {
        removeRowById(ord.id);
        safeToast('Запрос уже исполнен или отменён', 'info');
        refreshActiveViews();
        return;
      }

      const normDel = normalizeMarketRow(deleted) || ord;
      const refund = roundGold(normDel.price * normDel.qty);
      removeRowById(ord.id);
      setGold(getGold() + refund);
      await syncOwnProfileState();
      safeToast(`Запрос отменён · Возвращено ${fmtGold(refund)} G`, 'info');
      refreshActiveViews();
    } catch (err) {
      safeToast(`Ошибка отмены запроса: ${String(err && err.message || err)}`, 'info');
    } finally {
      state.busyKeys.delete(busyKey);
      refreshActiveViews();
    }
  }

  // --- Стили UI (изолированы от переопределений module14.js) ---
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${OPEN_BTN_ID} {
        display: inline-flex !important;
        align-items: center !important;
        gap: 6px !important;
        padding: 6px 12px !important;
        margin-left: 8px !important;
        border-radius: 9px !important;
        border: 1px solid rgba(251, 191, 36, 0.5) !important;
        background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%) !important;
        color: #fbbf24 !important;
        font-size: 13px !important;
        font-weight: 800 !important;
        cursor: pointer !important;
        white-space: nowrap !important;
      }
      #${OVERLAY_ID} {
        display: none;
        position: fixed !important;
        inset: 0 !important;
        z-index: 9400 !important;
        background: rgba(7, 11, 20, 0.96) !important;
        color: #f8fafc !important;
        flex-direction: column !important;
        overflow: hidden !important;
        font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif !important;
        box-sizing: border-box !important;
      }
      #${OVERLAY_ID}.is-open { display: flex !important; }
      #${OVERLAY_ID} *, #${DIALOG_ID} *, #${PICKER_ID} * { box-sizing: border-box; }

      .m20-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 12px 18px;
        background: linear-gradient(180deg, #161f33 0%, #0f172a 100%);
        border-bottom: 1px solid rgba(251, 191, 36, 0.28);
        flex-wrap: wrap;
      }
      .m20-brand {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 16px;
        font-weight: 900;
        letter-spacing: 0.03em;
        color: #f8fafc;
        flex-wrap: wrap;
      }
      .m20-live-pill {
        font-size: 11px;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 999px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(15, 23, 42, 0.92);
        color: #cbd5e1;
      }
      .m20-top-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .m20-bal-pill {
        padding: 6px 12px;
        border-radius: 8px;
        background: #0b111e;
        border: 1px solid rgba(251, 191, 36, 0.42);
        color: #fbbf24;
        font-weight: 800;
        font-size: 13px;
        font-variant-numeric: tabular-nums;
      }
      .m20-close-btn, .m20-refresh-btn {
        padding: 6px 12px !important;
        border-radius: 8px !important;
        border: 1px solid rgba(148, 163, 184, 0.3) !important;
        background: #1e293b !important;
        color: #f8fafc !important;
        font-size: 13px !important;
        font-weight: 700 !important;
        cursor: pointer !important;
      }

      .m20-tabsbar {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 18px;
        background: #0d1424;
        border-bottom: 1px solid rgba(148, 163, 184, 0.16);
        overflow-x: auto;
      }
      .m20-tab {
        display: inline-flex !important;
        align-items: center !important;
        gap: 6px !important;
        padding: 8px 14px !important;
        border-radius: 8px !important;
        border: 1px solid rgba(148, 163, 184, 0.22) !important;
        background: #131d31 !important;
        color: #cbd5e1 !important;
        font-size: 13px !important;
        font-weight: 700 !important;
        cursor: pointer !important;
        white-space: nowrap !important;
      }
      .m20-tab.is-active {
        background: linear-gradient(180deg, #273756 0%, #17233b 100%) !important;
        border-color: #fbbf24 !important;
        color: #fbbf24 !important;
      }
      .m20-tab-count {
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 999px;
        background: rgba(251, 191, 36, 0.2);
        color: #fde68a;
        font-size: 11px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .m20-filter-toggle {
        display: none !important;
        margin-left: auto !important;
        padding: 8px 12px !important;
        border-radius: 8px !important;
        border: 1px solid rgba(251, 191, 36, 0.4) !important;
        background: #182338 !important;
        color: #fbbf24 !important;
        font-size: 12px !important;
        font-weight: 700 !important;
        cursor: pointer !important;
      }

      .m20-workspace {
        flex: 1;
        min-height: 0;
        display: flex;
        overflow: hidden;
      }
      .m20-filters {
        width: 248px;
        flex-shrink: 0;
        padding: 14px;
        background: #0c1322;
        border-right: 1px solid rgba(148, 163, 184, 0.14);
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .m20-f-label {
        display: block;
        font-size: 11px;
        font-weight: 700;
        color: #94a3b8;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        margin-bottom: 5px;
      }
      .m20-input, .m20-select {
        width: 100% !important;
        padding: 8px 10px !important;
        border-radius: 8px !important;
        border: 1px solid rgba(148, 163, 184, 0.24) !important;
        background: #090e1a !important;
        color: #f8fafc !important;
        font-size: 13px !important;
      }
      .m20-type-list {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
      }
      .m20-chip {
        padding: 6px 8px !important;
        border-radius: 7px !important;
        border: 1px solid rgba(148, 163, 184, 0.2) !important;
        background: #131c30 !important;
        color: #cbd5e1 !important;
        font-size: 11px !important;
        font-weight: 700 !important;
        cursor: pointer !important;
        text-align: center !important;
      }
      .m20-chip.is-active {
        border-color: #fbbf24 !important;
        color: #fbbf24 !important;
        background: #1e2d4a !important;
      }
      .m20-check-row {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 8px;
        background: #121b2e;
        border: 1px solid rgba(251, 146, 60, 0.35);
        font-size: 12px;
        font-weight: 800;
        color: #fdba74;
        cursor: pointer;
      }
      .m20-check-row input { width: 16px; height: 16px; accent-color: #f97316; }
      .m20-reset-btn {
        padding: 7px 10px !important;
        border-radius: 8px !important;
        border: 1px solid rgba(148, 163, 184, 0.24) !important;
        background: #162036 !important;
        color: #cbd5e1 !important;
        font-size: 12px !important;
        font-weight: 700 !important;
        cursor: pointer !important;
      }

      .m20-main {
        flex: 1;
        min-width: 0;
        overflow-y: auto;
        padding: 14px 18px 28px;
      }
      .m20-err-banner {
        margin-bottom: 12px;
        padding: 10px 12px;
        border-radius: 8px;
        background: rgba(185, 28, 28, 0.22);
        border: 1px solid rgba(248, 113, 113, 0.55);
        color: #fecaca;
        font-size: 12px;
        line-height: 1.4;
      }
      .m20-grid-meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 12px;
        font-size: 12px;
        color: #94a3b8;
        flex-wrap: wrap;
      }
      .m20-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(172px, 1fr));
        gap: 12px;
      }
      .m20-tile {
        position: relative;
        display: flex;
        flex-direction: column;
        border-radius: 10px;
        background: linear-gradient(180deg, #162036 0%, #0f1729 100%);
        border: 1px solid rgba(148, 163, 184, 0.16);
        overflow: hidden;
        cursor: pointer;
        transition: transform 0.14s ease, border-color 0.14s ease;
      }
      .m20-tile:hover {
        transform: translateY(-2px);
        border-color: rgba(251, 191, 36, 0.6);
      }
      .m20-art-wrap {
        position: relative;
        height: 102px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: radial-gradient(circle at center, rgba(255,255,255,0.06) 0%, transparent 72%);
        padding: 10px;
      }
      .m20-svg { width: 92px; height: 74px; display: block; }
      .m20-art-img { max-width: 100%; max-height: 100%; object-fit: contain; }
      .m20-st-tag {
        position: absolute;
        top: 6px;
        left: 6px;
        padding: 2px 5px;
        border-radius: 4px;
        background: rgba(249, 115, 22, 0.22);
        border: 1px solid #fb923c;
        color: #fdba74;
        font-size: 9px;
        font-weight: 900;
      }
      .m20-offers-tag {
        position: absolute;
        top: 6px;
        right: 6px;
        padding: 2px 6px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.88);
        border: 1px solid rgba(148, 163, 184, 0.26);
        color: #cbd5e1;
        font-size: 10px;
        font-weight: 700;
      }
      .m20-offers-tag.has-lots {
        border-color: rgba(74, 222, 128, 0.55);
        color: #4ade80;
      }
      .m20-tile-info {
        padding: 8px 10px 10px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        border-bottom: 3px solid var(--rc, #94a3b8);
      }
      .m20-tile-col {
        font-size: 10px;
        color: #94a3b8;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .m20-tile-name {
        font-size: 12px;
        font-weight: 800;
        color: #f8fafc;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .m20-tile-foot {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 6px;
        margin-top: 2px;
      }
      .m20-tile-price {
        font-size: 13px;
        font-weight: 900;
        color: #fbbf24;
        font-variant-numeric: tabular-nums;
      }
      .m20-tile-ref {
        font-size: 10px;
        color: #64748b;
        font-variant-numeric: tabular-nums;
      }
      .m20-more-wrap {
        display: flex;
        justify-content: center;
        margin-top: 16px;
      }

      .m20-table-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 14px;
        flex-wrap: wrap;
      }
      .m20-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .m20-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 14px;
        border-radius: 10px;
        background: #131c30;
        border: 1px solid rgba(148, 163, 184, 0.16);
        border-left: 4px solid var(--rc, #94a3b8);
        flex-wrap: wrap;
      }
      .m20-row-left {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 180px;
        flex: 1;
      }
      .m20-row-mini { width: 44px; height: 38px; flex-shrink: 0; }
      .m20-row-title { font-size: 13px; font-weight: 800; color: #f8fafc; }
      .m20-row-sub { font-size: 11px; color: #94a3b8; }
      .m20-row-right {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }

      .m20-btn-primary {
        padding: 8px 14px !important;
        border-radius: 8px !important;
        border: 1px solid rgba(251, 191, 36, 0.65) !important;
        background: linear-gradient(180deg, #f59e0b 0%, #b45309 100%) !important;
        color: #111827 !important;
        font-size: 13px !important;
        font-weight: 800 !important;
        cursor: pointer !important;
      }
      .m20-btn-buy {
        padding: 6px 12px !important;
        border-radius: 7px !important;
        border: 1px solid rgba(52, 211, 153, 0.6) !important;
        background: linear-gradient(180deg, #10b981 0%, #047857 100%) !important;
        color: #ecfdf5 !important;
        font-size: 12px !important;
        font-weight: 800 !important;
        cursor: pointer !important;
      }
      .m20-btn-order {
        padding: 8px 14px !important;
        border-radius: 8px !important;
        border: 1px solid rgba(96, 165, 250, 0.65) !important;
        background: linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%) !important;
        color: #eff6ff !important;
        font-size: 13px !important;
        font-weight: 800 !important;
        cursor: pointer !important;
      }
      .m20-btn-danger {
        padding: 6px 12px !important;
        border-radius: 7px !important;
        border: 1px solid rgba(248, 113, 113, 0.5) !important;
        background: linear-gradient(180deg, #b91c1c 0%, #7f1d1d 100%) !important;
        color: #fef2f2 !important;
        font-size: 12px !important;
        font-weight: 800 !important;
        cursor: pointer !important;
      }
      .m20-btn-buy:disabled, .m20-btn-order:disabled, .m20-btn-primary:disabled, .m20-btn-danger:disabled {
        opacity: 0.55 !important;
        cursor: not-allowed !important;
      }

      #${DIALOG_ID}, #${PICKER_ID} {
        display: none;
        position: fixed !important;
        inset: 0 !important;
        z-index: 9460 !important;
        background: rgba(4, 7, 14, 0.8) !important;
        align-items: center !important;
        justify-content: center !important;
        padding: 12px !important;
      }
      #${DIALOG_ID}.is-open, #${PICKER_ID}.is-open { display: flex !important; }
      .m20-sheet {
        width: 700px;
        max-width: 100%;
        max-height: 90vh;
        background: linear-gradient(180deg, #141e33 0%, #0d1424 100%);
        border: 1px solid rgba(251, 191, 36, 0.35);
        border-radius: 12px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        color: #f8fafc;
      }
      .m20-sheet-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 16px;
        background: #101829;
        border-bottom: 1px solid rgba(148, 163, 184, 0.16);
      }
      .m20-sheet-body {
        padding: 14px 16px 18px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .m20-book-hero {
        display: flex;
        gap: 14px;
        align-items: center;
        flex-wrap: wrap;
        padding: 12px;
        border-radius: 10px;
        background: #0c1220;
        border: 1px solid rgba(148, 163, 184, 0.15);
      }
      .m20-book-art {
        width: 108px;
        height: 84px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        background: radial-gradient(circle, rgba(255,255,255,0.08), transparent 72%);
        flex-shrink: 0;
      }
      .m20-book-stats {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        margin-top: 8px;
      }
      .m20-stat-box {
        padding: 6px 10px;
        border-radius: 7px;
        background: #131c30;
        border: 1px solid rgba(148, 163, 184, 0.18);
        font-size: 11px;
        color: #94a3b8;
      }
      .m20-stat-box b {
        display: block;
        font-size: 13px;
        margin-top: 2px;
        font-variant-numeric: tabular-nums;
      }
      .m20-actions-row {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        align-items: center;
      }
      .m20-form-box {
        padding: 12px;
        border-radius: 10px;
        background: #0b111e;
        border: 1px solid rgba(148, 163, 184, 0.24);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .m20-form-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .m20-fee-note {
        font-size: 13px;
        font-weight: 800;
        color: #4ade80;
        padding: 7px 10px;
        border-radius: 7px;
        background: rgba(34, 197, 94, 0.12);
        border: 1px solid rgba(74, 222, 128, 0.35);
      }
      .m20-book-cols {
        display: grid;
        grid-template-columns: 1.35fr 1fr;
        gap: 12px;
      }
      .m20-subhead {
        font-size: 12px;
        font-weight: 800;
        color: #cbd5e1;
        margin-bottom: 6px;
        display: flex;
        justify-content: space-between;
      }
      .m20-lot-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-height: 240px;
        overflow-y: auto;
      }
      .m20-lot-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 8px;
        background: #131c30;
        border: 1px solid rgba(148, 163, 184, 0.14);
        font-size: 12px;
      }
      .m20-empty {
        padding: 20px 12px;
        text-align: center;
        color: #64748b;
        font-size: 12px;
        border-radius: 8px;
        background: rgba(15, 23, 42, 0.55);
      }

      @media (max-width: 860px) {
        .m20-filter-toggle { display: inline-flex !important; align-items: center !important; gap: 5px !important; }
        .m20-workspace { flex-direction: column; }
        .m20-filters {
          display: none;
          width: 100%;
          max-height: 44vh;
          border-right: none;
          border-bottom: 1px solid rgba(148, 163, 184, 0.22);
        }
        .m20-filters.is-mobile-open { display: flex; }
        .m20-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        .m20-book-cols { grid-template-columns: 1fr; }
        .m20-form-row { grid-template-columns: 1fr; }
        .m20-topbar { padding: 10px 12px; }
        .m20-tabsbar { padding: 8px 12px; }
        .m20-main { padding: 10px 12px 24px; }
      }
    `;
    document.head.appendChild(style);
  }

  // --- Построение DOM и привязка событий ---
  function buildMarketDOM() {
    if (document.getElementById(OVERLAY_ID)) return;
    injectStyles();

    const overlay = document.createElement('div');
    overlay.id = OVERLAY_ID;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Глобальный рынок STANDOFF YOU');

    overlay.innerHTML = `
      <div class="m20-topbar">
        <div class="m20-brand">
          <span>📈 ТОРГОВАЯ ПЛОЩАДКА · SO2</span>
          <span id="sy-m20-live-badge" class="m20-live-pill">⏳ Подключение...</span>
        </div>
        <div class="m20-top-right">
          <div class="m20-bal-pill">💰 <span id="sy-m20-balance-val">0 G</span></div>
          <button type="button" id="sy-m20-refresh-btn" class="m20-refresh-btn" title="Обновить базу so2_market">↻</button>
          <button type="button" id="sy-m20-close-btn" class="m20-close-btn">✕ Закрыть</button>
        </div>
      </div>

      <div class="m20-tabsbar">
        <button type="button" class="m20-tab is-active" data-m20-tab="market">🛒 Рынок</button>
        <button type="button" class="m20-tab" data-m20-tab="orders">
          📥 Мои запросы <span id="sy-m20-cnt-orders" class="m20-tab-count">0</span>
        </button>
        <button type="button" class="m20-tab" data-m20-tab="sales">
          📤 Мои продажи <span id="sy-m20-cnt-sales" class="m20-tab-count">0</span>
        </button>
        <button type="button" id="sy-m20-filter-toggle" class="m20-filter-toggle">🎛 Фильтры</button>
      </div>

      <div class="m20-workspace">
        <aside id="sy-m20-filters" class="m20-filters">
          <div>
            <label class="m20-f-label" for="sy-m20-search">Поиск</label>
            <input id="sy-m20-search" class="m20-input" type="search" placeholder="Karambit, AKR, Blue..." autocomplete="off" />
          </div>
          <div>
            <div class="m20-f-label">Тип оружия</div>
            <div id="sy-m20-types" class="m20-type-list">
              ${TYPE_FILTERS.map((t) => `<button type="button" class="m20-chip${t.id === 'all' ? ' is-active' : ''}" data-m20-type="${t.id}">${t.label}</button>`).join('')}
            </div>
          </div>
          <div>
            <label class="m20-f-label" for="sy-m20-rarity">Редкость</label>
            <select id="sy-m20-rarity" class="m20-select">
              <option value="all">Все редкости</option>
              ${Object.entries(RARITY_META).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="m20-f-label" for="sy-m20-collection">Коллекция</label>
            <select id="sy-m20-collection" class="m20-select">
              <option value="all">Все коллекции</option>
            </select>
          </div>
          <div>
            <label class="m20-f-label" for="sy-m20-sort">Сортировка</label>
            <select id="sy-m20-sort" class="m20-select">
              <option value="popular">Сначала с лотами</option>
              <option value="price_asc">Сначала дешёвые</option>
              <option value="price_desc">Сначала дорогие</option>
              <option value="lots_desc">Больше предложений</option>
            </select>
          </div>
          <label class="m20-check-row">
            <input id="sy-m20-stattrack" type="checkbox" />
            <span>Только StatTrack™</span>
          </label>
          <button type="button" id="sy-m20-reset-filters" class="m20-reset-btn">Сбросить фильтры</button>
        </aside>

        <section id="sy-m20-main" class="m20-main"></section>
      </div>
    `;

    const dialog = document.createElement('div');
    dialog.id = DIALOG_ID;
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');

    const picker = document.createElement('div');
    picker.id = PICKER_ID;
    picker.setAttribute('role', 'dialog');
    picker.setAttribute('aria-modal', 'true');

    document.body.appendChild(overlay);
    document.body.appendChild(dialog);
    document.body.appendChild(picker);

    bindMarketEvents(overlay, dialog, picker);
  }

  function populateCollectionsSelect() {
    const sel = document.getElementById('sy-m20-collection');
    if (!sel) return;
    const cols = new Set();
    for (const s of state.catalog) {
      if (s.collection) cols.add(s.collection);
    }
    const sorted = Array.from(cols).sort((a, b) => a.localeCompare(b));
    sel.innerHTML =
      '<option value="all">Все коллекции</option>' +
      sorted.map((c) => `<option value="${esc(c)}"${c === state.collectionFilter ? ' selected' : ''}>${esc(c)}</option>`).join('');
  }

  function bindMarketEvents(overlay, dialog, picker) {
    overlay.querySelector('#sy-m20-close-btn').addEventListener('click', closeMarket);
    overlay.querySelector('#sy-m20-refresh-btn').addEventListener('click', () => {
      fetchAllMarketRows(false);
    });

    overlay.querySelector('#sy-m20-filter-toggle').addEventListener('click', () => {
      state.filtersOpenMobile = !state.filtersOpenMobile;
      overlay.querySelector('#sy-m20-filters').classList.toggle('is-mobile-open', state.filtersOpenMobile);
    });

    overlay.querySelectorAll('[data-m20-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.getAttribute('data-m20-tab') || 'market';
        overlay.querySelectorAll('[data-m20-tab]').forEach((b) => b.classList.toggle('is-active', b === btn));
        const fPanel = overlay.querySelector('#sy-m20-filters');
        if (fPanel) {
          fPanel.style.visibility = state.activeTab === 'market' ? 'visible' : 'hidden';
          if (window.innerWidth <= 860 && state.activeTab !== 'market') {
            state.filtersOpenMobile = false;
            fPanel.classList.remove('is-mobile-open');
          }
        }
        fetchAllMarketRows(true);
        refreshActiveViews();
      });
    });

    overlay.querySelector('#sy-m20-search').addEventListener('input', (e) => {
      const val = e.target.value;
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(() => {
        state.search = val.trim().toLowerCase();
        state.page = 1;
        renderMarketGrid();
      }, 120);
    });

    overlay.querySelector('#sy-m20-types').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-m20-type]');
      if (!chip) return;
      state.typeFilter = chip.getAttribute('data-m20-type') || 'all';
      state.page = 1;
      overlay.querySelectorAll('[data-m20-type]').forEach((c) => c.classList.toggle('is-active', c === chip));
      if (state.activeTab === 'market') renderMarketGrid();
    });

    overlay.querySelector('#sy-m20-rarity').addEventListener('change', (e) => {
      state.rarityFilter = e.target.value;
      state.page = 1;
      renderMarketGrid();
    });

    overlay.querySelector('#sy-m20-collection').addEventListener('change', (e) => {
      state.collectionFilter = e.target.value;
      state.page = 1;
      renderMarketGrid();
    });

    overlay.querySelector('#sy-m20-sort').addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      state.page = 1;
      renderMarketGrid();
    });

    overlay.querySelector('#sy-m20-stattrack').addEventListener('change', (e) => {
      state.stattrackOnly = Boolean(e.target.checked);
      state.page = 1;
      renderMarketGrid();
    });

    overlay.querySelector('#sy-m20-reset-filters').addEventListener('click', () => {
      state.search = '';
      state.typeFilter = 'all';
      state.rarityFilter = 'all';
      state.collectionFilter = 'all';
      state.stattrackOnly = false;
      state.sortBy = 'popular';
      state.page = 1;
      overlay.querySelector('#sy-m20-search').value = '';
      overlay.querySelector('#sy-m20-rarity').value = 'all';
      overlay.querySelector('#sy-m20-collection').value = 'all';
      overlay.querySelector('#sy-m20-sort').value = 'popular';
      overlay.querySelector('#sy-m20-stattrack').checked = false;
      overlay.querySelectorAll('[data-m20-type]').forEach((c) => {
        c.classList.toggle('is-active', c.getAttribute('data-m20-type') === 'all');
      });
      renderMarketGrid();
    });

    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) closeOrderBook();
    });
    picker.addEventListener('click', (e) => {
      if (e.target === picker) closeInventoryPicker();
    });
  }

  function updateStatusBadge() {
    const badge = document.getElementById('sy-m20-live-badge');
    if (!badge) return;
    if (state.dbStatus === 'error') {
      badge.textContent = '🔴 Ошибка БД';
      badge.style.color = '#f87171';
      badge.style.borderColor = 'rgba(248,113,113,0.45)';
    } else if (state.dbStatus === 'loading') {
      badge.textContent = '⏳ Синхронизация...';
      badge.style.color = '#fde047';
      badge.style.borderColor = 'rgba(253,224,71,0.4)';
    } else if (state.realtimeReady) {
      badge.textContent = '🟢 Supabase Live';
      badge.style.color = '#4ade80';
      badge.style.borderColor = 'rgba(74,222,128,0.45)';
    } else {
      badge.textContent = '🟡 БД подключена';
      badge.style.color = '#fbbf24';
      badge.style.borderColor = 'rgba(251,191,36,0.4)';
    }
  }

  function updateTabCounts() {
    const myEmail = state.email;
    const myOrders = myEmail ? state.orders.filter((o) => o.buyerEmail === myEmail).length : 0;
    const mySales = myEmail ? state.listings.filter((l) => l.sellerEmail === myEmail).length : 0;

    const eo = document.getElementById('sy-m20-cnt-orders');
    const es = document.getElementById('sy-m20-cnt-sales');
    if (eo) eo.textContent = String(myOrders);
    if (es) es.textContent = String(mySales);

    const balEl = document.getElementById('sy-m20-balance-val');
    if (balEl) balEl.textContent = `${fmtGold(getGold())} G`;
  }

  function renderErrorBannerHtml() {
    if (state.dbStatus !== 'error' || !state.dbError) return '';
    return `<div class="m20-err-banner"><b>⚠️ Не удалось подключиться к таблице public.${TABLE_MARKET}:</b> ${esc(state.dbError)}</div>`;
  }

  // --- Рендер вкладки «Рынок» ---
  function renderMarketGrid() {
    const main = document.getElementById('sy-m20-main');
    if (!main || state.activeTab !== 'market') return;

    const { mapById, mapByName } = getItemStatsMap();
    const getStat = (item) => mapById.get(item.id) || mapByName.get(norm(item.name)) || { minPrice: Infinity, count: 0 };

    const q = state.search;
    let filtered = state.catalog.filter((item) => {
      if (state.typeFilter !== 'all' && item.filterType !== state.typeFilter) return false;
      if (state.rarityFilter !== 'all' && item.rarity !== state.rarityFilter) return false;
      if (state.collectionFilter !== 'all' && item.collection !== state.collectionFilter) return false;
      if (state.stattrackOnly && !item.stattrackEligible) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.collection.toLowerCase().includes(q)) return false;
      return true;
    });

    filtered = filtered.slice();
    filtered.sort((a, b) => {
      const sa = getStat(a);
      const sb = getStat(b);
      if (state.sortBy === 'lots_desc') {
        return sb.count - sa.count || b.rarityOrder - a.rarityOrder || a.price - b.price;
      }
      if (state.sortBy === 'price_asc') {
        const pa = sa.count > 0 ? sa.minPrice : state.stattrackOnly ? a.stattrackPrice : a.price;
        const pb = sb.count > 0 ? sb.minPrice : state.stattrackOnly ? b.stattrackPrice : b.price;
        return pa - pb;
      }
      if (state.sortBy === 'price_desc') {
        const pa = sa.count > 0 ? sa.minPrice : state.stattrackOnly ? a.stattrackPrice : a.price;
        const pb = sb.count > 0 ? sb.minPrice : state.stattrackOnly ? b.stattrackPrice : b.price;
        return pb - pa;
      }
      if ((sa.count > 0) !== (sb.count > 0)) return sb.count - sa.count;
      return b.rarityOrder - a.rarityOrder || b.price - a.price;
    });

    const visibleCount = Math.min(filtered.length, state.page * PAGE_SIZE);
    const slice = filtered.slice(0, visibleCount);

    let html = renderErrorBannerHtml();
    html += `
      <div class="m20-grid-meta">
        <span>Предметов: <b style="color:#f8fafc">${filtered.length}</b> · Живых лотов в БД: <b style="color:#4ade80">${state.listings.length}</b> · Запросов: <b style="color:#60a5fa">${state.orders.length}</b></span>
        <span>Комиссия рынка: <b style="color:#fbbf24">20%</b></span>
      </div>
    `;

    if (!slice.length) {
      html += '<div class="m20-empty">По выбранным фильтрам скины не найдены.</div>';
      main.innerHTML = html;
      return;
    }

    html += '<div class="m20-grid">';
    for (const item of slice) {
      const st = getStat(item);
      const count = st.count;
      const refPrice = state.stattrackOnly ? item.stattrackPrice : item.price;
      const minText = count > 0 ? `от ${fmtGold(st.minPrice)} G` : 'Нет лотов';

      html += `
        <div class="m20-tile" data-m20-open-item="${esc(item.id)}" style="--rc:${esc(item.color)}">
          <div class="m20-art-wrap">
            ${state.stattrackOnly ? '<span class="m20-st-tag">ST™</span>' : ''}
            <span class="m20-offers-tag${count > 0 ? ' has-lots' : ''}">${count} лот.</span>
            ${renderItemArt(item)}
          </div>
          <div class="m20-tile-info">
            <div class="m20-tile-col">${esc(item.collection)} · ${esc(RARITY_META[item.rarity].label)}</div>
            <div class="m20-tile-name" title="${esc(item.name)}">${esc(item.name)}</div>
            <div class="m20-tile-foot">
              <span class="m20-tile-price" style="${count > 0 ? '' : 'color:#94a3b8;font-size:11px'}">${minText}</span>
              <span class="m20-tile-ref">~${fmtGold(refPrice)} G</span>
            </div>
          </div>
        </div>
      `;
    }
    html += '</div>';

    if (visibleCount < filtered.length) {
      html += `
        <div class="m20-more-wrap">
          <button type="button" id="sy-m20-load-more" class="m20-tab">Показать ещё (${filtered.length - visibleCount})</button>
        </div>
      `;
    }

    main.innerHTML = html;

    main.querySelectorAll('[data-m20-open-item]').forEach((tile) => {
      tile.addEventListener('click', () => {
        const id = tile.getAttribute('data-m20-open-item');
        const item = state.catalogById.get(id);
        if (item) openOrderBook(item.id, Boolean(state.stattrackOnly && item.stattrackEligible));
      });
    });

    const moreBtn = main.querySelector('#sy-m20-load-more');
    if (moreBtn) {
      moreBtn.addEventListener('click', () => {
        state.page += 1;
        renderMarketGrid();
      });
    }
  }

  // --- Рендер вкладки «Мои запросы» ---
  function renderMyOrders() {
    const main = document.getElementById('sy-m20-main');
    if (!main || state.activeTab !== 'orders') return;

    const myOrders = state.email ? state.orders.filter((o) => o.buyerEmail === state.email) : [];
    const frozenSum = myOrders.reduce((acc, o) => acc + o.price * o.qty, 0);

    let html = renderErrorBannerHtml();
    html += `
      <div class="m20-table-head">
        <div>
          <div style="font-size:15px;font-weight:900">📥 Мои запросы на покупку (so2_market)</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:2px">Заморожено: <b style="color:#fbbf24">${fmtGold(frozenSum)} G</b></div>
        </div>
      </div>
    `;

    if (!state.email) {
      html += '<div class="m20-empty">Войдите в аккаунт (email), чтобы видеть свои запросы на глобальном рынке.</div>';
      main.innerHTML = html;
      return;
    }

    if (!myOrders.length) {
      html += '<div class="m20-empty">У вас нет активных запросов на покупку в базе so2_market.</div>';
      main.innerHTML = html;
      return;
    }

    html += '<div class="m20-list">';
    for (const o of myOrders) {
      const cat = state.catalogById.get(o.itemId);
      const color = (cat && cat.color) || RARITY_META[o.rarity].color;
      const busy = state.busyKeys.has(`cancel_buy_${o.idKey}`);
      html += `
        <div class="m20-row" style="--rc:${esc(color)}">
          <div class="m20-row-left">
            <div class="m20-row-mini">${buildWeaponSvg(o.filterType, color)}</div>
            <div>
              <div class="m20-row-title">${o.stattrack ? '<span style="color:#fb923c">ST™ </span>' : ''}${esc(o.name)}</div>
              <div class="m20-row-sub">${esc(o.collection)} · Кол-во: ${o.qty} шт. · Заморожено: ${fmtGold(o.price * o.qty)} G</div>
            </div>
          </div>
          <div class="m20-row-right">
            <span style="font-weight:900;color:#60a5fa;font-variant-numeric:tabular-nums">${fmtGold(o.price)} G / шт.</span>
            <button type="button" class="m20-btn-danger" data-m20-cancel-order="${esc(o.idKey)}"${busy ? ' disabled' : ''}>${busy ? '...' : 'Отменить запрос'}</button>
          </div>
        </div>
      `;
    }
    html += '</div>';
    main.innerHTML = html;

    main.querySelectorAll('[data-m20-cancel-order]').forEach((btn) => {
      btn.addEventListener('click', () => executeCancelOrder(btn.getAttribute('data-m20-cancel-order')));
    });
  }

  // --- Рендер вкладки «Мои продажи» ---
  function renderMySales() {
    const main = document.getElementById('sy-m20-main');
    if (!main || state.activeTab !== 'sales') return;

    const mySales = state.email ? state.listings.filter((l) => l.sellerEmail === state.email) : [];
    const expectedNet = mySales.reduce((acc, l) => acc + calcSellerNet(l.price), 0);

    let html = renderErrorBannerHtml();
    html += `
      <div class="m20-table-head">
        <div>
          <div style="font-size:15px;font-weight:900">📤 Мои продажи (so2_market)</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:2px">Ожидаемая выручка (-20%): <b style="color:#4ade80">${fmtGold(expectedNet)} G</b></div>
        </div>
        <button type="button" id="sy-m20-new-sale-btn" class="m20-btn-primary">+ Выставить скин со склада</button>
      </div>
    `;

    if (!state.email) {
      html += '<div class="m20-empty">Войдите в аккаунт (email), чтобы управлять своими лотами на глобальном рынке.</div>';
      main.innerHTML = html;
      return;
    }

    if (!mySales.length) {
      html += '<div class="m20-empty">Активных лотов на продажу нет. Нажмите «+ Выставить скин со склада».</div>';
    } else {
      html += '<div class="m20-list">';
      for (const l of mySales) {
        const cat = state.catalogById.get(l.itemId);
        const color = (cat && cat.color) || RARITY_META[l.rarity].color;
        const busy = state.busyKeys.has(`cancel_sell_${l.idKey}`);
        html += `
          <div class="m20-row" style="--rc:${esc(color)}">
            <div class="m20-row-left">
              <div class="m20-row-mini">${buildWeaponSvg(l.filterType, color)}</div>
              <div>
                <div class="m20-row-title">${l.stattrack ? '<span style="color:#fb923c">ST™ </span>' : ''}${esc(l.name)}</div>
                <div class="m20-row-sub">${esc(l.collection)} · Паттерн #${l.pattern} · Вы получите: <b style="color:#4ade80">${fmtGold(calcSellerNet(l.price))} G</b></div>
              </div>
            </div>
            <div class="m20-row-right">
              <span style="font-weight:900;color:#fbbf24;font-variant-numeric:tabular-nums">${fmtGold(l.price)} G</span>
              <button type="button" class="m20-btn-danger" data-m20-cancel-sale="${esc(l.idKey)}"${busy ? ' disabled' : ''}>${busy ? '...' : 'Снять с продажи'}</button>
            </div>
          </div>
        `;
      }
      html += '</div>';
    }

    main.innerHTML = html;

    const addBtn = main.querySelector('#sy-m20-new-sale-btn');
    if (addBtn) addBtn.addEventListener('click', openInventoryPicker);

    main.querySelectorAll('[data-m20-cancel-sale]').forEach((btn) => {
      btn.addEventListener('click', () => executeCancelListing(btn.getAttribute('data-m20-cancel-sale')));
    });
  }

  // --- Окно стакана заявок (Order Book) ---
  function openOrderBook(itemId, isST) {
    state.activeBookItemId = itemId;
    state.activeBookStatTrack = Boolean(isST);
    state.activeBookAction = 'none';
    state.selectedSellUid = '';
    renderOrderBook();
    const dlg = document.getElementById(DIALOG_ID);
    if (dlg) dlg.classList.add('is-open');
    fetchAllMarketRows(true);
  }

  function closeOrderBook() {
    state.activeBookItemId = null;
    state.activeBookAction = 'none';
    const dlg = document.getElementById(DIALOG_ID);
    if (dlg) dlg.classList.remove('is-open');
  }

  function buildOrderBookListsHtml(item, isST) {
    const listings = getActiveListingsFor(item.id, item.name, isST);
    const orders = getActiveOrdersFor(item.id, item.name, isST);

    const levels = new Map();
    for (const o of orders) {
      const k = o.price.toFixed(2);
      const prev = levels.get(k) || { price: o.price, qty: 0 };
      prev.qty += o.qty;
      levels.set(k, prev);
    }
    const levelList = Array.from(levels.values()).sort((a, b) => b.price - a.price).slice(0, 12);

    const lotsHtml =
      listings.length === 0
        ? '<div class="m20-empty">Активных лотов от игроков пока нет.</div>'
        : listings
            .map((l) => {
              const isMine = Boolean(state.email && l.sellerEmail === state.email);
              const busy = state.busyKeys.has(isMine ? `cancel_sell_${l.idKey}` : `buy_${l.idKey}`);
              return `
                <div class="m20-lot-row">
                  <div>
                    <div style="font-weight:800;color:#f8fafc">${esc(l.sellerNick)} <span style="color:#64748b;font-weight:600">· #${l.pattern}</span></div>
                    <div style="font-size:10px;color:#94a3b8">${esc(l.patternName)}${l.stattrack ? ' · <span style="color:#fb923c">ST™</span>' : ''}</div>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px">
                    <span style="font-weight:900;color:#fbbf24;font-variant-numeric:tabular-nums">${fmtGold(l.price)} G</span>
                    ${isMine
                      ? `<button type="button" class="m20-btn-danger" data-m20-book-cancel="${esc(l.idKey)}"${busy ? ' disabled' : ''}>${busy ? '...' : 'Снять'}</button>`
                      : `<button type="button" class="m20-btn-buy" data-m20-book-buy="${esc(l.idKey)}"${busy ? ' disabled' : ''}>${busy ? '...' : 'Купить'}</button>`}
                  </div>
                </div>
              `;
            })
            .join('');

    const ordersHtml =
      levelList.length === 0
        ? '<div class="m20-empty">Запросов на покупку пока нет.</div>'
        : levelList
            .map(
              (lv) => `
                <div class="m20-lot-row">
                  <span style="font-weight:900;color:#60a5fa;font-variant-numeric:tabular-nums">${fmtGold(lv.price)} G</span>
                  <span style="color:#cbd5e1;font-weight:700">${lv.qty} шт.</span>
                </div>
              `
            )
            .join('');

    return {
      listings,
      orders,
      lotsCount: listings.length,
      ordersQty: orders.reduce((a, o) => a + o.qty, 0),
      minListing: listings.length ? listings[0].price : null,
      maxOrder: orders.length ? orders[0].price : null,
      lotsHtml,
      ordersHtml
    };
  }

  function bindOrderBookListButtons(container) {
    container.querySelectorAll('[data-m20-book-buy]').forEach((b) => {
      b.addEventListener('click', () => executeBuyListing(b.getAttribute('data-m20-book-buy')));
    });
    container.querySelectorAll('[data-m20-book-cancel]').forEach((b) => {
      b.addEventListener('click', () => executeCancelListing(b.getAttribute('data-m20-book-cancel')));
    });
  }

  function refreshOrderBookListsOnly() {
    const dlg = document.getElementById(DIALOG_ID);
    if (!dlg || !dlg.classList.contains('is-open') || !state.activeBookItemId) return;
    const item = state.catalogById.get(state.activeBookItemId);
    if (!item) return;

    const isST = item.stattrackEligible ? state.activeBookStatTrack : false;
    const book = buildOrderBookListsHtml(item, isST);

    const minEl = dlg.querySelector('#sy-m20-book-min');
    const maxEl = dlg.querySelector('#sy-m20-book-max');
    const lotsCntEl = dlg.querySelector('#sy-m20-book-lots-cnt');
    const ordsCntEl = dlg.querySelector('#sy-m20-book-ords-cnt');
    const lotsListEl = dlg.querySelector('#sy-m20-book-lots-list');
    const ordsListEl = dlg.querySelector('#sy-m20-book-ords-list');

    if (minEl) minEl.textContent = book.minListing !== null ? `${fmtGold(book.minListing)} G` : '—';
    if (maxEl) maxEl.textContent = book.maxOrder !== null ? `${fmtGold(book.maxOrder)} G` : '—';
    if (lotsCntEl) lotsCntEl.textContent = `${book.lotsCount} шт.`;
    if (ordsCntEl) ordsCntEl.textContent = `${book.ordersQty} шт.`;
    if (lotsListEl) {
      lotsListEl.innerHTML = book.lotsHtml;
      bindOrderBookListButtons(lotsListEl);
    }
    if (ordsListEl) ordsListEl.innerHTML = book.ordersHtml;
  }

  function renderOrderBook() {
    const dlg = document.getElementById(DIALOG_ID);
    if (!dlg || !state.activeBookItemId) return;
    const item = state.catalogById.get(state.activeBookItemId);
    if (!item) return;

    resolveIdentitySync();
    const isST = item.stattrackEligible ? state.activeBookStatTrack : false;
    const book = buildOrderBookListsHtml(item, isST);
    const lastSold = state.lastPrices[`${item.id}|${isST ? 1 : 0}`] || null;
    const refPrice = isST ? item.stattrackPrice : item.price;

    const matchingInv = readInventoryEntries().filter(
      (e) => (e.itemId === item.id || norm(e.name) === norm(item.name)) && e.stattrack === isST
    );

    let actionHtml = '';
    if (state.activeBookAction === 'order') {
      const defPrice = book.maxOrder
        ? roundGold(book.maxOrder + 0.01)
        : book.minListing
          ? Math.max(1, roundGold(book.minListing * 0.9))
          : Math.max(1, roundGold(refPrice * 0.85));
      const busy = state.busyKeys.has(`order_${item.id}`);
      actionHtml = `
        <div class="m20-form-box">
          <div style="font-size:13px;font-weight:900;color:#60a5fa">📥 Новый запрос на покупку (type: 'buy')</div>
          <div class="m20-form-row">
            <div>
              <label class="m20-f-label" for="sy-m20-ord-price">Цена за 1 шт. (G)</label>
              <input id="sy-m20-ord-price" class="m20-input" type="number" step="0.01" min="0.01" value="${defPrice}" />
            </div>
            <div>
              <label class="m20-f-label" for="sy-m20-ord-qty">Количество (1–${MAX_ORDER_QTY})</label>
              <input id="sy-m20-ord-qty" class="m20-input" type="number" step="1" min="1" max="${MAX_ORDER_QTY}" value="1" />
            </div>
          </div>
          <div id="sy-m20-ord-hint" style="font-size:12px;color:#cbd5e1"></div>
          <div class="m20-actions-row">
            <button type="button" id="sy-m20-ord-submit" class="m20-btn-order"${busy ? ' disabled' : ''}>${busy ? 'Отправка...' : 'Подтвердить запрос'}</button>
            <button type="button" id="sy-m20-act-cancel" class="m20-reset-btn">Отмена</button>
          </div>
        </div>
      `;
    } else if (state.activeBookAction === 'sell') {
      const defSell = book.minListing ? Math.max(1, roundGold(book.minListing - 0.01)) : roundGold(refPrice);
      if (!state.selectedSellUid && matchingInv.length > 0) {
        state.selectedSellUid = matchingInv[0].uid;
      }
      actionHtml = `
        <div class="m20-form-box">
          <div style="font-size:13px;font-weight:900;color:#4ade80">📤 Продать скин со склада (type: 'sell')</div>
          ${matchingInv.length === 0
            ? '<div class="m20-empty">На вашем складе нет подходящей версии этого скина.</div>'
            : `
              <div>
                <label class="m20-f-label" for="sy-m20-sell-skin">Выберите экземпляр со склада</label>
                <select id="sy-m20-sell-skin" class="m20-select">
                  ${matchingInv.map((e) => `<option value="${esc(e.uid)}"${e.uid === state.selectedSellUid ? ' selected' : ''}>${e.stattrack ? 'ST™ ' : ''}${esc(e.name)} · Паттерн #${e.pattern} (${esc(e.patternName)})</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="m20-f-label" for="sy-m20-sell-price">Цена продажи (G)</label>
                <input id="sy-m20-sell-price" class="m20-input" type="number" step="0.01" min="0.01" value="${defSell}" />
              </div>
              <div id="sy-m20-sell-fee" class="m20-fee-note">Вы получите: ${fmtGold(calcSellerNet(defSell))} G (комиссия рынка 20%)</div>
              <div id="sy-m20-sell-match-hint" style="font-size:11px;color:#94a3b8"></div>
              <div class="m20-actions-row">
                <button type="button" id="sy-m20-sell-submit" class="m20-btn-buy">Выставить / Продать</button>
                <button type="button" id="sy-m20-act-cancel" class="m20-reset-btn">Отмена</button>
              </div>
            `}
        </div>
      `;
    }

    dlg.innerHTML = `
      <div class="m20-sheet">
        <div class="m20-sheet-head">
          <div style="font-size:15px;font-weight:900">${isST ? '<span style="color:#fb923c">StatTrack™ </span>' : ''}${esc(item.name)}</div>
          <button type="button" id="sy-m20-dlg-close" class="m20-close-btn">✕</button>
        </div>
        <div class="m20-sheet-body">
          <div class="m20-book-hero" style="border-left:4px solid ${esc(item.color)}">
            <div class="m20-book-art">${renderItemArt(item)}</div>
            <div style="flex:1;min-width:200px">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <span style="padding:2px 8px;border-radius:5px;background:${esc(item.color)}22;border:1px solid ${esc(item.color)};color:${esc(item.color)};font-size:11px;font-weight:800">${esc(RARITY_META[item.rarity].label)}</span>
                <span style="font-size:12px;color:#94a3b8">${esc(item.collection)}</span>
                ${item.stattrackEligible
                  ? `<button type="button" id="sy-m20-toggle-st" class="m20-chip${isST ? ' is-active' : ''}">${isST ? '★ StatTrack™ ВКЛ' : 'Обычный / ST™'}</button>`
                  : ''}
              </div>
              <div class="m20-book-stats">
                <div class="m20-stat-box">Мин. лот<b id="sy-m20-book-min" style="color:#fbbf24">${book.minListing !== null ? `${fmtGold(book.minListing)} G` : '—'}</b></div>
                <div class="m20-stat-box">Запрос<b id="sy-m20-book-max" style="color:#60a5fa">${book.maxOrder !== null ? `${fmtGold(book.maxOrder)} G` : '—'}</b></div>
                <div class="m20-stat-box">Оценка<b style="color:#4ade80">${lastSold !== null ? `${fmtGold(lastSold)} G` : `~${fmtGold(refPrice)} G`}</b></div>
              </div>
            </div>
          </div>

          <div class="m20-actions-row">
            <button type="button" id="sy-m20-btn-open-order" class="m20-btn-order">📥 Заказать</button>
            <button type="button" id="sy-m20-btn-open-sell" class="m20-btn-primary">📤 Продать (${matchingInv.length})</button>
            <div style="margin-left:auto;font-size:12px;color:#94a3b8">Баланс: <b style="color:#fbbf24">${fmtGold(getGold())} G</b></div>
          </div>

          ${actionHtml}

          <div class="m20-book-cols">
            <div>
              <div class="m20-subhead"><span>Лоты на продажу</span><span id="sy-m20-book-lots-cnt">${book.lotsCount} шт.</span></div>
              <div id="sy-m20-book-lots-list" class="m20-lot-list">${book.lotsHtml}</div>
            </div>
            <div>
              <div class="m20-subhead"><span>Стакан запросов</span><span id="sy-m20-book-ords-cnt">${book.ordersQty} шт.</span></div>
              <div id="sy-m20-book-ords-list" class="m20-lot-list">${book.ordersHtml}</div>
            </div>
          </div>
        </div>
      </div>
    `;

    dlg.querySelector('#sy-m20-dlg-close').addEventListener('click', closeOrderBook);

    const stToggle = dlg.querySelector('#sy-m20-toggle-st');
    if (stToggle) {
      stToggle.addEventListener('click', () => {
        state.activeBookStatTrack = !state.activeBookStatTrack;
        state.selectedSellUid = '';
        renderOrderBook();
      });
    }

    dlg.querySelector('#sy-m20-btn-open-order').addEventListener('click', () => {
      state.activeBookAction = state.activeBookAction === 'order' ? 'none' : 'order';
      renderOrderBook();
    });

    dlg.querySelector('#sy-m20-btn-open-sell').addEventListener('click', () => {
      state.activeBookAction = state.activeBookAction === 'sell' ? 'none' : 'sell';
      renderOrderBook();
    });

    const cancelAct = dlg.querySelector('#sy-m20-act-cancel');
    if (cancelAct) {
      cancelAct.addEventListener('click', () => {
        state.activeBookAction = 'none';
        renderOrderBook();
      });
    }

    // Форма «Заказать»
    const ordPriceEl = dlg.querySelector('#sy-m20-ord-price');
    const ordQtyEl = dlg.querySelector('#sy-m20-ord-qty');
    const ordHintEl = dlg.querySelector('#sy-m20-ord-hint');
    const updateOrdHint = () => {
      if (!ordPriceEl || !ordQtyEl || !ordHintEl) return;
      const p = roundGold(parsePrice(ordPriceEl.value));
      const q = Math.max(1, Math.min(MAX_ORDER_QTY, Math.floor(Number(ordQtyEl.value) || 1)));
      const tot = roundGold(p * q);
      const otherMin = book.listings.find((l) => l.sellerEmail !== state.email);
      const instantNote =
        otherMin && p >= otherMin.price
          ? `<div style="color:#4ade80;margin-top:4px;font-weight:700">⚡ Есть лот по ${fmtGold(otherMin.price)} G — выкуп сработает мгновенно!</div>`
          : '';
      ordHintEl.innerHTML = `Будет заморожено: <b style="color:#fbbf24">${fmtGold(tot)} G</b>${instantNote}`;
    };
    if (ordPriceEl && ordQtyEl) {
      ordPriceEl.addEventListener('input', updateOrdHint);
      ordQtyEl.addEventListener('input', updateOrdHint);
      updateOrdHint();
    }
    const ordSubmit = dlg.querySelector('#sy-m20-ord-submit');
    if (ordSubmit) {
      ordSubmit.addEventListener('click', async () => {
        ordSubmit.disabled = true;
        const ok = await executePlaceBuyOrder(item, isST, ordPriceEl.value, ordQtyEl.value);
        if (ok) {
          state.activeBookAction = 'none';
          renderOrderBook();
        } else {
          ordSubmit.disabled = false;
        }
      });
    }

    // Форма «Продать»
    const sellSkinEl = dlg.querySelector('#sy-m20-sell-skin');
    const sellPriceEl = dlg.querySelector('#sy-m20-sell-price');
    const sellFeeEl = dlg.querySelector('#sy-m20-sell-fee');
    const sellMatchEl = dlg.querySelector('#sy-m20-sell-match-hint');
    const updateSellFee = () => {
      if (!sellPriceEl || !sellFeeEl) return;
      const p = roundGold(parsePrice(sellPriceEl.value));
      sellFeeEl.textContent = `Вы получите: ${fmtGold(calcSellerNet(p))} G (комиссия рынка 20%)`;
      if (sellMatchEl) {
        const otherOrder = book.orders.find((o) => o.buyerEmail !== state.email && o.price >= p);
        sellMatchEl.innerHTML = otherOrder
          ? `<span style="color:#4ade80;font-weight:700">⚡ В базе есть запрос по ${fmtGold(otherOrder.price)} G — сделка исполнится мгновенно (+${fmtGold(calcSellerNet(otherOrder.price))} G)!</span>`
          : 'Если встречного запроса нет, лот появится в таблице so2_market для всех игроков.';
      }
    };
    if (sellSkinEl) {
      sellSkinEl.addEventListener('change', (e) => {
        state.selectedSellUid = e.target.value;
      });
    }
    if (sellPriceEl) {
      sellPriceEl.addEventListener('input', updateSellFee);
      updateSellFee();
    }
    const sellSubmit = dlg.querySelector('#sy-m20-sell-submit');
    if (sellSubmit && sellSkinEl) {
      sellSubmit.addEventListener('click', async () => {
        const chosen = matchingInv.find((x) => x.uid === sellSkinEl.value) || matchingInv[0];
        sellSubmit.disabled = true;
        const ok = await executeListOrSellSkin(chosen, sellPriceEl.value);
        if (ok) {
          state.activeBookAction = 'none';
          state.selectedSellUid = '';
          renderOrderBook();
        } else {
          sellSubmit.disabled = false;
        }
      });
    }

    bindOrderBookListButtons(dlg);
  }

  // --- Окно выбора скина со склада («+ Выставить скин со склада») ---
  function openInventoryPicker() {
    if (!ensureTradingEmail()) return;
    const picker = document.getElementById(PICKER_ID);
    if (!picker) return;
    renderInventoryPicker();
    picker.classList.add('is-open');
  }

  function closeInventoryPicker() {
    const picker = document.getElementById(PICKER_ID);
    if (picker) picker.classList.remove('is-open');
  }

  function renderInventoryPicker() {
    const picker = document.getElementById(PICKER_ID);
    if (!picker) return;
    const invEntries = readInventoryEntries();

    picker.innerHTML = `
      <div class="m20-sheet">
        <div class="m20-sheet-head">
          <div style="font-size:15px;font-weight:900">+ Выставить скин со склада</div>
          <button type="button" id="sy-m20-pick-close" class="m20-close-btn">✕</button>
        </div>
        <div class="m20-sheet-body">
          ${invEntries.length === 0
            ? '<div class="m20-empty">Ваш склад пуст. Откройте кейсы или купите скин на рынке!</div>'
            : `
              <div>
                <label class="m20-f-label" for="sy-m20-pick-item">Скин со склада</label>
                <select id="sy-m20-pick-item" class="m20-select">
                  ${invEntries.map((e, i) => `<option value="${i}">${e.stattrack ? 'ST™ ' : ''}${esc(e.name)} · #${e.pattern} (оценка ~${fmtGold(e.refPrice)} G)</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="m20-f-label" for="sy-m20-pick-price">Цена продажи (G)</label>
                <input id="sy-m20-pick-price" class="m20-input" type="number" step="0.01" min="0.01" value="${invEntries[0].refPrice}" />
              </div>
              <div id="sy-m20-pick-fee" class="m20-fee-note">Вы получите: ${fmtGold(calcSellerNet(invEntries[0].refPrice))} G (комиссия рынка 20%)</div>
              <div id="sy-m20-pick-match" style="font-size:11px;color:#94a3b8"></div>
              <div class="m20-actions-row">
                <button type="button" id="sy-m20-pick-submit" class="m20-btn-primary">Выставить на рынок</button>
                <button type="button" id="sy-m20-pick-cancel" class="m20-reset-btn">Отмена</button>
              </div>
            `}
        </div>
      </div>
    `;

    picker.querySelector('#sy-m20-pick-close').addEventListener('click', closeInventoryPicker);
    const cancelBtn = picker.querySelector('#sy-m20-pick-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', closeInventoryPicker);

    const itemSel = picker.querySelector('#sy-m20-pick-item');
    const priceInput = picker.querySelector('#sy-m20-pick-price');
    const feeBox = picker.querySelector('#sy-m20-pick-fee');
    const matchBox = picker.querySelector('#sy-m20-pick-match');
    const submitBtn = picker.querySelector('#sy-m20-pick-submit');

    const updateFee = () => {
      if (!priceInput || !feeBox) return;
      const p = roundGold(parsePrice(priceInput.value));
      feeBox.textContent = `Вы получите: ${fmtGold(calcSellerNet(p))} G (комиссия рынка 20%)`;
      if (matchBox && itemSel) {
        const chosen = invEntries[Number(itemSel.value)];
        const ord = chosen
          ? getActiveOrdersFor(chosen.itemId, chosen.name, chosen.stattrack).find(
              (o) => o.buyerEmail !== state.email && o.price >= p
            )
          : null;
        matchBox.innerHTML = ord
          ? `<span style="color:#4ade80;font-weight:700">⚡ Есть встречный запрос по ${fmtGold(ord.price)} G — скин продастся сразу!</span>`
          : 'Лот будет опубликован в таблице public.so2_market.';
      }
    };

    if (itemSel && priceInput) {
      itemSel.addEventListener('change', () => {
        const chosen = invEntries[Number(itemSel.value)];
        if (chosen) priceInput.value = String(chosen.refPrice);
        updateFee();
      });
      priceInput.addEventListener('input', updateFee);
      updateFee();
    }

    if (submitBtn && itemSel && priceInput) {
      submitBtn.addEventListener('click', async () => {
        const chosen = invEntries[Number(itemSel.value)];
        submitBtn.disabled = true;
        const ok = await executeListOrSellSkin(chosen, priceInput.value);
        if (ok) {
          closeInventoryPicker();
        } else {
          submitBtn.disabled = false;
        }
      });
    }
  }

  function refreshActiveViews() {
    updateTabCounts();
    updateStatusBadge();
    if (!state.isOpen) return;
    if (state.activeTab === 'market') renderMarketGrid();
    else if (state.activeTab === 'orders') renderMyOrders();
    else if (state.activeTab === 'sales') renderMySales();

    const dlg = document.getElementById(DIALOG_ID);
    if (dlg && dlg.classList.contains('is-open') && state.activeBookItemId) {
      if (state.activeBookAction === 'none') renderOrderBook();
      else refreshOrderBookListsOnly();
    }
  }

  async function openMarket(initialTab) {
    loadCatalog();
    buildMarketDOM();
    populateCollectionsSelect();
    connectRealtime();

    if (initialTab && ['market', 'orders', 'sales'].includes(initialTab)) {
      state.activeTab = initialTab;
    }

    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) return;

    overlay.querySelectorAll('[data-m20-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-m20-tab') === state.activeTab);
    });
    const fPanel = overlay.querySelector('#sy-m20-filters');
    if (fPanel) fPanel.style.visibility = state.activeTab === 'market' ? 'visible' : 'hidden';

    state.isOpen = true;
    overlay.classList.add('is-open');
    document.body.style.overflow = 'hidden';

    await resolveIdentityAsync();
    refreshActiveViews();
    await fetchAllMarketRows(false);
  }

  function closeMarket() {
    closeOrderBook();
    closeInventoryPicker();
    state.isOpen = false;
    const overlay = document.getElementById(OVERLAY_ID);
    if (overlay) overlay.classList.remove('is-open');
    document.body.style.overflow = '';
  }

  // --- Интеграция в шапку сайта (исключая модальные окна) ---
  function mountHeaderTrigger() {
    if (document.getElementById(OPEN_BTN_ID)) return;
    const header = document.querySelector('body > header') ||
      Array.from(document.querySelectorAll('header, nav, .topbar, .navbar')).find(
        (el) => !el.closest('.modal, [role="dialog"], [class*="modal"]')
      );
    if (!header) return;

    const btn = document.createElement('button');
    btn.id = OPEN_BTN_ID;
    btn.type = 'button';
    btn.textContent = '📈 Рынок (SO2)';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMarket('market');
    });
    header.appendChild(btn);
  }

  function bindGlobalTriggers() {
    document.addEventListener('click', (e) => {
      const target = e.target && e.target.closest ? e.target.closest('button, a, [role="tab"], [role="menuitem"]') : null;
      if (!target) return;
      if (target.id === OPEN_BTN_ID) return;
      if (target.closest(`#${OVERLAY_ID}, #${DIALOG_ID}, #${PICKER_ID}`)) return;

      const txt = (target.textContent || '').replace(/[📈🛒🏬💼⚡️]/g, '').trim().toLowerCase();
      if (txt === 'рынок' || txt === 'рынок (so2)' || txt === 'торговая площадка') {
        e.preventDefault();
        openMarket('market');
      }
    }, false);

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !state.isOpen) return;
      const picker = document.getElementById(PICKER_ID);
      const dlg = document.getElementById(DIALOG_ID);
      if (picker && picker.classList.contains('is-open')) closeInventoryPicker();
      else if (dlg && dlg.classList.contains('is-open')) closeOrderBook();
      else closeMarket();
    });

    document.addEventListener('so2:db-updated', () => {
      loadCatalog();
      if (state.isOpen) {
        populateCollectionsSelect();
        refreshActiveViews();
      }
    });
  }

  async function boot() {
    if (state.booted) return;
    state.booted = true;
    loadCaches();
    loadCatalog();
    injectStyles();
    mountHeaderTrigger();
    bindGlobalTriggers();
    await resolveIdentityAsync();
    connectRealtime();
  }

  window.SO2Market = {
    open: openMarket,
    close: closeMarket,
    reloadDB: () => fetchAllMarketRows(false),
    refresh: () => {
      loadCatalog();
      if (state.isOpen) {
        populateCollectionsSelect();
        refreshActiveViews();
      }
    },
    getStats: () => ({
      catalogCount: state.catalog.length,
      listingsCount: state.listings.length,
      ordersCount: state.orders.length,
      realtimeReady: state.realtimeReady,
      dbStatus: state.dbStatus,
      feePercent: Math.round(MARKET_FEE * 100)
    })
  };
  window.Module20 = window.SO2Market;

  if (document.readyState === 'complete') {
    setTimeout(boot, 250);
  } else {
    window.addEventListener('load', () => setTimeout(boot, 250), { once: true });
  }
})();
