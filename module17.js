(() => {
  'use strict';

  const CHANNEL_NAME = 'standoff_you_live_chat_v17';
  const STORAGE_KEY = 'sy_m17_chat_history_v1';
  const MAX_HISTORY = 50;
  const FLOOD_MS = 1500;

  const HEADER_BTN_ID = 'sy-m17-chat-toggle';
  const PANEL_ID = 'sy-m17-chat-panel';
  const STYLE_ID = 'sy-m17-chat-style';

  const OWNER_EMAIL = 'gelikdani15@gmail.com';
  const TESTER_EMAIL = 'platonlikebloger@gmail.com';

  const state = {
    supabase: null,
    channel: null,
    ready: false,
    userId: '',
    email: '',
    role: 'player', // 'owner' | 'tester' | 'player'
    nick: 'Player',
    onlineCount: 1,
    unread: 0,
    isOpen: false,
    isMinimized: false,
    lastSentAt: 0,
    messages: []
  };

  function purgeLegacyChats() {
    document
      .querySelectorAll('#syRealChatContainer, #scLiveChatWidget, #liveChatBox, .live-chat-widget')
      .forEach((el) => el.remove());
  }

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m]));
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

  function readAuthFromLocalStorage() {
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
        const email = user && typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
        const token = sess && (sess.access_token || sess.accessToken);
        if (email && isJwtValid(token)) {
          const meta = user.user_metadata || {};
          const nick = String(meta.username || meta.nick || meta.name || email.split('@')[0] || 'Player');
          return {
            email,
            userId: String(user.id || email),
            nick
          };
        }
      }
    } catch (_) {}
    return null;
  }

  function resolveIdentity() {
    const auth = readAuthFromLocalStorage();
    const gs = window.state || window.gameState || window.USER_DATA || null;

    if (auth) {
      state.email = auth.email;
      state.userId = auth.userId;
      state.nick = auth.nick;
      if (auth.email === OWNER_EMAIL) state.role = 'owner';
      else if (auth.email === TESTER_EMAIL) state.role = 'tester';
      else state.role = 'player';
    } else {
      state.email = '';
      state.role = 'player';
      state.nick = String(
        (gs && (gs.username || gs.nickname || gs.nick)) ||
        window.currentUserNick ||
        localStorage.getItem('sy_nick') ||
        `Player_${Math.floor(1000 + Math.random() * 9000)}`
      );
      let uid = localStorage.getItem('sy_m17_uid');
      if (!uid) {
        uid = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        localStorage.setItem('sy_m17_uid', uid);
      }
      state.userId = String(uid);
    }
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
      if (Array.isArray(arr)) {
        state.messages = arr.slice(-MAX_HISTORY);
      }
    } catch (_) {}
  }

  function saveHistory() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.messages.slice(-MAX_HISTORY)));
    } catch (_) {}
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

    const sources = [];
    const gs = window.state || window.gameState || window.USER_DATA || null;
    if (gs && Array.isArray(gs.inventory)) sources.push(gs.inventory);
    if (Array.isArray(window.inventory)) sources.push(window.inventory);
    if (Array.isArray(window.USER_INVENTORY)) sources.push(window.USER_INVENTORY);

    const flat = sources.flat().filter(Boolean);
    if (!flat.length) return null;

    let best = null;
    for (const raw of flat) {
      let item = null;
      if (typeof raw === 'string' || typeof raw === 'number') {
        const cat = byId.get(String(raw));
        if (!cat) continue;
        item = { name: cat.name, price: Number(cat.price || 0), rarity: cat.rarity || 'rare' };
      } else if (typeof raw === 'object') {
        const cat =
          (raw.id != null && byId.get(String(raw.id))) ||
          (raw.name && byName.get(String(raw.name).toLowerCase())) ||
          null;
        item = {
          name: raw.name || raw.title || (cat && cat.name) || 'Skin',
          price: Number(raw.price ?? raw.value ?? (cat && cat.price) ?? 0),
          rarity: raw.rarity || (cat && cat.rarity) || 'rare'
        };
      }
      if (!item) continue;
      if (!best || item.price > best.price) best = item;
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
        background: rgba(20, 30, 48, 0.9);
        color: #f8fafc;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        position: relative;
        white-space: nowrap;
      }
      #${HEADER_BTN_ID} .m17-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #22c55e;
        flex-shrink: 0;
      }
      #${HEADER_BTN_ID} .m17-badge {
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
        line-height: 1;
      }
      #${HEADER_BTN_ID}.has-unread .m17-badge {
        display: inline-flex;
      }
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
        font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      #${PANEL_ID}.is-open {
        display: flex;
      }
      #${PANEL_ID}.is-minimized {
        height: auto;
        max-height: none;
      }
      #${PANEL_ID}.is-minimized .m17-body,
      #${PANEL_ID}.is-minimized .m17-tools,
      #${PANEL_ID}.is-minimized .m17-form {
        display: none;
      }
      .m17-head {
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
      .m17-head-actions {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .m17-icon-btn {
        border: 1px solid rgba(148, 163, 184, 0.22);
        background: rgba(30, 41, 59, 0.85);
        color: #e2e8f0;
        border-radius: 6px;
        padding: 3px 7px;
        font-size: 12px;
        cursor: pointer;
      }
      .m17-body {
        flex: 1;
        min-height: 220px;
        max-height: 330px;
        overflow-y: auto;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .m17-msg {
        padding: 7px 9px;
        border-radius: 8px;
        background: rgba(24, 34, 54, 0.88);
        border: 1px solid rgba(148, 163, 184, 0.12);
        font-size: 12px;
        line-height: 1.35;
        word-break: break-word;
      }
      .m17-msg-meta {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 3px;
        font-weight: 700;
      }
      .m17-role-owner {
        padding: 1px 6px;
        border-radius: 6px;
        background: linear-gradient(135deg, #ff002b, #d90429);
        color: #fff;
        font-size: 10px;
        font-weight: 900;
        box-shadow: 0 0 10px rgba(255, 0, 43, 0.65);
      }
      .m17-role-tester {
        padding: 1px 6px;
        border-radius: 6px;
        background: rgba(14, 165, 233, 0.22);
        border: 1px solid #38bdf8;
        color: #7dd3fc;
        font-size: 10px;
        font-weight: 800;
        box-shadow: 0 0 10px rgba(56, 189, 248, 0.45);
      }
      .m17-flex-card {
        margin-top: 5px;
        padding: 6px 8px;
        border-radius: 7px;
        background: rgba(11, 16, 28, 0.9);
        border-left: 3px solid #fbbf24;
        font-size: 11px;
      }
      .m17-tools {
        padding: 6px 12px 0;
        display: flex;
        gap: 6px;
      }
      .m17-flex-btn {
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
      .m17-form {
        display: flex;
        gap: 6px;
        padding: 8px 12px 12px;
      }
      .m17-input {
        flex: 1;
        min-width: 0;
        padding: 7px 9px;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: #090d16;
        color: #f8fafc;
        font-size: 12px;
      }
      .m17-send {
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
        #${PANEL_ID} {
          right: 8px;
          left: 8px;
          bottom: 8px;
          width: auto;
          max-width: none;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function updateHeaderBadge() {
    const btn = document.getElementById(HEADER_BTN_ID);
    if (!btn) return;
    const badge = btn.querySelector('.m17-badge');
    if (badge) badge.textContent = String(state.unread);
    btn.classList.toggle('has-unread', state.unread > 0 && !state.isOpen);
  }

  function renderMessages() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    const body = panel.querySelector('.m17-body');
    const onlineEl = panel.querySelector('.m17-online');
    if (onlineEl) onlineEl.textContent = `🟢 ${state.onlineCount} онлайн`;
    if (!body) return;

    if (!state.messages.length) {
      body.innerHTML = '<div style="color:#94a3b8;font-size:12px;text-align:center;padding:16px 0">Чат пуст. Напишите первым!</div>';
      return;
    }

    body.innerHTML = state.messages
      .map((m) => {
        const roleBadge =
          m.role === 'owner'
            ? '<span class="m17-role-owner">👑 ВЛАДЕЛЕЦ</span>'
            : m.role === 'tester'
              ? '<span class="m17-role-tester">🛠 ТЕСТЕР</span>'
              : '';

        const flexHtml = m.flexSkin
          ? `<div class="m17-flex-card">🗡 <b>${esc(m.flexSkin.name)}</b> · <span style="color:#fbbf24">${Number(m.flexSkin.price || 0)} G</span> · ${esc(m.flexSkin.rarity || 'rare')}</div>`
          : '';

        return `
          <div class="m17-msg">
            <div class="m17-msg-meta">
              <span>${esc(m.nick)}</span>
              ${roleBadge}
            </div>
            <div>${esc(m.text)}</div>
            ${flexHtml}
          </div>
        `;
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
    btn.innerHTML = '<span class="m17-dot"></span><span>💬 Чат</span><span class="m17-badge">0</span>';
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

    const panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.setAttribute('role', 'complementary');
    panel.setAttribute('aria-label', 'Онлайн-чат STANDOFF YOU');

    const clearBtnHtml =
      state.role === 'owner'
        ? '<button type="button" class="m17-icon-btn m17-clear" title="Очистить чат для всех">🧹</button>'
        : '';

    panel.innerHTML = `
      <div class="m17-head">
        <span>💬 Чат · <span class="m17-online">🟢 1 онлайн</span></span>
        <div class="m17-head-actions">
          ${clearBtnHtml}
          <button type="button" class="m17-icon-btn m17-min" title="Свернуть">—</button>
          <button type="button" class="m17-icon-btn m17-close" title="Закрыть">✕</button>
        </div>
      </div>
      <div class="m17-body"></div>
      <div class="m17-tools">
        <button type="button" class="m17-flex-btn">🗡 Похвастаться лучшим скином</button>
      </div>
      <form class="m17-form">
        <input class="m17-input" type="text" maxlength="240" placeholder="Сообщение..." autocomplete="off" />
        <button class="m17-send" type="submit">➤</button>
      </form>
    `;

    const clearBtn = panel.querySelector('.m17-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (state.role !== 'owner') return;
        state.messages = [];
        saveHistory();
        renderMessages();
        if (state.channel && state.ready) {
          try {
            state.channel.send({
              type: 'broadcast',
              event: 'chat_clear',
              payload: { fromEmail: state.email, ts: Date.now() }
            });
          } catch (_) {}
        }
      });
    }

    panel.querySelector('.m17-min').addEventListener('click', () => {
      state.isMinimized = !state.isMinimized;
      panel.classList.toggle('is-minimized', state.isMinimized);
    });

    panel.querySelector('.m17-close').addEventListener('click', () => {
      state.isOpen = false;
      panel.classList.remove('is-open');
    });

    panel.querySelector('.m17-flex-btn').addEventListener('click', () => {
      const best = getBestInventorySkin();
      if (!best) {
        if (typeof window.showToast === 'function') {
          try { window.showToast('На складе нет скинов для показа', 'info'); } catch (_) {}
        }
        return;
      }
      sendChatMessage(`Показывает лучший скин со склада!`, best);
    });

    panel.querySelector('.m17-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = panel.querySelector('.m17-input');
      if (!input) return;
      const text = input.value.trim();
      if (!text) return;
      if (sendChatMessage(text, null)) {
        input.value = '';
      }
    });

    document.body.appendChild(panel);
    renderMessages();
  }

  function pushIncomingMessage(msg, isLocal) {
    if (!msg || typeof msg.text !== 'string') return;
    const clean = {
      id: msg.id || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nick: String(msg.nick || 'Player').slice(0, 32),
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
    if (state.messages.length > MAX_HISTORY) {
      state.messages = state.messages.slice(-MAX_HISTORY);
    }
    saveHistory();
    renderMessages();

    if (!isLocal && !state.isOpen) {
      state.unread += 1;
      updateHeaderBadge();
    }
  }

  function sendChatMessage(text, flexSkin) {
    const now = Date.now();
    if (now - state.lastSentAt < FLOOD_MS) {
      if (typeof window.showToast === 'function') {
        try { window.showToast('Антифлуд: подождите 1.5 сек', 'info'); } catch (_) {}
      }
      return false;
    }
    state.lastSentAt = now;
    resolveIdentity();

    const payload = {
      id: `${state.userId}_${now}`,
      senderId: state.userId,
      nick: state.nick,
      role: state.role,
      text: text.trim().slice(0, 240),
      flexSkin: flexSkin || null,
      ts: now
    };

    pushIncomingMessage(payload, true);

    if (state.channel && state.ready) {
      try {
        state.channel.send({
          type: 'broadcast',
          event: 'chat_message',
          payload
        });
      } catch (_) {}
    }
    return true;
  }

  function connectRealtime() {
    const sb = resolveSupabaseClient();
    if (!sb || state.channel) return;
    state.supabase = sb;

    const ch = sb.channel(CHANNEL_NAME, {
      config: { presence: { key: state.userId } }
    });

    ch.on('presence', { event: 'sync' }, () => {
      const pres = ch.presenceState() || {};
      const keys = Object.keys(pres);
      state.onlineCount = Math.max(1, keys.length);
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
          await ch.track({
            nick: state.nick,
            role: state.role,
            ts: Date.now()
          });
        } catch (_) {}
      }
    });

    state.channel = ch;
  }

  function bootModule17() {
    purgeLegacyChats();
    resolveIdentity();
    loadHistory();
    mountHeaderButton();
    mountChatPanel();
    connectRealtime();
  }

  window.Module17 = {
    sendMessage: (txt) => sendChatMessage(txt, null),
    getOnlineCount: () => state.onlineCount,
    clearHistory: () => {
      state.messages = [];
      saveHistory();
      renderMessages();
    }
  };

  if (document.readyState === 'complete') {
    setTimeout(bootModule17, 400);
  } else {
    window.addEventListener('load', () => setTimeout(bootModule17, 400), { once: true });
  }
})();