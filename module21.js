(() => {
  'use strict';

  // --- Константы конфигурации модуля ---
  const TABLE_PROFILES = 'profiles';
  const REALTIME_PREFIX = 'sy_m21_profile_sync_';

  const LS_ACTIVE_OWNER = 'sy_m21_active_owner';
  const LS_META_PREFIX = 'sy_m21_meta_';
  const LS_WIPE_HANDLED = 'sy_m21_last_wipe_sig';

  const SYNC_INTERVAL_MS = 10000;      // Фоновая сверка раз в 10 секунд
  const SAVE_DEBOUNCE_MS = 350;        // Мгновенный дебаунс после saveState / saveGame
  const PASSIVE_DEBOUNCE_MS = 650;     // Дебаунс проверки хэша после renderHeader / renderInventory
  const TS_TOLERANCE_MS = 1500;        // Защита от микродрейфа времени между ПК и телефоном
  const MAX_KEY_BYTES = 1500000;       // Ограничение размера одного ключа (1.5 МБ)
  const MAX_SB_RETRIES = 15;           // Попытки дождаться инициализации клиента Supabase
  const DEFAULT_STARTER_GOLD = 100000; // Базовый стартовый баланс свежего аккаунта

  const META_KEY = '_sy_m21_meta';
  const GOLD_FIELDS = ['gold', 'balance', 'coins', 'money'];
  const INV_FIELDS = ['inventory', 'skins', 'items'];

  const tabInstanceId = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  // --- Внутреннее состояние синхронизатора ---
  const state = {
    booted: false,
    supabase: null,
    authUnsub: null,
    realtimeChannel: null,
    realtimeUserId: null,
    sbRetryCount: 0,
    sbRetryTimer: null,
    pollTimer: null,

    // Текущий авторизованный пользователь Supabase
    user: null, // { id, email }
    initialSyncDoneFor: null,
    syncPromise: null,
    isPulling: false,
    isPushing: false,
    pushQueued: false,
    isApplyingCloud: false,
    isRefreshingUI: false,
    isWiping: false,

    // Таймеры дебаунса
    savePushTimer: null,
    passiveCheckTimer: null,

    // Ссылки на оригинальные функции игры (до перехвата)
    originals: {
      saveState: null,
      saveGame: null,
      renderInventory: null,
      renderHeader: null,
      globalWipeAll: null
    },

    // Параметры доступных колонок таблицы public.profiles
    profileCaps: {
      hasUpdatedAt: true,
      hasSaveData: true,
      hasEmail: true,
      integerGoldOnly: false,
      stringSaveDataOnly: false
    },

    // Кэш последнего известного состояния текущей сессии
    lastAppliedHash: '',
    lastSyncedAt: 0,
    lastToastAt: 0
  };

  // --- Базовые утилиты ---
  function normEmail(val) {
    return String(val || '').trim().toLowerCase();
  }

  function roundGold(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.round(n * 100) / 100;
  }

  function parseGoldNumber(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, raw);
    if (typeof raw === 'string') {
      const cleaned = raw.replace(/\s+/g, '').replace(/g$/i, '').replace(/[^\d.,-]/g, '').replace(',', '.');
      const n = parseFloat(cleaned);
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    }
    return 0;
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

  function safeParseJson(raw, fallback = null) {
    if (typeof raw !== 'string') return fallback;
    const trimmed = raw.trim();
    if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) return fallback;
    try {
      return JSON.parse(trimmed);
    } catch (_) {
      return fallback;
    }
  }

  function parseIsoTs(val) {
    if (typeof val === 'number' && Number.isFinite(val)) return val > 1e12 ? val : val * 1000;
    if (typeof val === 'string' && val.trim()) {
      const parsed = Date.parse(val);
      if (Number.isFinite(parsed)) return parsed;
    }
    return 0;
  }

  // Детерминированный FNV-1a хэш (быстрый, 0% нагрузки на CPU)
  function fnv1aHash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return `${(h >>> 0).toString(16)}_${str.length}`;
  }

  // Безопасное системное уведомление (без салюта 'win')
  function notifySynced() {
    const now = Date.now();
    if (now - state.lastToastAt < 2500) return;
    state.lastToastAt = now;
    if (typeof window.showToast === 'function') {
      try {
        window.showToast('☁️ Прогресс синхронизирован', 'info');
      } catch (_) {}
    }
  }

  // --- Хранение метаданных синхронизации (отдельно от save_data) ---
  function getMetaKey(userId) {
    return `${LS_META_PREFIX}${String(userId || 'anon')}`;
  }

  function loadUserMeta(userId) {
    try {
      const raw = localStorage.getItem(getMetaKey(userId));
      const obj = raw ? JSON.parse(raw) : null;
      if (obj && typeof obj === 'object') {
        return {
          hasSynced: Boolean(obj.hasSynced),
          localMutationTs: Number(obj.localMutationTs) || 0,
          lastSyncedCloudTs: Number(obj.lastSyncedCloudTs) || 0,
          lastCloudMetaTs: Number(obj.lastCloudMetaTs) || 0,
          lastSyncedHash: String(obj.lastSyncedHash || ''),
          lastKnownCloudGold: typeof obj.lastKnownCloudGold === 'number' ? obj.lastKnownCloudGold : null
        };
      }
    } catch (_) {}
    return {
      hasSynced: false,
      localMutationTs: 0,
      lastSyncedCloudTs: 0,
      lastCloudMetaTs: 0,
      lastSyncedHash: '',
      lastKnownCloudGold: null
    };
  }

  function saveUserMeta(userId, patch) {
    if (!userId) return;
    try {
      const prev = loadUserMeta(userId);
      const next = Object.assign({}, prev, patch);
      localStorage.setItem(getMetaKey(userId), JSON.stringify(next));
    } catch (_) {}
  }

  function getActiveOwner() {
    try {
      return localStorage.getItem(LS_ACTIVE_OWNER) || '';
    } catch (_) {
      return '';
    }
  }

  function setActiveOwner(userId) {
    try {
      if (userId) localStorage.setItem(LS_ACTIVE_OWNER, String(userId));
    } catch (_) {}
  }

  // --- Поиск инициализированного клиента Supabase ---
  function isValidSupabaseClient(obj) {
    return Boolean(
      obj &&
      typeof obj === 'object' &&
      typeof obj.from === 'function' &&
      typeof obj.auth === 'object' &&
      obj.auth !== null
    );
  }

  function resolveSupabaseClient() {
    if (isValidSupabaseClient(state.supabase)) return state.supabase;
    if (isValidSupabaseClient(window.supabaseClient)) return window.supabaseClient;
    if (isValidSupabaseClient(window.sb)) return window.sb;
    if (isValidSupabaseClient(window.supabase)) return window.supabase;

    try {
      const keys = Object.keys(window);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k === 'supabase') continue;
        let val;
        try {
          val = window[k];
        } catch (_) {
          continue;
        }
        if (isValidSupabaseClient(val) && val.realtime) return val;
      }
    } catch (_) {}
    return null;
  }

  // --- Определение авторизованного пользователя (сессия Supabase + auth-token) ---
  function decodeJwtPayload(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    try {
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded));
      if (typeof payload.exp === 'number' && payload.exp <= Math.floor(Date.now() / 1000)) {
        return null;
      }
      return payload;
    } catch (_) {
      return null;
    }
  }

  function readUserFromLocalAuthToken() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !/auth-token/i.test(key)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = safeParseJson(raw, null);
        if (!parsed || typeof parsed !== 'object') continue;

        const sess = parsed.currentSession || parsed.session || parsed;
        const user = (sess && sess.user) || parsed.user;
        const token = sess && (sess.access_token || sess.accessToken);
        const jwtPayload = token ? decodeJwtPayload(token) : null;

        if (token && !jwtPayload) continue; // Просроченный токен игнорируем

        const uid = (user && user.id) || (jwtPayload && jwtPayload.sub) || '';
        const email = normEmail((user && user.email) || (jwtPayload && jwtPayload.email) || '');
        if (uid) {
          return { id: String(uid), email };
        }
      }
    } catch (_) {}
    return null;
  }

  async function resolveCurrentUserAsync() {
    const sb = resolveSupabaseClient();
    if (sb && sb.auth) {
      try {
        if (typeof sb.auth.getUser === 'function') {
          const { data, error } = await sb.auth.getUser();
          if (!error && data && data.user && data.user.id) {
            return {
              id: String(data.user.id),
              email: normEmail(data.user.email)
            };
          }
        }
      } catch (_) {}

      try {
        if (typeof sb.auth.getSession === 'function') {
          const { data, error } = await sb.auth.getSession();
          const sessUser = data && data.session && data.session.user;
          if (!error && sessUser && sessUser.id) {
            return {
              id: String(sessUser.id),
              email: normEmail(sessUser.email)
            };
          }
        }
      } catch (_) {}
    }

    return readUserFromLocalAuthToken();
  }

  // --- Правила фильтрации ключей localStorage ---
  function isExcludedStorageKey(key) {
    if (!key || typeof key !== 'string') return true;
    if (/auth-token/i.test(key)) return true;
    if (/^sb-.*-auth/i.test(key)) return true;
    if (/supabase\.auth/i.test(key)) return true;
    if (key.startsWith('sy_m21_')) return true;
    if (key === 'sy_m20_delivered_trades_v1') return true;
    if (key === 'GLOBAL_WIPE_ALL' || key === 'so2_global_wipe_ts') return true;
    return false;
  }

  function isVolatileTransientField(fieldName) {
    return /^(lastTick|fps|ping|sessionStart|scrollY|uiTick)$/i.test(fieldName);
  }

  // --- Анализ состояния игры (баланс, инвентарь, значимость прогресса) ---
  function getGameStateRef() {
    if (window.state && typeof window.state === 'object') return window.state;
    if (window.gameState && typeof window.gameState === 'object') return window.gameState;
    if (window.USER_DATA && typeof window.USER_DATA === 'object') return window.USER_DATA;
    return null;
  }

  function findHeaderBalanceEl() {
    const header = document.querySelector('body > header') || document.querySelector('header');
    if (!header) return null;
    const nodes = header.querySelectorAll('span, strong, b, div, button');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (el.children.length > 0) continue;
      if (el.closest('[class*="live"], [id*="live"], [class*="ticker"], [id*="ticker"], [class*="feed"], [id*="feed"], [class*="marquee"], [id*="marquee"], #sy-m20-overlay')) {
        continue;
      }
      const txt = (el.textContent || '').trim();
      if (/^[\d\s.,]+\s*G$/i.test(txt)) return el;
    }
    return null;
  }

  function extractGoldFromObject(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    for (let i = 0; i < GOLD_FIELDS.length; i++) {
      const k = GOLD_FIELDS[i];
      if (k in obj && (typeof obj[k] === 'number' || typeof obj[k] === 'string')) {
        return roundGold(parseGoldNumber(obj[k]));
      }
    }
    if (obj.state && typeof obj.state === 'object') {
      const nested = extractGoldFromObject(obj.state);
      if (nested !== null) return nested;
    }
    if (obj.profile && typeof obj.profile === 'object') {
      const nested = extractGoldFromObject(obj.profile);
      if (nested !== null) return nested;
    }
    return null;
  }

  function extractInvCountFromObject(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return 0;
    let maxCount = 0;
    for (let i = 0; i < INV_FIELDS.length; i++) {
      const k = INV_FIELDS[i];
      if (Array.isArray(obj[k]) && obj[k].length > maxCount) {
        maxCount = obj[k].length;
      }
    }
    if (obj.state && typeof obj.state === 'object') {
      maxCount = Math.max(maxCount, extractInvCountFromObject(obj.state));
    }
    if (obj.profile && typeof obj.profile === 'object') {
      maxCount = Math.max(maxCount, extractInvCountFromObject(obj.profile));
    }
    return maxCount;
  }

  function isDirectStateSaveFormat(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    const hasGold = GOLD_FIELDS.some((k) => k in obj && typeof obj[k] === 'number');
    const hasInv = INV_FIELDS.some((k) => k in obj && Array.isArray(obj[k]));
    const hasStorageJsonStrings = Object.keys(obj).some(
      (k) => k !== META_KEY && typeof obj[k] === 'string' && (obj[k].trim().startsWith('{') || obj[k].trim().startsWith('['))
    );
    return (hasGold || hasInv) && !hasStorageJsonStrings;
  }

  function analyzeSaveDataMap(saveMap) {
    let gold = null;
    let invCount = 0;
    let keysCount = 0;
    let meta = null;

    if (!saveMap || typeof saveMap !== 'object' || Array.isArray(saveMap)) {
      return { gold: null, invCount: 0, keysCount: 0, meta: null, isDirectState: false };
    }

    if (saveMap[META_KEY] && typeof saveMap[META_KEY] === 'object') {
      meta = saveMap[META_KEY];
    }

    if (isDirectStateSaveFormat(saveMap)) {
      gold = extractGoldFromObject(saveMap);
      invCount = extractInvCountFromObject(saveMap);
      keysCount = Object.keys(saveMap).filter((k) => k !== META_KEY).length;
      return { gold, invCount, keysCount, meta, isDirectState: true };
    }

    const keys = Object.keys(saveMap);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === META_KEY || isExcludedStorageKey(k)) continue;
      keysCount += 1;
      const rawVal = saveMap[k];
      const parsed = typeof rawVal === 'string' ? safeParseJson(rawVal, null) : rawVal;
      if (parsed && typeof parsed === 'object') {
        const g = extractGoldFromObject(parsed);
        if (g !== null && (gold === null || g > gold || /state|save|user|profile|standoff|so2/i.test(k))) {
          if (gold === null || /state|save|user|profile/i.test(k)) gold = g;
        }
        const c = extractInvCountFromObject(parsed);
        if (c > invCount) invCount = c;
      } else if (Array.isArray(parsed)) {
        if (/inv|skin|item/i.test(k) && parsed.length > invCount) invCount = parsed.length;
      }
    }

    return { gold, invCount, keysCount, meta, isDirectState: false };
  }

  function buildCanonicalHashFromMap(saveMap, fallbackGold) {
    if (!saveMap || typeof saveMap !== 'object') {
      return fnv1aHash(`empty|${roundGold(fallbackGold)}`);
    }
    const keys = Object.keys(saveMap)
      .filter((k) => k !== META_KEY && !isExcludedStorageKey(k))
      .sort();

    const parts = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = saveMap[k];
      if (typeof v === 'string') {
        const parsed = safeParseJson(v, null);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const filtered = {};
          const pKeys = Object.keys(parsed).sort();
          for (let j = 0; j < pKeys.length; j++) {
            const pk = pKeys[j];
            if (!isVolatileTransientField(pk)) filtered[pk] = parsed[pk];
          }
          parts.push(`${k}=${JSON.stringify(filtered)}`);
          continue;
        }
        parts.push(`${k}=${v}`);
      } else {
        parts.push(`${k}=${JSON.stringify(v)}`);
      }
    }
    parts.push(`__g=${roundGold(fallbackGold)}`);
    return fnv1aHash(parts.join('||'));
  }

  function collectLocalSnapshot() {
    const saveMap = {};
    let keysCount = 0;

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (isExcludedStorageKey(key)) continue;
        const val = localStorage.getItem(key);
        if (val == null || val.length > MAX_KEY_BYTES) continue;
        saveMap[key] = val;
        keysCount += 1;
      }
    } catch (_) {}

    const analyzed = analyzeSaveDataMap(saveMap);
    const gs = getGameStateRef();

    let liveGold = null;
    if (gs && typeof gs.gold === 'number' && Number.isFinite(gs.gold)) {
      liveGold = roundGold(gs.gold);
    } else if (typeof window.gold === 'number' && Number.isFinite(window.gold)) {
      liveGold = roundGold(window.gold);
    } else if (analyzed.gold !== null) {
      liveGold = analyzed.gold;
    } else {
      const balEl = findHeaderBalanceEl();
      if (balEl) liveGold = roundGold(parseGoldNumber(balEl.textContent || ''));
    }
    if (liveGold === null) liveGold = 0;

    let liveInvCount = analyzed.invCount;
    if (gs && Array.isArray(gs.inventory)) {
      liveInvCount = Math.max(liveInvCount, gs.inventory.length);
    } else if (Array.isArray(window.inventory)) {
      liveInvCount = Math.max(liveInvCount, window.inventory.length);
    }

    const hash = buildCanonicalHashFromMap(saveMap, liveGold);
    const isFreshDefault = liveInvCount === 0 && liveGold <= DEFAULT_STARTER_GOLD && keysCount <= 3;

    return {
      saveMap,
      keysCount,
      gold: liveGold,
      invCount: liveInvCount,
      hash,
      isFreshDefault
    };
  }

  function parseCloudRow(row) {
    if (!row || typeof row !== 'object') {
      return {
        exists: false,
        gold: null,
        saveMap: {},
        keysCount: 0,
        invCount: 0,
        updatedAt: 0,
        metaTs: 0,
        clientId: '',
        hash: '',
        isEmpty: true,
        isStarterDefault: false,
        saveDataGold: null
      };
    }

    const rawGold = row.gold != null && row.gold !== '' ? roundGold(parseGoldNumber(row.gold)) : null;
    let rawSave = row.save_data;
    if (typeof rawSave === 'string') {
      rawSave = safeParseJson(rawSave, {});
    }
    if (!rawSave || typeof rawSave !== 'object' || Array.isArray(rawSave)) {
      rawSave = {};
    }

    const analyzed = analyzeSaveDataMap(rawSave);
    const meta = analyzed.meta || {};
    const rowTs = parseIsoTs(row.updated_at);
    const metaTs = Number(meta.updatedAt) || 0;
    const updatedAt = Math.max(rowTs, metaTs);
    const clientId = String(meta.clientId || '');

    const cleanMap = {};
    const rawKeys = Object.keys(rawSave);
    for (let i = 0; i < rawKeys.length; i++) {
      const k = rawKeys[i];
      if (k === META_KEY || isExcludedStorageKey(k)) continue;
      cleanMap[k] = rawSave[k];
    }

    const effectiveGold = rawGold !== null ? rawGold : (analyzed.gold !== null ? analyzed.gold : 0);
    const isEmpty = analyzed.keysCount === 0 && (rawGold === null || rawGold <= 0);
    const isStarterDefault = analyzed.invCount === 0 && effectiveGold <= DEFAULT_STARTER_GOLD && analyzed.keysCount <= 3;
    const hash = buildCanonicalHashFromMap(cleanMap, effectiveGold);

    return {
      exists: true,
      gold: rawGold,
      saveDataGold: analyzed.gold,
      effectiveGold,
      saveMap: cleanMap,
      isDirectState: analyzed.isDirectState,
      keysCount: analyzed.keysCount,
      invCount: analyzed.invCount,
      updatedAt,
      rowTs,
      metaTs,
      clientId,
      hash,
      isEmpty,
      isStarterDefault
    };
  }

  // --- Работа с таблицей Supabase public.profiles ---
  async function fetchCloudProfile(user) {
    const sb = resolveSupabaseClient();
    if (!sb || !user || !user.id) return { row: null, error: new Error('Нет активной сессии Supabase') };

    const cols = ['gold'];
    if (state.profileCaps.hasSaveData) cols.push('save_data');
    if (state.profileCaps.hasUpdatedAt) cols.push('updated_at');

    for (let attempt = 0; attempt < 3; attempt++) {
      const selectStr = cols.join(', ');
      const { data, error } = await sb
        .from(TABLE_PROFILES)
        .select(selectStr)
        .eq('id', user.id)
        .maybeSingle();

      if (!error) return { row: data || null, error: null };

      const msg = String(error.message || '');
      if (/updated_at/i.test(msg) && cols.includes('updated_at')) {
        state.profileCaps.hasUpdatedAt = false;
        cols.splice(cols.indexOf('updated_at'), 1);
        continue;
      }
      if (/save_data/i.test(msg) && cols.includes('save_data')) {
        state.profileCaps.hasSaveData = false;
        cols.splice(cols.indexOf('save_data'), 1);
        continue;
      }
      return { row: null, error };
    }

    return { row: null, error: new Error('Не удалось прочитать таблицу profiles') };
  }

  async function upsertCloudProfile(user, snapshot, explicitTs) {
    const sb = resolveSupabaseClient();
    if (!sb || !user || !user.id) return { ok: false, error: new Error('Нет активной сессии') };

    const ts = explicitTs || Date.now();
    const savePayload = Object.assign({}, snapshot.saveMap, {
      [META_KEY]: {
        updatedAt: ts,
        clientId: tabInstanceId,
        gold: snapshot.gold,
        invCount: snapshot.invCount
      }
    });

    const payload = { id: user.id };
    if (state.profileCaps.hasEmail && user.email) payload.email = user.email;
    payload.gold = state.profileCaps.integerGoldOnly ? Math.floor(snapshot.gold) : roundGold(snapshot.gold);
    if (state.profileCaps.hasSaveData) {
      payload.save_data = state.profileCaps.stringSaveDataOnly ? JSON.stringify(savePayload) : savePayload;
    }
    if (state.profileCaps.hasUpdatedAt) {
      payload.updated_at = new Date(ts).toISOString();
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      const { data, error } = await sb
        .from(TABLE_PROFILES)
        .upsert(payload, { onConflict: 'id' })
        .select(state.profileCaps.hasUpdatedAt ? 'gold, updated_at' : 'gold')
        .maybeSingle();

      if (!error) {
        const serverTs = data && data.updated_at ? parseIsoTs(data.updated_at) : 0;
        const confirmedTs = Math.max(serverTs, ts);
        return { ok: true, ts: confirmedTs, metaTs: ts, gold: payload.gold };
      }

      const msg = String(error.message || '');
      if (/invalid input syntax for type (bigint|integer|smallint)/i.test(msg) && !state.profileCaps.integerGoldOnly) {
        state.profileCaps.integerGoldOnly = true;
        payload.gold = Math.floor(snapshot.gold);
        continue;
      }
      if (/email/i.test(msg) && /column/i.test(msg) && 'email' in payload) {
        state.profileCaps.hasEmail = false;
        delete payload.email;
        continue;
      }
      if (/updated_at/i.test(msg) && /column/i.test(msg) && 'updated_at' in payload) {
        state.profileCaps.hasUpdatedAt = false;
        delete payload.updated_at;
        continue;
      }
      if (/save_data/i.test(msg) && /column/i.test(msg) && 'save_data' in payload) {
        state.profileCaps.hasSaveData = false;
        delete payload.save_data;
        continue;
      }
      if (/save_data/i.test(msg) && /type text/i.test(msg) && !state.profileCaps.stringSaveDataOnly) {
        state.profileCaps.stringSaveDataOnly = true;
        payload.save_data = JSON.stringify(savePayload);
        continue;
      }

      console.warn('[Module21] Ошибка upsert profiles:', error);
      return { ok: false, error };
    }

    return { ok: false, error: new Error('Не удалось сохранить профиль в profiles') };
  }

  // --- Применение облачного снимка в localStorage и горячее обновление UI ---
  function mutateObjectInPlace(target, source) {
    if (!target || typeof target !== 'object' || !source || typeof source !== 'object') return;
    const keys = Object.keys(source);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === META_KEY) continue;
      if (Array.isArray(source[k]) && Array.isArray(target[k])) {
        target[k].length = 0;
        for (let j = 0; j < source[k].length; j++) target[k].push(source[k][j]);
      } else {
        target[k] = source[k];
      }
    }
  }

  function applyGoldToLiveMemoryAndHeader(targetGold) {
    const cleanGold = roundGold(targetGold);
    const gs = getGameStateRef();
    if (gs) gs.gold = cleanGold;
    if (typeof window.gold === 'number') window.gold = cleanGold;

    const balEl = findHeaderBalanceEl();
    if (balEl) {
      const hadG = /g$/i.test((balEl.textContent || '').trim());
      balEl.textContent = hadG ? `${fmtGold(cleanGold)} G` : fmtGold(cleanGold);
    }

    const marketBal = document.getElementById('sy-m20-balance-val');
    if (marketBal) marketBal.textContent = `${fmtGold(cleanGold)} G`;
  }

  function patchStateObjectGoldInStorage(targetGold) {
    const cleanGold = roundGold(targetGold);
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (isExcludedStorageKey(k)) continue;
        const parsed = safeParseJson(localStorage.getItem(k), null);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
        let touched = false;
        if (typeof parsed.gold === 'number') {
          parsed.gold = cleanGold;
          touched = true;
        }
        if (parsed.state && typeof parsed.state === 'object' && typeof parsed.state.gold === 'number') {
          parsed.state.gold = cleanGold;
          touched = true;
        }
        if (touched) {
          localStorage.setItem(k, JSON.stringify(parsed));
        }
      }
    } catch (_) {}
  }

  function refreshHostUI() {
    state.isRefreshingUI = true;
    try {
      if (typeof window.loadState === 'function') {
        try { window.loadState(); } catch (_) {}
      } else if (typeof window.loadGame === 'function') {
        try { window.loadGame(); } catch (_) {}
      }
      if (typeof state.originals.renderHeader === 'function') {
        try { state.originals.renderHeader(); } catch (_) {}
      } else if (typeof window.renderHeader === 'function') {
        try { window.renderHeader(); } catch (_) {}
      }
      if (typeof state.originals.renderInventory === 'function') {
        try { state.originals.renderInventory(); } catch (_) {}
      } else if (typeof window.renderInventory === 'function') {
        try { window.renderInventory(); } catch (_) {}
      }
      if (typeof window.renderProfile === 'function') {
        try { window.renderProfile(); } catch (_) {}
      }
      if (typeof window.updateUI === 'function') {
        try { window.updateUI(); } catch (_) {}
      }
      if (window.SO2Market && typeof window.SO2Market.refresh === 'function') {
        try { window.SO2Market.refresh(); } catch (_) {}
      }
      try {
        window.dispatchEvent(new CustomEvent('so2:cloud-synced', { detail: { ts: Date.now() } }));
      } catch (_) {}
    } finally {
      state.isRefreshingUI = false;
    }
  }

  function applyCloudSnapshot(cloud, user, showNotification = true) {
    state.isApplyingCloud = true;
    try {
      const targetGold =
        cloud.gold !== null && (cloud.saveDataGold === null || cloud.gold > cloud.saveDataGold || cloud.keysCount === 0)
          ? cloud.gold
          : (cloud.saveDataGold !== null ? cloud.saveDataGold : (cloud.gold !== null ? cloud.gold : 0));

      let primaryStateObj = null;

      if (cloud.isDirectState) {
        primaryStateObj = cloud.saveMap;
        // Обновляем существующий основной ключ состояния в localStorage, если он есть
        let updatedExisting = false;
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (isExcludedStorageKey(k)) continue;
          const parsed = safeParseJson(localStorage.getItem(k), null);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && ('gold' in parsed || 'inventory' in parsed)) {
            const merged = Object.assign({}, parsed, cloud.saveMap, { gold: targetGold });
            localStorage.setItem(k, JSON.stringify(merged));
            primaryStateObj = merged;
            updatedExisting = true;
            break;
          }
        }
        if (!updatedExisting) {
          localStorage.setItem('standoff_you_state', JSON.stringify(Object.assign({}, cloud.saveMap, { gold: targetGold })));
        }
      } else {
        // Удаляем старые игровые ключи, которых больше нет в облачном снимке (auth-token и sy_m21_* не трогаем)
        const existingKeys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!isExcludedStorageKey(k)) existingKeys.push(k);
        }
        for (let i = 0; i < existingKeys.length; i++) {
          const k = existingKeys[i];
          if (!(k in cloud.saveMap)) {
            try { localStorage.removeItem(k); } catch (_) {}
          }
        }

        // Записываем ключи из облака в localStorage
        const cloudKeys = Object.keys(cloud.saveMap);
        for (let i = 0; i < cloudKeys.length; i++) {
          const k = cloudKeys[i];
          if (isExcludedStorageKey(k)) continue;
          const rawVal = cloud.saveMap[k];
          const strVal = typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal);
          try {
            localStorage.setItem(k, strVal);
          } catch (err) {
            console.warn('[Module21] Не удалось записать ключ localStorage:', k, err);
          }

          const parsed = safeParseJson(strVal, null);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            if (('gold' in parsed || 'inventory' in parsed) && !primaryStateObj) {
              primaryStateObj = parsed;
            }
          }
        }
      }

      // Приводим gold внутри localStorage к актуальному облачному значению (важно после оффлайн-продажи на Рынке)
      patchStateObjectGoldInStorage(targetGold);

      // Синхронизируем объекты в оперативной памяти игры
      const gs = getGameStateRef();
      if (gs && primaryStateObj) {
        mutateObjectInPlace(gs, primaryStateObj);
        if (primaryStateObj.state && typeof primaryStateObj.state === 'object') {
          mutateObjectInPlace(gs, primaryStateObj.state);
        }
      }
      if (primaryStateObj && Array.isArray(primaryStateObj.inventory) && Array.isArray(window.inventory)) {
        window.inventory.length = 0;
        for (let i = 0; i < primaryStateObj.inventory.length; i++) {
          window.inventory.push(primaryStateObj.inventory[i]);
        }
      }

      applyGoldToLiveMemoryAndHeader(targetGold);
      refreshHostUI();
      applyGoldToLiveMemoryAndHeader(targetGold);

      const postSnap = collectLocalSnapshot();
      state.lastAppliedHash = postSnap.hash;
      state.lastSyncedAt = Date.now();
      setActiveOwner(user.id);
      saveUserMeta(user.id, {
        hasSynced: true,
        localMutationTs: cloud.updatedAt || Date.now(),
        lastSyncedCloudTs: cloud.updatedAt || Date.now(),
        lastCloudMetaTs: cloud.metaTs || 0,
        lastSyncedHash: postSnap.hash,
        lastKnownCloudGold: cloud.gold !== null ? cloud.gold : targetGold
      });

      if (showNotification) notifySynced();
    } finally {
      state.isApplyingCloud = false;
    }
  }

  function applyCloudGoldOnly(newGold, cloudTs, user) {
    state.isApplyingCloud = true;
    try {
      patchStateObjectGoldInStorage(newGold);
      applyGoldToLiveMemoryAndHeader(newGold);
      refreshHostUI();
      applyGoldToLiveMemoryAndHeader(newGold);

      const postSnap = collectLocalSnapshot();
      state.lastAppliedHash = postSnap.hash;
      state.lastSyncedAt = Date.now();
      saveUserMeta(user.id, {
        hasSynced: true,
        lastSyncedCloudTs: cloudTs || Date.now(),
        lastSyncedHash: postSnap.hash,
        lastKnownCloudGold: newGold
      });
      notifySynced();
    } finally {
      state.isApplyingCloud = false;
    }
  }

  function applyCloudWipeLocally(cloudTs, user) {
    state.isApplyingCloud = true;
    try {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!isExcludedStorageKey(k)) toRemove.push(k);
      }
      for (let i = 0; i < toRemove.length; i++) {
        try { localStorage.removeItem(toRemove[i]); } catch (_) {}
      }

      const gs = getGameStateRef();
      if (gs) {
        gs.gold = 0;
        if (Array.isArray(gs.inventory)) gs.inventory.length = 0;
      }
      if (typeof window.gold === 'number') window.gold = 0;
      if (Array.isArray(window.inventory)) window.inventory.length = 0;

      applyGoldToLiveMemoryAndHeader(0);
      refreshHostUI();

      const snap = collectLocalSnapshot();
      state.lastAppliedHash = snap.hash;
      state.lastSyncedAt = Date.now();
      saveUserMeta(user.id, {
        hasSynced: true,
        localMutationTs: cloudTs || Date.now(),
        lastSyncedCloudTs: cloudTs || Date.now(),
        lastCloudMetaTs: 0,
        lastSyncedHash: snap.hash,
        lastKnownCloudGold: 0
      });
      notifySynced();
    } finally {
      state.isApplyingCloud = false;
    }
  }

  // --- Умное разрешение конфликтов (ПК vs Телефон) ---
  function evaluateConflict(localSnap, cloud, meta, sameOwner) {
    // 1. Облако полностью пустое — записываем текущий локальный прогресс в profiles
    if (!cloud.exists || cloud.isEmpty) {
      // Исключение: если это устройство уже синхронизировалось раньше и облако очистилось НОВЕЕ последнего локального изменения (GLOBAL WIPE)
      if (
        cloud.exists &&
        meta.hasSynced &&
        sameOwner &&
        cloud.updatedAt > 0 &&
        cloud.updatedAt > meta.localMutationTs + TS_TOLERANCE_MS &&
        cloud.gold === 0 &&
        cloud.keysCount === 0
      ) {
        return 'pull_wipe';
      }
      return 'push';
    }

    // 2. Обнаружено внешнее изменение profiles.gold (например, продажа на Рынке, пока игрок был оффлайн)
    if (
      sameOwner &&
      meta.hasSynced &&
      cloud.gold !== null &&
      cloud.saveDataGold !== null &&
      cloud.gold !== cloud.saveDataGold &&
      meta.lastKnownCloudGold !== null &&
      cloud.gold !== meta.lastKnownCloudGold &&
      cloud.metaTs === meta.lastCloudMetaTs
    ) {
      return 'pull_gold_only';
    }

    // 3. Совпадение хэша — данные полностью идентичны
    if (localSnap.hash === cloud.hash) {
      return 'noop';
    }

    // 4. Вход другого аккаунта на этом же устройстве — никогда не затираем чужое облако
    if (!sameOwner && !cloud.isEmpty) {
      return 'pull';
    }

    // 5. Первый запуск модуля на этом устройстве для данного аккаунта
    if (!meta.hasSynced) {
      // Локальный аккаунт свежий/пустой (например, 100 000 G на новом ПК), а в облаке есть прогресс (5 000 000 G)
      if (localSnap.isFreshDefault && !cloud.isEmpty) {
        return 'pull';
      }
      // Обратная ситуация: в облаке остался свежий пустой профиль, а локально уже набит склад/баланс
      if (!localSnap.isFreshDefault && cloud.isStarterDefault && (localSnap.invCount > cloud.invCount || localSnap.gold > cloud.effectiveGold)) {
        return 'push';
      }
      // Если в облаке уже есть непустой склад или баланс выше локального — приоритет у облака
      if (cloud.invCount > localSnap.invCount || cloud.effectiveGold > localSnap.gold) {
        return 'pull';
      }
      if (localSnap.invCount > cloud.invCount || localSnap.gold > cloud.effectiveGold) {
        return 'push';
      }
      return cloud.updatedAt > 0 ? 'pull' : 'push';
    }

    // 6. Оба устройства уже синхронизировались: сравниваем временные метки
    const localTs = meta.localMutationTs || 0;
    const cloudTs = cloud.updatedAt || 0;

    if (cloudTs > localTs + TS_TOLERANCE_MS && cloud.clientId !== tabInstanceId) {
      return 'pull';
    }
    if (localTs > cloudTs + TS_TOLERANCE_MS) {
      return 'push';
    }

    // 7. Ничья по времени — защищаем более богатый прогресс
    const localScore = localSnap.gold + localSnap.invCount * 10000;
    const cloudScore = cloud.effectiveGold + cloud.invCount * 10000;
    return cloudScore >= localScore ? 'pull' : 'push';
  }

  // --- Основные циклы синхронизации ---
  async function syncWithCloud(reason = 'auto') {
    if (state.isPulling || state.isApplyingCloud || state.isWiping) return;
    if (state.syncPromise) return state.syncPromise;

    state.syncPromise = (async () => {
      const user = await resolveCurrentUserAsync();
      if (!user || !user.id) {
        if (state.user) {
          teardownRealtimeChannel();
          state.user = null;
          state.initialSyncDoneFor = null;
        }
        return;
      }

      const switchedAccount = state.user && state.user.id !== user.id;
      if (switchedAccount) {
        state.initialSyncDoneFor = null;
        teardownRealtimeChannel();
      }
      state.user = user;

      // Проверяем сигнал GLOBAL_WIPE_ALL из localStorage / window
      if (checkPendingGlobalWipeFlag()) {
        await pushCloudWipe('flag');
        return;
      }

      state.isPulling = true;
      try {
        const { row, error } = await fetchCloudProfile(user);
        if (error) {
          console.warn('[Module21] Ошибка чтения облачного профиля:', error.message || error);
          return;
        }

        const cloud = parseCloudRow(row);
        const localSnap = collectLocalSnapshot();
        const meta = loadUserMeta(user.id);
        const activeOwner = getActiveOwner();
        const sameOwner = !activeOwner || activeOwner === user.id;

        const action = evaluateConflict(localSnap, cloud, meta, sameOwner);

        if (action === 'pull_wipe') {
          applyCloudWipeLocally(cloud.updatedAt, user);
        } else if (action === 'pull_gold_only') {
          applyCloudGoldOnly(cloud.gold, cloud.updatedAt, user);
        } else if (action === 'pull') {
          applyCloudSnapshot(cloud, user, reason !== 'silent_noop');
        } else if (action === 'push') {
          const ts = Date.now();
          const up = await upsertCloudProfile(user, localSnap, ts);
          if (up.ok) {
            state.lastAppliedHash = localSnap.hash;
            state.lastSyncedAt = Date.now();
            setActiveOwner(user.id);
            saveUserMeta(user.id, {
              hasSynced: true,
              localMutationTs: up.ts,
              lastSyncedCloudTs: up.ts,
              lastCloudMetaTs: up.metaTs,
              lastSyncedHash: localSnap.hash,
              lastKnownCloudGold: up.gold
            });
          }
        } else {
          // noop — состояние идентично, только фиксируем метаданные
          state.lastAppliedHash = localSnap.hash;
          setActiveOwner(user.id);
          if (!meta.hasSynced || (cloud.gold !== null && cloud.gold !== meta.lastKnownCloudGold)) {
            saveUserMeta(user.id, {
              hasSynced: true,
              lastSyncedCloudTs: cloud.updatedAt || meta.lastSyncedCloudTs,
              lastCloudMetaTs: cloud.metaTs || meta.lastCloudMetaTs,
              lastSyncedHash: localSnap.hash,
              lastKnownCloudGold: cloud.gold !== null ? cloud.gold : localSnap.gold
            });
          }
        }

        state.initialSyncDoneFor = user.id;
        ensureRealtimeChannel(user);
      } finally {
        state.isPulling = false;
        state.syncPromise = null;
      }
    })();

    return state.syncPromise;
  }

  async function pushLocalChanges(force = false) {
    if (state.isApplyingCloud || state.isRefreshingUI || state.isWiping) return;

    const user = state.user || (await resolveCurrentUserAsync());
    if (!user || !user.id) return;
    state.user = user;

    // Не позволяем свежему устройству перезаписать облако до завершения первой сверки!
    if (state.initialSyncDoneFor !== user.id) {
      await syncWithCloud('before_push');
      return;
    }

    if (state.isPushing) {
      state.pushQueued = true;
      return;
    }

    const snap = collectLocalSnapshot();
    const meta = loadUserMeta(user.id);
    if (!force && snap.hash === meta.lastSyncedHash && snap.hash === state.lastAppliedHash) {
      return;
    }

    state.isPushing = true;
    const mutationTs = Date.now();
    saveUserMeta(user.id, {
      localMutationTs: mutationTs,
      hasSynced: true
    });
    setActiveOwner(user.id);

    try {
      const up = await upsertCloudProfile(user, snap, mutationTs);
      if (up.ok) {
        state.lastAppliedHash = snap.hash;
        state.lastSyncedAt = Date.now();
        saveUserMeta(user.id, {
          hasSynced: true,
          localMutationTs: up.ts,
          lastSyncedCloudTs: up.ts,
          lastCloudMetaTs: up.metaTs,
          lastSyncedHash: snap.hash,
          lastKnownCloudGold: up.gold
        });
      }
    } finally {
      state.isPushing = false;
      if (state.pushQueued) {
        state.pushQueued = false;
        scheduleSavePush(200);
      }
    }
  }

  // --- Совместимость с GLOBAL_WIPE_ALL ---
  function getCurrentWipeSignature() {
    try {
      if (window.GLOBAL_WIPE_ALL === true) return 'win_flag_true';
      const lsWipe = localStorage.getItem('GLOBAL_WIPE_ALL');
      if (lsWipe && lsWipe !== '0' && lsWipe !== 'false') return `ls_${lsWipe}`;
      const tsWipe = localStorage.getItem('so2_global_wipe_ts');
      if (tsWipe && tsWipe !== '0') return `ts_${tsWipe}`;
    } catch (_) {}
    return '';
  }

  function checkPendingGlobalWipeFlag() {
    const sig = getCurrentWipeSignature();
    if (!sig) return false;
    try {
      const handled = localStorage.getItem(LS_WIPE_HANDLED) || '';
      if (handled === sig) return false;
      return true;
    } catch (_) {
      return false;
    }
  }

  async function pushCloudWipe(source = 'manual') {
    if (state.isWiping) return false;
    const sb = resolveSupabaseClient();
    const user = state.user || (await resolveCurrentUserAsync());
    if (!sb || !user || !user.id) return false;

    state.isWiping = true;
    clearTimeout(state.savePushTimer);
    clearTimeout(state.passiveCheckTimer);

    try {
      const now = Date.now();
      const payload = {
        id: user.id,
        gold: 0
      };
      if (state.profileCaps.hasEmail && user.email) payload.email = user.email;
      if (state.profileCaps.hasSaveData) {
        payload.save_data = state.profileCaps.stringSaveDataOnly ? '{}' : {};
      }
      if (state.profileCaps.hasUpdatedAt) {
        payload.updated_at = new Date(now).toISOString();
      }

      const { data, error } = await sb
        .from(TABLE_PROFILES)
        .upsert(payload, { onConflict: 'id' })
        .select(state.profileCaps.hasUpdatedAt ? 'gold, updated_at' : 'gold')
        .maybeSingle();

      if (error) {
        console.warn('[Module21] Ошибка очистки облака при GLOBAL_WIPE_ALL:', error.message || error);
        return false;
      }

      const serverTs = data && data.updated_at ? parseIsoTs(data.updated_at) : 0;
      const confirmedTs = Math.max(serverTs, now);
      const sig = getCurrentWipeSignature();
      if (sig) {
        try { localStorage.setItem(LS_WIPE_HANDLED, sig); } catch (_) {}
      }

      const snap = collectLocalSnapshot();
      state.lastAppliedHash = snap.hash;
      saveUserMeta(user.id, {
        hasSynced: true,
        localMutationTs: confirmedTs,
        lastSyncedCloudTs: confirmedTs,
        lastCloudMetaTs: 0,
        lastSyncedHash: snap.hash,
        lastKnownCloudGold: 0
      });
      return true;
    } catch (err) {
      console.warn(`[Module21] Исключение при облачном вайпе (${source}):`, err);
      return false;
    } finally {
      state.isWiping = false;
    }
  }

  // --- Планировщики автосохранения ---
  function scheduleSavePush(delayMs = SAVE_DEBOUNCE_MS) {
    if (state.isApplyingCloud || state.isRefreshingUI || state.isWiping) return;
    clearTimeout(state.savePushTimer);
    state.savePushTimer = setTimeout(() => {
      pushLocalChanges(false);
    }, delayMs);
  }

  function schedulePassiveCheck() {
    if (state.isApplyingCloud || state.isRefreshingUI || state.isWiping) return;
    clearTimeout(state.passiveCheckTimer);
    state.passiveCheckTimer = setTimeout(() => {
      if (!state.user || state.initialSyncDoneFor !== state.user.id) return;
      const snap = collectLocalSnapshot();
      if (snap.hash !== state.lastAppliedHash) {
        pushLocalChanges(false);
      }
    }, PASSIVE_DEBOUNCE_MS);
  }

  // --- Перехват родных функций сохранения и рендера ---
  function wrapNativeFunctions() {
    const bindWrapper = (propName, onAfter, origKey) => {
      const current = window[propName];
      if (typeof current !== 'function' || current.__syM21Wrapped) return;
      state.originals[origKey] = current;
      const wrapped = function syM21Wrapped(...args) {
        const result = current.apply(this, args);
        if (!state.isApplyingCloud && !state.isRefreshingUI) {
          try { onAfter(result); } catch (_) {}
        }
        return result;
      };
      wrapped.__syM21Wrapped = true;
      window[propName] = wrapped;
    };

    bindWrapper('saveState', () => scheduleSavePush(SAVE_DEBOUNCE_MS), 'saveState');
    bindWrapper('saveGame', () => scheduleSavePush(SAVE_DEBOUNCE_MS), 'saveGame');
    bindWrapper('renderInventory', () => schedulePassiveCheck(), 'renderInventory');
    bindWrapper('renderHeader', () => schedulePassiveCheck(), 'renderHeader');

    // Перехват глобального вайпа GLOBAL_WIPE_ALL, если он объявлен функцией
    const wipeFn = window.GLOBAL_WIPE_ALL;
    if (typeof wipeFn === 'function' && !wipeFn.__syM21Wrapped) {
      state.originals.globalWipeAll = wipeFn;
      const wrappedWipe = function syM21WipeWrapped(...args) {
        const res = wipeFn.apply(this, args);
        if (res && typeof res.then === 'function') {
          return res.then(async (val) => {
            await pushCloudWipe('GLOBAL_WIPE_ALL');
            return val;
          });
        }
        pushCloudWipe('GLOBAL_WIPE_ALL');
        return res;
      };
      wrappedWipe.__syM21Wrapped = true;
      window.GLOBAL_WIPE_ALL = wrappedWipe;
    }
  }

  // --- Realtime подписка на изменения своей строки в public.profiles ---
  function teardownRealtimeChannel() {
    if (state.realtimeChannel && state.supabase && typeof state.supabase.removeChannel === 'function') {
      try {
        state.supabase.removeChannel(state.realtimeChannel);
      } catch (_) {}
    }
    state.realtimeChannel = null;
    state.realtimeUserId = null;
  }

  function ensureRealtimeChannel(user) {
    const sb = resolveSupabaseClient();
    if (!sb || typeof sb.channel !== 'function' || !user || !user.id) return;
    if (state.realtimeChannel && state.realtimeUserId === user.id) return;

    teardownRealtimeChannel();
    const channelName = `${REALTIME_PREFIX}${user.id.slice(0, 12)}`;
    const ch = sb.channel(channelName);

    ch.on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: TABLE_PROFILES,
        filter: `id=eq.${user.id}`
      },
      (payload) => {
        if (!payload || !payload.new || state.isApplyingCloud || state.isPushing || state.isWiping) return;
        const cloud = parseCloudRow(payload.new);
        if (cloud.clientId && cloud.clientId === tabInstanceId) return;

        const meta = loadUserMeta(user.id);
        const localSnap = collectLocalSnapshot();
        const action = evaluateConflict(localSnap, cloud, meta, true);
        if (action === 'pull_wipe') {
          applyCloudWipeLocally(cloud.updatedAt, user);
        } else if (action === 'pull_gold_only') {
          applyCloudGoldOnly(cloud.gold, cloud.updatedAt, user);
        } else if (action === 'pull') {
          applyCloudSnapshot(cloud, user, true);
        }
      }
    );

    ch.subscribe();
    state.realtimeChannel = ch;
    state.realtimeUserId = user.id;
  }

  // --- Подписка на смену авторизации Supabase Auth ---
  function attachAuthListener() {
    const sb = resolveSupabaseClient();
    if (!sb || !sb.auth || typeof sb.auth.onAuthStateChange !== 'function' || state.authUnsub) return;

    try {
      const res = sb.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') {
          teardownRealtimeChannel();
          state.user = null;
          state.initialSyncDoneFor = null;
          return;
        }
        if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') && session && session.user) {
          const nextId = String(session.user.id);
          if (!state.user || state.user.id !== nextId || state.initialSyncDoneFor !== nextId) {
            state.initialSyncDoneFor = null;
            syncWithCloud('auth_event');
          }
        }
      });
      if (res && res.data && res.data.subscription) {
        state.authUnsub = res.data.subscription;
      }
    } catch (_) {}
  }

  // --- Фоновые события и периодическая сверка раз в 10 секунд ---
  function bindLifecycleListeners() {
    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        pushLocalChanges(false);
      } else if (document.visibilityState === 'visible') {
        wrapNativeFunctions();
        syncWithCloud('visible');
      }
    });

    window.addEventListener('focus', () => {
      if (!document.hidden && Date.now() - state.lastSyncedAt > 2500) {
        syncWithCloud('focus');
      }
    });

    window.addEventListener('pagehide', () => {
      pushLocalChanges(false);
    });

    window.addEventListener('storage', (e) => {
      if (!e || !e.key) return;
      if (e.key === 'GLOBAL_WIPE_ALL' || e.key === 'so2_global_wipe_ts') {
        pushCloudWipe('storage_wipe');
        return;
      }
      if (/auth-token/i.test(e.key)) {
        state.initialSyncDoneFor = null;
        syncWithCloud('storage_auth');
      }
    });

    window.addEventListener('GLOBAL_WIPE_ALL', () => {
      pushCloudWipe('event_GLOBAL_WIPE_ALL');
    });

    window.addEventListener('so2:global-wipe', () => {
      pushCloudWipe('event_so2_global_wipe');
    });

    if (!state.pollTimer) {
      state.pollTimer = setInterval(() => {
        if (document.hidden) return;
        wrapNativeFunctions();
        if (!state.supabase) {
          const sb = resolveSupabaseClient();
          if (sb) {
            state.supabase = sb;
            attachAuthListener();
          }
        }
        syncWithCloud('interval');
      }, SYNC_INTERVAL_MS);
    }
  }

  // --- Инициализация модуля ---
  function initWithSupabaseRetry() {
    wrapNativeFunctions();
    const sb = resolveSupabaseClient();
    if (!sb) {
      if (state.sbRetryCount < MAX_SB_RETRIES && !state.sbRetryTimer) {
        state.sbRetryCount += 1;
        state.sbRetryTimer = setTimeout(() => {
          state.sbRetryTimer = null;
          initWithSupabaseRetry();
        }, 800);
      }
      return;
    }

    state.supabase = sb;
    attachAuthListener();
    syncWithCloud('boot');
  }

  function boot() {
    if (state.booted) return;
    state.booted = true;
    wrapNativeFunctions();
    bindLifecycleListeners();
    initWithSupabaseRetry();
  }

  // --- Публичный API для отладки и интеграции с админкой / GLOBAL_WIPE_ALL ---
  window.SO2CloudSync = {
    syncNow: () => syncWithCloud('manual'),
    pushNow: () => pushLocalChanges(true),
    pullNow: async () => {
      const user = state.user || (await resolveCurrentUserAsync());
      if (!user) return false;
      const { row } = await fetchCloudProfile(user);
      if (!row) return false;
      applyCloudSnapshot(parseCloudRow(row), user, true);
      return true;
    },
    wipeCloud: () => pushCloudWipe('api'),
    getStatus: () => ({
      userId: state.user ? state.user.id : null,
      email: state.user ? state.user.email : null,
      initialSyncDone: Boolean(state.user && state.initialSyncDoneFor === state.user.id),
      realtimeConnected: Boolean(state.realtimeChannel),
      lastSyncedAt: state.lastSyncedAt,
      lastAppliedHash: state.lastAppliedHash
    })
  };
  window.Module21 = window.SO2CloudSync;

  if (document.readyState === 'complete') {
    setTimeout(boot, 150);
  } else {
    window.addEventListener('load', () => setTimeout(boot, 150), { once: true });
  }
})();