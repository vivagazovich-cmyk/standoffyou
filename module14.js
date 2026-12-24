(() => {
  'use strict';

  const STYLE_ID = 'syBalancedEsportsV14';

  function cleanupLegacyNoise() {
    document
      .querySelectorAll('#sy-m14-hardcore-badge, #sy-m14-standalone-modal, #sy-m14-standalone-invites, #syCleanTacticalV14')
      .forEach((el) => el.remove());
  }

  function injectBalancedEsportsStyle() {
    if (!document.head) return;
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }

    style.textContent = `
      html, body {
        background: radial-gradient(ellipse at top, #17233b 0%, #0c1220 55%, #080c16 100%) !important;
        background-attachment: fixed !important;
        color: #f8fafc !important;
      }

      body::before, body::after {
        background: none !important;
        box-shadow: none !important;
        animation: none !important;
      }

      h1, h2, h3, h4, .title, .section-title {
        color: #f8fafc !important;
      }

      header, nav, .topbar, .navbar, .hud,
      .card, .panel, .box, .modal, .dialog, .drawer, .dropdown-menu,
      .case-card, .inventory-box, .market-panel, .chat-panel, .trade-panel,
      [class*="card"], [class*="panel"], [class*="modal"], [class*="drawer"] {
        background: linear-gradient(180deg, #161f33 0%, #111827 100%) !important;
        border: 1px solid rgba(148, 163, 184, 0.16) !important;
        border-top: 1px solid rgba(255, 255, 255, 0.1) !important;
        border-radius: 10px !important;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.38) !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
        animation: none !important;
      }

      button, [role="button"], .btn, .nav-btn, .tab-btn {
        background: linear-gradient(180deg, #1f2b42 0%, #151e30 100%) !important;
        color: #f8fafc !important;
        border: 1px solid rgba(148, 163, 184, 0.22) !important;
        border-top: 1px solid rgba(255, 255, 255, 0.12) !important;
        border-radius: 8px !important;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28) !important;
        animation: none !important;
        transition: transform 0.14s ease, filter 0.14s ease, border-color 0.14s ease !important;
      }

      button:hover, [role="button"]:hover, .btn:hover, .nav-btn:hover, .tab-btn:hover {
        filter: brightness(1.09) !important;
        border-color: rgba(251, 191, 36, 0.45) !important;
        transform: translateY(-1px) !important;
      }

      button:active, [role="button"]:active, .btn:active, .nav-btn:active, .tab-btn:active {
        transform: scale(0.97) !important;
        filter: brightness(0.95) !important;
      }

      button.btn-start, button.btn-play, button.start-btn,
      [data-action="start"], [data-action="claim"], .btn-emerald, .btn-success {
        background: linear-gradient(180deg, #10b981 0%, #047857 100%) !important;
        color: #ecfdf5 !important;
        border: 1px solid rgba(52, 211, 153, 0.55) !important;
        border-top: 1px solid rgba(255, 255, 255, 0.22) !important;
        box-shadow: 0 6px 18px rgba(4, 120, 87, 0.34) !important;
      }

      button.btn-case, button.btn-open, button.btn-premium, button.btn-buy,
      .open-case-btn, .buy-pass-btn, .btn-gold, .btn-amber {
        background: linear-gradient(180deg, #f59e0b 0%, #b45309 100%) !important;
        color: #111827 !important;
        font-weight: 700 !important;
        border: 1px solid rgba(251, 191, 36, 0.7) !important;
        border-top: 1px solid rgba(255, 255, 255, 0.3) !important;
        box-shadow: 0 6px 18px rgba(180, 83, 9, 0.35) !important;
      }

      button.active, button.is-active, [aria-selected="true"], .tab-btn.active {
        background: linear-gradient(180deg, #283754 0%, #19243a 100%) !important;
        border-color: rgba(251, 191, 36, 0.65) !important;
        color: #fbbf24 !important;
      }

      input, select, textarea {
        background: linear-gradient(180deg, #111827 0%, #0b101b 100%) !important;
        color: #f8fafc !important;
        border: 1px solid rgba(148, 163, 184, 0.22) !important;
        border-radius: 8px !important;
        box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.35) !important;
        animation: none !important;
      }

      .gold, .balance, .price, .gold-balance, .user-gold,
      [class*="gold"], [class*="price"], [data-gold], [data-balance] {
        color: #fbbf24 !important;
      }

      .skin-card, .item-card, .drop-card, .inv-card,
      [class*="skin-card"], [class*="inventory-item"] {
        --rarity-tint: rgba(148, 163, 184, 0.14);
        position: relative !important;
        overflow: hidden !important;
        background: linear-gradient(180deg, #161f33 0%, #111827 100%) !important;
        border: 1px solid rgba(148, 163, 184, 0.18) !important;
        border-top: 1px solid rgba(255, 255, 255, 0.1) !important;
        border-radius: 10px !important;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.38) !important;
        transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease !important;
      }

      .skin-card::before, .item-card::before, .drop-card::before, .inv-card::before,
      [class*="skin-card"]::before, [class*="inventory-item"]::before {
        content: "" !important;
        position: absolute !important;
        inset: 0 !important;
        background: linear-gradient(180deg, transparent 58%, var(--rarity-tint) 100%) !important;
        opacity: 0.45 !important;
        pointer-events: none !important;
        transition: opacity 0.18s ease !important;
      }

      .skin-card::after, .item-card::after, .drop-card::after, .inv-card::after,
      [class*="skin-card"]::after, [class*="inventory-item"]::after {
        content: "" !important;
        position: absolute !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        height: 3px !important;
        background: var(--rarity-color, #64748b) !important;
        pointer-events: none !important;
      }

      .skin-card:hover, .item-card:hover, .drop-card:hover, .inv-card:hover,
      [class*="skin-card"]:hover, [class*="inventory-item"]:hover {
        transform: translateY(-3px) !important;
        border-color: rgba(251, 191, 36, 0.55) !important;
        box-shadow: 0 14px 28px rgba(0, 0, 0, 0.48) !important;
      }

      .skin-card:hover::before, .item-card:hover::before, .drop-card:hover::before, .inv-card:hover::before,
      [class*="skin-card"]:hover::before, [class*="inventory-item"]:hover::before {
        opacity: 1 !important;
      }

      .rarity-common, [data-rarity="common"] {
        --rarity-color: #94a3b8;
        --rarity-tint: rgba(148, 163, 184, 0.18);
      }
      .rarity-rare, [data-rarity="rare"] {
        --rarity-color: #3b82f6;
        --rarity-tint: rgba(59, 130, 246, 0.22);
      }
      .rarity-epic, [data-rarity="epic"] {
        --rarity-color: #a855f7;
        --rarity-tint: rgba(168, 85, 247, 0.22);
      }
      .rarity-mythic, [data-rarity="mythic"] {
        --rarity-color: #ec4899;
        --rarity-tint: rgba(236, 72, 153, 0.24);
      }
      .rarity-legendary, [data-rarity="legendary"] {
        --rarity-color: #f59e0b;
        --rarity-tint: rgba(245, 158, 11, 0.26);
      }
      .rarity-arcane, [data-rarity="arcane"] {
        --rarity-color: #ef4444;
        --rarity-tint: rgba(239, 68, 68, 0.26);
      }

      @media (max-width: 768px) {
        header,
        header > div,
        header > nav,
        .topbar,
        .navbar {
          display: flex !important;
          flex-wrap: wrap !important;
          justify-content: flex-start !important;
          align-items: center !important;
          gap: 6px !important;
          padding: 8px !important;
          max-width: 100% !important;
          box-sizing: border-box !important;
        }

        header button,
        header a,
        .topbar button,
        .topbar a,
        .navbar button,
        .navbar a {
          padding: 5px 8px !important;
          font-size: 11px !important;
          min-width: 0 !important;
          max-width: 100% !important;
          white-space: nowrap !important;
          flex-shrink: 1 !important;
        }

        .tabs,
        .nav-tabs,
        .mode-tabs,
        .modes-bar,
        [class*="tabs"],
        [class*="modes"] {
          display: flex !important;
          flex-wrap: wrap !important;
          align-items: center !important;
          gap: 6px !important;
          overflow-x: visible !important;
          max-width: 100% !important;
          box-sizing: border-box !important;
        }

        .tabs button,
        .nav-tabs button,
        .mode-tabs button,
        .modes-bar button,
        [class*="tabs"] button,
        [class*="modes"] button {
          padding: 5px 8px !important;
          font-size: 11px !important;
          min-width: 0 !important;
          flex-shrink: 1 !important;
        }

        .modal,
        [role="dialog"],
        [class*="modal"] {
          max-width: calc(100vw - 20px) !important;
          box-sizing: border-box !important;
        }

        #sy-m10-chat-box {
          max-width: calc(100vw - 20px) !important;
          box-sizing: border-box !important;
        }
      }
    `;
  }

  function applyTheme() {
    cleanupLegacyNoise();
    injectBalancedEsportsStyle();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyTheme, { once: true });
  } else {
    applyTheme();
  }

  window.addEventListener('load', () => {
    setTimeout(applyTheme, 200);
  }, { once: true });
 /* Точечный фикс наезжания баланса и сжатия букв во вкладках на iPhone / Telegram */
  if (!document.getElementById('syPhoneTightFix')) {
    const tStyle = document.createElement('style');
    tStyle.id = 'syPhoneTightFix';
    tStyle.textContent = `
      @media (max-width: 768px) {
        /* 1. Убираем наезжание кнопки «Бонус» на баланс голды в шапке */
        header, header > div {
          position: relative !important;
          flex-wrap: wrap !important;
          align-items: center !important;
          gap: 6px !important;
        }
        header button, header span, header div {
          position: static !important;
          transform: none !important;
          margin: 0 !important;
        }

        /* 2. Нормальные читаемые названия вкладок вместо «Ке Ко Ми Ра» */
        nav, [role="tablist"], .tabs, .nav-tabs, #sy-compact-tabs {
          display: flex !important;
          flex-wrap: wrap !important;
          gap: 5px !important;
          overflow: visible !important;
        }
        nav button, [role="tablist"] button, .tabs button, .nav-tabs button, #sy-compact-tabs button {
          flex: 0 0 auto !important;
          width: auto !important;
          min-width: max-content !important;
          white-space: nowrap !important;
          padding: 6px 10px !important;
          font-size: 11.5px !important;
        }
      }
    `;
    document.head.appendChild(tStyle);
  }
})();
