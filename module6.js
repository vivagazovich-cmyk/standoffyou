/* ============================================================================
 * STANDOFF CRAFT — МОДУЛЬ №6 (module6.js)
 * Магазин наклеек и брелоков:
 * - База из 50 уникальных наклеек и брелоков (50 G — 25 000 G) с цветными SVG
 * - Вкладка «🏷 Наклейки» с покупкой поштучно и открытием стикер-паков (рулетка)
 * - Кастомизация оружия на складе: до 4 наклеек + 1 брелок на скин
 * - Отображение стикеров/брелока на карточке скина + бонус +30% к цене за стикер
 * Подключается ПОСЛЕ module5.js. Без салюта при старте.
 * ============================================================================ */
(function StandoffCraftModule6() {
  'use strict';

  if (typeof CATALOG_SKINS === 'undefined' || !Array.isArray(CATALOG_SKINS)) return;

  const CUSTOM_KEY = 'sc_m6_weapon_mods_v1';
  const CHARM_BONUS_RATE = 0.15;
  const STICKER_BONUS_RATE = 0.30;

  /* ------------------------------------------------------------------------
   * 0. УМНАЯ ПРОКРУТКА ПАНЕЛИ ВКЛАДОК (◀ / ▶, КОЛЁСИКО, СВАЙП, MUTATION OBSERVER)
   * ------------------------------------------------------------------------ */
  function setupSmartTabScroll() {
    const nav = document.querySelector('header nav');
    if (!nav) return;

    let wrapper = document.getElementById('m6NavScrollWrapper');
    let prevBtn = document.getElementById('m6NavPrevBtn');
    let nextBtn = document.getElementById('m6NavNextBtn');

    if (!wrapper && nav.parentElement) {
      wrapper = document.createElement('div');
      wrapper.id = 'm6NavScrollWrapper';
      wrapper.style.cssText = 'position:relative;display:flex;align-items:center;gap:4px;max-width:1024px;margin:0 auto;padding:0 4px;';

      prevBtn = document.createElement('button');
      prevBtn.id = 'm6NavPrevBtn';
      prevBtn.type = 'button';
      prevBtn.setAttribute('aria-label', 'Прокрутить вкладки влево');
      prevBtn.textContent = '◀';
      prevBtn.style.cssText = 'flex:0 0 auto;width:28px;height:30px;border-radius:10px;background:rgba(15,23,42,0.92);border:1px solid rgba(245,176,65,0.35);color:#fde68a;font-size:10px;font-weight:900;cursor:pointer;display:none;align-items:center;justify-content:center;z-index:2;transition:opacity 0.18s ease,transform 0.14s ease;';

      nextBtn = document.createElement('button');
      nextBtn.id = 'm6NavNextBtn';
      nextBtn.type = 'button';
      nextBtn.setAttribute('aria-label', 'Прокрутить вкладки вправо');
      nextBtn.textContent = '▶';
      nextBtn.style.cssText = 'flex:0 0 auto;width:28px;height:30px;border-radius:10px;background:rgba(15,23,42,0.92);border:1px solid rgba(245,176,65,0.35);color:#fde68a;font-size:10px;font-weight:900;cursor:pointer;display:none;align-items:center;justify-content:center;z-index:2;transition:opacity 0.18s ease,transform 0.14s ease;';

      nav.parentElement.insertBefore(wrapper, nav);
      wrapper.appendChild(prevBtn);
      wrapper.appendChild(nav);
      wrapper.appendChild(nextBtn);
    }

    // Принудительно задаём единую горизонтальную прокрутку без переноса строк
    nav.style.flex = '1 1 auto';
    nav.style.minWidth = '0';
    nav.style.display = 'flex';
    nav.style.flexWrap = 'nowrap';
    nav.style.alignItems = 'center';
    nav.style.overflowX = 'auto';
    nav.style.overflowY = 'hidden';
    nav.style.scrollBehavior = 'smooth';
    nav.style.webkitOverflowScrolling = 'touch';
    nav.style.scrollbarWidth = 'thin';
    nav.style.scrollbarColor = 'rgba(245,176,65,0.45) transparent';
    nav.classList.add('no-scrollbar');

    function syncTabButtonsLayout() {
      nav.querySelectorAll('button, a, .tab-btn').forEach(el => {
        el.style.flex = '0 0 auto';
        el.style.flexShrink = '0';
        el.style.whiteSpace = 'nowrap';
      });
    }
    syncTabButtonsLayout();

    function updateArrowVisibility() {
      if (!prevBtn || !nextBtn) return;
      const maxScroll = Math.max(0, nav.scrollWidth - nav.clientWidth);
      const hasOverflow = maxScroll > 6;
      prevBtn.style.display = hasOverflow && nav.scrollLeft > 4 ? 'inline-flex' : 'none';
      nextBtn.style.display = hasOverflow && nav.scrollLeft < maxScroll - 4 ? 'inline-flex' : 'none';
    }

    if (prevBtn && !prevBtn.dataset.m6Bound) {
      prevBtn.dataset.m6Bound = '1';
      prevBtn.addEventListener('click', () => {
        nav.scrollBy({ left: -220, behavior: 'smooth' });
      });
    }

    if (nextBtn && !nextBtn.dataset.m6Bound) {
      nextBtn.dataset.m6Bound = '1';
      nextBtn.addEventListener('click', () => {
        nav.scrollBy({ left: 220, behavior: 'smooth' });
      });
    }

    if (!nav.dataset.m6WheelBound) {
      nav.dataset.m6WheelBound = '1';
      // Перевод вертикального колёсика мыши в плавный горизонтальный скролл
      nav.addEventListener('wheel', (e) => {
        if (nav.scrollWidth <= nav.clientWidth) return;
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (delta !== 0) {
          e.preventDefault();
          nav.scrollLeft += delta;
          updateArrowVisibility();
        }
      }, { passive: false });

      // Поддержка свайпа пальцем с плавным обновлением стрелок
      let touchStartX = 0;
      let touchStartScroll = 0;
      nav.addEventListener('touchstart', (e) => {
        if (!e.touches || !e.touches.length) return;
        touchStartX = e.touches[0].clientX;
        touchStartScroll = nav.scrollLeft;
      }, { passive: true });
      nav.addEventListener('touchmove', (e) => {
        if (!e.touches || !e.touches.length) return;
        const dx = touchStartX - e.touches[0].clientX;
        nav.scrollLeft = touchStartScroll + dx;
        updateArrowVisibility();
      }, { passive: true });

      nav.addEventListener('scroll', updateArrowVisibility, { passive: true });
      window.addEventListener('resize', updateArrowVisibility, { passive: true });
    }

    // Автоматически подхватываем будущие вкладки из Модулей №7, №8 и далее
    if (!nav.dataset.m6ObserverBound && typeof MutationObserver !== 'undefined') {
      nav.dataset.m6ObserverBound = '1';
      const observer = new MutationObserver(() => {
        syncTabButtonsLayout();
        updateArrowVisibility();
      });
      observer.observe(nav, { childList: true, subtree: true });
    }

    updateArrowVisibility();
  }

  /* ------------------------------------------------------------------------
   * 1. БАЗА ИЗ 50 УНИКАЛЬНЫХ НАКЛЕЕК И БРЕЛОКОВ (50 G — 25 000 G)
   * ------------------------------------------------------------------------ */
  const STICKERS_AND_CHARMS = [
    // --- Stickers (36) ---
    { id: 'stk_rookie_star', kind: 'sticker', name: 'Rookie Star', rarity: 'common', price: 50, color: '#94a3b8', accent: '#cbd5e1', glyph: '★' },
    { id: 'stk_chalk_aim', kind: 'sticker', name: 'Chalk Aim', rarity: 'common', price: 75, color: '#94a3b8', accent: '#e2e8f0', glyph: '◎' },
    { id: 'stk_pixel_heart', kind: 'sticker', name: 'Pixel Heart', rarity: 'common', price: 110, color: '#fb7185', accent: '#fda4af', glyph: '♥' },
    { id: 'stk_gg_ez', kind: 'sticker', name: 'GG WP', rarity: 'common', price: 140, color: '#64748b', accent: '#f8fafc', glyph: 'GG' },
    { id: 'stk_school_bell', kind: 'sticker', name: 'Bell Ring', rarity: 'common', price: 180, color: '#eab308', accent: '#fef08a', glyph: '🔔' },
    { id: 'stk_cobalt_bolt', kind: 'sticker', name: 'Cobalt Bolt', rarity: 'uncommon', price: 290, color: '#38bdf8', accent: '#bae6fd', glyph: '⚡' },
    { id: 'stk_frost_fang', kind: 'sticker', name: 'Frost Fang', rarity: 'uncommon', price: 380, color: '#60a5fa', accent: '#dbeafe', glyph: '❄' },
    { id: 'stk_emerald_crest', kind: 'sticker', name: 'Emerald Crest', rarity: 'uncommon', price: 520, color: '#10b981', accent: '#a7f3d0', glyph: '❖' },
    { id: 'stk_viper_eye', kind: 'sticker', name: 'Viper Eye', rarity: 'uncommon', price: 690, color: '#22c55e', accent: '#bbf7d0', glyph: '◈' },
    { id: 'stk_cyber_tag', kind: 'sticker', name: 'Cyber Tag', rarity: 'uncommon', price: 890, color: '#06b6d4', accent: '#cffafe', glyph: 'TX' },
    { id: 'stk_headshot_pro', kind: 'sticker', name: 'Headshot Pro', rarity: 'rare', price: 1250, color: '#3b82f6', accent: '#93c5fd', glyph: '⌖' },
    { id: 'stk_blaze_skull', kind: 'sticker', name: 'Blaze Skull', rarity: 'rare', price: 1680, color: '#f97316', accent: '#fed7aa', glyph: '☠' },
    { id: 'stk_neon_kitsune', kind: 'sticker', name: 'Neon Kitsune', rarity: 'rare', price: 2150, color: '#818cf8', accent: '#e0e7ff', glyph: '✦' },
    { id: 'stk_shadow_claw', kind: 'sticker', name: 'Shadow Claw', rarity: 'rare', price: 2700, color: '#6366f1', accent: '#c7d2fe', glyph: '⚔' },
    { id: 'stk_turbo_flame', kind: 'sticker', name: 'Turbo Flame', rarity: 'rare', price: 3350, color: '#fb923c', accent: '#ffedd5', glyph: '🔥' },
    { id: 'stk_crimson_ace', kind: 'sticker', name: 'Crimson Ace', rarity: 'epic', price: 4200, color: '#a855f7', accent: '#e9d5ff', glyph: '♠' },
    { id: 'stk_plasma_core', kind: 'sticker', name: 'Plasma Core', rarity: 'epic', price: 5100, color: '#c084fc', accent: '#f3e8ff', glyph: '⚛' },
    { id: 'stk_valkyrie_wing', kind: 'sticker', name: 'Valkyrie Wing', rarity: 'epic', price: 6250, color: '#9333ea', accent: '#ddd6fe', glyph: '❖' },
    { id: 'stk_toxic_hydra', kind: 'sticker', name: 'Toxic Hydra', rarity: 'epic', price: 7400, color: '#16a34a', accent: '#86efac', glyph: '☣' },
    { id: 'stk_eclipse_sun', kind: 'sticker', name: 'Eclipse Sun', rarity: 'epic', price: 8600, color: '#f59e0b', accent: '#fef3c7', glyph: '☀' },
    { id: 'stk_dragon_breath', kind: 'sticker', name: 'Dragon Breath', rarity: 'legendary', price: 9900, color: '#ec4899', accent: '#fbcfe8', glyph: '🐉' },
    { id: 'stk_nebula_crown', kind: 'sticker', name: 'Nebula Crown', rarity: 'legendary', price: 11400, color: '#db2777', accent: '#fce7f3', glyph: '♛' },
    { id: 'stk_solar_nova', kind: 'sticker', name: 'Solar Nova', rarity: 'legendary', price: 12900, color: '#f43f5e', accent: '#ffe4e6', glyph: '✺' },
    { id: 'stk_phantom_sigil', kind: 'sticker', name: 'Phantom Sigil', rarity: 'legendary', price: 14200, color: '#e879f9', accent: '#fae8ff', glyph: '✧' },
    { id: 'stk_rift_breaker', kind: 'sticker', name: 'Rift Breaker', rarity: 'legendary', price: 15500, color: '#a855f7', accent: '#f3e8ff', glyph: '⚡' },
    { id: 'stk_arcane_seal', kind: 'sticker', name: 'Arcane Seal', rarity: 'arcane', price: 16800, color: '#ef4444', accent: '#fecaca', glyph: '۞' },
    { id: 'stk_dragon_glass_sig', name: 'Dragon Glass Sigil', rarity: 'arcane', price: 18200, color: '#dc2626', accent: '#fca5a5', glyph: '♦' },
    { id: 'stk_inferno_emperor', name: 'Inferno Emperor', rarity: 'arcane', price: 19400, color: '#f97316', accent: '#fde68a', glyph: '👑' },
    { id: 'stk_void_reaper', kind: 'sticker', name: 'Void Reaper', rarity: 'arcane', price: 20600, color: '#b91c1c', accent: '#fda4af', glyph: '☽' },
    { id: 'stk_omega_strike', name: 'Omega Strike', rarity: 'arcane', price: 21800, color: '#e11d48', accent: '#fecdd3', glyph: 'Ω' },
    { id: 'stk_nameless_crest', name: 'Nameless Crest', rarity: 'nameless', price: 22600, color: '#fbbf24', accent: '#fef9c3', glyph: '⚜' },
    { id: 'stk_gold_royale_seal', name: 'Gold Royale Seal', rarity: 'nameless', price: 23200, color: '#f59e0b', accent: '#fef08a', glyph: '★' },
    { id: 'stk_solaris_halo', name: 'Solaris Halo', rarity: 'nameless', price: 23800, color: '#fde047', accent: '#ffffff', glyph: '◎' },
    { id: 'stk_24k_monolith', name: '24K Monolith', rarity: 'nameless', price: 24200, color: '#eab308', accent: '#fef9c3', glyph: '■' },
    { id: 'stk_eternal_mvp', name: 'Eternal MVP', rarity: 'nameless', price: 24700, color: '#facc15', accent: '#fef08a', glyph: '🏆' },
    { id: 'stk_godlike_mark', name: 'Godlike Mark', rarity: 'nameless', price: 25000, color: '#fef08a', accent: '#f59e0b', glyph: '✦' },

    // --- Charms / Брелоки (14) ---
    { id: 'chm_brass_bullet', kind: 'charm', name: 'Brass Bullet', rarity: 'common', price: 160, color: '#d97706', accent: '#fde68a', glyph: '▼' },
    { id: 'chm_mini_tag', kind: 'charm', name: 'Dog Tag', rarity: 'common', price: 320, color: '#94a3b8', accent: '#f1f5f9', glyph: '▣' },
    { id: 'chm_ice_cube', kind: 'charm', name: 'Cryo Cube', rarity: 'uncommon', price: 950, color: '#38bdf8', accent: '#e0f2fe', glyph: '◆' },
    { id: 'chm_emerald_gem', kind: 'charm', name: 'Emerald Gem', rarity: 'uncommon', price: 1850, color: '#10b981', accent: '#d1fae5', glyph: '❖' },
    { id: 'chm_cyber_battery', kind: 'charm', name: 'Cyber Cell', rarity: 'rare', price: 3600, color: '#06b6d4', accent: '#cffafe', glyph: '⚡' },
    { id: 'chm_lucky_dice', kind: 'charm', name: 'Lucky Dice', rarity: 'rare', price: 5400, color: '#f8fafc', accent: '#ef4444', glyph: '⚄' },
    { id: 'chm_amethyst_shard', kind: 'charm', name: 'Amethyst Shard', rarity: 'epic', price: 8200, color: '#a855f7', accent: '#f3e8ff', glyph: '◈' },
    { id: 'chm_phoenix_feather', kind: 'charm', name: 'Phoenix Feather', rarity: 'epic', price: 11200, color: '#fb923c', accent: '#fef08a', glyph: '➶' },
    { id: 'chm_ruby_heart', kind: 'charm', name: 'Ruby Heart', rarity: 'legendary', price: 14800, color: '#ec4899', accent: '#fbcfe8', glyph: '♥' },
    { id: 'chm_star_orb', kind: 'charm', name: 'Star Orb', rarity: 'legendary', price: 17900, color: '#e879f9', accent: '#fae8ff', glyph: '◉' },
    { id: 'chm_dragon_fang', kind: 'charm', name: 'Dragon Fang Charm', rarity: 'arcane', price: 20500, color: '#ef4444', accent: '#fecaca', glyph: '▲' },
    { id: 'chm_arcane_compass', kind: 'charm', name: 'Arcane Compass', rarity: 'arcane', price: 22400, color: '#dc2626', accent: '#fde047', glyph: '🧭' },
    { id: 'chm_gold_ingot', kind: 'charm', name: 'Gold Ingot', rarity: 'nameless', price: 24100, color: '#facc15', accent: '#fef9c3', glyph: '▬' },
    { id: 'chm_nameless_core', kind: 'charm', name: 'Nameless Core', rarity: 'nameless', price: 25000, color: '#fbbf24', accent: '#ffffff', glyph: '✦' }
  ];

  const STICKER_PACKS = [
    { id: 'pack_campus', name: 'Школьный Стикер-Пак', price: 350, desc: 'Наклейки и брелоки от Common до Rare', minR: 0, maxR: 2 },
    { id: 'pack_tactical', name: 'Тактический Пак', price: 2200, desc: 'Uncommon — Epic стикеры и брелоки', minR: 1, maxR: 3 },
    { id: 'pack_arcane_vault', name: 'Arcane Sticker Vault', price: 9500, desc: 'Шанс на Legendary, Arcane и Nameless', minR: 3, maxR: 6 }
  ];

  const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'arcane', 'nameless'];

  function getModItemById(id) {
    return STICKERS_AND_CHARMS.find(x => x.id === id) || STICKERS_AND_CHARMS[0];
  }

  function renderModSvg(item, sizeClass = 'w-12 h-12') {
    const uid = `m6_${item.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    if (item.kind === 'charm') {
      return `
        <svg class="${sizeClass} shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]" viewBox="0 0 64 64" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${item.accent}"/>
              <stop offset="55%" stop-color="${item.color}"/>
              <stop offset="100%" stop-color="#0b1120"/>
            </linearGradient>
          </defs>
          <circle cx="32" cy="11" r="6" fill="none" stroke="#e2e8f0" stroke-width="3"/>
          <line x1="32" y1="17" x2="32" y2="23" stroke="#94a3b8" stroke-width="2.5"/>
          <polygon points="32,22 50,38 32,58 14,38" fill="url(#${uid})" stroke="#05070d" stroke-width="2"/>
          <text x="32" y="45" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="900">${item.glyph}</text>
        </svg>
      `;
    }
    return `
      <svg class="${sizeClass} shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]" viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${item.accent}"/>
            <stop offset="60%" stop-color="${item.color}"/>
            <stop offset="100%" stop-color="#0f172a"/>
          </linearGradient>
        </defs>
        <rect x="8" y="8" width="48" height="48" rx="13" fill="url(#${uid})" stroke="#ffffff" stroke-opacity="0.65" stroke-width="1.8"/>
        <circle cx="32" cy="32" r="16" fill="#070b14" fill-opacity="0.45" stroke="${item.accent}" stroke-opacity="0.55" stroke-width="1"/>
        <text x="32" y="38" text-anchor="middle" fill="#ffffff" font-size="${item.glyph.length > 1 ? '14' : '20'}" font-weight="900">${item.glyph}</text>
      </svg>
    `;
  }

  /* ------------------------------------------------------------------------
   * 2. ХРАНИЛИЩЕ НАКЛЕЕК/БРЕЛОКОВ И КАСТОМИЗАЦИИ ОРУЖИЯ
   * ------------------------------------------------------------------------ */
  function loadModsState() {
    try {
      const raw = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '{}');
      return {
        stash: Array.isArray(raw.stash) ? raw.stash : [],
        attached: (raw.attached && typeof raw.attached === 'object') ? raw.attached : {}
      };
    } catch (_e) {
      return { stash: [], attached: {} };
    }
  }

  const modsState = loadModsState();

  function saveModsState() {
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(modsState)); } catch (_e) {}
  }

  function ensureWeaponMod(uid) {
    if (!modsState.attached[uid]) {
      modsState.attached[uid] = { stickers: [null, null, null, null], charm: null };
    }
    if (!Array.isArray(modsState.attached[uid].stickers)) {
      modsState.attached[uid].stickers = [null, null, null, null];
    }
    return modsState.attached[uid];
  }

  function computeModifiedPrice(basePrice, uid) {
    const mod = modsState.attached[uid];
    if (!mod) return Number(basePrice) || 0;
    let bonus = 0;
    (mod.stickers || []).forEach(stkId => {
      if (!stkId) return;
      const item = getModItemById(stkId);
      bonus += (Number(item.price) || 0) * STICKER_BONUS_RATE;
    });
    if (mod.charm) {
      const chm = getModItemById(mod.charm);
      bonus += (Number(chm.price) || 0) * CHARM_BONUS_RATE;
    }
    return Math.round((Number(basePrice) || 0) + bonus);
  }

  /* ------------------------------------------------------------------------
   * 3. ВКЛАДКА «🏷 Наклейки» И КАСТОМИЗАЦИЯ НА СКЛАДЕ
   * ------------------------------------------------------------------------ */
  let activeModFilter = 'all';
  let selectedWeaponUid = null;
  let selectedSlotType = 'sticker';
  let selectedStickerSlotIdx = 0;
  let isSpinningPack = false;

  function injectTabAndSection() {
    const nav = document.querySelector('header nav');
    const main = document.querySelector('main');
    if (!nav || !main) return;

    if (!document.querySelector('.tab-btn[data-tab="stickers"]')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.tab = 'stickers';
      btn.className = 'tab-btn px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition bg-[#0e1524] text-slate-300 border border-slate-800 hover:border-amber-400/40';
      btn.innerHTML = '<span>🏷 Наклейки</span>';
      btn.addEventListener('click', () => window.switchTab('stickers'));
      nav.appendChild(btn);
    }

    if (!document.getElementById('tab-stickers')) {
      const sec = document.createElement('section');
      sec.id = 'tab-stickers';
      sec.className = 'hidden space-y-4 tab-animate';
      sec.innerHTML = `
        <div class="tactical-card p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="font-display text-lg sm:text-xl font-bold tracking-wide text-white uppercase">🏷 Магазин наклеек и брелоков</h2>
              <p class="text-[11px] text-slate-400">Покупайте стикер-паки или отдельные наклейки/брелоки. Каждый стикер повышает цену продажи скина на <strong class="text-emerald-300">+30%</strong>.</p>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" data-m6-filter="all" class="m6-flt px-3 py-1.5 rounded-xl text-xs font-black btn-gold">Все (50)</button>
              <button type="button" data-m6-filter="sticker" class="m6-flt px-3 py-1.5 rounded-xl text-xs font-black bg-[#0e1524] text-slate-300 border border-slate-800">Наклейки</button>
              <button type="button" data-m6-filter="charm" class="m6-flt px-3 py-1.5 rounded-xl text-xs font-black bg-[#0e1524] text-slate-300 border border-slate-800">Брелоки</button>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            ${STICKER_PACKS.map(p => `
              <div class="case-card p-3.5 space-y-2.5" style="--case-accent:#f59e0b;--case-glow:rgba(245,158,11,0.18)">
                <div class="flex items-center justify-between">
                  <span class="font-display text-sm font-bold text-white">${p.name}</span>
                  <span class="font-display text-xs font-bold text-amber-300">${p.price.toLocaleString('ru-RU')} G</span>
                </div>
                <p class="text-[11px] text-slate-400">${p.desc}</p>
                <button type="button" data-pack-id="${p.id}" class="m6-buy-pack w-full py-2 rounded-xl btn-emerald font-display font-bold text-xs uppercase">Открыть пак</button>
              </div>
            `).join('')}
          </div>

          <div id="m6PackRouletteBox" class="hidden sub-panel border-amber-400/40 p-3.5 space-y-2">
            <div class="text-xs font-black text-amber-300 uppercase">Рулетка стикер-пака</div>
            <div class="relative overflow-hidden rounded-xl bg-[#05080f] border border-slate-800 h-[78px]">
              <div class="pointer-events-none absolute left-1/2 top-0 bottom-0 w-[2px] bg-amber-300 z-10"></div>
              <div id="m6PackTrack" class="case-strip-track items-center h-full px-2"></div>
            </div>
            <div id="m6PackDropText" class="text-xs font-black text-emerald-300 text-center"></div>
          </div>

          <div id="m6ShopGrid" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5"></div>
        </div>

        <div class="tactical-card p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-display text-base font-bold uppercase text-amber-300">🎨 Кастомизация оружия на складе</h3>
              <p class="text-[11px] text-slate-400">Выберите скин, слот (1–4 наклейки или брелок) и примените предмет из вашего запаса.</p>
            </div>
            <select id="m6WeaponSelect" class="bg-[#070a12] border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white min-w-[220px]"></select>
          </div>

          <div id="m6SlotsPanel" class="sub-panel p-3.5 space-y-3"></div>

          <div class="space-y-2">
            <div class="text-xs font-extrabold text-slate-300 uppercase">Ваш запас наклеек и брелоков</div>
            <div id="m6StashGrid" class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5"></div>
          </div>
        </div>
      `;
      main.appendChild(sec);

      sec.querySelectorAll('.m6-flt').forEach(btn => {
        btn.addEventListener('click', () => {
          activeModFilter = btn.dataset.m6Filter;
          sec.querySelectorAll('.m6-flt').forEach(b => {
            b.className = b === btn
              ? 'm6-flt px-3 py-1.5 rounded-xl text-xs font-black btn-gold'
              : 'm6-flt px-3 py-1.5 rounded-xl text-xs font-black bg-[#0e1524] text-slate-300 border border-slate-800';
          });
          renderShopGrid();
        });
      });

      sec.querySelectorAll('.m6-buy-pack').forEach(btn => {
        btn.addEventListener('click', () => openStickerPack(btn.dataset.packId));
      });
    }

    if (typeof window.switchTab === 'function' && !window.switchTab._m6Wrapped) {
      const prevSwitch = window.switchTab;
      window.switchTab = function m6SwitchTab(tab) {
        if (tab === 'stickers') {
          if (typeof SoundFX !== 'undefined' && SoundFX.click) SoundFX.click();
          ['upgrader', 'cases', 'contracts', 'mines', 'rocket', 'quests', 'leaderboard', 'inventory', 'battles', 'stickers'].forEach(t => {
            document.getElementById(`tab-${t}`)?.classList.toggle('hidden', t !== 'stickers');
          });
          document.querySelectorAll('.tab-btn').forEach(btn => {
            const active = btn.dataset.tab === 'stickers';
            btn.className = 'tab-btn px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition ' +
              (active ? 'btn-gold' : 'bg-[#0e1524] text-slate-300 border border-slate-800 hover:border-amber-400/40');
          });
          renderStickersTab();
          return;
        }
        document.getElementById('tab-stickers')?.classList.add('hidden');
        return prevSwitch.apply(this, arguments);
      };
      window.switchTab._m6Wrapped = true;
    }
  }

  function renderShopGrid() {
    const grid = document.getElementById('m6ShopGrid');
    if (!grid) return;
    const list = STICKERS_AND_CHARMS.filter(x => activeModFilter === 'all' || x.kind === activeModFilter);
    grid.innerHTML = list.map(item => `
      <div class="skin-card rarity-${item.rarity} rounded-2xl p-2.5 flex flex-col items-center text-center gap-1.5">
        <span class="text-[9px] font-black uppercase tracking-wider text-slate-400">${item.kind === 'charm' ? 'Брелок' : 'Наклейка'}</span>
        ${renderModSvg(item, 'w-12 h-12')}
        <div class="text-[10px] font-black text-white truncate w-full">${item.name}</div>
        <div class="font-display text-xs font-bold text-amber-300">${item.price.toLocaleString('ru-RU')} G</div>
        <button type="button" data-buy-mod="${item.id}" class="m6-buy-btn w-full py-1.5 rounded-lg btn-gold text-[10px] font-black">Купить</button>
      </div>
    `).join('');

    grid.querySelectorAll('.m6-buy-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof state === 'undefined') return;
        const item = getModItemById(btn.dataset.buyMod);
        if (Number(state.balance) < item.price) {
          if (typeof window.showToast === 'function') window.showToast('Недостаточно голды', 'err');
          return;
        }
        state.balance = Math.floor(Number(state.balance) - item.price);
        modsState.stash.push({ uid: `m6_s_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, itemId: item.id });
        saveModsState();
        if (typeof saveState === 'function') saveState();
        if (typeof renderHeader === 'function') renderHeader();
        if (typeof SoundFX !== 'undefined' && SoundFX.coin) SoundFX.coin();
        if (typeof window.showToast === 'function') window.showToast(`Куплено: ${item.name}`, 'win');
        renderStashGrid();
      });
    });
  }

  function openStickerPack(packId) {
    if (isSpinningPack || typeof state === 'undefined') return;
    const pack = STICKER_PACKS.find(p => p.id === packId);
    if (!pack) return;
    if (Number(state.balance) < pack.price) {
      if (typeof window.showToast === 'function') window.showToast(`Нужно ${pack.price.toLocaleString('ru-RU')} G`, 'err');
      return;
    }

    state.balance = Math.floor(Number(state.balance) - pack.price);
    if (typeof saveState === 'function') saveState();
    if (typeof renderHeader === 'function') renderHeader();

    const pool = STICKERS_AND_CHARMS.filter(x => {
      const idx = RARITY_ORDER.indexOf(x.rarity);
      return idx >= pack.minR && idx <= pack.maxR;
    });
    const winItem = pool[Math.floor(Math.random() * pool.length)] || STICKERS_AND_CHARMS[0];

    isSpinningPack = true;
    const box = document.getElementById('m6PackRouletteBox');
    const track = document.getElementById('m6PackTrack');
    const dropText = document.getElementById('m6PackDropText');
    box.classList.remove('hidden');
    dropText.textContent = 'Крутим стикер-пак...';

    const strip = [];
    for (let i = 0; i < 24; i++) strip.push(i === 18 ? winItem : pool[Math.floor(Math.random() * pool.length)]);
    track.style.transition = 'none';
    track.style.transform = 'translateX(0px)';
    track.innerHTML = strip.map(it => `
      <div class="skin-card rarity-${it.rarity} w-[88px] h-[64px] shrink-0 rounded-xl p-1 flex flex-col items-center justify-center">
        ${renderModSvg(it, 'w-9 h-9')}
        <span class="text-[8px] font-black truncate w-full text-center">${it.name}</span>
      </div>
    `).join('');

    if (typeof SoundFX !== 'undefined' && SoundFX.caseStart) SoundFX.caseStart();

    requestAnimationFrame(() => {
      const w = track.parentElement ? track.parentElement.clientWidth || 400 : 400;
      const offset = 18 * 96 + 44 - w / 2;
      track.style.transition = 'transform 2.1s cubic-bezier(0.08, 0.88, 0.14, 1)';
      track.style.transform = `translateX(-${Math.max(0, offset)}px)`;
    });

    setTimeout(() => {
      modsState.stash.push({ uid: `m6_p_${Date.now()}`, itemId: winItem.id });
      saveModsState();
      dropText.textContent = `Выпало: ${winItem.name} (${winItem.price.toLocaleString('ru-RU')} G)`;
      if (typeof SoundFX !== 'undefined' && SoundFX.caseDrop) SoundFX.caseDrop(winItem.rarity);
      if (typeof window.showToast === 'function') window.showToast(`Пак открыт: ${winItem.name}`, 'win');
      isSpinningPack = false;
      renderStashGrid();
    }, 2200);
  }

  function renderCustomizationPanel() {
    const sel = document.getElementById('m6WeaponSelect');
    const panel = document.getElementById('m6SlotsPanel');
    if (!sel || !panel || typeof state === 'undefined') return;

    const inv = Array.isArray(state.inventory) ? state.inventory : [];
    if (!inv.length) {
      sel.innerHTML = '<option value="">Склад пуст</option>';
      panel.innerHTML = '<div class="text-xs text-slate-400">Получите скин в кейсах или апгрейдере, чтобы клеить наклейки.</div>';
      return;
    }

    if (!inv.some(i => i.uid === selectedWeaponUid)) {
      selectedWeaponUid = inv[0].uid;
    }

    sel.innerHTML = inv.map(item => {
      const sk = CATALOG_SKINS.find(s => s.id === item.skinId) || CATALOG_SKINS[0];
      const modPrice = computeModifiedPrice(sk.price, item.uid);
      return `<option value="${item.uid}" ${item.uid === selectedWeaponUid ? 'selected' : ''}>${sk.name} (${modPrice.toLocaleString('ru-RU')} G)</option>`;
    }).join('');

    sel.onchange = () => {
      selectedWeaponUid = sel.value;
      renderCustomizationPanel();
    };

    const wItem = inv.find(i => i.uid === selectedWeaponUid) || inv[0];
    const sk = CATALOG_SKINS.find(s => s.id === wItem.skinId) || CATALOG_SKINS[0];
    const mod = ensureWeaponMod(wItem.uid);
    const modPrice = computeModifiedPrice(sk.price, wItem.uid);

    const stickerSlotsHtml = [0, 1, 2, 3].map(idx => {
      const stkId = mod.stickers[idx];
      const stk = stkId ? getModItemById(stkId) : null;
      const active = selectedSlotType === 'sticker' && selectedStickerSlotIdx === idx;
      return `
        <button type="button" data-slot-type="sticker" data-slot-idx="${idx}" class="m6-slot-btn p-2.5 rounded-xl border text-center flex flex-col items-center gap-1 ${active ? 'border-amber-400 bg-amber-500/15' : 'border-slate-700/80 bg-[#070b14]'}">
          <span class="text-[9px] font-black text-slate-400">Стикер #${idx + 1}</span>
          ${stk ? renderModSvg(stk, 'w-10 h-10') : '<span class="text-slate-600 text-lg font-black">+</span>'}
          <span class="text-[9px] font-bold text-amber-200 truncate w-full">${stk ? stk.name : 'Пусто'}</span>
        </button>
      `;
    }).join('');

    const charmObj = mod.charm ? getModItemById(mod.charm) : null;
    const charmActive = selectedSlotType === 'charm';

    panel.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div class="flex items-center gap-2.5">
          ${typeof window.renderSkinSvg === 'function' ? window.renderSkinSvg(sk, 'w-16 h-10') : ''}
          <div>
            <div class="text-xs font-black text-white">${sk.name}</div>
            <div class="text-[11px] text-emerald-300 font-bold">База: ${sk.price.toLocaleString('ru-RU')} G → С модами: ${modPrice.toLocaleString('ru-RU')} G</div>
          </div>
        </div>
        <button type="button" id="m6ClearSlotBtn" class="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-[11px] font-black">Снять выбранный слот</button>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
        ${stickerSlotsHtml}
        <button type="button" data-slot-type="charm" data-slot-idx="0" class="m6-slot-btn p-2.5 rounded-xl border text-center flex flex-col items-center gap-1 ${charmActive ? 'border-sky-400 bg-sky-500/15' : 'border-slate-700/80 bg-[#070b14]'}">
          <span class="text-[9px] font-black text-sky-300">Брелок</span>
          ${charmObj ? renderModSvg(charmObj, 'w-10 h-10') : '<span class="text-slate-600 text-lg font-black">⛓</span>'}
          <span class="text-[9px] font-bold text-sky-200 truncate w-full">${charmObj ? charmObj.name : 'Пусто'}</span>
        </button>
      </div>
    `;

    panel.querySelectorAll('.m6-slot-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedSlotType = btn.dataset.slotType;
        selectedStickerSlotIdx = Number(btn.dataset.slotIdx) || 0;
        renderCustomizationPanel();
      });
    });

    document.getElementById('m6ClearSlotBtn').addEventListener('click', () => {
      if (selectedSlotType === 'charm') {
        if (mod.charm) {
          modsState.stash.push({ uid: `m6_un_${Date.now()}`, itemId: mod.charm });
          mod.charm = null;
        }
      } else {
        const cur = mod.stickers[selectedStickerSlotIdx];
        if (cur) {
          modsState.stash.push({ uid: `m6_un_${Date.now()}`, itemId: cur });
          mod.stickers[selectedStickerSlotIdx] = null;
        }
      }
      saveModsState();
      renderCustomizationPanel();
      renderStashGrid();
      decorateInventoryCards();
    });
  }

  function renderStashGrid() {
    const grid = document.getElementById('m6StashGrid');
    if (!grid) return;
    if (!modsState.stash.length) {
      grid.innerHTML = '<div class="col-span-full text-xs text-slate-500 py-4 text-center">Запас пуст — купите наклейки или брелоки выше.</div>';
      return;
    }

    grid.innerHTML = modsState.stash.map(st => {
      const it = getModItemById(st.itemId);
      return `
        <button type="button" data-stash-uid="${st.uid}" class="m6-apply-btn skin-card rarity-${it.rarity} rounded-2xl p-2 text-center flex flex-col items-center gap-1">
          ${renderModSvg(it, 'w-10 h-10')}
          <div class="text-[9px] font-black text-white truncate w-full">${it.name}</div>
          <div class="text-[9px] font-bold text-emerald-300">${it.kind === 'charm' ? 'Повесить' : 'Наклеить'}</div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.m6-apply-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof state === 'undefined' || !Array.isArray(state.inventory) || !state.inventory.length) return;
        const stIdx = modsState.stash.findIndex(x => x.uid === btn.dataset.stashUid);
        if (stIdx === -1) return;
        const st = modsState.stash[stIdx];
        const it = getModItemById(st.itemId);
        const wUid = selectedWeaponUid || state.inventory[0].uid;
        const mod = ensureWeaponMod(wUid);

        if (it.kind === 'charm') {
          if (mod.charm) modsState.stash.push({ uid: `m6_sw_${Date.now()}`, itemId: mod.charm });
          mod.charm = it.id;
        } else {
          const prev = mod.stickers[selectedStickerSlotIdx];
          if (prev) modsState.stash.push({ uid: `m6_sw_${Date.now()}`, itemId: prev });
          mod.stickers[selectedStickerSlotIdx] = it.id;
          const nextEmpty = mod.stickers.findIndex(x => !x);
          if (nextEmpty >= 0) selectedStickerSlotIdx = nextEmpty;
        }

        modsState.stash.splice(stIdx, 1);
        saveModsState();
        if (typeof SoundFX !== 'undefined' && SoundFX.mineGem) SoundFX.mineGem(3);
        if (typeof window.showToast === 'function') window.showToast(`Применено: ${it.name}`, 'win');
        renderCustomizationPanel();
        renderStashGrid();
        decorateInventoryCards();
      });
    });
  }

  function renderStickersTab() {
    renderShopGrid();
    renderCustomizationPanel();
    renderStashGrid();
  }

  /* ------------------------------------------------------------------------
   * 4. ОТОБРАЖЕНИЕ НАКЛЕЕК/БРЕЛОКОВ НА КАРТОЧКАХ СКЛАДА И +30% К ПРОДАЖЕ
   * ------------------------------------------------------------------------ */
  function decorateInventoryCards() {
    if (typeof state === 'undefined' || !Array.isArray(state.inventory)) return;
    const cards = document.querySelectorAll('#inventoryGrid > div.skin-card');
    cards.forEach((card, idx) => {
      const item = state.inventory[idx];
      if (!item) return;
      const sk = CATALOG_SKINS.find(s => s.id === item.skinId);
      if (!sk) return;

      const mod = modsState.attached[item.uid];
      const modPrice = computeModifiedPrice(sk.price, item.uid);

      // Обновляем цену на карточке
      const priceEl = card.querySelector('.font-display.text-xs.text-amber-300');
      if (priceEl) {
        priceEl.textContent = `${modPrice.toLocaleString('ru-RU')} G`;
      }

      // Бейдж стикеров и брелока
      let badge = card.querySelector('.m6-card-mods');
      if (!badge) {
        badge = document.createElement('div');
        badge.className = 'm6-card-mods flex items-center justify-center gap-1 flex-wrap';
        badge.style.cssText = 'position:absolute;top:6px;right:6px;z-index:2;pointer-events:none;';
        card.appendChild(badge);
      }

      const stks = (mod?.stickers || []).filter(Boolean).map(id => getModItemById(id));
      const chm = mod?.charm ? getModItemById(mod.charm) : null;

      if (!stks.length && !chm) {
        badge.innerHTML = '';
        return;
      }

      badge.innerHTML = [
        ...stks.map(s => `<span title="${s.name}" style="width:16px;height:16px;border-radius:5px;background:${s.color};color:#05070d;font-size:9px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;border:1px solid #fff;">${s.glyph.slice(0, 1)}</span>`),
        chm ? `<span title="Брелок: ${chm.name}" style="padding:0 4px;height:16px;border-radius:5px;background:#0f172a;color:#38bdf8;font-size:9px;font-weight:900;display:inline-flex;align-items:center;border:1px solid #38bdf8;">⛓${chm.glyph.slice(0, 1)}</span>` : ''
      ].join('');
    });
  }

  if (typeof window.sellInventoryItem === 'function' && !window.sellInventoryItem._m6Wrapped) {
    const origSell = window.sellInventoryItem;
    window.sellInventoryItem = function m6SellInventoryItem(uid) {
      const item = (typeof state !== 'undefined' && Array.isArray(state.inventory))
        ? state.inventory.find(i => i.uid === uid)
        : null;
      const sk = item ? CATALOG_SKINS.find(s => s.id === item.skinId) : null;
      const modPrice = sk ? computeModifiedPrice(sk.price, uid) : 0;
      const basePrice = sk ? Number(sk.price) || 0 : 0;
      const extraBonus = Math.max(0, modPrice - basePrice);

      const res = origSell.apply(this, arguments);

      if (extraBonus > 0 && typeof state !== 'undefined') {
        state.balance = Math.floor(Number(state.balance) + extraBonus);
        delete modsState.attached[uid];
        saveModsState();
        if (typeof saveState === 'function') saveState();
        if (typeof renderHeader === 'function') renderHeader();
        if (typeof window.showToast === 'function') {
          window.showToast(`Бонус за наклейки/брелок: +${extraBonus.toLocaleString('ru-RU')} G!`, 'win');
        }
      }
      return res;
    };
    window.sellInventoryItem._m6Wrapped = true;
  }

  /* ------------------------------------------------------------------------
   * 5. ИНИЦИАЛИЗАЦИЯ БЕЗ САЛЮТА ПРИ СТАРТЕ
   * ------------------------------------------------------------------------ */
  injectTabAndSection();
  setupSmartTabScroll();
  renderShopGrid();
  renderCustomizationPanel();
  renderStashGrid();
  decorateInventoryCards();
  setInterval(() => {
    setupSmartTabScroll();
    decorateInventoryCards();
  }, 1100);

  console.log(`[StandoffCraft] Module #6 loaded: smart tab scroll + ${STICKERS_AND_CHARMS.length} stickers & charms, packs & customization ready.`);
})();