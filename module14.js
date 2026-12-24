(() => {
  'use strict';

  const STYLE_ID = 'syBalancedEsportsV14';
  const FAKE_BOT_RE = /\b(Alex|Viktor|Shadow)\b/i;

  // --- Удаление только 3 фейковых дропов ботов (Alex, Viktor, Shadow) из ленты LIVE ---
  function purgeFakeLiveDrops() {
    const feeds = document.querySelectorAll(
      '[class*="live"], [id*="live"], [class*="ticker"], [id*="ticker"], [class*="feed"], [id*="feed"], [class*="marquee"], [id*="marquee"]'
    );
    for (let i = 0; i < feeds.length; i++) {
      const feed = feeds[i];
      if (!feed || !feed.isConnected) continue;
      if (feed.closest('#sy-m20-overlay')) continue;
      const items = feed.children;
      for (let j = items.length - 1; j >= 0; j--) {
        const card = items[j];
        if (!card || !card.isConnected) continue;
        const txt = (card.textContent || '').trim();
        if (FAKE_BOT_RE.test(txt)) {
          card.remove();
        }
      }
    }
  }

  // --- Внедрение стилей (БЕЗ display: !important на скрытые кнопки шапки) ---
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
          max-width: 100% !important;
          height: auto !important;
          max-height: none !important;
          overflow: visible !important;
          box-sizing: border-box !important;
        }

        /* Запрет разрыва капсулы баланса (1000 G) между строками */
        header [class*="balance"],
        header [class*="gold"],
        [class*="balance"],
        [class*="gold"] {
          display: inline-flex !important;
          align-items: center !important;
          gap: 4px !important;
          flex: 0 0 auto !important;
          white-space: nowrap !important;
          max-width: 100% !important;
          overflow: visible !important;
        }

        header > div {
          padding: 2px 0 !important;
        }

        /* Компактные чипы в шапке (свойство display НЕ переопределяем, чтобы не ломать скрытые кнопки!) */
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

        /* Компактные читаемые вкладки режимов с переносом в 2–3 ряда */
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

        /* Аккуратные иконки 14×14px внутри вкладок и кнопок */
        nav svg,
        [role="tablist"] svg,
        .tabs svg,
        button svg {
          width: 14px !important;
          height: 14px !important;
          max-width: 14px !important;
          max-height: 14px !important;
          flex-shrink: 0 !important;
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
    purgeFakeLiveDrops();

    // Лёгкая периодическая зачистка фейковых ботов в LIVE (без MutationObserver)
    setInterval(() => {
      if (!document.hidden) {
        purgeFakeLiveDrops();
      }
    }, 1000);
  }

  window.Module14 = {
    reapply: injectEsportsStyles,
    purgeFakeLiveDrops,
    styleId: STYLE_ID
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
