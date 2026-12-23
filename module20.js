(() => {
  'use strict';

  const CHANNEL_NAME = 'standoff_you_so2_market_v20';
  const OPEN_BTN_ID = 'sy-m20-open-btn';
  const OVERLAY_ID = 'sy-m20-overlay';
  const DIALOG_ID = 'sy-m20-dialog';
  const PICKER_ID = 'sy-m20-picker';
  const STYLE_ID = 'sy-m20-style';

  const LS_LISTINGS = 'sy_m20_listings_v1';
  const LS_ORDERS = 'sy_m20_orders_v1';
  const LS_TOMBSTONES = 'sy_m20_tombstones_v1';
  const LS_PROCESSED = 'sy_m20_processed_trades_v1';
  const LS_LAST_PRICES = 'sy_m20_last_prices_v1';

  const MARKET_FEE = 0.2;
  const PAGE_SIZE = 48;
  const MAX_TOMBSTONES = 300;
  const MAX_PROCESSED = 300;
  const MAX_PRICE = 100000000;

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

  const tabInstanceId = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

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

    catalog: [],
    catalogById: new Map(),
    catalogByName: new Map(),

    listings: [],
    orders: [],
    tombstones: new Set(),
    processedTrades: new Set(),
    lastPrices: {},

    userId: '',
    nick: 'STANDOFFYOU',
    email: '',

    supabase: null,
    channel: null,
    realtimeReady: false,

    activeBookKey: null,
    activeBookStatTrack: false,
    activeBookAction: 'none', // 'none' | 'order' | 'sell'
    selectedSellIdx: -1,

    searchTimer: null,
    booted: false
  };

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

  function roundGold(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(n * 100) / 100;
  }

  function calcSellerNet(price) {
    const p = roundGold(price);
    if (p <= 0) return 0;
    return roundGold(p * (1 - MARKET_FEE));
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

  function safeToast(msg, type = 'info') {
    if (type === 'win') type = 'info';
    if (typeof window.showToast === 'function') {
      try { window.showToast(msg, type); } catch (_) {}
    }
  }

  function genId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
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

  function loadMarketStorage() {
    const listings = loadJson(LS_LISTINGS, []);
    const orders = loadJson(LS_ORDERS, []);
    const tombstones = loadJson(LS_TOMBSTONES, []);
    const processed = loadJson(LS_PROCESSED, []);
    const lastPrices = loadJson(LS_LAST_PRICES, {});

    state.tombstones = new Set(Array.isArray(tombstones) ? tombstones.slice(-MAX_TOMBSTONES) : []);
    state.processedTrades = new Set(Array.isArray(processed) ? processed.slice(-MAX_PROCESSED) : []);
    state.lastPrices = lastPrices && typeof lastPrices === 'object' ? lastPrices : {};

    state.listings = Array.isArray(listings)
      ? listings.filter((l) => l && l.id && !state.tombstones.has(l.id) && Number(l.price) > 0)
      : [];
    state.orders = Array.isArray(orders)
      ? orders.filter((o) => o && o.id && !state.tombstones.has(o.id) && Number(o.price) > 0 && Number(o.qty) > 0)
      : [];
  }

  function persistListings() {
    saveJson(LS_LISTINGS, state.listings);
  }

  function persistOrders() {
    saveJson(LS_ORDERS, state.orders);
  }

  function addTombstone(id) {
    if (!id) return;
    state.tombstones.add(id);
    if (state.tombstones.size > MAX_TOMBSTONES) {
      const arr = Array.from(state.tombstones).slice(-MAX_TOMBSTONES);
      state.tombstones = new Set(arr);
    }
    saveJson(LS_TOMBSTONES, Array.from(state.tombstones));
  }

  function markTradeProcessed(tradeId) {
    if (!tradeId) return false;
    const diskList = loadJson(LS_PROCESSED, []);
    const diskSet = new Set(Array.isArray(diskList) ? diskList : []);
    if (state.processedTrades.has(tradeId) || diskSet.has(tradeId)) {
      state.processedTrades.add(tradeId);
      return false;
    }
    state.processedTrades.add(tradeId);
    diskSet.add(tradeId);
    const trimmed = Array.from(diskSet).slice(-MAX_PROCESSED);
    state.processedTrades = new Set(trimmed);
    saveJson(LS_PROCESSED, trimmed);
    return true;
  }

  function recordLastPrice(itemId, stattrack, price) {
    if (!itemId || !(price > 0)) return;
    const key = `${itemId}|${stattrack ? 1 : 0}`;
    state.lastPrices[key] = roundGold(price);
    saveJson(LS_LAST_PRICES, state.lastPrices);
  }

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

  function resolveIdentity() {
    let auth = null;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !/auth-token/i.test(key)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        let parsed;
        try { parsed = JSON.parse(raw); } catch (_) { continue; }
        const sess = parsed && (parsed.currentSession || parsed.session || parsed);
        const user = sess && (sess.user || parsed.user);
        const token = sess && (sess.access_token || sess.accessToken);
        if (user && isJwtValid(token)) {
          const meta = user.user_metadata || {};
          const metaNick = typeof (meta.nick || meta.username || meta.nickname || meta.name) === 'string'
            ? (meta.nick || meta.username || meta.nickname || meta.name).trim()
            : '';
          auth = {
            email: typeof user.email === 'string' ? user.email.trim().toLowerCase() : '',
            userId: String(user.id || user.email || ''),
            metaNick
          };
          break;
        }
      }
    } catch (_) {}

    let cacheNick = '';
    let cacheEmail = '';
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || key.startsWith('sy_m20_') || /auth-token/i.test(key)) continue;
        const raw = localStorage.getItem(key);
        if (!raw || (!raw.trim().startsWith('{') && !raw.trim().startsWith('['))) continue;
        let parsed;
        try { parsed = JSON.parse(raw); } catch (_) { continue; }
        const cNick =
          (parsed && (parsed.nick || parsed.username || parsed.nickname)) ||
          (parsed && parsed.profile && (parsed.profile.nick || parsed.profile.username || parsed.profile.nickname)) ||
          (parsed && parsed.state && (parsed.state.nick || parsed.state.username || parsed.state.nickname));
        if (!cacheNick && typeof cNick === 'string' && cNick.trim()) cacheNick = cNick.trim();
        const cEmail =
          (parsed && parsed.email) ||
          (parsed && parsed.profile && parsed.profile.email) ||
          (parsed && parsed.user && parsed.user.email);
        if (!cacheEmail && typeof cEmail === 'string' && cEmail.includes('@')) cacheEmail = cEmail.trim().toLowerCase();
      }
    } catch (_) {}

    let headerNick = '';
    const header = document.querySelector('body > header') || document.querySelector('header');
    if (header) {
      const profileEl = header.querySelector('[data-profile-nick], [data-user-nick], #header-nick, #profile-nick, .profile-nick, .user-nick');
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

    const nick = headerNick || gsNick || cacheNick || (auth && auth.metaNick) || 'STANDOFFYOU';
    const email = (auth && auth.email) || cacheEmail || '';

    state.nick = nick.slice(0, 28);
    state.email = email;
    state.userId = (auth && auth.userId) || (email ? `mail_${email}` : `local_${norm(state.nick)}`);
  }

  function getGameState() {
    return window.state || window.gameState || window.USER_DATA || null;
  }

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

  function parsePrice(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string') {
      const n = parseFloat(raw.replace(/\s+/g, '').replace(/g$/i, '').replace(/[^\d.,-]/g, '').replace(',', '.'));
      return Number.isFinite(n) ? n : 0;
    }
    return 0;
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
      try { window.renderHeader(); } catch (_) {}
    }
  }

  function saveGame() {
    if (typeof window.saveState === 'function') {
      try { window.saveState(); } catch (_) {}
    } else if (typeof window.saveGame === 'function') {
      try { window.saveGame(); } catch (_) {}
    }
    if (typeof window.renderInventory === 'function') {
      try { window.renderInventory(); } catch (_) {}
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

  function inferType(item) {
    if (!item) return 'rifle';
    const rawCat = norm(item.category);
    const rawType = norm(item.type);
    const name = norm(`${item.weapon || ''} ${item.name || ''}`);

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
      const idStr = String(raw);
      return state.catalogById.get(idStr) || state.catalogByName.get(norm(idStr)) || null;
    }
    if (typeof raw === 'object') {
      const byId = raw.id != null ? state.catalogById.get(String(raw.id)) : null;
      if (byId) return byId;
      if (raw.name) {
        const byName = state.catalogByName.get(norm(raw.name));
        if (byName) return byName;
      }
      const rarity = normRarity(raw.rarity);
      return {
        id: String(raw.id || `custom_${norm(raw.name || 'item').replace(/[^a-z0-9]+/g, '_')}`),
        name: String(raw.name || raw.title || 'Skin'),
        weapon: String(raw.weapon || raw.name || 'Skin'),
        skin: String(raw.skin || ''),
        category: inferType(raw) === 'knife' ? 'knife' : inferType(raw) === 'gloves' ? 'gloves' : 'weapon',
        filterType: inferType(raw),
        rarity,
        color: RARITY_META[rarity].color,
        rarityOrder: RARITY_META[rarity].order,
        price: roundGold(parsePrice(raw.price ?? raw.value ?? 10) || 10),
        collection: String(raw.collection || 'Standard'),
        stattrackEligible: inferType(raw) !== 'gloves',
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
        uid: isObj && raw.uid ? String(raw.uid) : '',
        raw,
        itemId: cat.id,
        name: cat.name,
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

  function addSkinToInventory(skinPayload) {
    const inv = getInventoryRef();
    const cat = resolveCatalogItem(skinPayload);
    const baseName = (cat && cat.name) || skinPayload.name || 'Skin';
    const isST = Boolean(skinPayload.stattrack);
    const itemPrice = roundGold(skinPayload.execPrice || skinPayload.price || (isST && cat ? cat.stattrackPrice : cat ? cat.price : 10));
    const entry = {
      uid: genId('inv'),
      id: (cat && cat.id) || skinPayload.itemId || `skin_${Date.now()}`,
      name: baseName,
      displayName: isST ? `StatTrack™ ${baseName}` : baseName,
      weapon: (cat && cat.weapon) || skinPayload.weapon || baseName,
      skin: (cat && cat.skin) || '',
      category: (cat && cat.category) || 'weapon',
      type: (cat && cat.filterType) || 'rifle',
      rarity: (cat && cat.rarity) || normRarity(skinPayload.rarity),
      color: (cat && cat.color) || RARITY_META[normRarity(skinPayload.rarity)].color,
      collection: (cat && cat.collection) || skinPayload.collection || 'Standard',
      price: itemPrice,
      value: itemPrice,
      stattrack: isST,
      kills: Math.max(0, Math.floor(Number(skinPayload.kills) || 0)),
      pattern: Number.isFinite(Number(skinPayload.pattern)) ? Math.floor(Number(skinPayload.pattern)) : Math.floor(Math.random() * 1000),
      patternName: String(skinPayload.patternName || 'Standard')
    };
    inv.push(entry);
    saveGame();
    return entry;
  }

  function removeInventoryEntry(invEntry) {
    const inv = getInventoryRef();
    if (!invEntry) return false;
    if (invEntry.uid) {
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

  function getActiveListingsFor(itemId, stattrack) {
    const out = [];
    for (const l of state.listings) {
      if (!l || state.tombstones.has(l.id)) continue;
      if (l.itemId !== itemId) continue;
      if (typeof stattrack === 'boolean' && Boolean(l.stattrack) !== stattrack) continue;
      out.push(l);
    }
    out.sort((a, b) => a.price - b.price || a.ts - b.ts);
    return out;
  }

  function getActiveOrdersFor(itemId, stattrack) {
    const out = [];
    for (const o of state.orders) {
      if (!o || state.tombstones.has(o.id) || o.qty <= 0) continue;
      if (o.itemId !== itemId) continue;
      if (typeof stattrack === 'boolean' && Boolean(o.stattrack) !== stattrack) continue;
      out.push(o);
    }
    out.sort((a, b) => b.price - a.price || a.ts - b.ts);
    return out;
  }

  function getItemStatsMap() {
    const map = new Map();
    for (const l of state.listings) {
      if (!l || state.tombstones.has(l.id)) continue;
      if (state.stattrackOnly && !l.stattrack) continue;
      let st = map.get(l.itemId);
      if (!st) {
        st = { minPrice: Infinity, count: 0 };
        map.set(l.itemId, st);
      }
      st.count += 1;
      if (l.price < st.minPrice) st.minPrice = l.price;
    }
    return map;
  }

  function resolveSupabaseClient() {
    if (window.supabaseClient && typeof window.supabaseClient.channel === 'function') return window.supabaseClient;
    if (window.sb && typeof window.sb.channel === 'function') return window.sb;
    if (window.supabase && typeof window.supabase.channel === 'function') return window.supabase;
    for (const k of Object.keys(window)) {
      if (k === 'supabase') continue;
      try {
        const v = window[k];
        if (v && typeof v === 'object' && typeof v.channel === 'function' && v.realtime) return v;
      } catch (_) {}
    }
    return null;
  }

  function broadcastEvent(event, payload) {
    if (!state.channel || !state.realtimeReady) return;
    try {
      state.channel.send({
        type: 'broadcast',
        event,
        payload: Object.assign({}, payload, { originTab: tabInstanceId, ts: payload.ts || Date.now() })
      });
    } catch (_) {}
  }

  function sanitizeListing(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id || !raw.itemId) return null;
    const price = roundGold(Number(raw.price));
    if (!(price > 0) || price > MAX_PRICE) return null;
    return {
      id: String(raw.id).slice(0, 80),
      itemId: String(raw.itemId).slice(0, 120),
      name: String(raw.name || 'Skin').slice(0, 80),
      rarity: normRarity(raw.rarity),
      collection: String(raw.collection || 'Standard').slice(0, 48),
      filterType: inferType(raw),
      stattrack: Boolean(raw.stattrack),
      kills: Math.max(0, Math.floor(Number(raw.kills) || 0)),
      pattern: Math.max(0, Math.min(999, Math.floor(Number(raw.pattern) || 0))),
      patternName: String(raw.patternName || 'Standard').slice(0, 32),
      price,
      sellerId: String(raw.sellerId || '').slice(0, 120),
      sellerNick: String(raw.sellerNick || 'Игрок').slice(0, 28),
      ts: Number(raw.ts) || Date.now()
    };
  }

  function sanitizeOrder(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id || !raw.itemId) return null;
    const price = roundGold(Number(raw.price));
    const qty = Math.floor(Number(raw.qty));
    if (!(price > 0) || price > MAX_PRICE || !(qty > 0) || qty > 100) return null;
    return {
      id: String(raw.id).slice(0, 80),
      itemId: String(raw.itemId).slice(0, 120),
      name: String(raw.name || 'Skin').slice(0, 80),
      rarity: normRarity(raw.rarity),
      collection: String(raw.collection || 'Standard').slice(0, 48),
      filterType: inferType(raw),
      stattrack: Boolean(raw.stattrack),
      price,
      qty,
      buyerId: String(raw.buyerId || '').slice(0, 120),
      buyerNick: String(raw.buyerNick || 'Игрок').slice(0, 28),
      ts: Number(raw.ts) || Date.now()
    };
  }

  function upsertListing(raw) {
    const clean = sanitizeListing(raw);
    if (!clean || state.tombstones.has(clean.id)) return false;
    const idx = state.listings.findIndex((l) => l.id === clean.id);
    if (idx === -1) state.listings.push(clean);
    else state.listings[idx] = clean;
    persistListings();
    return true;
  }

  function removeListingLocal(id, tombstone = true) {
    const idx = state.listings.findIndex((l) => l.id === id);
    if (idx !== -1) {
      state.listings.splice(idx, 1);
      persistListings();
    }
    if (tombstone) addTombstone(id);
  }

  function upsertOrder(raw) {
    const clean = sanitizeOrder(raw);
    if (!clean || state.tombstones.has(clean.id)) return false;
    const idx = state.orders.findIndex((o) => o.id === clean.id);
    if (idx === -1) state.orders.push(clean);
    else state.orders[idx] = clean;
    persistOrders();
    return true;
  }

  function removeOrderLocal(id, tombstone = true) {
    const idx = state.orders.findIndex((o) => o.id === id);
    if (idx !== -1) {
      state.orders.splice(idx, 1);
      persistOrders();
    }
    if (tombstone) addTombstone(id);
  }

  function updateConnectionBadge() {
    const badge = document.getElementById('sy-m20-live-badge');
    if (!badge) return;
    if (state.realtimeReady) {
      badge.textContent = '🟢 Live';
      badge.style.color = '#4ade80';
      badge.style.borderColor = 'rgba(74,222,128,0.4)';
    } else {
      badge.textContent = '🟡 Локально';
      badge.style.color = '#fde047';
      badge.style.borderColor = 'rgba(253,224,71,0.35)';
    }
  }

  function connectRealtime() {
    const sb = resolveSupabaseClient();
    if (!sb || state.channel) return;
    state.supabase = sb;
    resolveIdentity();

    const ch = sb.channel(CHANNEL_NAME, { config: { presence: { key: `${state.userId}_${tabInstanceId}` } } });

    ch.on('broadcast', { event: 'market_sync_request' }, ({ payload }) => {
      if (payload && payload.originTab === tabInstanceId) return;
      broadcastEvent('market_sync_state', {
        listings: state.listings.slice(-150),
        orders: state.orders.slice(-150),
        tombstones: Array.from(state.tombstones).slice(-100)
      });
    });

    ch.on('broadcast', { event: 'market_sync_state' }, ({ payload }) => {
      if (!payload || payload.originTab === tabInstanceId) return;
      let changed = false;
      if (Array.isArray(payload.tombstones)) {
        for (const id of payload.tombstones) {
          addTombstone(id);
          removeListingLocal(id, false);
          removeOrderLocal(id, false);
        }
        changed = true;
      }
      if (Array.isArray(payload.listings)) {
        for (const l of payload.listings) {
          if (upsertListing(l)) changed = true;
        }
      }
      if (Array.isArray(payload.orders)) {
        for (const o of payload.orders) {
          if (upsertOrder(o)) changed = true;
        }
      }
      if (changed && state.isOpen) refreshActiveViews();
    });

    ch.on('broadcast', { event: 'market_listing_new' }, ({ payload }) => {
      if (!payload || payload.originTab === tabInstanceId) return;
      const listing = sanitizeListing(payload.listing);
      if (!listing || state.tombstones.has(listing.id)) return;
      upsertListing(listing);

      // Check if one of MY resting buy orders automatically matches this new listing
      if (listing.sellerId !== state.userId) {
        const myMatchingOrders = state.orders
          .filter(
            (o) =>
              o.buyerId === state.userId &&
              o.itemId === listing.itemId &&
              Boolean(o.stattrack) === Boolean(listing.stattrack) &&
              o.price >= listing.price &&
              o.qty > 0
          )
          .sort((a, b) => b.price - a.price || a.ts - b.ts);

        if (myMatchingOrders.length > 0) {
          executeOrderAutoMatch(myMatchingOrders[0], listing);
          return;
        }
      }

      if (state.isOpen) refreshActiveViews();
    });

    ch.on('broadcast', { event: 'market_listing_cancel' }, ({ payload }) => {
      if (!payload || payload.originTab === tabInstanceId || !payload.listingId) return;
      removeListingLocal(String(payload.listingId), true);
      if (state.isOpen) refreshActiveViews();
    });

    ch.on('broadcast', { event: 'market_order_new' }, ({ payload }) => {
      if (!payload || payload.originTab === tabInstanceId) return;
      const order = sanitizeOrder(payload.order);
      if (!order || state.tombstones.has(order.id)) return;
      upsertOrder(order);
      if (state.isOpen) refreshActiveViews();
    });

    ch.on('broadcast', { event: 'market_order_cancel' }, ({ payload }) => {
      if (!payload || payload.originTab === tabInstanceId || !payload.orderId) return;
      removeOrderLocal(String(payload.orderId), true);
      if (state.isOpen) refreshActiveViews();
    });

    ch.on('broadcast', { event: 'market_trade_exec' }, ({ payload }) => {
      if (!payload || payload.originTab === tabInstanceId || !payload.tradeId) return;
      handleIncomingTrade(payload);
    });

    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        state.realtimeReady = true;
        updateConnectionBadge();
        broadcastEvent('market_sync_request', { requester: state.userId });
      } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
        state.realtimeReady = false;
        updateConnectionBadge();
      }
    });

    state.channel = ch;
  }

  function handleIncomingTrade(payload) {
    const tradeId = String(payload.tradeId || '');
    const execPrice = roundGold(Number(payload.execPrice));
    if (!tradeId || !(execPrice > 0)) return;

    if (payload.listingId) {
      removeListingLocal(String(payload.listingId), true);
    }

    if (payload.orderId) {
      const ord = state.orders.find((o) => o.id === payload.orderId);
      if (ord) {
        ord.qty = Math.max(0, ord.qty - 1);
        if (ord.qty <= 0) {
          removeOrderLocal(ord.id, true);
        } else {
          persistOrders();
        }
      }
    }

    const skinObj = payload.skin || {};
    recordLastPrice(skinObj.itemId || payload.itemId, Boolean(skinObj.stattrack), execPrice);

    resolveIdentity();
    if (payload.sellerId === state.userId && payload.buyerId !== state.userId) {
      if (markTradeProcessed(`sell_${tradeId}`)) {
        const net = calcSellerNet(execPrice);
        setGold(getGold() + net);
        safeToast(`Продано: ${skinObj.name || 'Скин'} · +${fmtGold(net)} G (комиссия 20%)`, 'info');
      }
    } else if (payload.buyerId === state.userId && payload.sellerId !== state.userId) {
      if (markTradeProcessed(`buy_${tradeId}`)) {
        addSkinToInventory(Object.assign({}, skinObj, { execPrice }));
        const refund = roundGold(Number(payload.buyerRefund) || 0);
        if (refund > 0) setGold(getGold() + refund);
        safeToast(`Куплено по запросу: ${skinObj.name || 'Скин'} (${fmtGold(execPrice)} G)`, 'info');
      }
    }

    if (state.isOpen) refreshActiveViews();
  }

  function executeBuyListing(listingId) {
    resolveIdentity();
    const listing = state.listings.find((l) => l.id === listingId && !state.tombstones.has(l.id));
    if (!listing) {
      safeToast('Лот уже продан или снят с продажи', 'info');
      refreshActiveViews();
      return;
    }
    if (listing.sellerId === state.userId) {
      safeToast('Нельзя купить собственный лот — снимите его в «Мои продажи»', 'info');
      return;
    }
    const bal = getGold();
    if (bal < listing.price) {
      safeToast(`Недостаточно голды! Нужно ${fmtGold(listing.price)} G`, 'info');
      return;
    }

    const tradeId = genId('trd');
    if (!markTradeProcessed(`buy_${tradeId}`)) return;

    setGold(bal - listing.price);
    addSkinToInventory(Object.assign({}, listing, { execPrice: listing.price }));
    removeListingLocal(listing.id, true);
    recordLastPrice(listing.itemId, listing.stattrack, listing.price);

    broadcastEvent('market_trade_exec', {
      tradeId,
      kind: 'buy_listing',
      listingId: listing.id,
      orderId: '',
      itemId: listing.itemId,
      sellerId: listing.sellerId,
      buyerId: state.userId,
      execPrice: listing.price,
      buyerRefund: 0,
      skin: listing
    });

    safeToast(`Куплено: ${listing.stattrack ? 'StatTrack™ ' : ''}${listing.name} за ${fmtGold(listing.price)} G`, 'info');
    refreshActiveViews();
  }

  function executeOrderAutoMatch(order, listing) {
    if (!order || !listing || order.qty <= 0 || listing.sellerId === state.userId) return false;
    const tradeId = genId('trd');
    if (!markTradeProcessed(`buy_${tradeId}`)) return false;

    const execPrice = listing.price;
    const refund = roundGold(Math.max(0, order.price - execPrice));

    removeListingLocal(listing.id, true);
    order.qty -= 1;
    if (order.qty <= 0) removeOrderLocal(order.id, true);
    else persistOrders();

    addSkinToInventory(Object.assign({}, listing, { execPrice }));
    if (refund > 0) setGold(getGold() + refund);
    recordLastPrice(listing.itemId, listing.stattrack, execPrice);

    broadcastEvent('market_trade_exec', {
      tradeId,
      kind: 'order_match',
      listingId: listing.id,
      orderId: order.id,
      itemId: listing.itemId,
      sellerId: listing.sellerId,
      buyerId: state.userId,
      execPrice,
      buyerRefund: refund,
      skin: listing
    });

    safeToast(
      `Запрос сработал! Куплен ${listing.name} за ${fmtGold(execPrice)} G${refund > 0 ? ` (возврат ${fmtGold(refund)} G)` : ''}`,
      'info'
    );
    refreshActiveViews();
    return true;
  }

  function placeBuyOrder(item, isST, priceRaw, qtyRaw) {
    resolveIdentity();
    const price = roundGold(parsePrice(priceRaw));
    const qty = Math.floor(Number(qtyRaw));

    if (!item) return false;
    if (!(price > 0) || price > MAX_PRICE) {
      safeToast('Укажите корректную цену запроса', 'info');
      return false;
    }
    if (!(qty >= 1 && qty <= 50)) {
      safeToast('Количество должно быть от 1 до 50', 'info');
      return false;
    }
    const totalFreeze = roundGold(price * qty);
    const bal = getGold();
    if (bal < totalFreeze) {
      safeToast(`Недостаточно голды! Для заморозки нужно ${fmtGold(totalFreeze)} G`, 'info');
      return false;
    }

    // Freeze full order sum immediately
    setGold(bal - totalFreeze);

    let remaining = qty;
    let instantBought = 0;
    let totalRefund = 0;

    // Instant match against lowest listings from other players where listing.price <= order.price
    const candidates = getActiveListingsFor(item.id, isST).filter(
      (l) => l.sellerId !== state.userId && l.price <= price
    );

    for (const listing of candidates) {
      if (remaining <= 0) break;
      const tradeId = genId('trd');
      if (!markTradeProcessed(`buy_${tradeId}`)) continue;

      const execPrice = listing.price;
      const diffRefund = roundGold(Math.max(0, price - execPrice));

      removeListingLocal(listing.id, true);
      addSkinToInventory(Object.assign({}, listing, { execPrice }));
      recordLastPrice(item.id, isST, execPrice);

      broadcastEvent('market_trade_exec', {
        tradeId,
        kind: 'instant_buy_order',
        listingId: listing.id,
        orderId: '',
        itemId: item.id,
        sellerId: listing.sellerId,
        buyerId: state.userId,
        execPrice,
        buyerRefund: 0,
        skin: listing
      });

      totalRefund = roundGold(totalRefund + diffRefund);
      instantBought += 1;
      remaining -= 1;
    }

    if (totalRefund > 0) {
      setGold(getGold() + totalRefund);
    }

    if (remaining > 0) {
      const order = {
        id: genId('ord'),
        itemId: item.id,
        name: item.name,
        rarity: item.rarity,
        collection: item.collection,
        filterType: item.filterType,
        stattrack: Boolean(isST),
        price,
        qty: remaining,
        buyerId: state.userId,
        buyerNick: state.nick,
        ts: Date.now()
      };
      upsertOrder(order);
      broadcastEvent('market_order_new', { order });
    }

    if (instantBought > 0 && remaining > 0) {
      safeToast(
        `Мгновенно куплено: ${instantBought} шт. (возврат ${fmtGold(totalRefund)} G), ещё ${remaining} шт. в «Мои запросы»`,
        'info'
      );
    } else if (instantBought > 0) {
      safeToast(
        `Мгновенная покупка: ${instantBought} шт. за ${fmtGold(price * instantBought - totalRefund)} G!`,
        'info'
      );
    } else {
      safeToast(
        `Запрос выставлен: ${remaining}× ${item.name} по ${fmtGold(price)} G (заморожено ${fmtGold(price * remaining)} G)`,
        'info'
      );
    }

    refreshActiveViews();
    return true;
  }

  function listOrSellSkin(invEntry, priceRaw) {
    resolveIdentity();
    const price = roundGold(parsePrice(priceRaw));
    if (!invEntry) {
      safeToast('Выберите скин со склада', 'info');
      return false;
    }
    if (!(price > 0) || price > MAX_PRICE) {
      safeToast('Укажите корректную цену продажи', 'info');
      return false;
    }

    const removed = removeInventoryEntry(invEntry);
    if (!removed) {
      safeToast('Скин не найден на складе', 'info');
      return false;
    }

    // Check highest resting buy order from another player where order.price >= sellPrice
    const matchingOrders = getActiveOrdersFor(invEntry.itemId, invEntry.stattrack).filter(
      (o) => o.buyerId !== state.userId && o.price >= price && o.qty > 0
    );

    if (matchingOrders.length > 0) {
      const topOrder = matchingOrders[0];
      const execPrice = topOrder.price;
      const net = calcSellerNet(execPrice);
      const tradeId = genId('trd');
      markTradeProcessed(`sell_${tradeId}`);

      topOrder.qty -= 1;
      if (topOrder.qty <= 0) removeOrderLocal(topOrder.id, true);
      else persistOrders();

      setGold(getGold() + net);
      recordLastPrice(invEntry.itemId, invEntry.stattrack, execPrice);

      const soldSkin = {
        itemId: invEntry.itemId,
        name: invEntry.name,
        rarity: invEntry.rarity,
        collection: invEntry.collection,
        filterType: invEntry.filterType,
        stattrack: invEntry.stattrack,
        kills: invEntry.kills,
        pattern: invEntry.pattern,
        patternName: invEntry.patternName,
        price: execPrice
      };

      broadcastEvent('market_trade_exec', {
        tradeId,
        kind: 'sell_to_order',
        listingId: '',
        orderId: topOrder.id,
        itemId: invEntry.itemId,
        sellerId: state.userId,
        buyerId: topOrder.buyerId,
        execPrice,
        buyerRefund: 0,
        skin: soldSkin
      });

      safeToast(
        `Скин продан по запросу за ${fmtGold(execPrice)} G! Зачислено: +${fmtGold(net)} G (комиссия 20%)`,
        'info'
      );
      refreshActiveViews();
      return true;
    }

    const listing = {
      id: genId('lst'),
      itemId: invEntry.itemId,
      name: invEntry.name,
      rarity: invEntry.rarity,
      collection: invEntry.collection,
      filterType: invEntry.filterType,
      stattrack: invEntry.stattrack,
      kills: invEntry.kills,
      pattern: invEntry.pattern,
      patternName: invEntry.patternName,
      price,
      sellerId: state.userId,
      sellerNick: state.nick,
      ts: Date.now()
    };

    upsertListing(listing);
    broadcastEvent('market_listing_new', { listing });
    safeToast(
      `Лот выставлен за ${fmtGold(price)} G · Вы получите: ${fmtGold(calcSellerNet(price))} G (комиссия 20%)`,
      'info'
    );
    refreshActiveViews();
    return true;
  }

  function cancelMyListing(listingId) {
    resolveIdentity();
    const listing = state.listings.find((l) => l.id === listingId && l.sellerId === state.userId);
    if (!listing) return;
    removeListingLocal(listing.id, true);
    addSkinToInventory(listing);
    broadcastEvent('market_listing_cancel', { listingId: listing.id });
    safeToast(`Скин ${listing.name} снят с продажи и возвращён на склад`, 'info');
    refreshActiveViews();
  }

  function cancelMyOrder(orderId) {
    resolveIdentity();
    const order = state.orders.find((o) => o.id === orderId && o.buyerId === state.userId);
    if (!order) return;
    const refund = roundGold(order.price * order.qty);
    removeOrderLocal(order.id, true);
    setGold(getGold() + refund);
    broadcastEvent('market_order_cancel', { orderId: order.id });
    safeToast(`Запрос отменён · Возвращено ${fmtGold(refund)} G`, 'info');
    refreshActiveViews();
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${OPEN_BTN_ID} {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        margin-left: 8px;
        border-radius: 9px;
        border: 1px solid rgba(251, 191, 36, 0.48) !important;
        background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%) !important;
        color: #fbbf24 !important;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      #${OVERLAY_ID} {
        display: none;
        position: fixed;
        inset: 0;
        z-index: 9400;
        background: rgba(7, 11, 20, 0.94);
        color: #f8fafc;
        flex-direction: column;
        overflow: hidden;
        font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
        box-sizing: border-box;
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
      }
      .m20-live-pill {
        font-size: 11px;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 999px;
        border: 1px solid rgba(253, 224, 71, 0.35);
        background: rgba(15, 23, 42, 0.9);
      }
      .m20-top-right {
        display: flex;
        align-items: center;
        gap: 10px;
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
      .m20-close-btn {
        padding: 6px 12px !important;
        border-radius: 8px !important;
        border: 1px solid rgba(148, 163, 184, 0.3) !important;
        background: #1e293b !important;
        color: #f8fafc !important;
        font-size: 13px !important;
        font-weight: 700 !important;
        cursor: pointer;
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
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 8px 14px !important;
        border-radius: 8px !important;
        border: 1px solid rgba(148, 163, 184, 0.22) !important;
        background: #131d31 !important;
        color: #cbd5e1 !important;
        font-size: 13px !important;
        font-weight: 700 !important;
        cursor: pointer;
        white-space: nowrap;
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
        display: none;
        margin-left: auto;
        padding: 8px 12px !important;
        border-radius: 8px !important;
        border: 1px solid rgba(251, 191, 36, 0.4) !important;
        background: #182338 !important;
        color: #fbbf24 !important;
        font-size: 12px !important;
        font-weight: 700 !important;
        cursor: pointer;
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
        width: 100%;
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
        cursor: pointer;
        text-align: center;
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
        cursor: pointer;
      }

      .m20-main {
        flex: 1;
        min-width: 0;
        overflow-y: auto;
        padding: 14px 18px 28px;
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
        background: rgba(15, 23, 42, 0.85);
        border: 1px solid rgba(148, 163, 184, 0.26);
        color: #cbd5e1;
        font-size: 10px;
        font-weight: 700;
      }
      .m20-offers-tag.has-lots {
        border-color: rgba(74, 222, 128, 0.5);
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
        cursor: pointer;
      }
      .m20-btn-buy {
        padding: 6px 12px !important;
        border-radius: 7px !important;
        border: 1px solid rgba(52, 211, 153, 0.6) !important;
        background: linear-gradient(180deg, #10b981 0%, #047857 100%) !important;
        color: #ecfdf5 !important;
        font-size: 12px !important;
        font-weight: 800 !important;
        cursor: pointer;
      }
      .m20-btn-order {
        padding: 8px 14px !important;
        border-radius: 8px !important;
        border: 1px solid rgba(96, 165, 250, 0.65) !important;
        background: linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%) !important;
        color: #eff6ff !important;
        font-size: 13px !important;
        font-weight: 800 !important;
        cursor: pointer;
      }
      .m20-btn-danger {
        padding: 6px 12px !important;
        border-radius: 7px !important;
        border: 1px solid rgba(248, 113, 113, 0.5) !important;
        background: linear-gradient(180deg, #b91c1c 0%, #7f1d1d 100%) !important;
        color: #fef2f2 !important;
        font-size: 12px !important;
        font-weight: 800 !important;
        cursor: pointer;
      }

      /* Order Book & Inventory Picker Modals */
      #${DIALOG_ID}, #${PICKER_ID} {
        display: none;
        position: fixed;
        inset: 0;
        z-index: 9460;
        background: rgba(4, 7, 14, 0.78);
        align-items: center;
        justify-content: center;
        padding: 12px;
      }
      #${DIALOG_ID}.is-open, #${PICKER_ID}.is-open { display: flex !important; }
      .m20-sheet {
        width: 680px;
        max-width: 100%;
        max-height: 90vh;
        background: linear-gradient(180deg, #141e33 0%, #0d1424 100%);
        border: 1px solid rgba(251, 191, 36, 0.35);
        border-radius: 12px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.7);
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
        .m20-filter-toggle { display: inline-flex; align-items: center; gap: 5px; }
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

  function buildMarketDOM() {
    if (document.getElementById(OVERLAY_ID)) return;
    injectStyles();

    const overlay = document.createElement('div');
    overlay.id = OVERLAY_ID;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Торговая площадка STANDOFF YOU');

    overlay.innerHTML = `
      <div class="m20-topbar">
        <div class="m20-brand">
          <span>📈 ТОРГОВАЯ ПЛОЩАДКА · SO2</span>
          <span id="sy-m20-live-badge" class="m20-live-pill">🟡 Локально</span>
        </div>
        <div class="m20-top-right">
          <div class="m20-bal-pill">💰 <span id="sy-m20-balance-val">0 G</span></div>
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
              <option value="popular">По умолчанию / лоты</option>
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
    const current = state.collectionFilter;
    sel.innerHTML =
      '<option value="all">Все коллекции</option>' +
      sorted.map((c) => `<option value="${esc(c)}"${c === current ? ' selected' : ''}>${esc(c)}</option>`).join('');
  }

  function bindMarketEvents(overlay, dialog, picker) {
    overlay.querySelector('#sy-m20-close-btn').addEventListener('click', closeMarket);

    overlay.querySelector('#sy-m20-filter-toggle').addEventListener('click', () => {
      state.filtersOpenMobile = !state.filtersOpenMobile;
      overlay.querySelector('#sy-m20-filters').classList.toggle('is-mobile-open', state.filtersOpenMobile);
    });

    overlay.querySelectorAll('[data-m20-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.getAttribute('data-m20-tab') || 'market';
        overlay.querySelectorAll('[data-m20-tab]').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
        });
        const fPanel = overlay.querySelector('#sy-m20-filters');
        if (fPanel) {
          fPanel.style.visibility = state.activeTab === 'market' ? 'visible' : 'hidden';
          if (window.innerWidth <= 860 && state.activeTab !== 'market') {
            state.filtersOpenMobile = false;
            fPanel.classList.remove('is-mobile-open');
          }
        }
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

  function updateTabCounts() {
    const myOrders = state.orders.filter((o) => o.buyerId === state.userId && o.qty > 0).length;
    const mySales = state.listings.filter((l) => l.sellerId === state.userId).length;
    const eo = document.getElementById('sy-m20-cnt-orders');
    const es = document.getElementById('sy-m20-cnt-sales');
    if (eo) eo.textContent = String(myOrders);
    if (es) es.textContent = String(mySales);

    const balEl = document.getElementById('sy-m20-balance-val');
    if (balEl) balEl.textContent = `${fmtGold(getGold())} G`;
  }

  function renderMarketGrid() {
    const main = document.getElementById('sy-m20-main');
    if (!main || state.activeTab !== 'market') return;

    const statsMap = getItemStatsMap();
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
      const sa = statsMap.get(a.id) || { minPrice: Infinity, count: 0 };
      const sb = statsMap.get(b.id) || { minPrice: Infinity, count: 0 };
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
      // Popular: live lots first, then rarity desc
      if ((sa.count > 0) !== (sb.count > 0)) return sb.count - sa.count;
      return b.rarityOrder - a.rarityOrder || b.price - a.price;
    });

    const visibleCount = Math.min(filtered.length, state.page * PAGE_SIZE);
    const slice = filtered.slice(0, visibleCount);
    const totalLots = state.listings.filter((l) => !state.tombstones.has(l.id)).length;

    let html = `
      <div class="m20-grid-meta">
        <span>Найдено предметов: <b style="color:#f8fafc">${filtered.length}</b> · Активных лотов: <b style="color:#4ade80">${totalLots}</b></span>
        <span>Комиссия рынка: <b style="color:#fbbf24">20%</b></span>
      </div>
    `;

    if (!slice.length) {
      html += '<div class="m20-empty">Предметы не найдены. Попробуйте сбросить фильтры.</div>';
      main.innerHTML = html;
      return;
    }

    html += '<div class="m20-grid">';
    for (const item of slice) {
      const st = statsMap.get(item.id);
      const count = st ? st.count : 0;
      const refPrice = state.stattrackOnly ? item.stattrackPrice : item.price;
      const minText = count > 0 ? `от ${fmtGold(st.minPrice)} G` : 'Нет лотов';
      html += `
        <div class="m20-tile" data-m20-open-item="${esc(item.id)}" style="--rc:${esc(item.color)}">
          <div class="m20-art-wrap">
            ${state.stattrackOnly ? '<span class="m20-st-tag">ST™</span>' : ''}
            <span class="m20-offers-tag${count > 0 ? ' has-lots' : ''}">${count} шт.</span>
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

  function renderMyOrders() {
    const main = document.getElementById('sy-m20-main');
    if (!main || state.activeTab !== 'orders') return;

    const myOrders = state.orders
      .filter((o) => o.buyerId === state.userId && o.qty > 0 && !state.tombstones.has(o.id))
      .sort((a, b) => b.ts - a.ts);

    const frozenSum = myOrders.reduce((acc, o) => acc + o.price * o.qty, 0);

    let html = `
      <div class="m20-table-head">
        <div>
          <div style="font-size:15px;font-weight:900">📥 Мои запросы на покупку</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:2px">Заморожено: <b style="color:#fbbf24">${fmtGold(frozenSum)} G</b></div>
        </div>
      </div>
    `;

    if (!myOrders.length) {
      html += '<div class="m20-empty">Активных запросов нет. Откройте любой скин на вкладке «Рынок» и нажмите «Заказать».</div>';
      main.innerHTML = html;
      return;
    }

    html += '<div class="m20-list">';
    for (const o of myOrders) {
      const cat = state.catalogById.get(o.itemId);
      const color = (cat && cat.color) || RARITY_META[normRarity(o.rarity)].color;
      html += `
        <div class="m20-row" style="--rc:${esc(color)}">
          <div class="m20-row-left">
            <div class="m20-row-mini">${buildWeaponSvg(o.filterType, color)}</div>
            <div>
              <div class="m20-row-title">${o.stattrack ? '<span style="color:#fb923c">ST™ </span>' : ''}${esc(o.name)}</div>
              <div class="m20-row-sub">${esc(o.collection)} · Осталось: ${o.qty} шт. · Заморожено: ${fmtGold(o.price * o.qty)} G</div>
            </div>
          </div>
          <div class="m20-row-right">
            <span style="font-weight:900;color:#60a5fa;font-variant-numeric:tabular-nums">${fmtGold(o.price)} G / шт.</span>
            <button type="button" class="m20-btn-danger" data-m20-cancel-order="${esc(o.id)}">Отменить</button>
          </div>
        </div>
      `;
    }
    html += '</div>';
    main.innerHTML = html;

    main.querySelectorAll('[data-m20-cancel-order]').forEach((btn) => {
      btn.addEventListener('click', () => cancelMyOrder(btn.getAttribute('data-m20-cancel-order')));
    });
  }

  function renderMySales() {
    const main = document.getElementById('sy-m20-main');
    if (!main || state.activeTab !== 'sales') return;

    const mySales = state.listings
      .filter((l) => l.sellerId === state.userId && !state.tombstones.has(l.id))
      .sort((a, b) => b.ts - a.ts);

    const netTotal = mySales.reduce((acc, l) => acc + calcSellerNet(l.price), 0);

    let html = `
      <div class="m20-table-head">
        <div>
          <div style="font-size:15px;font-weight:900">📤 Мои продажи</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:2px">Ожидаемая выручка (-20%): <b style="color:#4ade80">${fmtGold(netTotal)} G</b></div>
        </div>
        <button type="button" id="sy-m20-new-sale-btn" class="m20-btn-primary">+ Выставить скин со склада</button>
      </div>
    `;

    if (!mySales.length) {
      html += '<div class="m20-empty">У вас нет активных лотов на продаже. Нажмите «+ Выставить скин со склада», чтобы разместить предложение.</div>';
    } else {
      html += '<div class="m20-list">';
      for (const l of mySales) {
        const cat = state.catalogById.get(l.itemId);
        const color = (cat && cat.color) || RARITY_META[normRarity(l.rarity)].color;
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
              <button type="button" class="m20-btn-danger" data-m20-cancel-sale="${esc(l.id)}">Снять</button>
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
      btn.addEventListener('click', () => cancelMyListing(btn.getAttribute('data-m20-cancel-sale')));
    });
  }

  function openOrderBook(itemId, isST) {
    state.activeBookKey = itemId;
    state.activeBookStatTrack = Boolean(isST);
    state.activeBookAction = 'none';
    state.selectedSellIdx = -1;
    renderOrderBook();
    const dlg = document.getElementById(DIALOG_ID);
    if (dlg) dlg.classList.add('is-open');
  }

  function closeOrderBook() {
    state.activeBookKey = null;
    state.activeBookAction = 'none';
    const dlg = document.getElementById(DIALOG_ID);
    if (dlg) dlg.classList.remove('is-open');
  }

  function renderOrderBook() {
    const dlg = document.getElementById(DIALOG_ID);
    if (!dlg || !state.activeBookKey) return;
    const item = state.catalogById.get(state.activeBookKey);
    if (!item) return;

    resolveIdentity();
    const isST = item.stattrackEligible ? state.activeBookStatTrack : false;
    const listings = getActiveListingsFor(item.id, isST);
    const orders = getActiveOrdersFor(item.id, isST);

    const minListing = listings.length ? listings[0].price : null;
    const maxOrder = orders.length ? orders[0].price : null;
    const lastKey = `${item.id}|${isST ? 1 : 0}`;
    const lastSold = state.lastPrices[lastKey] || null;
    const refPrice = isST ? item.stattrackPrice : item.price;

    const matchingInv = readInventoryEntries().filter(
      (e) => e.itemId === item.id && e.stattrack === isST
    );

    let actionHtml = '';
    if (state.activeBookAction === 'order') {
      const defPrice = maxOrder ? roundGold(maxOrder + 0.01) : minListing ? Math.max(1, roundGold(minListing * 0.9)) : Math.max(1, roundGold(refPrice * 0.85));
      actionHtml = `
        <div class="m20-form-box">
          <div style="font-size:13px;font-weight:900;color:#60a5fa">📥 Новый запрос на покупку (Buy Order)</div>
          <div class="m20-form-row">
            <div>
              <label class="m20-f-label" for="sy-m20-ord-price">Цена за 1 шт. (G)</label>
              <input id="sy-m20-ord-price" class="m20-input" type="number" step="0.01" min="0.01" value="${defPrice}" />
            </div>
            <div>
              <label class="m20-f-label" for="sy-m20-ord-qty">Количество (шт.)</label>
              <input id="sy-m20-ord-qty" class="m20-input" type="number" step="1" min="1" max="50" value="1" />
            </div>
          </div>
          <div id="sy-m20-ord-hint" style="font-size:12px;color:#cbd5e1"></div>
          <div class="m20-actions-row">
            <button type="button" id="sy-m20-ord-submit" class="m20-btn-order">Подтвердить запрос</button>
            <button type="button" id="sy-m20-act-cancel" class="m20-reset-btn">Отмена</button>
          </div>
        </div>
      `;
    } else if (state.activeBookAction === 'sell') {
      const defSell = minListing ? Math.max(1, roundGold(minListing - 0.01)) : roundGold(refPrice);
      if (state.selectedSellIdx === -1 && matchingInv.length > 0) {
        state.selectedSellIdx = matchingInv[0].invIndex;
      }
      actionHtml = `
        <div class="m20-form-box">
          <div style="font-size:13px;font-weight:900;color:#4ade80">📤 Продать скин со склада</div>
          ${matchingInv.length === 0
            ? '<div class="m20-empty">У вас на складе нет подходящей версии этого скина.</div>'
            : `
              <div>
                <label class="m20-f-label" for="sy-m20-sell-skin">Выберите экземпляр со склада</label>
                <select id="sy-m20-sell-skin" class="m20-select">
                  ${matchingInv.map((e) => `<option value="${e.invIndex}"${e.invIndex === state.selectedSellIdx ? ' selected' : ''}>${e.stattrack ? 'ST™ ' : ''}${esc(e.name)} · Паттерн #${e.pattern} (${esc(e.patternName)})</option>`).join('')}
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

    // Aggregate buy order book levels
    const ordLevels = new Map();
    for (const o of orders) {
      const k = o.price.toFixed(2);
      const prev = ordLevels.get(k) || { price: o.price, qty: 0, buyers: 0 };
      prev.qty += o.qty;
      prev.buyers += 1;
      ordLevels.set(k, prev);
    }
    const levelList = Array.from(ordLevels.values()).sort((a, b) => b.price - a.price).slice(0, 12);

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
                <div class="m20-stat-box">Мин. лот<b style="color:#fbbf24">${minListing !== null ? `${fmtGold(minListing)} G` : '—'}</b></div>
                <div class="m20-stat-box">Макс. запрос<b style="color:#60a5fa">${maxOrder !== null ? `${fmtGold(maxOrder)} G` : '—'}</b></div>
                <div class="m20-stat-box">Послед. сделка<b style="color:#4ade80">${lastSold !== null ? `${fmtGold(lastSold)} G` : `~${fmtGold(refPrice)} G`}</b></div>
              </div>
            </div>
          </div>

          <div class="m20-actions-row">
            <button type="button" id="sy-m20-btn-open-order" class="m20-btn-order">📥 Заказать</button>
            <button type="button" id="sy-m20-btn-open-sell" class="m20-btn-primary">📤 Продать (${matchingInv.length})</button>
            <div style="margin-left:auto;align-self:center;font-size:12px;color:#94a3b8">Баланс: <b style="color:#fbbf24">${fmtGold(getGold())} G</b></div>
          </div>

          ${actionHtml}

          <div class="m20-book-cols">
            <div>
              <div class="m20-subhead"><span>Лоты на продажу</span><span>${listings.length} шт.</span></div>
              <div class="m20-lot-list">
                ${listings.length === 0
                  ? '<div class="m20-empty">Активных лотов пока нет. Выставите свой скин первым или оформите запрос!</div>'
                  : listings.map((l) => `
                    <div class="m20-lot-row">
                      <div>
                        <div style="font-weight:800;color:#f8fafc">${esc(l.sellerNick)} <span style="color:#64748b;font-weight:600">· #${l.pattern}</span></div>
                        <div style="font-size:10px;color:#94a3b8">${esc(l.patternName)}${l.stattrack ? ' · <span style="color:#fb923c">ST™</span>' : ''}</div>
                      </div>
                      <div style="display:flex;align-items:center;gap:8px">
                        <span style="font-weight:900;color:#fbbf24;font-variant-numeric:tabular-nums">${fmtGold(l.price)} G</span>
                        ${l.sellerId === state.userId
                          ? `<button type="button" class="m20-btn-danger" data-m20-book-cancel="${esc(l.id)}">Снять</button>`
                          : `<button type="button" class="m20-btn-buy" data-m20-book-buy="${esc(l.id)}">Купить</button>`}
                      </div>
                    </div>
                  `).join('')}
              </div>
            </div>

            <div>
              <div class="m20-subhead"><span>Стакан запросов</span><span>${orders.reduce((a, o) => a + o.qty, 0)} шт.</span></div>
              <div class="m20-lot-list">
                ${levelList.length === 0
                  ? '<div class="m20-empty">Запросов на покупку пока нет.</div>'
                  : levelList.map((lv) => `
                    <div class="m20-lot-row">
                      <span style="font-weight:900;color:#60a5fa;font-variant-numeric:tabular-nums">${fmtGold(lv.price)} G</span>
                      <span style="color:#cbd5e1;font-weight:700">${lv.qty} шт.</span>
                    </div>
                  `).join('')}
              </div>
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
        state.selectedSellIdx = -1;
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

    // Order form bindings
    const ordPriceEl = dlg.querySelector('#sy-m20-ord-price');
    const ordQtyEl = dlg.querySelector('#sy-m20-ord-qty');
    const ordHintEl = dlg.querySelector('#sy-m20-ord-hint');
    const updateOrdHint = () => {
      if (!ordPriceEl || !ordQtyEl || !ordHintEl) return;
      const p = roundGold(parsePrice(ordPriceEl.value));
      const q = Math.max(1, Math.min(50, Math.floor(Number(ordQtyEl.value) || 1)));
      const tot = roundGold(p * q);
      const otherMin = listings.find((l) => l.sellerId !== state.userId);
      const instantNote =
        otherMin && p >= otherMin.price
          ? `<div style="color:#4ade80;margin-top:4px;font-weight:700">⚡ Ваша цена выше мин. лота (${fmtGold(otherMin.price)} G) — покупка сработает мгновенно!</div>`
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
      ordSubmit.addEventListener('click', () => {
        if (placeBuyOrder(item, isST, ordPriceEl.value, ordQtyEl.value)) {
          state.activeBookAction = 'none';
          renderOrderBook();
        }
      });
    }

    // Sell form bindings
    const sellSkinEl = dlg.querySelector('#sy-m20-sell-skin');
    const sellPriceEl = dlg.querySelector('#sy-m20-sell-price');
    const sellFeeEl = dlg.querySelector('#sy-m20-sell-fee');
    const sellMatchEl = dlg.querySelector('#sy-m20-sell-match-hint');
    const updateSellFee = () => {
      if (!sellPriceEl || !sellFeeEl) return;
      const p = roundGold(parsePrice(sellPriceEl.value));
      const net = calcSellerNet(p);
      sellFeeEl.textContent = `Вы получите: ${fmtGold(net)} G (комиссия рынка 20%)`;
      if (sellMatchEl) {
        const otherOrder = orders.find((o) => o.buyerId !== state.userId && o.price >= p);
        sellMatchEl.innerHTML = otherOrder
          ? `<span style="color:#4ade80;font-weight:700">⚡ Есть встречный запрос по ${fmtGold(otherOrder.price)} G — скин продастся мгновенно (+${fmtGold(calcSellerNet(otherOrder.price))} G)!</span>`
          : 'Если встречного запроса нет, лот появится на рынке для всех игроков.';
      }
    };
    if (sellSkinEl) {
      sellSkinEl.addEventListener('change', (e) => {
        state.selectedSellIdx = Number(e.target.value);
      });
    }
    if (sellPriceEl) {
      sellPriceEl.addEventListener('input', updateSellFee);
      updateSellFee();
    }
    const sellSubmit = dlg.querySelector('#sy-m20-sell-submit');
    if (sellSubmit && sellSkinEl) {
      sellSubmit.addEventListener('click', () => {
        const chosenIdx = Number(sellSkinEl.value);
        const entry = matchingInv.find((x) => x.invIndex === chosenIdx) || matchingInv[0];
        if (listOrSellSkin(entry, sellPriceEl.value)) {
          state.activeBookAction = 'none';
          state.selectedSellIdx = -1;
          renderOrderBook();
        }
      });
    }

    dlg.querySelectorAll('[data-m20-book-buy]').forEach((b) => {
      b.addEventListener('click', () => executeBuyListing(b.getAttribute('data-m20-book-buy')));
    });
    dlg.querySelectorAll('[data-m20-book-cancel]').forEach((b) => {
      b.addEventListener('click', () => cancelMyListing(b.getAttribute('data-m20-book-cancel')));
    });
  }

  function openInventoryPicker() {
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
    const submitBtn = picker.querySelector('#sy-m20-pick-submit');

    const updateFee = () => {
      if (!priceInput || !feeBox) return;
      feeBox.textContent = `Вы получите: ${fmtGold(calcSellerNet(parsePrice(priceInput.value)))} G (комиссия рынка 20%)`;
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
      submitBtn.addEventListener('click', () => {
        const chosen = invEntries[Number(itemSel.value)];
        if (listOrSellSkin(chosen, priceInput.value)) {
          closeInventoryPicker();
        }
      });
    }
  }

  function refreshActiveViews() {
    updateTabCounts();
    if (!state.isOpen) return;
    if (state.activeTab === 'market') renderMarketGrid();
    else if (state.activeTab === 'orders') renderMyOrders();
    else if (state.activeTab === 'sales') renderMySales();

    const dlg = document.getElementById(DIALOG_ID);
    if (dlg && dlg.classList.contains('is-open') && state.activeBookKey) {
      renderOrderBook();
    }
  }

  function openMarket(initialTab) {
    resolveIdentity();
    loadCatalog();
    buildMarketDOM();
    populateCollectionsSelect();
    connectRealtime();
    updateConnectionBadge();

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
    refreshActiveViews();
  }

  function closeMarket() {
    closeOrderBook();
    closeInventoryPicker();
    state.isOpen = false;
    const overlay = document.getElementById(OVERLAY_ID);
    if (overlay) overlay.classList.remove('is-open');
    document.body.style.overflow = '';
  }

  function mountHeaderTrigger() {
    if (document.getElementById(OPEN_BTN_ID)) return;
    const header = document.querySelector('body > header') || document.querySelector('header, nav, .topbar, .navbar');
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

  function boot() {
    if (state.booted) return;
    state.booted = true;
    loadMarketStorage();
    resolveIdentity();
    loadCatalog();
    injectStyles();
    mountHeaderTrigger();
    bindGlobalTriggers();
    connectRealtime();
  }

  window.SO2Market = {
    open: openMarket,
    close: closeMarket,
    refresh: () => {
      loadCatalog();
      if (state.isOpen) {
        populateCollectionsSelect();
        refreshActiveViews();
      }
    },
    getStats: () => ({
      catalogCount: state.catalog.length,
      listingsCount: state.listings.filter((l) => !state.tombstones.has(l.id)).length,
      ordersCount: state.orders.filter((o) => !state.tombstones.has(o.id) && o.qty > 0).length,
      realtimeReady: state.realtimeReady,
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