(() => {
  'use strict';

  const STYLE_ID = 'syBalancedEsportsV14';

  function injectEsportsStyles() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }

    style.textContent = `
      /* === 1. ОСНОВНОЙ ТЁМНО-СИНИЙ КИБЕРСПОРТИВНЫЙ СТИЛЬ (syBalancedEsportsV14) === */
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

      /* Карточки, панели и контейнеры */
      .card, .case-card, .skin-card, .item-card, .panel, .box, .stat-card,
      [class*="card"]:not(#sy-m20-overlay *):not(#sy-m20-dialog *):not(#sy-m20-picker *) {
        background: linear-gradient(180deg, #161f33 0%, #111827 100%) !important;
        border-color: rgba(148, 163, 184, 0.2) !important;
        color: #f8fafc !important;
      }

      /* Золотые акценты и киберспортивные кнопки */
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

      /* Аккуратный общий вид шапки на ПК и планшетах */
      header {
        background: linear-gradient(180deg, rgba(22, 31, 51, 0.96) 0%, rgba(12, 18, 32, 0.96) 100%) !important;
        border-bottom: 1px solid rgba(251, 191, 36, 0.28) !important;
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45) !important;
        box-sizing: border-box !important;
      }

      /* === 2. ЖЁСТКИЙ ФИКС ШАПКИ (HEADER) НА МОБИЛЬНЫХ ЭКРАНАХ === */
      @media (max-width: 768px) {
        header,
        header > div,
        header > div > div,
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
          justify-content: flex-start !important;
          gap: 6px !important;
          padding: 8px !important;
          max-width: 100vw !important;
          width: 100% !important;
          height: auto !important;
          min-height: 0 !important;
          overflow: visible !important;
          box-sizing: border-box !important;
        }

        header > div,
        header > div > div {
          padding: 2px 0 !important;
        }

        /* Запрет сжатия, обрезания и наезда текста кнопок, бейджей и капсулы баланса */
        header button,
        header a,
        header span,
        header > div > div {
          flex: 0 0 auto !important;
          flex-shrink: 0 !important;
          width: auto !important;
          min-width: max-content !important;
          max-width: 100% !important;
          white-space: nowrap !important;
          overflow: visible !important;
          text-overflow: clip !important;
          position: static !important;
          transform: none !important;
          margin: 0 !important;
          padding: 5px 9px !important;
          font-size: 11px !important;
          line-height: 1.25 !important;
          box-sizing: border-box !important;
        }

        /* Внутренние span внутри кнопок шапки без лишнего двойного отступа */
        header button span,
        header a span {
          padding: 0 !important;
          margin: 0 !important;
          background: transparent !important;
          border: none !important;
        }

        /* === 3. ЧИТАЕМЫЕ ВКЛАДКИ РЕЖИМОВ БЕЗ ОБРЕЗАНИЯ БУКВ === */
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
          gap: 6px !important;
          overflow: visible !important;
          width: 100% !important;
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
          flex: 0 0 auto !important;
          flex-shrink: 0 !important;
          width: auto !important;
          min-width: max-content !important;
          white-space: nowrap !important;
          overflow: visible !important;
          text-overflow: clip !important;
          padding: 6px 10px !important;
          font-size: 11.5px !important;
          line-height: 1.25 !important;
          margin: 0 !important;
          box-sizing: border-box !important;
        }

        /* === 4. АДАПТАЦИЯ МОДАЛЬНЫХ ОКОН И ЖИВОГО ЧАТА НА ТЕЛЕФОНЕ === */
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

        .modal-content,
        .modal-dialog,
        .dialog-body {
          width: calc(100vw - 16px) !important;
          margin-left: auto !important;
          margin-right: auto !important;
        }
      }
    `;
  }

  function boot() {
    injectEsportsStyles();
  }

  window.Module14 = {
    reapply: injectEsportsStyles,
    styleId: STYLE_ID
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
