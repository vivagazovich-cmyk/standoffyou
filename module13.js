/* ============================================================================
 * STANDOFF YOU — МОДУЛЬ №13 (module13.js)
 * Полная переработка:
 * 1. Шанс появления Золотой зоны строго 0.5% (Math.random() < 0.005).
 * 2. Кнопка «⚡ Призвать Золотую зону (Следующий раунд)» в блоке «Расширенный Абьюз».
 * 3. Точная геометрия на круге:
 *    - Режим «Снизу» = строго 6 часов (180° вниз по вертикальной оси, ±6°).
 *    - Режим «Сверху» = строго 12 часов (0°/360° вверх по вертикальной оси, ±6°).
 *    - Плавное появление (scale + drop-shadow за 0.5s).
 * 4. Стрик x1 → x2 → x3 → x4+ (GODLIKE) с нарастающей эпичностью эффектов:
 *    - Засчитывается только при активной золотой зоне и остановке стрелки в ±6°.
 *    - Лесенка без двойных прокрутов (isStreakSpin), цель ≈ бывшая_цена * 2, пауза 1.3s.
 *    - Победа в обычной зелёной зоне на стрике -> 🏆 ПОБЕДА НА СТРИКЕ x[N]!
 *    - Проигрыш в красной зоне на стрике -> модалка «🛡 ГАРАНТ ОСТАЛСЯ (Стрик x[N])».
 * 5. Кнопка «🚫 Без титула» во вкладке «🏅 Достижения» + скрытие бейджа [Перчатки].
 * Без MutationObserver, без while(true), без салюта при старте.
 * ============================================================================ */
(function StandoffYouModule13() {
  'use strict';

  if (typeof CATALOG_SKINS === 'undefined' || !Array.isArray(CATALOG_SKINS) || !CATALOG_SKINS.length) {
    return;
  }

  const ACTIVE_TITLE_KEY = 'standoff_you_active_title';
  const M9_STORAGE_KEY = 'sy_m9_achievements_v1';
  const GOLDEN_SECTOR_CHANCE = 0.005; // Строго 0.5%
  const GOLDEN_SPAN_DEG = 12; // ±6° вокруг 6ч (180°) или 12ч (0°)
  const GOLDEN_TOLERANCE_DEG = 6;
  const LADDER_DELAY_MS = 1300;
  const RESOLVE_DELAY_MS = 1700;

  const streakState = {
    active: false,
    streakLevel: 0, // 1, 2, 3, 4+
    hasGoldenSector: false,
    summonNextRound: false,
    goldenCenterDeg: 180, // 180 = 6ч (снизу), 0 = 12ч (сверху)
    direction: 'bottom', // 'bottom' | 'top'
    isStreakSpin: false,
    isSpinning: false,
    isResolving: false,
    currentSourceSkin: null,
    currentTargetSkin: null,
    guarantorSkin: null,
    failedTargetSkin: null,
    autoTimer: null,
    resolveTimer: null,
    bannerTimer: null,
    lastSpinStartTs: 0,
    lastSpinBtn: null
  };

  /* ------------------------------------------------------------------------
   * 1. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
   * ------------------------------------------------------------------------ */
  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtG(n) {
    return `${Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('ru-RU')} G`;
  }

  function notify(msg, type = 'info') {
    if (typeof window.showToast === 'function') {
      try {
        window.showToast(msg, type);
        return;
      } catch (_e) {}
    }
    console.log(`[M13 ${type}]:`, msg);
  }

  function safeRenderSvg(skin, cls) {
    if (!skin) return '';
    if (typeof window.renderSkinSvg === 'function') return window.renderSkinSvg(skin, cls);
    if (typeof renderSkinSvg === 'function') return renderSkinSvg(skin, cls);
    return `<div class="${cls}" style="display:flex;align-items:center;justify-content:center;font-weight:900;">${esc(skin.name)}</div>`;
  }

  function normalizeAngle(deg) {
    return ((Number(deg) % 360) + 360) % 360;
  }

  function angularDiffDeg(a, b) {
    const d = Math.abs(normalizeAngle(a) - normalizeAngle(b)) % 360;
    return d > 180 ? 360 - d : d;
  }

  function getSkinById(id) {
    return CATALOG_SKINS.find((s) => s.id === id) || null;
  }

  function getSourceInventoryItem() {
    if (typeof state === 'undefined' || !state || !Array.isArray(state.inventory)) return null;
    return state.inventory.find((i) => i.uid === state.selectedSourceUid) || state.inventory[0] || null;
  }

  function getCurrentSourceSkin() {
    if (streakState.currentSourceSkin) return streakState.currentSourceSkin;
    const item = getSourceInventoryItem();
    return item ? getSkinById(item.skinId) : null;
  }

  function getCurrentTargetSkin() {
    if (streakState.currentTargetSkin) return streakState.currentTargetSkin;
    if (typeof state !== 'undefined' && state) {
      const tid = state.selectedTargetId || state.targetSkinId || state.upgradeTargetId || '';
      if (tid) {
        const sk = getSkinById(tid);
        if (sk) return sk;
      }
    }
    const activeCard = document.querySelector(
      '#tab-upgrader [data-skin-id].ring-2, #tab-upgrader [data-skin-id].active, #tab-upgrader [data-skin-id][aria-selected="true"]'
    );
    if (activeCard) {
      const sk = getSkinById(activeCard.getAttribute('data-skin-id'));
      if (sk) return sk;
    }
    return null;
  }

  function setTargetSkinInStateAndDom(skin) {
    if (!skin) return;
    streakState.currentTargetSkin = skin;
    if (typeof state !== 'undefined' && state) {
      state.selectedTargetId = skin.id;
      state.targetSkinId = skin.id;
      state.upgradeTargetId = skin.id;
    }
    const upgTab = document.getElementById('tab-upgrader');
    if (upgTab) {
      upgTab.querySelectorAll('[data-skin-id]').forEach((el) => {
        el.classList.remove('ring-2', 'ring-amber-400');
      });
      const card = upgTab.querySelector(`[data-skin-id="${skin.id}"]`);
      if (card) card.classList.add('ring-2', 'ring-amber-400');
    }
  }

  function findClosestDoubleTarget(basePrice, excludeId) {
    const desired = Math.max(10, (Number(basePrice) || 0) * 2);
    let best = null;
    let bestDiff = Infinity;

    for (let i = 0; i < CATALOG_SKINS.length; i++) {
      const s = CATALOG_SKINS[i];
      if (!s || s.id === excludeId) continue;
      const p = Number(s.price) || 0;
      if (p <= (Number(basePrice) || 0)) continue;
      const diff = Math.abs(p - desired);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = s;
      }
    }
    return best;
  }

  function detectDirectionMode() {
    const upgTab = document.getElementById('tab-upgrader');
    if (!upgTab) return 'bottom';

    const activeTop = upgTab.querySelector(
      '[data-dir="top"].active, [data-direction="top"].active, .dir-top.active, [aria-pressed="true"][data-dir="top"]'
    );
    if (activeTop) return 'top';

    const buttons = upgTab.querySelectorAll('button');
    for (let i = 0; i < buttons.length; i++) {
      const b = buttons[i];
      const t = (b.textContent || '').trim().toLowerCase();
      const cls = b.className || '';
      const selected =
        b.getAttribute('aria-pressed') === 'true' ||
        cls.includes('btn-gold') ||
        cls.includes('ring-2') ||
        cls.includes('active') ||
        cls.includes('border-amber');
      if (selected && (t === 'сверху' || t.includes('сверху'))) return 'top';
      if (selected && (t === 'снизу' || t.includes('снизу'))) return 'bottom';
    }
    return 'bottom';
  }

  /* ------------------------------------------------------------------------
   * 2. СТИЛИ, ЭПИЧНЫЕ ЭФФЕКТЫ (x1 → x2 → x3 → x4+) И МОДАЛКА ГАРАНТА
   * ------------------------------------------------------------------------ */
  function ensureStyles() {
    if (document.getElementById('m13Styles')) return;
    const style = document.createElement('style');
    style.id = 'm13Styles';
    style.textContent = `
      @keyframes m13SectorReveal {
        0% {
          opacity: 0;
          transform: scale(0.82);
          filter: drop-shadow(0 0 0 rgba(250, 204, 21, 0));
        }
        100% {
          opacity: 1;
          transform: scale(1);
          filter: drop-shadow(0 0 16px rgba(250, 204, 21, 0.98));
        }
      }
      @keyframes m13GoldPulse {
        0%, 100% { filter: drop-shadow(0 0 9px rgba(250, 204, 21, 0.85)); }
        50% { filter: drop-shadow(0 0 20px rgba(254, 240, 138, 1)); }
      }
      .m13-gold-arc {
        transform-box: fill-box;
        transform-origin: center;
        animation: m13SectorReveal 0.5s cubic-bezier(0.22, 1, 0.36, 1) forwards, m13GoldPulse 1.35s ease-in-out 0.5s infinite;
      }

      @keyframes m13Shake {
        0%, 100% { transform: translate3d(0, 0, 0); }
        20% { transform: translate3d(-7px, 4px, 0); }
        40% { transform: translate3d(7px, -4px, 0); }
        60% { transform: translate3d(-5px, -3px, 0); }
        80% { transform: translate3d(5px, 3px, 0); }
      }
      .m13-shake-light { animation: m13Shake 0.35s ease-in-out 2; }
      .m13-shake-heavy { animation: m13Shake 0.42s ease-in-out 4; }

      .m13-aura-1 {
        box-shadow: 0 0 30px rgba(250, 204, 21, 0.65), 0 0 12px rgba(254, 240, 138, 0.45) !important;
        border-color: rgba(250, 204, 21, 0.9) !important;
      }
      .m13-aura-2 {
        box-shadow: 0 0 46px rgba(251, 146, 60, 0.85), 0 0 20px rgba(250, 204, 21, 0.72) !important;
        border-color: rgba(251, 146, 60, 0.98) !important;
      }
      .m13-aura-3 {
        box-shadow: 0 0 64px rgba(239, 68, 68, 0.95), 0 0 28px rgba(244, 63, 94, 0.8) !important;
        border-color: rgba(248, 113, 113, 1) !important;
      }
      .m13-aura-4 {
        box-shadow: 0 0 76px rgba(250, 204, 21, 0.98), 0 0 42px rgba(192, 132, 252, 0.85), 0 0 22px rgba(34, 211, 238, 0.85) !important;
        border-color: #fef08a !important;
      }

      @keyframes m13BannerPop {
        0% { opacity: 0; transform: translate(-50%, -40%) scale(0.72); }
        16% { opacity: 1; transform: translate(-50%, -50%) scale(1.08); }
        82% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        100% { opacity: 0; transform: translate(-50%, -58%) scale(0.94); }
      }
      @keyframes m13GodlikePulse {
        0%, 100% { box-shadow: 0 0 28px rgba(250, 204, 21, 0.85), 0 0 56px rgba(192, 132, 252, 0.55); }
        50% { box-shadow: 0 0 44px rgba(34, 211, 238, 0.95), 0 0 72px rgba(250, 204, 21, 0.85); }
      }
      #m13StreakBanner {
        display: none;
        position: fixed;
        top: 42%;
        left: 50%;
        z-index: 9997;
        pointer-events: none;
        text-align: center;
        padding: 14px 28px;
        border-radius: 22px;
        font-weight: 900;
        letter-spacing: 0.04em;
      }
      #m13StreakBanner.show {
        display: block;
        animation: m13BannerPop 1.7s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      #m13StreakBanner.godlike {
        animation: m13BannerPop 1.7s cubic-bezier(0.22, 1, 0.36, 1) forwards, m13GodlikePulse 0.45s ease-in-out infinite;
      }

      #m13GuarantorModal {
        display: none;
        position: fixed;
        inset: 0;
        z-index: 9999;
        background: rgba(3, 6, 13, 0.88);
        backdrop-filter: blur(10px);
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
    `;
    document.head.appendChild(style);
  }

  function findWheelSvg() {
    const upgTab = document.getElementById('tab-upgrader');
    if (!upgTab) return null;
    const svgs = upgTab.querySelectorAll('svg');
    for (let i = 0; i < svgs.length; i++) {
      const s = svgs[i];
      if (s.querySelector('circle, path')) {
        const r = s.getBoundingClientRect();
        if (Math.min(r.width, r.height) >= 120) return s;
      }
    }
    return svgs[0] || null;
  }

  function polarToCartesian(cx, cy, radius, angleDeg) {
    // 0° = 12 часов (вверх), 90° = 3 часа (вправо), 180° = 6 часов (вниз), 270° = 9 часов (влево)
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad)
    };
  }

  function describeArc(cx, cy, radius, startAngle, endAngle) {
    const start = polarToCartesian(cx, cy, radius, startAngle);
    const end = polarToCartesian(cx, cy, radius, endAngle);
    const sweep = normalizeAngle(endAngle - startAngle);
    const largeArcFlag = sweep > 180 ? '1' : '0';
    // sweep-flag = 1 -> по часовой стрелке (от startAngle к endAngle)
    return [
      'M', start.x.toFixed(2), start.y.toFixed(2),
      'A', radius, radius, 0, largeArcFlag, 1,
      end.x.toFixed(2), end.y.toFixed(2)
    ].join(' ');
  }

  function clearGoldenSectorSvg() {
    const wheel = findWheelSvg();
    if (!wheel) return;
    const old = wheel.querySelector('#m13GoldenSectorGroup');
    if (old) old.remove();
  }

  function renderGoldenSectorOnWheel() {
    const wheel = findWheelSvg();
    if (!wheel) return;
    clearGoldenSectorSvg();
    if (!streakState.hasGoldenSector) return;

    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('id', 'm13GoldenSectorGroup');
    g.setAttribute('class', 'm13-gold-arc');

    const vb = (wheel.getAttribute('viewBox') || '0 0 240 240').split(/[\s,]+/).map(Number);
    const size = vb.length === 4 && vb[2] > 0 ? vb[2] : 240;
    const cx = size / 2;
    const cy = size / 2;
    const radius = Math.max(40, size * 0.42);

    const half = GOLDEN_SPAN_DEG / 2;
    const startDeg = normalizeAngle(streakState.goldenCenterDeg - half);
    const endDeg = normalizeAngle(streakState.goldenCenterDeg + half);

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', describeArc(cx, cy, radius, startDeg, endDeg));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#fef08a');
    path.setAttribute('stroke-width', String(Math.max(10, Math.round(size * 0.065))));
    path.setAttribute('stroke-linecap', 'round');

    g.appendChild(path);
    wheel.appendChild(g);
  }

  function rollGoldenSectorForRound(forceSpawn = false) {
    const dir = detectDirectionMode();
    streakState.direction = dir;
    streakState.goldenCenterDeg = dir === 'top' ? 0 : 180;

    const summoned = streakState.summonNextRound === true;
    streakState.summonNextRound = false;

    const spawned = forceSpawn || summoned || Math.random() < GOLDEN_SECTOR_CHANCE;
    streakState.hasGoldenSector = spawned;

    if (spawned) {
      renderGoldenSectorOnWheel();
    } else {
      clearGoldenSectorSvg();
    }
    return spawned;
  }

  function clearWheelEffects() {
    const wheel = findWheelSvg();
    const container = wheel?.parentElement || document.getElementById('tab-upgrader');
    const upgTab = document.getElementById('tab-upgrader');
    if (container) {
      container.classList.remove(
        'm13-aura-1', 'm13-aura-2', 'm13-aura-3', 'm13-aura-4',
        'm13-shake-light', 'm13-shake-heavy'
      );
    }
    if (upgTab) {
      upgTab.classList.remove('m13-shake-light', 'm13-shake-heavy');
    }
  }

  function applyStreakEpicEffects(level) {
    const wheel = findWheelSvg();
    const container = wheel?.parentElement || document.getElementById('tab-upgrader');
    const upgTab = document.getElementById('tab-upgrader');

    clearWheelEffects();

    let bannerTitle = '';
    let bannerSub = '';
    let bannerStyle = '';
    let isGodlike = false;

    if (level <= 1) {
      if (container) container.classList.add('m13-aura-1');
      if (typeof window.ParticleFX !== 'undefined' && window.ParticleFX.burst) {
        window.ParticleFX.burst(window.innerWidth * 0.5, window.innerHeight * 0.38, {
          count: 34,
          speed: 6.5,
          colors: ['#fef08a', '#facc15', '#f59e0b']
        });
      }
      bannerTitle = '⚡ СТРИК x1';
      bannerSub = 'Золотая вспышка! Лесенка x2 запущена';
      bannerStyle = 'background:linear-gradient(135deg,rgba(120,53,15,0.96),rgba(15,23,42,0.97));border:2px solid #facc15;color:#fef08a;font-size:24px;';
    } else if (level === 2) {
      if (container) container.classList.add('m13-aura-2', 'm13-shake-light');
      if (typeof window.ParticleFX !== 'undefined' && window.ParticleFX.burst) {
        window.ParticleFX.burst(window.innerWidth * 0.35, window.innerHeight * 0.4, { count: 44, speed: 8.2, colors: ['#fb923c', '#facc15'] });
        window.ParticleFX.burst(window.innerWidth * 0.65, window.innerHeight * 0.4, { count: 44, speed: 8.2, colors: ['#fb923c', '#facc15'] });
      }
      bannerTitle = '🔥 СТРИК x2';
      bannerSub = 'Оранжево-золотое пламя! Цель удвоена';
      bannerStyle = 'background:linear-gradient(135deg,rgba(154,52,18,0.97),rgba(15,23,42,0.98));border:2px solid #fb923c;color:#fed7aa;font-size:28px;padding:18px 34px;';
    } else if (level === 3) {
      if (container) container.classList.add('m13-aura-3');
      if (upgTab) {
        upgTab.classList.remove('m13-shake-heavy');
        void upgTab.offsetWidth;
        upgTab.classList.add('m13-shake-heavy');
      }
      if (typeof window.ParticleFX !== 'undefined' && window.ParticleFX.celebrateWin) {
        window.ParticleFX.celebrateWin('arcane');
      }
      bannerTitle = '💥 СТРИК x3';
      bannerSub = 'Arcane-овердрайв! Молнии и тряска экрана';
      bannerStyle = 'background:linear-gradient(135deg,rgba(153,27,27,0.98),rgba(15,23,42,0.98));border:2px solid #f87171;color:#fecaca;font-size:32px;padding:20px 38px;';
    } else {
      isGodlike = true;
      if (container) container.classList.add('m13-aura-4');
      if (upgTab) {
        upgTab.classList.remove('m13-shake-heavy');
        void upgTab.offsetWidth;
        upgTab.classList.add('m13-shake-heavy');
      }
      if (typeof window.ParticleFX !== 'undefined' && window.ParticleFX.celebrateWin) {
        window.ParticleFX.celebrateWin('nameless');
      }
      if (typeof window.ParticleFX !== 'undefined' && window.ParticleFX.burst) {
        window.ParticleFX.burst(window.innerWidth * 0.25, window.innerHeight * 0.35, { count: 48, speed: 9.5, colors: ['#fef08a', '#c084fc', '#22d3ee'] });
        window.ParticleFX.burst(window.innerWidth * 0.75, window.innerHeight * 0.35, { count: 48, speed: 9.5, colors: ['#fef08a', '#c084fc', '#22d3ee'] });
      }
      bannerTitle = `👑 СТРИК x${level}`;
      bannerSub = 'GODLIKE • Nameless-сияние!';
      bannerStyle = 'background:linear-gradient(135deg,rgba(120,53,15,0.98),rgba(88,28,135,0.97));border:2px solid #fef08a;color:#fef9c3;font-size:36px;padding:22px 42px;';
    }

    let banner = document.getElementById('m13StreakBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'm13StreakBanner';
      document.body.appendChild(banner);
    }

    banner.style.cssText = bannerStyle;
    banner.innerHTML = `<div>${esc(bannerTitle)}</div><div style="font-size:12px;font-weight:700;margin-top:4px;opacity:0.95;">${esc(bannerSub)}</div>`;
    banner.classList.remove('show', 'godlike');
    void banner.offsetWidth;
    banner.classList.add('show');
    if (isGodlike) banner.classList.add('godlike');

    if (streakState.bannerTimer) clearTimeout(streakState.bannerTimer);
    streakState.bannerTimer = setTimeout(() => {
      banner.classList.remove('show', 'godlike');
    }, 1750);
  }

  /* ------------------------------------------------------------------------
   * 3. МОДАЛЬНОЕ ОКНО «🛡 ГАРАНТ ОСТАЛСЯ (Стрик x[N])»
   * ------------------------------------------------------------------------ */
  function createGuarantorModal() {
    if (document.getElementById('m13GuarantorModal')) return;

    const modal = document.createElement('div');
    modal.id = 'm13GuarantorModal';
    modal.innerHTML = `
      <div style="width:100%;max-width:440px;background:linear-gradient(165deg,#17130a,#080c16);border:2px solid rgba(250,204,21,0.8);border-radius:24px;padding:20px;box-shadow:0 24px 70px rgba(0,0,0,0.92);color:#f8fafc;text-align:center;">
        <div id="m13GuarantorTitle" style="font-size:21px;font-weight:900;color:#fde047;margin-bottom:6px;">🛡 ГАРАНТ ОСТАЛСЯ</div>
        <div style="font-size:12px;color:#cbd5e1;margin-bottom:14px;">Стрик прервался, но сохранённый гарант остался у вас.</div>
        <div style="background:rgba(15,23,42,0.88);border:1px solid rgba(250,204,21,0.35);border-radius:18px;padding:14px;display:flex;flex-direction:column;align-items:center;gap:6px;margin-bottom:14px;">
          <div id="m13GuarantorSvg"></div>
          <div id="m13GuarantorName" style="font-size:14px;font-weight:900;color:#ffffff;">—</div>
          <div id="m13GuarantorPrice" style="font-size:13px;font-weight:800;color:#fde047;">0 G</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button id="m13ClaimGuarantorBtn" type="button" style="width:100%;padding:12px 14px;border-radius:14px;background:linear-gradient(135deg,#34d399,#059669);border:none;color:#052e16;font-weight:900;font-size:13px;cursor:pointer;">📦 Забрать скин</button>
          <button id="m13RetryTargetBtn" type="button" style="width:100%;padding:12px 14px;border-radius:14px;background:linear-gradient(135deg,#fde047,#f59e0b);border:none;color:#1c1202;font-weight:900;font-size:13px;cursor:pointer;">⚡ Улучшить на цель срыва</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('m13ClaimGuarantorBtn').addEventListener('click', () => {
      const gSkin = streakState.guarantorSkin;
      closeGuarantorModal();
      resetStreakState();
      if (!gSkin || typeof state === 'undefined' || !state) return;
      state.inventory.push({
        uid: `m13_guar_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        skinId: gSkin.id
      });
      if (typeof saveState === 'function') saveState();
      if (typeof renderHeader === 'function') renderHeader();
      if (typeof window.renderInventory === 'function') window.renderInventory();
      notify(`Гарант «${gSkin.name}» добавлен на склад!`, 'win');
    });

    document.getElementById('m13RetryTargetBtn').addEventListener('click', () => {
      const gSkin = streakState.guarantorSkin;
      const failedTarget = streakState.failedTargetSkin;
      closeGuarantorModal();
      resetStreakState();
      if (!gSkin || !failedTarget) return;

      streakState.currentSourceSkin = gSkin;
      setTargetSkinInStateAndDom(failedTarget);
      rollGoldenSectorForRound(false);
      notify(`Решающий апгрейд: ${gSkin.name} → ${failedTarget.name}!`, 'info');
      triggerSingleSpin();
    });
  }

  function openGuarantorModal(guarantorSkin, failedTargetSkin, levelAtLoss) {
    createGuarantorModal();
    const modal = document.getElementById('m13GuarantorModal');
    if (!modal || !guarantorSkin) return;

    document.getElementById('m13GuarantorTitle').textContent = `🛡 ГАРАНТ ОСТАЛСЯ (Стрик x${Math.max(1, levelAtLoss || 1)})`;
    document.getElementById('m13GuarantorSvg').innerHTML = safeRenderSvg(guarantorSkin, 'w-32 h-20');
    document.getElementById('m13GuarantorName').textContent = guarantorSkin.name;
    document.getElementById('m13GuarantorPrice').textContent = fmtG(guarantorSkin.price);

    const retryBtn = document.getElementById('m13RetryTargetBtn');
    retryBtn.textContent = failedTargetSkin
      ? `⚡ Улучшить на ${failedTargetSkin.name}`
      : '⚡ Улучшить на цель срыва';

    modal.style.display = 'flex';
  }

  function closeGuarantorModal() {
    const modal = document.getElementById('m13GuarantorModal');
    if (modal) modal.style.display = 'none';
  }

  function resetStreakState() {
    if (streakState.autoTimer) {
      clearTimeout(streakState.autoTimer);
      streakState.autoTimer = null;
    }
    if (streakState.resolveTimer) {
      clearTimeout(streakState.resolveTimer);
      streakState.resolveTimer = null;
    }
    streakState.active = false;
    streakState.streakLevel = 0;
    streakState.isStreakSpin = false;
    streakState.isSpinning = false;
    streakState.isResolving = false;
    streakState.currentSourceSkin = null;
    streakState.currentTargetSkin = null;
    streakState.guarantorSkin = null;
    streakState.failedTargetSkin = null;
    clearWheelEffects();
  }

  /* ------------------------------------------------------------------------
   * 4. ЛЕСЕНКА БЕЗ ДВОЙНЫХ ПРОКРУТОВ И ПРОВЕРКА ОСТАНОВКИ СТРЕЛКИ
   * ------------------------------------------------------------------------ */
  function findUpgradeButton() {
    if (streakState.lastSpinBtn && document.body.contains(streakState.lastSpinBtn)) {
      return streakState.lastSpinBtn;
    }
    const direct = document.querySelector(
      '#tab-upgrader #upgradeBtn, #tab-upgrader #startUpgradeBtn, #tab-upgrader button[data-action="upgrade"]'
    );
    if (direct) return direct;
    return (
      Array.from(document.querySelectorAll('#tab-upgrader button')).find((b) =>
        (b.textContent || '').toLowerCase().includes('запустить апгрейд')
      ) || null
    );
  }

  function triggerSingleSpin() {
    if (streakState.isSpinning) return;
    const btn = findUpgradeButton();
    if (!btn || btn.disabled) return;
    streakState.isStreakSpin = true;
    streakState.isSpinning = true;
    streakState.lastSpinStartTs = Date.now();
    btn.click();
  }

  function scheduleNextLadderSpin() {
    if (streakState.autoTimer) clearTimeout(streakState.autoTimer);
    streakState.autoTimer = setTimeout(() => {
      streakState.autoTimer = null;
      if (!streakState.active) return;
      rollGoldenSectorForRound(false);
      triggerSingleSpin();
    }, LADDER_DELAY_MS);
  }

  function resolveOutcome(isWin, parsedAngle) {
    if (streakState.isResolving) return;
    streakState.isResolving = true;

    const tgtSkin = getCurrentTargetSkin();
    const wasStreakSpin = streakState.isStreakSpin;
    const levelBeforeLoss = streakState.streakLevel;

    if (streakState.resolveTimer) clearTimeout(streakState.resolveTimer);
    streakState.resolveTimer = setTimeout(() => {
      streakState.isResolving = false;
      streakState.isSpinning = false;
      streakState.isStreakSpin = false;

      const hitGolden =
        streakState.hasGoldenSector &&
        typeof parsedAngle === 'number' &&
        angularDiffDeg(parsedAngle, streakState.goldenCenterDeg) <= GOLDEN_TOLERANCE_DEG;

      if (hitGolden && tgtSkin) {
        streakState.active = true;
        streakState.streakLevel += 1;
        streakState.guarantorSkin = tgtSkin;
        streakState.currentSourceSkin = tgtSkin;

        applyStreakEpicEffects(streakState.streakLevel);

        const nextTarget = findClosestDoubleTarget(tgtSkin.price, tgtSkin.id);
        if (!nextTarget) {
          if (typeof state !== 'undefined' && state) {
            state.inventory.push({ uid: `m13_top_${Date.now()}`, skinId: tgtSkin.id });
            if (typeof saveState === 'function') saveState();
            if (typeof renderHeader === 'function') renderHeader();
            if (typeof window.renderInventory === 'function') window.renderInventory();
          }
          resetStreakState();
          notify(`🏆 ПОБЕДА НА СТРИКЕ x${levelBeforeLoss + 1}! «${tgtSkin.name}» на складе.`, 'win');
          return;
        }

        setTargetSkinInStateAndDom(nextTarget);
        scheduleNextLadderSpin();
        return;
      }

      if (wasStreakSpin && streakState.active && isWin) {
        const finalLevel = Math.max(1, streakState.streakLevel);
        const prizeName = tgtSkin ? tgtSkin.name : 'скин';
        resetStreakState();
        rollGoldenSectorForRound(false);
        notify(`🏆 ПОБЕДА НА СТРИКЕ x${finalLevel}! Вы забрали «${prizeName}».`, 'win');
        return;
      }

      if (streakState.active && !isWin && streakState.guarantorSkin) {
        streakState.failedTargetSkin = tgtSkin || streakState.failedTargetSkin;
        openGuarantorModal(streakState.guarantorSkin, streakState.failedTargetSkin, levelBeforeLoss);
        return;
      }

      streakState.currentSourceSkin = null;
      streakState.currentTargetSkin = null;
      rollGoldenSectorForRound(false);
    }, RESOLVE_DELAY_MS);
  }

  function bindUpgradeHooks() {
    if (!document.body.dataset.m13ClickBound) {
      document.body.dataset.m13ClickBound = '1';
      document.addEventListener(
        'click',
        (e) => {
          const upgTab = document.getElementById('tab-upgrader');
          if (!upgTab || !upgTab.contains(e.target)) return;
          const btn = e.target.closest ? e.target.closest('button') : null;
          if (!btn) return;

          const txt = (btn.textContent || '').trim().toLowerCase();
          if (
            btn.id === 'upgradeBtn' ||
            btn.id === 'startUpgradeBtn' ||
            txt.includes('запустить апгрейд') ||
            txt.includes('начать апгрейд')
          ) {
            streakState.lastSpinBtn = btn;
            streakState.lastSpinStartTs = Date.now();
            streakState.isSpinning = true;
            if (!streakState.currentSourceSkin) streakState.currentSourceSkin = getCurrentSourceSkin();
            if (!streakState.currentTargetSkin) streakState.currentTargetSkin = getCurrentTargetSkin();
            if (!streakState.active && !streakState.hasGoldenSector) {
              rollGoldenSectorForRound(false);
            } else {
              renderGoldenSectorOnWheel();
            }
          } else if (txt === 'сверху' || txt === 'снизу' || txt.includes('сверху') || txt.includes('снизу')) {
            setTimeout(() => {
              streakState.direction = detectDirectionMode();
              streakState.goldenCenterDeg = streakState.direction === 'top' ? 0 : 180;
              if (streakState.hasGoldenSector) renderGoldenSectorOnWheel();
            }, 60);
          }
        },
        true
      );
    }

    if (typeof window.showToast === 'function' && !window.showToast._m13Hooked) {
      const origToast = window.showToast;
      window.showToast = function m13ToastHook(msg, type = 'info') {
        const text = String(msg || '');
        const lower = text.toLowerCase();
        const isUpgradeTab = !document.getElementById('tab-upgrader')?.classList.contains('hidden');
        const recentSpin = Date.now() - streakState.lastSpinStartTs < 6500;

        if (isUpgradeTab && recentSpin && !streakState.isResolving) {
          const isWin = type === 'win' || lower.includes('успех') || lower.includes('выигра') || lower.includes('пройден');
          const isLoss = type === 'err' || type === 'error' || lower.includes('неудач') || lower.includes('срыв') || lower.includes('проигр');
          if (isWin || isLoss) {
            const match = text.match(/(-?\d+(?:\.\d+)?)\s*°/);
            const angle = match ? normalizeAngle(Number(match[1])) : null;
            resolveOutcome(isWin, angle);
          }
        }
        return origToast.apply(this, arguments);
      };
      window.showToast._m13Hooked = true;
    }
  }

  /* ------------------------------------------------------------------------
   * 5. КНОПКА «⚡ ПРИЗВАТЬ ЗОЛОТУЮ ЗОНУ» В «РАСШИРЕННЫЙ АБЬЮЗ»
   * ------------------------------------------------------------------------ */
  function injectSummonGoldenButton() {
    const abuseSec = document.getElementById('m3ExtendedAbuseSection');
    if (!abuseSec || document.getElementById('m13SummonGoldenBtn')) return;

    const btn = document.createElement('button');
    btn.id = 'm13SummonGoldenBtn';
    btn.type = 'button';
    btn.textContent = '⚡ Призвать Золотую зону (Следующий раунд)';
    btn.className =
      'w-full py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/70 text-amber-200 font-black text-[11px] transition';

    btn.addEventListener('click', () => {
      streakState.summonNextRound = true;
      streakState.hasGoldenSector = true;
      streakState.direction = detectDirectionMode();
      streakState.goldenCenterDeg = streakState.direction === 'top' ? 0 : 180;
      renderGoldenSectorOnWheel();
      notify('⚡ Золотая зона призвана на следующий раунд!', 'info');
    });

    abuseSec.appendChild(btn);
  }

  /* ------------------------------------------------------------------------
   * 6. КНОПКА «🚫 Без титула» И СКРЫТИЕ БЕЙДЖА [Перчатки]
   * ------------------------------------------------------------------------ */
  function hideGlovesBadgeInHeader() {
    const headerBox = document.getElementById('m9HeaderRoleBadges');
    if (headerBox) {
      headerBox.querySelectorAll('span').forEach((sp) => {
        const txt = (sp.textContent || '').trim();
        if (txt === '[Перчатки]' || txt === 'Перчатки') {
          sp.remove();
        }
      });
    }
    const header = document.querySelector('header');
    if (header) {
      header.querySelectorAll('span, div').forEach((el) => {
        if (el.id === 'm9HeaderRoleBadges' || el.closest('#m9HeaderRoleBadges')) return;
        const txt = (el.textContent || '').trim();
        if (txt === '[Перчатки]' || txt === 'Перчатки') {
          el.style.display = 'none';
        }
      });
    }
  }

  function clearActiveTitle() {
    try {
      localStorage.removeItem(ACTIVE_TITLE_KEY);
    } catch (_e) {}

    try {
      const raw = JSON.parse(localStorage.getItem(M9_STORAGE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        raw.selectedTitle = '';
        localStorage.setItem(M9_STORAGE_KEY, JSON.stringify(raw));
      }
    } catch (_e) {}

    hideGlovesBadgeInHeader();

    const activeLabel = document.getElementById('m9ActiveTitleLabel');
    if (activeLabel) activeLabel.textContent = 'Не выбран';

    document.querySelectorAll('.m9-title-btn').forEach((btn) => {
      btn.className =
        'm9-title-btn px-2.5 py-1 rounded-lg text-[11px] font-black border transition bg-[#090f1d] border-slate-700 text-amber-200 hover:border-amber-400/60';
    });

    notify('Титул снят', 'info');
  }

  function injectClearTitleButton() {
    const achTab = document.getElementById('tab-achievements');
    if (!achTab) return;

    const nativeClear = document.getElementById('m9ClearTitleBtn');
    if (nativeClear && !nativeClear.dataset.m13Bound) {
      nativeClear.dataset.m13Bound = '1';
      nativeClear.addEventListener(
        'click',
        (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          clearActiveTitle();
        },
        true
      );
    }

    if (!document.getElementById('m13NoTitleBtn')) {
      const anchor = nativeClear || document.getElementById('m9ActiveTitleLabel')?.parentElement;
      if (anchor && anchor.parentElement) {
        const btn = document.createElement('button');
        btn.id = 'm13NoTitleBtn';
        btn.type = 'button';
        btn.textContent = '🚫 Без титула';
        btn.className =
          'px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/50 text-rose-200 text-[11px] font-black transition';
        btn.addEventListener('click', clearActiveTitle);
        anchor.parentElement.appendChild(btn);
      }
    }
  }

  /* ------------------------------------------------------------------------
   * 7. ИНИЦИАЛИЗАЦИЯ (БЕЗ САЛЮТА ПРИ СТАРТЕ)
   * ------------------------------------------------------------------------ */
  ensureStyles();
  createGuarantorModal();
  bindUpgradeHooks();
  injectSummonGoldenButton();
  injectClearTitleButton();

  try {
    if (localStorage.getItem(ACTIVE_TITLE_KEY) === '[Перчатки]') {
      localStorage.removeItem(ACTIVE_TITLE_KEY);
    }
  } catch (_e) {}

  hideGlovesBadgeInHeader();
  rollGoldenSectorForRound(false);

  setInterval(() => {
    injectSummonGoldenButton();
    injectClearTitleButton();
    hideGlovesBadgeInHeader();
    if (streakState.hasGoldenSector) {
      renderGoldenSectorOnWheel();
    }
  }, 2500);

  console.log('[StandoffYou] Module #13 v3 loaded: 0.5% golden sector, summon button, 6h/12h geometry & streak x1..x4+ ready.');
})();