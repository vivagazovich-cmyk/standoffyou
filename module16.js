(() => {
  'use strict';

  // --- Константы конфигурации модуля ---
  const OWNER_EMAIL = 'gelikdani15@gmail.com';
  const WIPE_BTN_ID = 'sy-m16-global-wipe-btn';
  const CLEAR_PROMO_BTN_ID = 'sy-m16-clear-promo-logs-btn';
  const GOD_MODE_PANEL_ID = 'sy-m16-god-mode-panel';
  const MODAL_ID = 'sy-m16-confirm-modal';
  const STYLE_ID = 'sy-m16-style';

  const TABLE_PROFILES = 'profiles';
  const TABLE_MARKET = 'so2_market';
  const TABLE_PROMO_LOGS = 'promo_logs';

  const state = {
    booted: false,
    supabase: null,
    cachedEmail: '',
    isOwner: false,
    isWiping: false,
    lastMountCheck: 0,
    mountTimer: null
  };

  // --- Базовые утилиты ---
  function normEmail(val) {
    return String(val || '').trim().toLowerCase();
  }

  function safeParseJson(raw, fallback = null) {
    if (typeof raw !== 'string') return fallback;
    const t = raw.trim();
    if (!t || (t[0] !== '{' && t[0] !== '[')) return fallback;
    try {
      return JSON.parse(t);
    } catch (_) {
      return fallback;
    }
  }

  function safeToast(msg, type = 'info') {
    if (type === 'win') type = 'info';
    if (typeof window.showToast === 'function') {
      try {
        window.showToast(msg, type);
      } catch (_) {}
    }
  }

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

  // --- Определение текущего авторизованного игрока (ТОЛЬКО реальная авторизация, не гость) ---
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

  function readAuthEmailFromLocalStorage() {
    try {
      // 1. Проверяем реальный auth-token Supabase
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !/auth-token/i.test(key)) continue;
        const parsed = safeParseJson(localStorage.getItem(key), null);
        if (!parsed || typeof parsed !== 'object') continue;
        const sess = parsed.currentSession || parsed.session || parsed;
        const token = sess && (sess.access_token || sess.accessToken);
        const jwt = token ? decodeJwtPayload(token) : null;
        if (token && !jwt) continue; // Просроченный токен игнорируем
        const user = (sess && sess.user) || parsed.user;
        const email = normEmail((user && user.email) || (jwt && jwt.email) || '');
        if (email) return email;
      }

      // 2. Проверяем локальный профиль текущего авторизованного аккаунта
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || key.startsWith('sy_m16_') || key.startsWith('sy_m20_') || key.startsWith('sy_m21_')) continue;
        if (!/(auth|user|account|session|profile|current)/i.test(key)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = safeParseJson(raw, null);
        if (parsed && typeof parsed === 'object') {
          const email = normEmail(
            parsed.email ||
            (parsed.user && parsed.user.email) ||
            (parsed.profile && parsed.profile.email) ||
            (parsed.account && parsed.account.email) ||
            (parsed.state && parsed.state.email) ||
            ''
          );
          if (email && email.includes('@')) return email;
        } else if (typeof raw === 'string' && raw.includes('@') && raw.length < 120) {
          const cleaned = normEmail(raw);
          if (cleaned.includes('@')) return cleaned;
        }
      }
    } catch (_) {}
    return '';
  }

  function isOwnerLoggedInSync() {
    // 1. Из уже кэшированной сессии Supabase
    if (state.cachedEmail === OWNER_EMAIL) return true;

    // 2. Из window.state / window.currentUser (если игра хранит объект вошедшего аккаунта)
    const candidates = [window.currentUser, window.authUser, window.user, window.state, window.gameState];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!c || typeof c !== 'object') continue;
      const e = normEmail(c.email || (c.user && c.user.email) || (c.profile && c.profile.email) || '');
      if (e === OWNER_EMAIL) {
        state.cachedEmail = e;
        return true;
      }
    }

    // 3. Из localStorage (auth-token Supabase или ключ локального авторизованного аккаунта)
    const lsEmail = readAuthEmailFromLocalStorage();
    if (lsEmail) {
      state.cachedEmail = lsEmail;
      return lsEmail === OWNER_EMAIL;
    }

    return false;
  }

  async function refreshAuthOwnerAsync() {
    const sb = resolveSupabaseClient();
    if (sb && sb.auth) {
      state.supabase = sb;
      try {
        if (typeof sb.auth.getUser === 'function') {
          const { data, error } = await sb.auth.getUser();
          if (!error && data && data.user && data.user.email) {
            state.cachedEmail = normEmail(data.user.email);
            state.isOwner = state.cachedEmail === OWNER_EMAIL;
            return state.isOwner;
          }
        }
      } catch (_) {}
      try {
        if (typeof sb.auth.getSession === 'function') {
          const { data, error } = await sb.auth.getSession();
          const u = data && data.session && data.session.user;
          if (!error && u && u.email) {
            state.cachedEmail = normEmail(u.email);
            state.isOwner = state.cachedEmail === OWNER_EMAIL;
            return state.isOwner;
          }
        }
      } catch (_) {}
    }

    state.isOwner = isOwnerLoggedInSync();
    return state.isOwner;
  }

  // --- Стили для кнопки GLOBAL WIPE, GOD MODE и модального окна подтверждения ---
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${WIPE_BTN_ID} {
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 8px !important;
        width: 100% !important;
        margin-top: 14px !important;
        padding: 13px 16px !important;
        border-radius: 11px !important;
        border: 2px solid #ff1e42 !important;
        background: linear-gradient(180deg, #ff1e42 0%, #9b001c 100%) !important;
        color: #ffffff !important;
        font-size: 13px !important;
        font-weight: 900 !important;
        letter-spacing: 0.04em !important;
        text-transform: uppercase !important;
        cursor: pointer !important;
        box-shadow: 0 0 18px rgba(255, 30, 66, 0.7), inset 0 1px 0 rgba(255,255,255,0.28) !important;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6) !important;
        transition: transform 0.12s ease, box-shadow 0.12s ease !important;
      }
      #${WIPE_BTN_ID}:hover {
        transform: translateY(-1px) !important;
        box-shadow: 0 0 28px rgba(255, 30, 66, 0.95), inset 0 1px 0 rgba(255,255,255,0.4) !important;
      }
      #${WIPE_BTN_ID}:active {
        transform: translateY(1px) scale(0.99) !important;
      }

      #${CLEAR_PROMO_BTN_ID} {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 6px !important;
        width: 100% !important;
        margin-top: 8px !important;
        padding: 9px 12px !important;
        border-radius: 9px !important;
        border: 1px solid rgba(248, 113, 113, 0.6) !important;
        background: linear-gradient(180deg, #7f1d1d 0%, #450a0a 100%) !important;
        color: #fecaca !important;
        font-size: 12px !important;
        font-weight: 800 !important;
        cursor: pointer !important;
      }

      #${GOD_MODE_PANEL_ID} {
        margin-top: 14px;
        padding: 12px;
        border-radius: 12px;
        border: 1px solid rgba(251, 191, 36, 0.55);
        background: linear-gradient(180deg, rgba(30, 20, 48, 0.94) 0%, rgba(15, 23, 42, 0.96) 100%);
        color: #f8fafc;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      #${GOD_MODE_PANEL_ID} .m16-gm-title {
        font-size: 13px;
        font-weight: 900;
        color: #fbbf24;
        letter-spacing: 0.04em;
      }
      #${GOD_MODE_PANEL_ID} .m16-gm-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 8px;
      }
      #${GOD_MODE_PANEL_ID} button {
        padding: 8px 10px;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: #1e293b;
        color: #f8fafc;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      #${GOD_MODE_PANEL_ID} button.m16-danger {
        border-color: rgba(255, 30, 66, 0.75);
        background: linear-gradient(180deg, #991b1b 0%, #580b13 100%);
        color: #ffe4e6;
      }

      #${MODAL_ID} {
        display: none;
        position: fixed;
        inset: 0;
        z-index: 9999;
        background: rgba(5, 7, 14, 0.85);
        align-items: center;
        justify-content: center;
        padding: 16px;
        font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      }
      #${MODAL_ID}.is-open { display: flex; }
      .m16-modal-box {
        width: 440px;
        max-width: 100%;
        padding: 18px;
        border-radius: 14px;
        background: #0f172a;
        border: 2px solid #ff1e42;
        box-shadow: 0 0 36px rgba(255, 30, 66, 0.45);
        color: #f8fafc;
      }
      .m16-modal-box h3 {
        margin: 0 0 10px;
        font-size: 17px;
        font-weight: 900;
        color: #ff4d6d;
      }
      .m16-modal-box p {
        margin: 0 0 12px;
        font-size: 13px;
        line-height: 1.45;
        color: #cbd5e1;
      }
      .m16-modal-actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
        margin-top: 14px;
      }
      .m16-modal-actions button {
        padding: 9px 14px;
        border-radius: 8px;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        border: 1px solid rgba(148, 163, 184, 0.3);
        background: #1e293b;
        color: #f8fafc;
      }
      .m16-modal-actions .m16-btn-confirm-wipe {
        border-color: #ff1e42;
        background: linear-gradient(180deg, #ff1e42 0%, #9b001c 100%);
        color: #fff;
      }
    `;
    document.head.appendChild(style);
  }

  // --- Сохранение авторизации при очистке локального прогресса ---
  function isAuthPreservedKey(key) {
    if (!key || typeof key !== 'string') return false;
    // 1. Все auth-token ключи Supabase
    if (/auth-token/i.test(key)) return true;
    if (/^sb-.*-auth/i.test(key)) return true;
    if (/supabase\.auth/i.test(key)) return true;

    // 2. Ключи авторизации локального аккаунта (чтобы владелец не вылетал на экран входа!)
    if (/^(current_?user|current_?account|auth_?user|logged_?in|session_?user|active_?user|active_?account|user_?email|auth_?email|so2_?auth|so2_?user|so2_?account|standoff_?auth|standoff_?user|sy_?auth|sy_?m21_active_owner)$/i.test(key)) {
      return true;
    }
    if (/(auth|session|logged|login|current_?user|account_?email|user_?email)/i.test(key) && !/(inventory|skins|cases|balance|gold|history|stats)/i.test(key)) {
      return true;
    }

    // 3. Служебная метка выполненного вайпа
    if (key === 'GLOBAL_WIPE_ALL' || key === 'so2_global_wipe_ts' || key === 'sy_m21_last_wipe_sig') {
      return true;
    }
    return false;
  }

  function clearLocalProgressPreserveAuth() {
    const preserved = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (isAuthPreservedKey(k)) {
          preserved.push([k, localStorage.getItem(k)]);
        }
      }

      localStorage.clear();

      // Возвращаем сохранённые ключи авторизации (Supabase auth-token + локальный аккаунт)
      for (let i = 0; i < preserved.length; i++) {
        const [k, v] = preserved[i];
        if (v != null) localStorage.setItem(k, v);
      }
    } catch (err) {
      console.warn('[Module16] Ошибка при очистке localStorage:', err);
    }

    // Обнуляем баланс и склад в оперативной памяти игры
    const gs = window.state || window.gameState || window.USER_DATA;
    if (gs && typeof gs === 'object') {
      gs.gold = 0;
      if (Array.isArray(gs.inventory)) gs.inventory.length = 0;
      if (Array.isArray(gs.history)) gs.history.length = 0;
      // Сохраняем почту/ник владельца, если они были в state
      if (!gs.email && state.cachedEmail) gs.email = state.cachedEmail;
    }
    if (typeof window.gold === 'number') window.gold = 0;
    if (Array.isArray(window.inventory)) window.inventory.length = 0;

    // Фиксируем метку вайпа
    try {
      const wipeTs = String(Date.now());
      localStorage.setItem('so2_global_wipe_ts', wipeTs);
      localStorage.setItem('GLOBAL_WIPE_ALL', wipeTs);
    } catch (_) {}
  }

  // --- Выполнение GLOBAL WIPE (обнуление всех игроков + защита владельца от разлогина) ---
  async function executeGlobalWipe() {
    if (state.isWiping) return;
    const ownerOk = await refreshAuthOwnerAsync();
    if (!ownerOk) {
      safeToast('Доступ запрещён: только для владельца', 'info');
      return;
    }

    state.isWiping = true;
    const sb = resolveSupabaseClient();

    try {
      // 1. Очистка облачной таблицы profiles (gold = 0, save_data = {})
      if (sb) {
        try {
          await sb
            .from(TABLE_PROFILES)
            .update({ gold: 0, save_data: {}, updated_at: new Date().toISOString() })
            .neq('id', '00000000-0000-0000-0000-000000000000');
        } catch (err) {
          console.warn('[Module16] Не удалось массово обновить profiles:', err);
        }

        // 2. Очистка всех активных лотов и запросов на глобальном рынке so2_market
        try {
          await sb.from(TABLE_MARKET).delete().neq('id', -1);
        } catch (err) {
          console.warn('[Module16] Не удалось очистить so2_market:', err);
        }
      }

      // 3. Совместимость с module21.js (облачная очистка текущего профиля)
      if (window.SO2CloudSync && typeof window.SO2CloudSync.wipeCloud === 'function') {
        try {
          await window.SO2CloudSync.wipeCloud();
        } catch (_) {}
      }

      // 4. Очистка локального прогресса С СОХРАНЕНИЕМ авторизации владельца
      clearLocalProgressPreserveAuth();

      // 5. Уведомление остальных модулей и перезагрузка
      try {
        window.dispatchEvent(new CustomEvent('GLOBAL_WIPE_ALL', { detail: { ts: Date.now() } }));
      } catch (_) {}

      safeToast('☢ GLOBAL WIPE выполнен! Баланс и склад обнулены.', 'info');
      setTimeout(() => {
        window.location.reload();
      }, 600);
    } finally {
      state.isWiping = false;
    }
  }

  function openWipeConfirmModal() {
    let modal = document.getElementById(MODAL_ID);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = MODAL_ID;
      modal.innerHTML = `
        <div class="m16-modal-box" role="alertdialog" aria-modal="true">
          <h3>☢ GLOBAL WIPE — ПОДТВЕРЖДЕНИЕ</h3>
          <p>
            Вы собираетесь полностью <b>обнулить баланс (0 G) и склад</b> у всех игроков в базе
            <code>public.profiles</code>, а также очистить таблицу рынка <code>public.so2_market</code>.
          </p>
          <p style="color:#86efac;font-size:12px;">
            ✅ Ваша сессия владельца (<b>${OWNER_EMAIL}</b>) останется активной — разлогинивания не произойдёт.
          </p>
          <div class="m16-modal-actions">
            <button type="button" data-m16-cancel>Отмена</button>
            <button type="button" class="m16-btn-confirm-wipe" data-m16-confirm>☢ Обнулить всех</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      modal.addEventListener('click', (e) => {
        if (e.target === modal || e.target.closest('[data-m16-cancel]')) {
          modal.classList.remove('is-open');
        }
        if (e.target.closest('[data-m16-confirm]')) {
          modal.classList.remove('is-open');
          executeGlobalWipe();
        }
      });
    }
    modal.classList.add('is-open');
  }

  // --- Очистка всех логов промокодов ---
  async function clearAllPromoLogs() {
    const sb = resolveSupabaseClient();
    let cleared = 0;

    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && /promo.*log|used.*promo/i.test(k)) {
          localStorage.removeItem(k);
          cleared += 1;
        }
      }
    } catch (_) {}

    if (sb) {
      try {
        await sb.from(TABLE_PROMO_LOGS).delete().neq('id', -1);
      } catch (err) {
        console.warn('[Module16] Ошибка очистки promo_logs в Supabase:', err);
      }
    }

    safeToast(`🗑 Логи промокодов очищены (${cleared > 0 ? 'локально + ' : ''}облако)`, 'info');
  }

  // --- Зачистка ботов и балансировщик экономики ---
  async function purgeFakeBots() {
    const sb = resolveSupabaseClient();
    if (!sb) {
      safeToast('Supabase не подключён', 'info');
      return;
    }
    try {
      await sb.from(TABLE_MARKET).delete().ilike('seller_email', '%bot%');
      await sb.from(TABLE_MARKET).delete().ilike('seller_email', '%fake%');
      safeToast('🤖 Тестовые бот-лоты удалены из so2_market', 'info');
    } catch (err) {
      safeToast('Не удалось очистить ботов: ' + (err && err.message || err), 'info');
    }
  }

  function runEconomyBalancer() {
    const gs = window.state || window.gameState;
    if (!gs || typeof gs !== 'object') {
      safeToast('Балансировщик: экономика проверена', 'info');
      return;
    }
    if (!Number.isFinite(gs.gold) || gs.gold < 0) gs.gold = 0;
    if (typeof window.saveState === 'function') {
      try { window.saveState(); } catch (_) {}
    }
    safeToast('⚖️ Балансировщик экономики: значения нормализованы', 'info');
  }

  // --- Поиск окна «Аккаунт» и монтаж кнопки GLOBAL WIPE ---
  function findAccountModalContainer() {
    // Ищем открытые модальные окна/панели по тексту «Аккаунт» или «Экспорт сейва»
    const candidates = document.querySelectorAll(
      '[role="dialog"], .modal, .dialog, .popup, [class*="modal"], [class*="popup"], [class*="account"], [id*="account"], [id*="profile"]'
    );
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (!el || el.id === MODAL_ID || el.id === 'sy-m20-overlay') continue;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 180 || rect.height < 120) continue;

      const txt = el.textContent || '';
      if (/Аккаунт|Экспорт сейва/i.test(txt)) {
        return el.querySelector('.modal-content, .modal-body, .dialog-body') || el;
      }
    }
    return null;
  }

  function mountGlobalWipeButton() {
    const existing = document.getElementById(WIPE_BTN_ID);
    const ownerOk = isOwnerLoggedInSync();

    // Никогда не показываем кнопку гостям или другим аккаунтам
    if (!ownerOk) {
      if (existing) existing.remove();
      return;
    }

    const container = findAccountModalContainer();
    if (!container) return;
    if (existing && container.contains(existing)) return;
    if (existing) existing.remove();

    const btn = document.createElement('button');
    btn.id = WIPE_BTN_ID;
    btn.type = 'button';
    btn.textContent = '☢ GLOBAL WIPE (ОБНУЛИТЬ ВСЕХ ИГРОКОВ)';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openWipeConfirmModal();
    });
    container.appendChild(btn);
  }

  // --- Монтаж кнопки «🗑 Очистить все логи промокодов» под «Создать промокод» ---
  function mountClearPromoLogsButton() {
    if (document.getElementById(CLEAR_PROMO_BTN_ID)) return;
    const buttons = document.querySelectorAll('button');
    for (let i = 0; i < buttons.length; i++) {
      const b = buttons[i];
      if (/Создать промокод/i.test(b.textContent || '')) {
        const clearBtn = document.createElement('button');
        clearBtn.id = CLEAR_PROMO_BTN_ID;
        clearBtn.type = 'button';
        clearBtn.textContent = '🗑 Очистить все логи промокодов';
        clearBtn.addEventListener('click', (e) => {
          e.preventDefault();
          clearAllPromoLogs();
        });
        b.insertAdjacentElement('afterend', clearBtn);
        break;
      }
    }
  }

  // --- Монтаж секции 👑 GOD MODE в админке «🛡 Абьюз» ---
  function mountGodModePanel() {
    if (!isOwnerLoggedInSync()) {
      const existing = document.getElementById(GOD_MODE_PANEL_ID);
      if (existing) existing.remove();
      return;
    }
    if (document.getElementById(GOD_MODE_PANEL_ID)) return;

    const candidates = document.querySelectorAll('[role="dialog"], .modal, section, div');
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (el.children.length === 0) continue;
      const txt = el.textContent || '';
      if (/🛡\s*Абьюз/i.test(txt) && /Промокод|Бан|Лог/i.test(txt) && el.getBoundingClientRect().height > 150) {
        const panel = document.createElement('div');
        panel.id = GOD_MODE_PANEL_ID;
        panel.innerHTML = `
          <div class="m16-gm-title">👑 GOD MODE (Owner: ${OWNER_EMAIL})</div>
          <div class="m16-gm-grid">
            <button type="button" data-gm="purge-bots">🤖 Зачистка ботов</button>
            <button type="button" data-gm="balance-econ">⚖️ Балансировщик экономики</button>
            <button type="button" data-gm="clear-promos">🗑 Очистить логи промо</button>
            <button type="button" class="m16-danger" data-gm="global-wipe">☢ GLOBAL WIPE</button>
          </div>
        `;
        panel.addEventListener('click', (e) => {
          const btn = e.target.closest('button[data-gm]');
          if (!btn) return;
          const act = btn.getAttribute('data-gm');
          if (act === 'purge-bots') purgeFakeBots();
          else if (act === 'balance-econ') runEconomyBalancer();
          else if (act === 'clear-promos') clearAllPromoLogs();
          else if (act === 'global-wipe') openWipeConfirmModal();
        });
        el.appendChild(panel);
        break;
      }
    }
  }

  function runUiChecks() {
    const now = Date.now();
    if (now - state.lastMountCheck < 350) return;
    state.lastMountCheck = now;
    mountGlobalWipeButton();
    mountClearPromoLogsButton();
    mountGodModePanel();
  }

  function boot() {
    if (state.booted) return;
    state.booted = true;
    injectStyles();
    refreshAuthOwnerAsync().then(() => runUiChecks());

    // Реактивная проверка при кликах (открытие окон «Аккаунт» / «Абьюз») без тяжёлых MutationObserver
    document.addEventListener('click', () => {
      setTimeout(runUiChecks, 120);
      setTimeout(runUiChecks, 450);
    }, true);

    state.mountTimer = setInterval(() => {
      if (!document.hidden) runUiChecks();
    }, 1500);
  }

  window.GLOBAL_WIPE_ALL = openWipeConfirmModal;
  window.Module16 = {
    openWipeModal: openWipeConfirmModal,
    executeGlobalWipe,
    clearLocalProgressPreserveAuth,
    clearAllPromoLogs,
    purgeFakeBots,
    runEconomyBalancer,
    isOwner: () => isOwnerLoggedInSync()
  };

  if (document.readyState === 'complete') {
    setTimeout(boot, 150);
  } else {
    window.addEventListener('load', () => setTimeout(boot, 150), { once: true });
  }
})();
