(() => {
  'use strict';

  const CHANNEL_NAME = 'standoff_you_live_chat_v10';
  const STORAGE_KEY = 'sy_m10_chat_history_v1';
  const MAX_HISTORY = 50;
  const FLOOD_MS = 1500;

  const HEADER_BTN_ID = 'sy-m10-chat-toggle';
  const PANEL_ID = 'sy-m10-chat-box';
  const STYLE_ID = 'sy-m10-chat-style';

  const OWNER_EMAIL = 'gelikdani15@gmail.com';
  const TESTER_EMAIL = 'platonlikebloger@gmail.com';

  const state = {
    supabase: null,
    channel: null,
    ready: false,
    userId: '',
    email: '',
    role: 'player',
    nick: 'STANDOFFYOU',
    hasProfile: false,
    onlineCount: 1,
    unread: 0,
    isOpen: false,
    isMinimized: false,
    lastSentAt: 0,
    messages: [],
    sweepTimer: null
  };

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m]));
  }

  function safeToast(msg, type = 'info') {
    if (type === 'win') type = 'info';
    if (typeof window.showToast === 'function') {
      try { window.showToast(msg, type); } catch (_) {}
    }
  }

  function purgeDuplicateChatsAndBotMail() {
    const legacyIds = [
      '#syRealChatContainer',
      '#scLiveChatWidget',
      '#liveChatBox',
      '.live-chat-widget',
      '#sy-m17-chat-panel',
      '#sy-m17-chat-toggle',
      '#sy-m10-chat-panel'
    ];
    document.querySelectorAll(legacyIds.join(',')).forEach((el) => el.remove());

    document.querySelectorAll('div, section, aside, dialog, [role="dialog"]').forEach((el) => {
      if (!el || !el.parentElement) return;
      if (el.id === PANEL_ID || el.closest(`#${PANEL_ID}`)) return;
      if (el.querySelector && el.querySelector(`#${PANEL_ID}`)) return;

      const text = (el.textContent || '').trim();
      if (text.length > 2200) return;
      const lower = text.toLowerCase();
      const isChatBox =
        el.matches('[id*="chat"], [class*="chat"]') &&
        (lower.includes('онлайн чат') ||
          lower.includes('live chat') ||
          lower.includes('чат игроков') ||
          el.querySelector('input[type="text"], textarea'));
      if (isChatBox) {
        el.remove();
      }
    });

    document.querySelectorAll('header button, header a, nav button, nav a, .topbar button, .navbar button').forEach((btn) => {
      if (btn.id === HEADER_BTN_ID || btn.closest(`#${PANEL_ID}`)) return;
      const t = (btn.textContent || '').trim().toLowerCase();
      if (t === 'чат' || t.startsWith('💬 чат') || t.includes('live chat') || t.includes('онлайн чат')) {
        btn.remove();
      }
    });

    document.querySelectorAll('button, a, [role="button"]').forEach((el) => {
      if (el.closest(`#${PANEL_ID}`)) return;
      const t = (el.textContent || '').toLowerCase();
      if (t.includes('открыть почту от бота') || t.includes('почта от бота')) {
        el.remove();
      }
    });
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

  function readAuthFromStorage() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !/auth-token/i.test(key)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        let parsed;
        try { parsed = JSON.parse(raw); } catch (_) { continue; }
        const sess = parsed && (parsed.currentSession || parsed.session || parsed);
        const user = sess && (sess.user || (parsed && parsed.user));
        const token = sess && (sess.access_token || sess.accessToken);
        const email = user && typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
        if (user && isJwtValid(token)) {
          const meta = user.user_metadata || {};
          const metaNick = typeof (meta.nick || meta.username || meta.nickname || meta.name) === 'string'
            ? (meta.nick || meta.username || meta.nickname || meta.name).trim()
            : '';
          return { email, userId: String(user.id || email || ''), metaNick };
        }
      }
    } catch (_) {}
    return null;
  }

  function readLocalProfileCache() {
    let nick = '';
    let email = '';
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || key === STORAGE_KEY) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        if (!email) {
          const m = raw.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
          if (m && !/auth-token/i.test(key)) email = m[0].trim().toLowerCase();
        }
        if (!raw.trim().startsWith('{') && !raw.trim().startsWith('[')) continue;
        let parsed;
        try { parsed = JSON.parse(raw); } catch (_) { continue; }
        const candNick =
          (parsed && (parsed.nick || parsed.username || parsed.nickname)) ||
          (parsed && parsed.profile && (parsed.profile.nick || parsed.profile.username || parsed.profile.nickname)) ||
          (parsed && parsed.state && (parsed.state.nick || parsed.state.username || parsed.state.nickname));
        if (!nick && typeof candNick === 'string' && candNick.trim()) {
          nick = candNick.trim();
        }
        const candEmail =
          (parsed && parsed.email) ||
          (parsed && parsed.profile && parsed.profile.email) ||
          (parsed && parsed.user && parsed.user.email);
        if (!email && typeof candEmail === 'string' && candEmail.includes('@')) {
          email = candEmail.trim().toLowerCase();
        }
      }
    } catch (_) {}
    return { nick, email };
  }

  function readHeaderNick() {
    const header = document.querySelector('header');
    if (!header) return '';
    const nodes = Array.from(header.querySelectorAll('button, a, span, div'));
    for (const el of nodes) {
      if (el.id === HEADER_BTN_ID || el.closest(`#${PANEL_ID}`)) continue;
      const raw = (el.textContent || '').trim();
      if (!raw || raw.length > 32) continue;
      if (/баланс|gold|кейс|апгрейд|рынок|склад|чат|профиль|войти|вход|\+/i.test(raw) && raw.length < 14) continue;
      const cleaned = raw.replace(/[🟢🔴👑🛠💬⚡]/g, '').trim();
      if (/^[A-Za-zА-Яа-яЁё0-9_-]{2,24}$/.test(cleaned) && !/^\d+$/.test(cleaned)) {
        if (cleaned.toUpperCase() === 'STANDOFFYOU' || el.matches('[class*="profile"], [id*="profile"], [data-nick]')) {
          return cleaned;
        }
      }
    }
    const profileEl = header.querySelector('[data-profile-nick], [data-user-nick], #header-nick, #profile-nick, .profile-nick, .user-nick');
    if (profileEl) {
      const t = (profileEl.textContent || '').trim();
      if (t) return t;
    }
    return '';
  }

  function readAccountModalEmail() {
    const modals = Array.from(document.querySelectorAll('.modal, [role="dialog"], [class*="modal"], [class*="account"], [class*="profile"]'));
    for (const m of modals) {
      if (m.id === PANEL_ID) continue;
      const txt = m.textContent || '';
      const match = txt.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
      if (match) return match[0].trim().toLowerCase();
    }
    return '';
  }

  function resolveIdentity() {
    const auth = readAuthFromStorage();
    const localCache = readLocalProfileCache();
    const headerNick = readHeaderNick();
    const modalEmail = readAccountModalEmail();
    const gs = window.state || window.gameState || window.USER_DATA || null;
    const gsNick = gs && typeof (gs.nick || gs.username || gs.nickname) === 'string'
      ? (gs.nick || gs.username || gs.nickname).trim()
      : '';

    const nick = headerNick || gsNick || localCache.nick || (auth && auth.metaNick) || 'STANDOFFYOU';
    const email = (auth && auth.email) || modalEmail || localCache.email || '';

    state.nick = nick.slice(0, 28);
    state.email = email;
    state.hasProfile = Boolean(nick || email || auth);
    state.userId = (auth && auth.userId) || (email ? `mail_${email}` : `local_${state.nick}`);

    if (email === OWNER_EMAIL) state.role = 'owner';
    else if (email === TESTER_EMAIL) state.role = 'tester';
    else state.role = 'player';
  }

  function resolveSupabaseClient() {
    if (window.supabaseClient && typeof window.supabaseClient.channel === 'function') return window.supabaseClient;
    if (window.sb && typeof window.sb.channel === 'function') return window.sb;
    if (window.supabase && typeof window.supabase.channel === 'function') return window.supabase;
    for (const k of Object.keys(window)) {
      if (k === 'supabase') continue;
      try {
        const val = window[k];
        if (val && typeof val === 'object' && typeof val.channel === 'function' && val.realtime) {
          return val;
        }
      } catch (_) {}
    }
    return null;
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) state.messages = arr.slice(-MAX_HISTORY);
    } catch (_) {}
  }

  function saveHistory() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.messages.slice(-MAX_HISTORY)));
    } catch (_) {}
  }

  function parsePrice(val) {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string') {
      const n = parseFloat(val.replace(/\s+/g, '').replace(/[^\d.,-]/g, '').replace(',', '.'));
      return Number.isFinite(n) ? n : 0;
    }
    return 0;
  }

  function getBestInventorySkin() {
    const catalog = Array.isArray(window.CATALOG_SKINS) ? window.CATALOG_SKINS : [];
    const byId = new Map();
    const byName = new Map();
    for (const s of catalog) {
      if (!s || typeof s !== 'object') continue;
      if (s.id != null) byId.set(String(s.id), s);
      if (s.name) byName.set(String(s.name).toLowerCase(), s);
    }

    const gs = window.state || window.gameState || window.USER_DATA || null;
    const sources = [];
    if (gs && Array.isArray(gs.inventory)) sources.push(gs.inventory);
    if (Array.isArray(window.inventory)) sources.push(window.inventory);
    if (Array.isArray(window.USER_INVENTORY)) sources.push(window.USER_INVENTORY);

    let best = null;
    for (const raw of sources.flat().filter(Boolean)) {
      let item = null;
      if (typeof raw === 'string' || typeof raw === 'number') {
        const cat = byId.get(String(raw));
        if (!cat) continue;
        item = { name: cat.name, price: parsePrice(cat.price), rarity: cat.rarity || 'rare' };
      } else if (typeof raw === 'object') {
        const cat =
          (raw.id != null && byId.get(String(raw.id))) ||
          (raw.name && byName.get(String(raw.name).toLowerCase())) ||
          null;
        item = {
          name: raw.name || raw.title || (cat && cat.name) || 'Skin',
          price: parsePrice(raw.price ?? raw.value ?? (cat && cat.price)),
          rarity: raw.rarity || (cat && cat.rarity) || 'rare'
        };
      }
      if (item && (!best || item.price > best.price)) best = item;
    }

    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, div, span, p')).filter((el) => {
      if (el.closest(`#${PANEL_ID}`)) return false;
      const t = (el.textContent || '').trim().toLowerCase();
      return t === 'мои скины' || t === 'склад' || t.startsWith('мои скины');
    });
    for (const h of headings) {
      const parent = h.parentElement;
      if (!parent) continue;
      const grid = parent.querySelector('[class*="grid"], [class*="inventory"], [class*="skins"], [class*="cards"]') || h.nextElementSibling;
      if (!grid) continue;
      Array.from(grid.children).forEach((card) => {
        const txt = (card.textContent || '').replace(/\s+/g, ' ').trim();
        const m = txt.match(/([\d\s.,]+)\s*G/i);
        if (!m) return;
        const price = parsePrice(m[1]);
        const nameEl = card.querySelector('[class*="name"], [class*="title"], strong, b, h4, h5');
        const name = (nameEl ? nameEl.textContent : txt.replace(/[\d\s.,]+\s*G/gi, '')).trim();
        if (!name) return;
        if (!best || price > best.price) best = { name, price, rarity: 'legendary' };
      });
    }

    return best;
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${HEADER_BTN_ID} {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        margin-left: 8px;
        border-radius: 9px;
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: rgba(20, 30, 48, 0.92);
        color: #f8fafc;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
      }
      #${HEADER_BTN_ID} .m10-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #22c55e;
      }
      #${HEADER_BTN_ID} .m10-badge {
        display: none;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 999px;
        background: #ef4444;
        color: #fff;
        font-size: 11px;
        font-weight: 700;
        align-items: center;
        justify-content: center;
      }
      #${HEADER_BTN_ID}.has-unread .m10-badge { display: inline-flex; }
      #${PANEL_ID} {
        display: none;
        position: fixed;
        right: 16px;
        bottom: 16px;
        width: 340px;
        max-width: calc(100vw - 24px);
        max-height: min(520px, calc(100vh - 88px));
        z-index: 9990;
        border-radius: 12px;
        background: #0f1624;
        border: 1px solid rgba(148, 163, 184, 0.22);
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
        color: #f8fafc;
        flex-direction: column;
        overflow: hidden;
      }
      #${PANEL_ID}.is-open { display: flex; }
      #${PANEL_ID}.is-minimized .m10-body,
      #${PANEL_ID}.is-minimized .m10-tools,
      #${PANEL_ID}.is-minimized .m10-form { display: none; }
      .m10-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 12px;
        background: #141e30;
        border-bottom: 1px solid rgba(148, 163, 184, 0.16);
        font-size: 13px;
        font-weight: 700;
      }
      .m10-head-actions { display: flex; gap: 4px; }
      .m10-icon-btn {
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(30, 41, 59, 0.85);
        color: #e2e8f0;
        border-radius: 6px;
        padding: 3px 7px;
        font-size: 12px;
        cursor: pointer;
      }
      .m10-body {
        flex: 1;
        min-height: 220px;
        max-height: 330px;
        overflow-y: auto;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .m10-msg {
        padding: 7px 9px;
        border-radius: 8px;
        background: rgba(24, 34, 54, 0.88);
        border: 1px solid rgba(148, 163, 184, 0.12);
        font-size: 12px;
        line-height: 1.35;
        word-break: break-word;
      }
      .m10-msg-meta { display: flex; align-items: center; gap: 6px; margin-bottom: 3px; font-weight: 700; }
      .m10-role-owner {
        padding: 1px 6px;
        border-radius: 6px;
        background: linear-gradient(135deg, #ff002b, #d90429);
        color: #fff;
        font-size: 10px;
        font-weight: 900;
        box-shadow: 0 0 10px rgba(255, 0, 43, 0.75);
      }
      .m10-role-tester {
        padding: 1px 6px;
        border-radius: 6px;
        background: rgba(14, 165, 233, 0.22);
        border: 1px solid #38bdf8;
        color: #7dd3fc;
        font-size: 10px;
        font-weight: 800;
        box-shadow: 0 0 10px rgba(56, 189, 248, 0.55);
      }
      .m10-flex-card {
        margin-top: 5px;
        padding: 6px 8px;
        border-radius: 7px;
        background: rgba(11, 16, 28, 0.92);
        border-left: 3px solid #fbbf24;
        font-size: 11px;
      }
      .m10-tools { padding: 6px 12px 0; display: flex; }
      .m10-flex-btn {
        flex: 1;
        padding: 6px 8px;
        border-radius: 7px;
        border: 1px solid rgba(251, 191, 36, 0.4);
        background: rgba(251, 191, 36, 0.12);
        color: #fde68a;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }
      .m10-form { display: flex; gap: 6px; padding: 8px 12px 12px; }
      .m10-input {
        flex: 1;
        min-width: 0;
        padding: 7px 9px;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: #090d16;
        color: #f8fafc;
        font-size: 12px;
      }
      .m10-send {
        padding: 7px 12px;
        border-radius: 8px;
        border: none;
        background: #2563eb;
        color: #fff;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      @media (max-width: 640px) {
        #${PANEL_ID} { right: 8px; left: 8px; bottom: 8px; width: auto; max-width: none; }
      }
    `;
    document.head.appendChild(style);
  }

  function updateHeaderBadge() {
    const btn = document.getElementById(HEADER_BTN_ID);
    if (!btn) return;
    const badge = btn.querySelector('.m10-badge');
    if (badge) badge.textContent = String(state.unread);
    btn.classList.toggle('has-unread', state.unread > 0 && !state.isOpen);
  }

  function renderMessages() {
    resolveIdentity();
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    const body = panel.querySelector('.m10-body');
    const onlineEl = panel.querySelector('.m10-online');
    if (onlineEl) onlineEl.textContent = `🟢 ${state.onlineCount} онлайн`;

    const actions = panel.querySelector('.m10-head-actions');
    if (actions) {
      let clearBtn = actions.querySelector('.m10-clear');
      if (state.role === 'owner' && !clearBtn) {
        clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'm10-icon-btn m10-clear';
        clearBtn.title = 'Очистить чат для всех';
        clearBtn.textContent = '🧹';
        clearBtn.addEventListener('click', () => {
          state.messages = [];
          saveHistory();
          renderMessages();
          if (state.channel && state.ready) {
            try {
              state.channel.send({ type: 'broadcast', event: 'chat_clear', payload: { fromEmail: state.email, ts: Date.now() } });
            } catch (_) {}
          }
        });
        actions.prepend(clearBtn);
      } else if (state.role !== 'owner' && clearBtn) {
        clearBtn.remove();
      }
    }

    if (!body) return;
    if (!state.messages.length) {
      body.innerHTML = '<div style="color:#94a3b8;font-size:12px;text-align:center;padding:16px 0">Чат пуст. Напишите первым!</div>';
      return;
    }

    body.innerHTML = state.messages
      .map((m) => {
        const badge =
          m.role === 'owner'
            ? '<span class="m10-role-owner">👑 ВЛАДЕЛЕЦ</span>'
            : m.role === 'tester'
              ? '<span class="m10-role-tester">🛠 ТЕСТЕР</span>'
              : '';
        const flexHtml = m.flexSkin
          ? `<div class="m10-flex-card">🗡 <b>${esc(m.flexSkin.name)}</b> · <span style="color:#fbbf24">${Number(m.flexSkin.price || 0)} G</span> · ${esc(m.flexSkin.rarity || 'rare')}</div>`
          : '';
        return `<div class="m10-msg"><div class="m10-msg-meta"><span>${esc(m.nick)}</span>${badge}</div><div>${esc(m.text)}</div>${flexHtml}</div>`;
      })
      .join('');
    body.scrollTop = body.scrollHeight;
  }

  function mountHeaderButton() {
    if (document.getElementById(HEADER_BTN_ID)) return;
    const header = document.querySelector('header, nav, .topbar, .navbar, .hud');
    if (!header) return;

    const btn = document.createElement('button');
    btn.id = HEADER_BTN_ID;
    btn.type = 'button';
    btn.innerHTML = '<span class="m10-dot"></span><span>💬 Чат</span><span class="m10-badge">0</span>';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const panel = document.getElementById(PANEL_ID);
      if (!panel) return;
      state.isOpen = !state.isOpen;
      state.isMinimized = false;
      panel.classList.toggle('is-open', state.isOpen);
      panel.classList.remove('is-minimized');
      if (state.isOpen) {
        state.unread = 0;
        updateHeaderBadge();
        renderMessages();
      }
    });
    header.appendChild(btn);
  }

  function mountChatPanel() {
    if (document.getElementById(PANEL_ID)) return;
    injectStyles();
    resolveIdentity();

    const panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.setAttribute('role', 'complementary');
    panel.setAttribute('aria-label', 'Онлайн-чат STANDOFF YOU');

    panel.innerHTML = `
      <div class="m10-head">
        <span>💬 Чат · <span class="m10-online">🟢 1 онлайн</span></span>
        <div class="m10-head-actions">
          <button type="button" class="m10-icon-btn m10-min" title="Свернуть">—</button>
          <button type="button" class="m10-icon-btn m10-close" title="Закрыть">✕</button>
        </div>
      </div>
      <div class="m10-body"></div>
      <div class="m10-tools">
        <button type="button" class="m10-flex-btn">🗡 Похвастаться лучшим скином</button>
      </div>
      <form class="m10-form">
        <input class="m10-input" type="text" maxlength="240" placeholder="Сообщение..." autocomplete="off" />
        <button class="m10-send" type="submit">➤</button>
      </form>
    `;

    panel.querySelector('.m10-min').addEventListener('click', () => {
      state.isMinimized = !state.isMinimized;
      panel.classList.toggle('is-minimized', state.isMinimized);
    });

    panel.querySelector('.m10-close').addEventListener('click', () => {
      state.isOpen = false;
      panel.classList.remove('is-open');
    });

    panel.querySelector('.m10-flex-btn').addEventListener('click', () => {
      const best = getBestInventorySkin();
      if (!best) {
        safeToast('На складе нет скинов для показа', 'info');
        return;
      }
      sendChatMessage('Показывает лучший скин со склада!', best);
    });

    panel.querySelector('.m10-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = panel.querySelector('.m10-input');
      if (!input) return;
      const text = input.value.trim();
      if (!text) return;
      if (sendChatMessage(text, null)) input.value = '';
    });

    document.body.appendChild(panel);
    renderMessages();
  }

  function pushIncomingMessage(msg, isLocal) {
    if (!msg || typeof msg.text !== 'string') return;
    const clean = {
      id: msg.id || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nick: String(msg.nick || 'STANDOFFYOU').slice(0, 28),
      role: msg.role === 'owner' || msg.role === 'tester' ? msg.role : 'player',
      text: String(msg.text).slice(0, 240),
      flexSkin: msg.flexSkin
        ? {
            name: String(msg.flexSkin.name || 'Skin').slice(0, 60),
            price: Number(msg.flexSkin.price || 0),
            rarity: String(msg.flexSkin.rarity || 'rare').slice(0, 20)
          }
        : null,
      ts: Number(msg.ts || Date.now())
    };
    state.messages.push(clean);
    if (state.messages.length > MAX_HISTORY) state.messages = state.messages.slice(-MAX_HISTORY);
    saveHistory();
    renderMessages();

    if (!isLocal && !state.isOpen) {
      state.unread += 1;
      updateHeaderBadge();
    }
  }

  function sendChatMessage(text, flexSkin) {
    resolveIdentity();
    const now = Date.now();
    if (now - state.lastSentAt < FLOOD_MS) {
      safeToast('Антифлуд: подождите 1.5 сек', 'info');
      return false;
    }
    state.lastSentAt = now;

    const payload = {
      id: `${state.userId}_${now}`,
      senderId: state.userId,
      nick: state.nick || 'STANDOFFYOU',
      role: state.role,
      text: text.trim().slice(0, 240),
      flexSkin: flexSkin || null,
      ts: now
    };

    pushIncomingMessage(payload, true);

    if (state.channel && state.ready) {
      try {
        state.channel.send({ type: 'broadcast', event: 'chat_message', payload });
      } catch (_) {}
    }
    return true;
  }

  function connectRealtime() {
    const sb = resolveSupabaseClient();
    if (!sb || state.channel) return;
    state.supabase = sb;
    resolveIdentity();

    const ch = sb.channel(CHANNEL_NAME, { config: { presence: { key: state.userId } } });

    ch.on('presence', { event: 'sync' }, () => {
      const pres = ch.presenceState() || {};
      state.onlineCount = Math.max(1, Object.keys(pres).length);
      renderMessages();
    });

    ch.on('broadcast', { event: 'chat_message' }, ({ payload }) => {
      if (!payload || payload.senderId === state.userId) return;
      pushIncomingMessage(payload, false);
    });

    ch.on('broadcast', { event: 'chat_clear' }, () => {
      state.messages = [];
      saveHistory();
      renderMessages();
    });

    ch.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        state.ready = true;
        try {
          await ch.track({ nick: state.nick, role: state.role, ts: Date.now() });
        } catch (_) {}
      }
    });

    state.channel = ch;
  }

  function bootModule10() {
    purgeDuplicateChatsAndBotMail();
    resolveIdentity();
    loadHistory();
    mountHeaderButton();
    mountChatPanel();
    connectRealtime();

    if (!state.sweepTimer) {
      state.sweepTimer = setInterval(() => {
        purgeDuplicateChatsAndBotMail();
        resolveIdentity();
      }, 1000);
    }
  }

  window.Module10 = {
    sendMessage: (txt) => sendChatMessage(txt, null),
    getOnlineCount: () => state.onlineCount,
    clearHistory: () => {
      state.messages = [];
      saveHistory();
      renderMessages();
    }
  };

  if (document.readyState === 'complete') {
    setTimeout(bootModule10, 300);
  } else {
    window.addEventListener('load', () => setTimeout(bootModule10, 300), { once: true });
  }
})();
