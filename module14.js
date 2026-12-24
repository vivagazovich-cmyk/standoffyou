(() => {
  'use strict';

  const STYLE_ID = 'syBalancedEsportsV14';
  const OWNER_EMAIL = 'gelikdani15@gmail.com';
  const ADMIN_TEXT_RE = /Абьюз|Админ-панель|GLOBAL WIPE/i;

  // --- Определение почты текущего игрока из Supabase auth-token в localStorage ---
  function normEmail(val) {
    return String(val || '').trim().toLowerCase();
  }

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

  function getCurrentSessionEmail() {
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
        const token = sess && (sess.access_token || sess.accessToken);
        const jwt = token ? decodeJwtPayload(token) : null;
        if (token && !jwt) continue;
        const user = (sess && sess.user) || (parsed && parsed.user);
        const email = normEmail((user && user.email) || (jwt && jwt.email) || '');
        if (email) return email;
      }
    } catch (_) {}

    const gs = window.currentUser || window.authUser || window.user || window.state || window.gameState;
    if (gs && typeof gs === 'object') {
      const fallbackEmail = normEmail(gs.email || (gs.user && gs.user.email) || (gs.profile && gs.profile.email) || '');
      if (fallbackEmail) return fallbackEmail;
    }
    return '';
  }

  function isOwner() {
    return getCurrentSessionEmail() === OWNER_EMAIL;
  }

  // --- Железное удаление кнопок и модалок админки для всех, кроме владельца ---
  function enforceAdminAccessGuard() {
    if (isOwner()) return;

    const buttonsAndLinks = document.querySelectorAll('button, a, [role="button"], [role="menuitem"]');
    for (let i = 0; i < buttonsAndLinks.length; i++) {
      const el = buttonsAndLinks[i];
      if (!el || !el.isConnected) continue;
      if (el.closest('#sy-m20-overlay')) continue;
      const txt = (el.textContent || '').trim();
      if (ADMIN_TEXT_RE.test(txt)) {
        el.remove();
      }
    }

    const modals = document.querySelectorAll('[role="dialog"], [role="alertdialog"], .modal, .dialog, .popup, [id*="admin"], [id*="abuse"], [id*="sy-m16"]');
    for (let i = 0; i < modals.length; i++) {
      const el = modals[i];
      if (!el || !el.isConnected) continue;
      if (el.id === 'sy-m20-overlay' || el.id === 'sy-m20-dialog' || el.id === 'sy-m20-picker') continue;
      const txt = (el.textContent || '').trim();
      if (ADMIN_TEXT_RE.test(txt)) {
        el.remove();
      }
    }
  }

  // --- Внедрение стилей (БЕЗ display: !important на кнопки шапки) ---
  function injectEsportsStyles() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }

    style.textContent = `
      /* === 1. ТЁМНО-СИНИЙ КИБЕРСПОРТИВНЫЙ СТИЛЬ (syBalancedEsportsV14) === */
      html, body {
        background: radial-gradient(ellipse at top, #17233b 0%, #0c1220 55%, #080c16 100%) fixed !important;
        color: #f8fafc !important;
        overflow-x: hidden !important;
        max-width: 100vw !important;
        box-sizing: border-box !important;
      }

      *, *::before, *::after {
        box-sizing: border-box;
      }

      .card, .case-card, .skin-card, .item-card, .panel, .box, .stat-card,
      [class*="card"]:not(#sy-m20-overlay *):not(#sy-m20-dialog *):not(#sy-m20-picker *) {
        background: linear-gradient(180deg, #161f33 0%, #111827 100%) !important;
        border-color: rgba(148, 163, 184, 0.2) !important;
        color: #f8fafc !important;
      }

      .gold, .balance, [class*="balance"], [id*="balance"], .price, [class*="price"] {
        color: #fbbf24 !important;
      }

      .btn-primary, .btn-gold, button.gold, button.primary {
        background: linear-gradient(180deg, #f59e0b 0%, #b45309 100%) !important;
        border: 1px solid rgba(251, 191, 36, 0.7) !important;
        color: #0b111e !important;
        font-weight: 800 !important;
      }

      .btn-success, .btn-emerald, .btn-buy, button.success {
        background: linear-gradient(180deg, #10b981 0%, #047857 100%) !important;
        border: 1px solid rgba(52, 211, 153, 0.65) !important;
        color: #ecfdf5 !important;
        font-weight: 800 !important;
      }

      header {
        background: linear-gradient(180deg, rgba(22, 31, 51, 0.96) 0%, rgba(12, 18, 32, 0.96) 100%) !important;
        border-bottom: 1px solid rgba(251, 191, 36, 0.28) !important;
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45) !important;
        box-sizing: border-box !important;
      }

      /* === 2. МОБИЛЬНАЯ ВЁРСТКА ШАПКИ, ЛОГОТИПА И ВКЛАДОК (@media max-width: 768px) === */
      @media (max-width: 768px) {
        /* Жёсткий фикс размера логотипа STANDOFF в шапке */
        header svg,
        header img,
        [class*="logo"] svg,
        [class*="logo"] img {
          width: 34px !important;
          height: 34px !important;
          max-width: 34px !important;
          max-height: 34px !important;
          flex-shrink: 0 !important;
        }

        /* Контейнеры внутри header (без width: 100% на дочерние элементы) */
        header,
        header > div,
        header .header-inner,
        header .header-left,
        header .header-right,
        header .header-actions,
        header .topbar,
        header .navbar,
        header [class*="row"],
        header [class*="group"],
        header [class*="actions"],
        header [class*="controls"],
        header [class*="wrap"] {
          display: flex !important;
          flex-wrap: wrap !important;
          align-items: center !important;
          gap: 6px !important;
          padding: 6px 8px !important;
          max-width: 100vw !important;
          height: auto !important;
          box-sizing: border-box !important;
        }

        header > div {
          padding: 2px 0 !important;
        }

        /* Видимые кнопки, бейджи и капсула баланса внутри header (свойство display НЕ трогаем!) */
        header button,
        header a,
        header span,
        header > div > div {
          width: auto !important;
          max-width: fit-content !important;
          flex: 0 0 auto !important;
          white-space: nowrap !important;
          padding: 5px 8px !important;
          font-size: 11px !important;
          line-height: 1.25 !important;
          margin: 0 !important;
          position: static !important;
          transform: none !important;
          box-sizing: border-box !important;
        }

        header button span,
        header a span {
          padding: 0 !important;
          margin: 0 !important;
          background: transparent !important;
          border: none !important;
        }

        /* Компактные читаемые вкладки режимов */
        nav,
        [role="tablist"],
        .tabs,
        .nav-tabs,
        .mode-tabs,
        .tabs-bar {
          display: flex !important;
          flex-wrap: wrap !important;
          align-items: center !important;
          justify-content: flex-start !important;
          gap: 5px !important;
          overflow: visible !important;
          max-width: 100vw !important;
          height: auto !important;
          padding: 6px 8px !important;
          box-sizing: border-box !important;
        }

        nav button,
        nav a,
        [role="tablist"] button,
        [role="tablist"] a,
        [role="tab"],
        .tabs button,
        .tabs a,
        .nav-tabs button,
        .nav-tabs a,
        .mode-tabs button,
        .tabs-bar button {
          width: auto !important;
          min-width: max-content !important;
          flex: 0 0 auto !important;
          white-space: nowrap !important;
          padding: 5px 9px !important;
          font-size: 11.5px !important;
          line-height: 1.25 !important;
          margin: 0 !important;
          box-sizing: border-box !important;
        }

        /* Адаптация модальных окон и Живого чата на телефоне */
        .modal,
        .modal-content,
        .modal-dialog,
        .dialog,
        .popup,
        [role="dialog"],
        #live-chat,
        #chat-panel,
        #chat-widget,
        .live-chat,
        .chat-panel,
        .chat-widget,
        .chat-drawer,
        [id*="chat"],
        [class*="chat-panel"],
        [class*="chat-box"],
        [class*="chat-window"] {
          max-width: calc(100vw - 16px) !important;
          box-sizing: border-box !important;
        }
      }
    `;
  }

  function boot() {
    injectEsportsStyles();
    enforceAdminAccessGuard();

    // Повторные лёгкие проверки при кликах и раз в 1.5с (без MutationObserver)
    document.addEventListener('click', () => {
      setTimeout(enforceAdminAccessGuard, 100);
    }, true);
    setInterval(() => {
      if (!document.hidden) enforceAdminAccessGuard();
    }, 1500);
  }

  window.Module14 = {
    reapply: injectEsportsStyles,
    enforceGuard: enforceAdminAccessGuard,
    isOwner,
    styleId: STYLE_ID
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
