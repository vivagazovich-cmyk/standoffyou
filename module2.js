/* ============================================================================
 * STANDOFF CRAFT — МОДУЛЬ №2 (module2.js)
 * Детализированные многослойные SVG-модели оружия + Canvas-движок частиц.
 * Подключается ПОСЛЕ module1.js (чистый JS, без HTML/CSS/Supabase-ломок).
 * ============================================================================ */
(function StandoffCraftModule2() {
  'use strict';

  /* ------------------------------------------------------------------------
   * 1. ПАЛИТРЫ УЗОРОВ И РЕДКОСТЕЙ (ПО НАЗВАНИЮ СКИНА И RARITIES)
   * ------------------------------------------------------------------------ */
  const FINISH_THEMES = [
    { match: /dragon|glass|crimson|blood|reaper|sanguine|ghoul/i, stops: ['#fecaca', '#ef4444', '#991b1b', '#1c0609'], accent: '#fb7185', pattern: 'scales' },
    { match: /gold|gilded|amber|solaris|helios|zenith|apex|nameless/i, stops: ['#fef9c3', '#facc15', '#d97706', '#451a03'], accent: '#fde047', pattern: 'circuit' },
    { match: /cyber|neon|plasma|pulse|flux|prism|rift/i, stops: ['#e0f2fe', '#38bdf8', '#818cf8', '#1e1b4b'], accent: '#22d3ee', pattern: 'grid' },
    { match: /nebula|astral|quasar|stardust|universe|aurora/i, stops: ['#fae8ff', '#c084fc', '#4f46e5', '#090d24'], accent: '#e879f9', pattern: 'stars' },
    { match: /emerald|jade|toxic|venom|poison|forest|hydra/i, stops: ['#d1fae5', '#34d399', '#059669', '#022c22'], accent: '#6ee7b7', pattern: 'hex' },
    { match: /inferno|phoenix|afterburner|magma|blaze|fang/i, stops: ['#fef08a', '#fb923c', '#dc2626', '#2a0707'], accent: '#fdba74', pattern: 'flame' },
    { match: /cryo|glacier|arctic|frost|cobalt|wave|sport/i, stops: ['#f0f9ff', '#60a5fa', '#1d4ed8', '#081838'], accent: '#7dd3fc', pattern: 'stripes' },
    { match: /obsidian|shadow|nightfall|stealth|wraith|carbon|onyx/i, stops: ['#cbd5e1', '#475569', '#1e293b', '#05070c'], accent: '#94a3b8', pattern: 'carbon' }
  ];

  function resolveTheme(skin) {
    const name = String(skin?.name || '');
    for (let i = 0; i < FINISH_THEMES.length; i++) {
      if (FINISH_THEMES[i].match.test(name)) return FINISH_THEMES[i];
    }
    const rarColor = (typeof RARITIES !== 'undefined' && RARITIES[skin?.rarity]?.color) || '#94a3b8';
    return { stops: ['#ffffff', rarColor, '#1e293b', '#090d16'], accent: rarColor, pattern: 'stripes' };
  }

  function resolveArchetype(skin) {
    const id = String(skin?.id || '').toLowerCase();
    const name = String(skin?.name || '').toLowerCase();
    const type = String(skin?.type || '').toLowerCase();

    if (id.includes('karambit') || name.includes('karambit')) return 'karambit';
    if (id.includes('m9') || name.includes('m9')) return 'm9_bayonet';
    if (id.includes('butterfly') || name.includes('butterfly')) return 'butterfly';
    if (id.includes('kunai') || name.includes('kunai')) return 'kunai';
    if (id.includes('scorpion') || name.includes('scorpion')) return 'scorpion';
    if (id.includes('tanto') || name.includes('tanto')) return 'tanto';
    if (id.includes('dual_daggers') || id.includes('daggers') || name.includes('dual daggers') || name.includes('daggers')) return 'dual_daggers';
    if (id.includes('kukri') || name.includes('kukri')) return 'kukri';
    if (id.includes('fang') || name.includes('fang')) return 'fang';
    if (id.includes('sting') || name.includes('sting')) return 'sting';
    if (type === 'glove' || id.includes('glove') || name.includes('glove')) return 'glove';
    if (type === 'sniper' || id.includes('awm') || name.includes('awm')) return 'sniper';
    if (type === 'pistol' || /deagle|desert eagle|usp|glock|g22|p350/.test(id + ' ' + name)) return 'pistol';
    if (type === 'rifle' || /akr|m4a1|m4/.test(id + ' ' + name)) return 'rifle';
    return type || 'rifle';
  }

  function svgPatternDefs(patId, pattern, accent) {
    if (pattern === 'grid') {
      return `<pattern id="${patId}" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M 10 0 L 0 0 0 10" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="0.9"/></pattern>`;
    }
    if (pattern === 'hex') {
      return `<pattern id="${patId}" width="14" height="12" patternUnits="userSpaceOnUse"><polygon points="7,1 13,4 13,9 7,12 1,9 1,4" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="0.8"/></pattern>`;
    }
    if (pattern === 'carbon') {
      return `<pattern id="${patId}" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#ffffff" fill-opacity="0.12"/><rect x="3" y="3" width="3" height="3" fill="#000000" fill-opacity="0.35"/></pattern>`;
    }
    if (pattern === 'stars') {
      return `<pattern id="${patId}" width="18" height="14" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.1" fill="#ffffff" fill-opacity="0.8"/><circle cx="13" cy="10" r="0.8" fill="${accent}"/><circle cx="15" cy="3" r="0.6" fill="#ffffff" fill-opacity="0.6"/></pattern>`;
    }
    if (pattern === 'circuit') {
      return `<pattern id="${patId}" width="16" height="12" patternUnits="userSpaceOnUse"><path d="M0 6 H6 L10 2 H16" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="0.8"/><circle cx="6" cy="6" r="1.2" fill="${accent}"/></pattern>`;
    }
    return `<pattern id="${patId}" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><line x1="0" y1="0" x2="0" y2="12" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1.2"/></pattern>`;
  }

  /* ------------------------------------------------------------------------
   * 2. МНОГОСЛОЙНЫЕ SVG-ЧЕРТЕЖИ ПО КАЖДОМУ ТИПУ ОРУЖИЯ
   * ------------------------------------------------------------------------ */
  function buildWeaponGeometry(arch, gradId, patId, accent, skin) {
    const idStr = String(skin?.id || '').toLowerCase();
    const nameStr = String(skin?.name || '').toLowerCase();

    switch (arch) {
      case 'karambit':
        return `
          <circle cx="24" cy="40" r="9.5" fill="none" stroke="url(#${gradId})" stroke-width="4.5"/>
          <circle cx="24" cy="40" r="5" fill="#06080f" stroke="${accent}" stroke-width="0.8"/>
          <path d="M31 35 C46 24, 58 26, 66 32 L58 46 C49 41, 41 42, 33 44 Z" fill="#111827" stroke="${accent}" stroke-width="1.2"/>
          <path d="M64 31 C86 19, 108 14, 117 8 C113 31, 94 50, 62 50 C59 44, 60 36, 64 31 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <path d="M64 31 C86 19, 108 14, 117 8 C113 31, 94 50, 62 50 Z" fill="url(#${patId})"/>
          <path d="M68 35 C86 26, 102 22, 111 17" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1.2"/>
        `;

      case 'm9_bayonet':
        return `
          <rect x="6" y="29" width="32" height="10" rx="3.5" fill="#111827" stroke="${accent}" stroke-width="1.2"/>
          <path d="M37 21 L45 21 L47 47 L38 47 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.3"/>
          <path d="M46 26 L116 24 L106 38 L46 41 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <path d="M46 26 L116 24 L106 38 L46 41 Z" fill="url(#${patId})"/>
          <line x1="52" y1="33" x2="103" y2="32" stroke="#06080f" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="48" y1="28" x2="112" y2="26" stroke="#ffffff" stroke-opacity="0.6" stroke-width="1"/>
        `;

      case 'butterfly':
        return `
          <path d="M12 36 L44 31 L45 39 L13 44 Z" fill="#182235" stroke="${accent}" stroke-width="1.2"/>
          <path d="M74 31 L114 35 L112 43 L74 39 Z" fill="#182235" stroke="${accent}" stroke-width="1.2"/>
          <circle cx="46" cy="35" r="3" fill="${accent}"/>
          <circle cx="72" cy="35" r="3" fill="${accent}"/>
          <path d="M46 26 L72 24 L112 15 L102 35 L72 44 L46 43 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <path d="M46 26 L72 24 L112 15 L102 35 L72 44 L46 43 Z" fill="url(#${patId})"/>
          <line x1="49" y1="35" x2="102" y2="33" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1"/>
        `;

      case 'kunai':
        return `
          <circle cx="16" cy="34" r="7" fill="none" stroke="url(#${gradId})" stroke-width="3.6"/>
          <rect x="23" y="30" width="24" height="8" rx="2" fill="#111827" stroke="${accent}" stroke-width="1.1"/>
          <polygon points="47,23 116,34 47,45 55,34" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <polygon points="47,23 116,34 47,45 55,34" fill="url(#${patId})"/>
          <line x1="53" y1="34" x2="112" y2="34" stroke="#ffffff" stroke-opacity="0.6" stroke-width="1"/>
        `;

      case 'scorpion':
        return `
          <path d="M8 38 L36 33 L38 42 L10 47 Z" fill="#111827" stroke="${accent}" stroke-width="1.2"/>
          <path d="M37 25 L44 25 L45 45 L38 45 Z" fill="${accent}" fill-opacity="0.85"/>
          <path d="M44 28 C68 27, 94 22, 116 12 C108 32, 92 44, 62 44 L44 41 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <path d="M44 28 C68 27, 94 22, 116 12 C108 32, 92 44, 62 44 L44 41 Z" fill="url(#${patId})"/>
        `;

      case 'tanto':
        return `
          <rect x="6" y="30" width="34" height="9" rx="2" fill="#111827" stroke="${accent}" stroke-width="1.2"/>
          <rect x="40" y="24" width="6" height="21" rx="1.5" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.2"/>
          <path d="M46 26 L98 26 L116 36 L98 41 L46 41 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <path d="M46 26 L98 26 L116 36 L98 41 L46 41 Z" fill="url(#${patId})"/>
          <line x1="98" y1="26" x2="98" y2="41" stroke="#ffffff" stroke-opacity="0.65" stroke-width="1.1"/>
        `;

      case 'dual_daggers':
        return `
          <polygon points="10,20 56,16 46,27 12,26" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.2"/>
          <rect x="55" y="15" width="22" height="7" rx="2" fill="#111827" stroke="${accent}" stroke-width="1"/>
          <polygon points="64,43 114,38 104,49 66,49" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.3"/>
          <polygon points="64,43 114,38 104,49 66,49" fill="url(#${patId})"/>
          <rect x="43" y="42" width="22" height="7" rx="2" fill="#111827" stroke="${accent}" stroke-width="1"/>
        `;

      case 'kukri':
        return `
          <path d="M8 38 L35 31 L39 41 L12 48 Z" fill="#111827" stroke="${accent}" stroke-width="1.2"/>
          <path d="M38 26 C64 20, 92 22, 116 31 C106 47, 78 51, 52 44 L38 40 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <path d="M38 26 C64 20, 92 22, 116 31 C106 47, 78 51, 52 44 L38 40 Z" fill="url(#${patId})"/>
        `;

      case 'fang':
        return `
          <rect x="8" y="31" width="30" height="9" rx="3" fill="#111827" stroke="${accent}" stroke-width="1.2"/>
          <path d="M38 24 C66 22, 95 27, 116 42 C92 43, 66 44, 38 42 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <path d="M38 24 C66 22, 95 27, 116 42 C92 43, 66 44, 38 42 Z" fill="url(#${patId})"/>
        `;

      case 'sting':
        return `
          <rect x="8" y="32" width="30" height="8" rx="2.5" fill="#111827" stroke="${accent}" stroke-width="1.2"/>
          <path d="M38 28 L76 29 L116 35 L76 42 L38 41 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <path d="M38 28 L76 29 L116 35 L76 42 L38 41 Z" fill="url(#${patId})"/>
          <circle cx="62" cy="35" r="2.2" fill="${accent}"/>
        `;

      case 'glove':
        return `
          <path d="M36 52 L34 30 C34 22, 40 19, 46 21 L46 11 C46 7, 53 7, 53 11 L53 20 L58 20 L58 9 C58 5, 65 5, 65 9 L65 20 L70 20 L70 11 C70 7, 77 7, 77 11 L77 22 L82 22 L82 15 C82 12, 88 12, 88 15 L88 36 C88 46, 80 53, 67 54 L42 54 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <path d="M36 52 L34 30 C34 22, 40 19, 46 21 L46 11 C46 7, 53 7, 53 11 L53 20 L58 20 L58 9 C58 5, 65 5, 65 9 L65 20 L70 20 L70 11 C70 7, 77 7, 77 11 L77 22 L82 22 L82 15 C82 12, 88 12, 88 15 L88 36 C88 46, 80 53, 67 54 L42 54 Z" fill="url(#${patId})"/>
          <path d="M38 43 H85" stroke="${accent}" stroke-width="2.4" stroke-linecap="round"/>
        `;

      case 'sniper':
        return `
          <rect x="44" y="10" width="38" height="7" rx="2.5" fill="#0f172a" stroke="${accent}" stroke-width="1.2"/>
          <circle cx="52" cy="13.5" r="2" fill="${accent}"/>
          <circle cx="74" cy="13.5" r="2" fill="${accent}"/>
          <path d="M6 34 L30 29 L38 22 L88 22 L117 23 L117 28 L88 29 L80 34 L60 35 L58 50 L49 50 L51 35 L38 35 L34 49 L25 48 L27 36 L8 44 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <path d="M6 34 L30 29 L38 22 L88 22 L117 23 L117 28 L88 29 L80 34 L60 35 L58 50 L49 50 L51 35 L38 35 L34 49 L25 48 L27 36 L8 44 Z" fill="url(#${patId})"/>
        `;

      case 'pistol': {
        const isDeagle = idStr.includes('deagle') || nameStr.includes('desert eagle');
        const slideLen = isDeagle ? 98 : 86;
        return `
          <rect x="20" y="17" width="${slideLen}" height="12" rx="3" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <rect x="20" y="17" width="${slideLen}" height="12" rx="3" fill="url(#${patId})"/>
          <path d="M26 29 L56 29 L50 53 L31 52 L35 33 L26 32 Z" fill="#111827" stroke="${accent}" stroke-width="1.2"/>
          <path d="M53 29 C56 37, 52 43, 45 43" fill="none" stroke="${accent}" stroke-width="1.6"/>
          <rect x="${20 + slideLen - 6}" y="20" width="12" height="6" rx="1.5" fill="#1e293b"/>
        `;
      }

      case 'rifle':
      default: {
        const hasSuppressor = idStr.includes('m4a1') || nameStr.includes('m4a1');
        const isAKR = idStr.includes('akr') || nameStr.includes('akr');
        return `
          ${hasSuppressor ? `<rect x="94" y="21" width="23" height="7" rx="2" fill="#111827" stroke="${accent}" stroke-width="1.1"/>` : ''}
          <path d="M6 36 L28 28 L40 21 L95 21 L108 24 L108 29 L88 30 L82 35 L66 36 L63 52 L53 51 L56 36 L41 36 L36 49 L27 48 L30 37 L9 44 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.5"/>
          <path d="M6 36 L28 28 L40 21 L95 21 L108 24 L108 29 L88 30 L82 35 L66 36 L63 52 L53 51 L56 36 L41 36 L36 49 L27 48 L30 37 L9 44 Z" fill="url(#${patId})"/>
          ${isAKR ? `<path d="M71 36 C77 43, 81 49, 77 55 C71 53, 66 45, 65 36 Z" fill="url(#${gradId})" stroke="#05070d" stroke-width="1.2"/>` : `<rect x="70" y="36" width="9" height="14" rx="2.5" transform="rotate(-12 70 36)" fill="#111827" stroke="${accent}" stroke-width="1"/>`}
        `;
      }
    }
  }

  function renderHDSkinSvg(skin, sizeClass = 'w-14 h-10') {
    const theme = resolveTheme(skin);
    const arch = resolveArchetype(skin);
    const safeId = String(skin?.id || 'skin').replace(/[^a-zA-Z0-9_]/g, '_');
    const gradId = `m2_grad_${safeId}`;
    const patId = `m2_pat_${safeId}`;

    const stopsHtml = theme.stops
      .map((col, idx) => {
        const off = Math.round((idx / Math.max(1, theme.stops.length - 1)) * 100);
        return `<stop offset="${off}%" stop-color="${col}"/>`;
      })
      .join('');

    const geom = buildWeaponGeometry(arch, gradId, patId, theme.accent, skin);

    return `<svg class="${sizeClass} shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.68)]" viewBox="0 0 124 62" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0%" y1="10%" x2="100%" y2="90%">${stopsHtml}</linearGradient>
        ${svgPatternDefs(patId, theme.pattern, theme.accent)}
      </defs>
      <ellipse cx="62" cy="54" rx="34" ry="4" fill="${theme.accent}" fill-opacity="0.14"/>
      ${geom}
    </svg>`;
  }

  // Переопределяем родную функцию renderSkinSvg для всех карточек, рулеток и каталога
  if (typeof renderSkinSvg === 'function') {
    window.renderSkinSvg = renderHDSkinSvg;
    try {
      // eslint-disable-next-line no-global-assign
      renderSkinSvg = renderHDSkinSvg;
    } catch (_e) {}
  }

  /* ------------------------------------------------------------------------
   * 3. ПОЛНОЭКРАННЫЙ CANVAS-ДВИЖОК САЛЮТОВ И ЧАСТИЦ (ParticleFX)
   * ------------------------------------------------------------------------ */
  const ParticleFX = (function createParticleFX() {
    const canvas = document.createElement('canvas');
    canvas.id = 'standoffParticleCanvas';
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;';
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const particles = [];
    let rafId = null;

    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });

    function loop() {
      if (!ctx) return;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= 1;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;

        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = p.glow ? 10 : 0;

        if (p.shape === 'spark') {
          ctx.fillRect(-p.size * 1.4, -p.size * 0.35, p.size * 2.8, p.size * 0.7);
        } else if (p.shape === 'ring') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (1.8 - alpha), 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillRect(-p.size * 0.5, -p.size * 0.7, p.size, p.size * 1.4);
        }
        ctx.restore();
      }

      if (particles.length > 0) {
        rafId = requestAnimationFrame(loop);
      } else {
        rafId = null;
      }
    }

    function burst(x, y, opts = {}) {
      const count = opts.count || 48;
      const palette = opts.colors || ['#fde047', '#34d399', '#38bdf8', '#f472b6', '#fb7185'];
      const maxLife = opts.life || 62;

      particles.push({
        x, y, vx: 0, vy: 0, gravity: 0, rot: 0, vRot: 0,
        size: opts.ringSize || 24, life: 22, maxLife: 22,
        color: palette[0], shape: 'ring', glow: true
      });

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const speed = 2.5 + Math.random() * (opts.speed || 8.5);
        const life = Math.floor(maxLife * (0.6 + Math.random() * 0.5));
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (opts.lift || 2.2),
          gravity: opts.gravity ?? 0.16,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.25,
          size: 3 + Math.random() * 5,
          life,
          maxLife: life,
          color: palette[i % palette.length],
          shape: i % 3 === 0 ? 'spark' : 'confetti',
          glow: i % 2 === 0
        });
      }

      if (!rafId) rafId = requestAnimationFrame(loop);
    }

    return {
      burst,
      celebrateWin(label = 'win') {
        const cx = window.innerWidth * 0.5;
        const cy = window.innerHeight * 0.38;
        const palette =
          label === 'nameless' ? ['#fde047', '#f59e0b', '#fef08a', '#ffffff'] :
          label === 'arcane' ? ['#ef4444', '#fb7185', '#fde047', '#c084fc'] :
          label === 'legendary' ? ['#ec4899', '#a855f7', '#38bdf8', '#fde047'] :
          ['#34d399', '#10b981', '#fde047', '#38bdf8'];

        burst(cx, cy, { count: 64, speed: 9.5, colors: palette, ringSize: 34 });
        setTimeout(() => burst(cx * 0.45, cy * 0.85, { count: 36, speed: 7, colors: palette }), 140);
        setTimeout(() => burst(cx * 1.55, cy * 0.85, { count: 36, speed: 7, colors: palette }), 240);
      }
    };
  })();

  window.ParticleFX = ParticleFX;

  /* ------------------------------------------------------------------------
   * 4. ИНТЕГРАЦИЯ С showToast И СОБЫТИЯМИ АПГРЕЙДЕРА / КЕЙСОВ
   * ------------------------------------------------------------------------ */
  if (typeof window.showToast === 'function') {
    const origShowToast = window.showToast;
    window.showToast = function wrappedShowToast(msg, type = 'info') {
      const res = origShowToast.apply(this, arguments);
      if (type === 'win') {
        const lower = String(msg || '').toLowerCase();
        const tier = lower.includes('nameless') ? 'nameless' : lower.includes('arcane') ? 'arcane' : 'win';
        ParticleFX.celebrateWin(tier);
      }
      return res;
    };
  }

  if (typeof window.spinCurrentCase === 'function') {
    const origSpinCase = window.spinCurrentCase;
    window.spinCurrentCase = function wrappedSpinCase() {
      const res = origSpinCase.apply(this, arguments);
      setTimeout(() => {
        const cards = document.querySelectorAll('#caseDropsResult .skin-card');
        cards.forEach(card => {
          if (card.classList.contains('rarity-nameless')) ParticleFX.celebrateWin('nameless');
          else if (card.classList.contains('rarity-arcane')) ParticleFX.celebrateWin('arcane');
          else if (card.classList.contains('rarity-legendary')) ParticleFX.celebrateWin('legendary');
        });
      }, isFastCase ? 120 : 3560);
      return res;
    };
  }

  /* ------------------------------------------------------------------------
   * 5. ПЕРЕРИСОВКА ВИТРИНЫ / КАТАЛОГА И УВЕДОМЛЕНИЕ О ЗАГРУЗКЕ
   * ------------------------------------------------------------------------ */
  try {
    if (typeof renderHeader === 'function') renderHeader();
    if (typeof renderArena === 'function') renderArena();
    if (typeof window.renderCasesGrid === 'function') window.renderCasesGrid();
    if (typeof renderContracts === 'function') renderContracts();
    if (typeof window.renderInventory === 'function') window.renderInventory();
    if (typeof renderFullCatalog === 'function') renderFullCatalog();
    if (typeof renderQuests === 'function') renderQuests();
    if (typeof window.renderLeaderboard === 'function') window.renderLeaderboard();
    if (typeof window.showToast === 'function') {
      window.showToast('Модуль №2 загружен: HD-графика и спецэффекты', 'info');
    }
  } catch (err) {
    if (window.console && console.warn) console.warn('StandoffCraftModule2 render warning:', err);
  }
})();