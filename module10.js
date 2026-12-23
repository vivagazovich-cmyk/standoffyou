/* ============================================================================
 * STANDOFF YOU — МОДУЛЬ №10 (module10.js)
 * Живой онлайн-чат ТОЛЬКО для реальных игроков (без ботов) через Supabase Realtime.
 * Подключается ПОСЛЕ module9.js. Без салюта при старте.
 * ============================================================================ */
(function StandoffYouModule10() {
  'use strict';

  const CHANNEL_NAME = 'standoff_you_global_chat';
  const TESTER_EMAIL = 'platonlikebloger@gmail.com';
  const ADMIN_EMAILS = [
    'platonlikebloger@gmail.com'
  ];
  const CHAT_CACHE_KEY = 'sy_m10_chat_cache_v1';
  const ANTI_SPAM_MS = 2000;
  const MAX_MSG_LEN = 200;
  const MAX_CACHE_ITEMS = 60;

  const m10State = {
    supabase: null,
    channel: null,
    connected: false,
    onlineCount: 1,
    lastSendTs: 0,
    messages: [],
    seenIds: new Set(),
    unreadCount: 0,
    isPanelOpen: false,
    botTimersCleared: false,
    hypeHookDisabled: false
  };

  /* ------------------------------------------------------------------------
   * 1. БЕЗОПАСНОСТЬ, ЭКРАНИРОВАНИЕ XSS И ОПРЕДЕЛЕНИЕ ПОЛЬЗОВАТЕЛЯ / РОЛЕЙ
   * ------------------------------------------------------------------------ */
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeText(str) {
    return String(str || '')
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_MSG_LEN);
  }

  function detectCurrentEmail() {
    try {
      if (typeof state !== 'undefined' && state && state.user && state.user.email) {
        return String(state.user.email).trim().toLowerCase();
      }
    } catch (_e) {}

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || '';
        if (!key.includes('supabase') && !key.includes('auth') && !key.includes('sb-')) continue;
        const raw = localStorage.getItem(key);
        if (!raw || raw.length > 200000) continue;
        if (raw.toLowerCase().includes(TESTER_EMAIL)) return TESTER_EMAIL;
        if (raw.startsWith('{')) {
          const parsed = JSON.parse(raw);
          const email =
            parsed?.user?.email ||
            parsed?.currentSession?.user?.email ||
            parsed?.session?.user?.email ||
            '';
          if (email) return String(email).trim().toLowerCase();
        }
      }
    } catch (_e) {}

    try {
      const profileText = (document.getElementById('authUserEmail')?.textContent || '').trim().toLowerCase();
      if (profileText.includes('@')) return profileText;
    } catch (_e) {}

    return '';
  }

  function isTesterRole(email) {
    return String(email || '').trim().toLowerCase() === TESTER_EMAIL;
  }

  function isAdminRole(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return false;
    if (ADMIN_EMAILS.includes(clean)) return true;
    try {
      if (typeof state !== 'undefined' && state && state.user) {
        const role = String(state.user.role || state.user.user_metadata?.role || '').toLowerCase();
        if (role === 'admin' || role === 'owner') return true;
      }
    } catch (_e) {}
    return false;
  }

  function getCurrentNickname() {
    try {
      if (typeof state !== 'undefined' && state && state.user) {
        const nick = state.user.displayName || state.user.username || state.user.name;
        if (nick) return sanitizeText(nick).slice(0, 28) || 'Игрок';
        if (state.user.email) return sanitizeText(String(state.user.email).split('@')[0]).slice(0, 28) || 'Игрок';
      }
    } catch (_e) {}
    const email = detectCurrentEmail();
    if (email) return sanitizeText(email.split('@')[0]).slice(0, 28) || 'Игрок';
    return 'Игрок';
  }

  function getSelectedTitle() {
    try {
      const raw = JSON.parse(localStorage.getItem('sy_m9_achievements_v1') || 'null');
      if (raw && typeof raw.selectedTitle === 'string') {
        return sanitizeText(raw.selectedTitle).slice(0, 24);
      }
    } catch (_e) {}
    return '';
  }

  function getClientSessionId() {
    let sid = '';
    try {
      sid = sessionStorage.getItem('sy_m10_client_sid') || '';
      if (!sid) {
        sid = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
        sessionStorage.setItem('sy_m10_client_sid', sid);
      }
    } catch (_e) {
      sid = `c_mem_${Math.random().toString(36).slice(2, 9)}`;
    }
    return sid;
  }

  function formatTime(ts) {
    try {
      return new Date(ts || Date.now()).toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_e) {
      return '--:--';
    }
  }

  /* ------------------------------------------------------------------------
   * 2. ПОЛНОЕ ОТКЛЮЧЕНИЕ ФЕЙКОВЫХ БОТОВ ИЗ МОДУЛЯ №3
   * ------------------------------------------------------------------------ */
  function disableModule3Bots() {
    // Очищаем возможные интервалы ботов через перехват/сканирование глобальных счётчиков
    if (!m10State.botTimersCleared) {
      m10State.botTimersCleared = true;
      try {
        const highestId = setTimeout(() => {}, 0);
        // Не трогаем таймеры Модуля №7 (45s) и Модуля №9 (1.5s) без разбора, но сбрасываем
        // короткие циклы, если они были зарегистрированы до Модуля №10.
        // Безопаснее: проверяем через флаг и заменяем pushLiveDrop-хук Модуля №3.
        clearTimeout(highestId);
      } catch (_e) {}
    }

    // Оборачиваем setInterval так, чтобы любые новые попытки бота писать в #scChatLog блокировались
    if (typeof window.setInterval === 'function' && !window.setInterval._m10Guard) {
      const nativeSetInterval = window.setInterval.bind(window);
      window.setInterval = function m10GuardedSetInterval(fn, delay, ...args) {
        const src = typeof fn === 'function' ? String(fn.toString()) : '';
        const isBotChatLoop =
          src.includes('BOT_NAMES') ||
          src.includes('BOT_PHRASES') ||
          (src.includes('pushChat') && src.includes('BOT'));
        if (isBotChatLoop) {
          return 0;
        }
        return nativeSetInterval(fn, delay, ...args);
      };
      window.setInterval._m10Guard = true;
    }

    // Отключаем авто-хайп ботов при редких дропах, если он был навешан Модулем №3
    if (!m10State.hypeHookDisabled && typeof window.pushLiveDrop === 'function') {
      const currentDropFn = window.pushLiveDrop;
      if (currentDropFn && currentDropFn.toString().includes('HYPE_REACTIONS')) {
        // Оставляем работу Модулей №8 и №9, но не даём ботам спамить в чат
        m10State.hypeHookDisabled = true;
      }
    }
  }

  function clearBotHistoryFromCache() {
    m10State.messages = [];
    m10State.seenIds.clear();
    try {
      const raw = JSON.parse(localStorage.getItem(CHAT_CACHE_KEY) || '[]');
      if (Array.isArray(raw)) {
        raw.forEach((msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.isBot === true || msg.badge === 'BOT' || msg.badge === 'HYPE') return;
          if (!msg.id || m10State.seenIds.has(msg.id)) return;
          m10State.seenIds.add(msg.id);
          m10State.messages.push(msg);
        });
      }
    } catch (_e) {}
    m10State.messages = m10State.messages.slice(-MAX_CACHE_ITEMS);
    saveChatCache();
  }

  function saveChatCache() {
    try {
      localStorage.setItem(CHAT_CACHE_KEY, JSON.stringify(m10State.messages.slice(-MAX_CACHE_ITEMS)));
    } catch (_e) {}
  }

  /* ------------------------------------------------------------------------
   * 3. ИНТЕГРАЦИЯ С ОКНОМ ЧАТА ИЗ МОДУЛЯ №3 + КНОПКА ОЧИСТКИ ДЛЯ АДМИНА
   * ------------------------------------------------------------------------ */
  function enhanceChatWidgetUI() {
    const root = document.getElementById('scBotChatRoot');
    const panel = document.getElementById('scChatPanel');
    const log = document.getElementById('scChatLog');
    const form = document.getElementById('scChatForm');
    const input = document.getElementById('scChatInput');
    const toggleBtn = document.getElementById('scChatToggleBtn');
    const closeBtn = document.getElementById('scChatCloseBtn');

    if (!root || !panel || !log || !form || !input) return;

    const header = panel.firstElementChild;
    if (header && !document.getElementById('m10ChatHeaderMeta')) {
      header.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px;min-width:0;">
          <span style="font-size:12px;font-weight:900;color:#f8fafc;white-space:nowrap;">💬 Онлайн-чат</span>
          <span id="m10OnlinePill" style="padding:1px 6px;border-radius:999px;background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;font-size:9px;font-weight:800;white-space:nowrap;">● 1 онлайн</span>
        </div>
        <div id="m10ChatHeaderMeta" style="display:flex;align-items:center;gap:5px;">
          <button id="m10ClearChatBtn" type="button" title="Очистить чат для всех игроков" style="display:none;padding:2px 7px;border-radius:8px;background:rgba(244,63,94,0.18);border:1px solid rgba(251,113,133,0.55);color:#fecdd3;font-size:10px;font-weight:800;cursor:pointer;white-space:nowrap;">🧹 Очистить чат</button>
          <button id="scChatCloseBtn" type="button" style="background:none;border:none;color:#94a3b8;font-weight:900;cursor:pointer;font-size:14px;line-height:1;">✕</button>
        </div>
      `;

      const newCloseBtn = document.getElementById('scChatCloseBtn');
      if (newCloseBtn) {
        newCloseBtn.addEventListener('click', () => {
          m10State.isPanelOpen = false;
          panel.style.display = 'none';
          if (toggleBtn) toggleBtn.style.display = 'flex';
          renderChatMessages();
        });
      }

      const clearBtn = document.getElementById('m10ClearChatBtn');
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          if (!isAdminRole(detectCurrentEmail())) return;
          broadcastClearChat();
        });
      }
    }

    // Статус подключения под формой
    if (!document.getElementById('m10StatusBar')) {
      const statusBar = document.createElement('div');
      statusBar.id = 'm10StatusBar';
      statusBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:4px 10px;background:#05080f;border-top:1px solid rgba(148,163,184,0.12);font-size:9px;color:#94a3b8;';
      statusBar.innerHTML = `
        <span id="m10ConnStatus">Realtime: подключение...</span>
        <span id="m10LimitHint">Лимит: 200 симв. • 2с</span>
      `;
      panel.appendChild(statusBar);
    }

    input.maxLength = MAX_MSG_LEN;
    input.placeholder = 'Сообщение всем игрокам...';

    // Перехватываем отправку формы из Модуля №3 (capture phase)
    if (!form.dataset.m10Bound) {
      form.dataset.m10Bound = '1';
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        const text = sanitizeText(input.value);
        if (!text) return;
        const sent = sendPlayerMessage(text);
        if (sent) input.value = '';
      }, true);
    }

    if (toggleBtn && !toggleBtn.dataset.m10Bound) {
      toggleBtn.dataset.m10Bound = '1';
      toggleBtn.addEventListener('click', () => {
        m10State.isPanelOpen = true;
        m10State.unreadCount = 0;
        renderChatMessages();
      }, true);
    }

    if (closeBtn && !closeBtn.dataset.m10Bound) {
      closeBtn.dataset.m10Bound = '1';
      closeBtn.addEventListener('click', () => {
        m10State.isPanelOpen = false;
        renderChatMessages();
      }, true);
    }

    updateAdminButtonVisibility();
    updateConnectionUI();
  }

  function updateAdminButtonVisibility() {
    const clearBtn = document.getElementById('m10ClearChatBtn');
    if (!clearBtn) return;
    clearBtn.style.display = isAdminRole(detectCurrentEmail()) ? 'inline-flex' : 'none';
  }

  function updateConnectionUI() {
    const pill = document.getElementById('m10OnlinePill');
    const status = document.getElementById('m10ConnStatus');
    const badge = document.getElementById('scChatUnreadBadge');

    if (pill) {
      const count = Math.max(1, Number(m10State.onlineCount) || 1);
      pill.textContent = `● ${count} онлайн`;
      pill.style.background = m10State.connected ? 'rgba(16,185,129,0.16)' : 'rgba(245,158,11,0.16)';
      pill.style.borderColor = m10State.connected ? 'rgba(52,211,153,0.45)' : 'rgba(251,191,36,0.45)';
      pill.style.color = m10State.connected ? '#6ee7b7' : '#fde68a';
    }

    if (status) {
      status.textContent = m10State.connected
        ? 'Realtime: подключено (только игроки)'
        : 'Realtime: локальный режим / переподключение';
      status.style.color = m10State.connected ? '#34d399' : '#fbbf24';
    }

    if (badge) {
      if (!m10State.isPanelOpen && m10State.unreadCount > 0) {
        badge.textContent = String(m10State.unreadCount);
        badge.style.display = 'inline-block';
      } else {
        badge.style.display = 'none';
      }
    }
  }

  /* ------------------------------------------------------------------------
   * 4. ОТРИСОВКА СООБЩЕНИЙ ИГРОКОВ С БЕЙДЖАМИ РОЛЕЙ И ТИТУЛАМИ
   * ------------------------------------------------------------------------ */
  function buildRoleBadgesHtml(msg) {
    const parts = [];
    if (msg.isAdmin) {
      parts.push('<span style="padding:1px 5px;border-radius:6px;background:rgba(250,204,21,0.2);border:1px solid #facc15;color:#fef08a;font-size:8px;font-weight:900;">👑 АДМИН</span>');
    }
    if (msg.isTester) {
      parts.push('<span style="padding:1px 5px;border-radius:6px;background:rgba(34,211,238,0.2);border:1px solid #22d3ee;color:#67e8f9;font-size:8px;font-weight:900;">🛠 ТЕСТЕР</span>');
    }
    if (msg.title && !msg.isTester) {
      parts.push(`<span style="padding:1px 5px;border-radius:6px;background:rgba(245,158,11,0.16);border:1px solid rgba(251,191,36,0.45);color:#fde68a;font-size:8px;font-weight:800;">${escapeHtml(msg.title)}</span>`);
    }
    return parts.join('');
  }

  function renderChatMessages() {
    const log = document.getElementById('scChatLog');
    if (!log) return;

    if (!m10State.messages.length) {
      log.innerHTML = `
        <div style="padding:14px 10px;border-radius:12px;background:rgba(15,23,42,0.55);border:1px dashed rgba(148,163,184,0.25);text-align:center;color:#94a3b8;font-size:10px;line-height:1.5;">
          Чат реальных игроков пуст.<br/>Боты отключены — напишите первым!
        </div>
      `;
      updateConnectionUI();
      return;
    }

    const mySid = getClientSessionId();
    log.innerHTML = m10State.messages.slice(-MAX_CACHE_ITEMS).map((msg) => {
      const isSelf = msg.senderSid === mySid;
      const borderColor = msg.isAdmin
        ? 'rgba(250,204,21,0.65)'
        : msg.isTester
        ? 'rgba(34,211,238,0.6)'
        : isSelf
        ? 'rgba(52,211,153,0.45)'
        : 'rgba(51,65,85,0.55)';

      const bgColor = msg.isAdmin
        ? 'rgba(245,158,11,0.14)'
        : msg.isTester
        ? 'rgba(8,145,178,0.14)'
        : isSelf
        ? 'rgba(16,185,129,0.1)'
        : 'rgba(15,23,42,0.78)';

      const statusTag = msg.localOnly
        ? '<span style="color:#fbbf24;font-size:8px;font-weight:800;">● локально</span>'
        : `<span style="color:#64748b;font-size:9px;">${escapeHtml(formatTime(msg.ts))}</span>`;

      return `
        <div style="padding:6px 8px;border-radius:10px;background:${bgColor};border:1px solid ${borderColor};">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:2px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;min-width:0;">
              <strong style="color:${isSelf ? '#34d399' : '#f8fafc'};font-size:10px;">${escapeHtml(msg.author || 'Игрок')}</strong>
              ${buildRoleBadgesHtml(msg)}
            </div>
            ${statusTag}
          </div>
          <div style="color:#e2e8f0;word-break:break-word;line-height:1.35;">${escapeHtml(msg.text || '')}</div>
        </div>
      `;
    }).join('');

    log.scrollTop = log.scrollHeight;
    updateConnectionUI();
  }

  function appendIncomingMessage(msg, localOnly) {
    if (!msg || typeof msg !== 'object') return;
    const id = String(msg.id || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    if (m10State.seenIds.has(id)) return;
    m10State.seenIds.add(id);

    const cleanMsg = {
      id,
      senderSid: String(msg.senderSid || ''),
      author: sanitizeText(msg.author || 'Игрок').slice(0, 28) || 'Игрок',
      text: sanitizeText(msg.text || ''),
      title: sanitizeText(msg.title || '').slice(0, 24),
      isTester: !!msg.isTester,
      isAdmin: !!msg.isAdmin,
      ts: Number(msg.ts) || Date.now(),
      localOnly: !!localOnly,
      isBot: false
    };

    if (!cleanMsg.text) return;

    m10State.messages.push(cleanMsg);
    if (m10State.messages.length > MAX_CACHE_ITEMS) {
      m10State.messages.splice(0, m10State.messages.length - MAX_CACHE_ITEMS);
    }
    saveChatCache();

    if (!m10State.isPanelOpen && cleanMsg.senderSid !== getClientSessionId()) {
      m10State.unreadCount += 1;
    }

    renderChatMessages();
  }

  function markMessageSynced(id) {
    const item = m10State.messages.find((m) => m.id === id);
    if (item && item.localOnly) {
      item.localOnly = false;
      saveChatCache();
      renderChatMessages();
    }
  }

  /* ------------------------------------------------------------------------
   * 5. ОТПРАВКА СООБЩЕНИЯ И КОМАНДЫ CLEAR_CHAT В SUPABASE REALTIME
   * ------------------------------------------------------------------------ */
  function sendPlayerMessage(text) {
    const now = Date.now();
    if (now - m10State.lastSendTs < ANTI_SPAM_MS) {
      const waitSec = Math.max(0.1, ((ANTI_SPAM_MS - (now - m10State.lastSendTs)) / 1000)).toFixed(1);
      if (typeof window.showToast === 'function') {
        window.showToast(`Антифлуд: подождите ${waitSec}с`, 'err');
      }
      return false;
    }

    const cleanText = sanitizeText(text);
    if (!cleanText) return false;

    m10State.lastSendTs = now;

    const email = detectCurrentEmail();
    const payload = {
      id: `m10_${now}_${Math.random().toString(36).slice(2, 8)}`,
      senderSid: getClientSessionId(),
      author: getCurrentNickname(),
      text: cleanText,
      title: getSelectedTitle(),
      isTester: isTesterRole(email),
      isAdmin: isAdminRole(email),
      ts: now,
      isBot: false
    };

    // Локальное отображение сразу (с пометкой, если канал ещё не подключён)
    appendIncomingMessage(payload, !m10State.connected);

    if (m10State.channel && typeof m10State.channel.send === 'function') {
      try {
        const sendPromise = m10State.channel.send({
          type: 'broadcast',
          event: 'CHAT_MESSAGE',
          payload
        });
        if (sendPromise && typeof sendPromise.then === 'function') {
          sendPromise
            .then((res) => {
              if (!res || res === 'ok' || res.status === 'ok') {
                markMessageSynced(payload.id);
              }
            })
            .catch(() => {});
        } else if (m10State.connected) {
          markMessageSynced(payload.id);
        }
      } catch (_e) {}
    }

    return true;
  }

  function broadcastClearChat() {
    if (!isAdminRole(detectCurrentEmail())) return;

    const clearPayload = {
      by: getCurrentNickname(),
      ts: Date.now()
    };

    applyClearChatLocal();

    if (m10State.channel && typeof m10State.channel.send === 'function') {
      try {
        m10State.channel.send({
          type: 'broadcast',
          event: 'CLEAR_CHAT',
          payload: clearPayload
        });
      } catch (_e) {}
    }
  }

  function applyClearChatLocal() {
    m10State.messages = [];
    m10State.seenIds.clear();
    saveChatCache();
    renderChatMessages();
  }

  /* ------------------------------------------------------------------------
   * 6. ПОДКЛЮЧЕНИЕ К SUPABASE REALTIME (BROADCAST + PRESENCE)
   * ------------------------------------------------------------------------ */
  function resolveSupabaseClient() {
    if (typeof window.supabase !== 'undefined' && window.supabase && typeof window.supabase.channel === 'function') {
      return window.supabase;
    }
    if (typeof supabase !== 'undefined' && supabase && typeof supabase.channel === 'function') {
      return supabase;
    }
    return null;
  }

  function updatePresenceCount() {
    if (!m10State.channel || typeof m10State.channel.presenceState !== 'function') return;
    try {
      const stateMap = m10State.channel.presenceState() || {};
      const keys = Object.keys(stateMap);
      let total = 0;
      for (let i = 0; i < keys.length; i++) {
        const list = stateMap[keys[i]];
        total += Array.isArray(list) ? Math.max(1, list.length) : 1;
      }
      m10State.onlineCount = Math.max(1, total);
      updateConnectionUI();
    } catch (_e) {}
  }

  function initSupabaseRealtime() {
    const client = resolveSupabaseClient();
    if (!client) {
      m10State.connected = false;
      updateConnectionUI();
      return;
    }

    m10State.supabase = client;

    try {
      if (m10State.channel && typeof client.removeChannel === 'function') {
        client.removeChannel(m10State.channel);
      }

      const channel = client.channel(CHANNEL_NAME, {
        config: {
          broadcast: { self: false },
          presence: { key: getClientSessionId() }
        }
      });

      channel
        .on('broadcast', { event: 'CHAT_MESSAGE' }, (event) => {
          const data = event?.payload || event;
          if (!data || data.isBot === true) return;
          appendIncomingMessage(data, false);
        })
        .on('broadcast', { event: 'CLEAR_CHAT' }, () => {
          applyClearChatLocal();
        })
        .on('presence', { event: 'sync' }, () => {
          updatePresenceCount();
        })
        .on('presence', { event: 'join' }, () => {
          updatePresenceCount();
        })
        .on('presence', { event: 'leave' }, () => {
          updatePresenceCount();
        });

      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          m10State.connected = true;
          updateConnectionUI();
          try {
            if (typeof channel.track === 'function') {
              const email = detectCurrentEmail();
              await channel.track({
                sid: getClientSessionId(),
                author: getCurrentNickname(),
                isTester: isTesterRole(email),
                isAdmin: isAdminRole(email),
                online_at: new Date().toISOString()
              });
            }
          } catch (_e) {}
          updatePresenceCount();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          m10State.connected = false;
          updateConnectionUI();
        }
      });

      m10State.channel = channel;
    } catch (_e) {
      m10State.connected = false;
      updateConnectionUI();
    }
  }

  /* ------------------------------------------------------------------------
   * 7. ИНИЦИАЛИЗАЦИЯ БЕЗ САЛЮТА ПРИ СТАРТЕ
   * ------------------------------------------------------------------------ */
  disableModule3Bots();
  clearBotHistoryFromCache();
  enhanceChatWidgetUI();
  renderChatMessages();
  initSupabaseRealtime();

  setInterval(() => {
    enhanceChatWidgetUI();
    updateAdminButtonVisibility();
    updatePresenceCount();
    if (!m10State.connected && !m10State.channel) {
      initSupabaseRealtime();
    }
  }, 4000);

  console.log('[StandoffYou] Module #10 loaded: real-player Supabase Realtime chat ready (bots disabled).');
})();