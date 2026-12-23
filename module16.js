(() => {
  'use strict';

  const OWNER_EMAIL = 'gelikdani15@gmail.com';
  const ADMIN_CHANNEL = 'standoff_you_global_admin_events';
  const GOD_SECTION_ID = 'sy-m16-god-section';
  const WIPE_BTN_ID = 'sy-m16-global-wipe-btn';
  const BOT_RE = /\b(bot|бот|ai|npc|fake|тест|test_bot)\b/i;

  const state = {
    supabase: null,
    channel: null,
    ready: false,
    isOwner: false,
    ownerEmail: '',
    userId: '',
    userNick: 'Player',
    botsStopped: false
  };

  function safeToast(msg, type = 'info') {
    if (type === 'win') type = 'info';
    if (typeof window.showToast === 'function') {
      try { window.showToast(msg, type); } catch (_) {}
    }
  }

  function safeInventory() {
    if (typeof window.renderInventory === 'function') {
      try { window.renderInventory(); } catch (_) {}
    }
  }

  function safeSave() {
    if (typeof window.saveState === 'function') {
      try { window.saveState(); } catch (_) {}
    } else if (typeof window.saveGame === 'function') {
      try { window.saveGame(); } catch (_) {}
    }
    if (typeof window.renderHeader === 'function') {
      try { window.renderHeader(); } catch (_) {}
    }
  }

  function resolveSupabase() {
    if (window.supabaseClient && typeof window.supabaseClient.channel === 'function') return window.supabaseClient;
    if (window.sb && typeof window.sb.channel === 'function') return window.sb;
    if (window.supabase && typeof window.supabase.channel === 'function') return window.supabase;
    return null;
  }

  function isJwtNotExpired(token) {
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    try {
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded));
      if (typeof payload.exp === 'number') {
        const nowSec = Math.floor(Date.now() / 1000);
        if (payload.exp <= nowSec) return false;
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function extractSessionFromStorage() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !/auth-token/i.test(key)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        let parsed;
        try { parsed = JSON.parse(raw); } catch (_) { continue; }
        const session = parsed && (parsed.currentSession || parsed.session || parsed);
        const user = session && (session.user || (parsed && parsed.user));
        const email = user && typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
        const token = session && (session.access_token || session.accessToken);
        if (email && isJwtNotExpired(token)) {
          return {
            email,
            userId: String((user && user.id) || ''),
            nick: String((user && user.user_metadata && (user.user_metadata.username || user.user_metadata.nick)) || email.split('@')[0])
          };
        }
      }
    } catch (_) {}
    return null;
  }

  async function verifyOwnerSession() {
    const sb = resolveSupabase();
    let verified = null;

    if (sb && sb.auth) {
      try {
        if (typeof sb.auth.getUser === 'function') {
          const { data, error } = await sb.auth.getUser();
          if (!error && data && data.user && typeof data.user.email === 'string') {
            verified = {
              email: data.user.email.trim().toLowerCase(),
              userId: String(data.user.id || ''),
              nick: String((data.user.user_metadata && (data.user.user_metadata.username || data.user.user_metadata.nick)) || data.user.email.split('@')[0])
            };
          }
        }
        if (!verified && typeof sb.auth.getSession === 'function') {
          const { data, error } = await sb.auth.getSession();
          const sess = data && data.session;
          if (!error && sess && sess.user && typeof sess.user.email === 'string') {
            const validToken = sess.access_token ? isJwtNotExpired(sess.access_token) : true;
            if (validToken) {
              verified = {
                email: sess.user.email.trim().toLowerCase(),
                userId: String(sess.user.id || ''),
                nick: String((sess.user.user_metadata && (sess.user.user_metadata.username || sess.user.user_metadata.nick)) || sess.user.email.split('@')[0])
              };
            }
          }
        }
      } catch (_) {}
    }

    if (!verified) {
      verified = extractSessionFromStorage();
    }

    if (verified && verified.email === OWNER_EMAIL) {
      state.isOwner = true;
      state.ownerEmail = verified.email;
      state.userId = verified.userId || state.userId;
      state.userNick = verified.nick || 'Owner';
    } else {
      state.isOwner = false;
      state.ownerEmail = '';
      removeOwnerOnlyUi();
    }

    return state.isOwner;
  }

  function removeOwnerOnlyUi() {
    document.querySelectorAll(`#${WIPE_BTN_ID}, #${GOD_SECTION_ID}`).forEach((el) => el.remove());
  }

  function clearLocalProgressPreserveAuth() {
    const authBackup = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (/auth-token|supabase\.auth|sb-.*-auth-token/i.test(key)) {
          authBackup.push([key, localStorage.getItem(key)]);
        }
      }
      localStorage.clear();
      for (const [k, v] of authBackup) {
        if (v !== null) localStorage.setItem(k, v);
      }
    } catch (_) {}
    try { sessionStorage.clear(); } catch (_) {}
  }

  async function executeGlobalWipe(broadcastToOthers) {
    if (broadcastToOthers) {
      const ok = await verifyOwnerSession();
      if (!ok) return;
      if (state.channel && state.ready) {
        try {
          await state.channel.send({
            type: 'broadcast',
            event: 'GLOBAL_WIPE_ALL',
            payload: { fromEmail: OWNER_EMAIL, ts: Date.now() }
          });
        } catch (_) {}
      }
      for (const fnName of ['globalResetAllPlayers', 'adminGlobalWipe', 'wipeAllPlayersCloud']) {
        if (typeof window[fnName] === 'function') {
          try { await window[fnName](); } catch (_) {}
        }
      }
    }

    clearLocalProgressPreserveAuth();
    setTimeout(() => location.reload(), 180);
  }

  function initAdminChannel() {
    const sb = resolveSupabase();
    if (!sb || state.channel) return;
    state.supabase = sb;

    const ch = sb.channel(ADMIN_CHANNEL);
    ch.on('broadcast', { event: 'GLOBAL_WIPE_ALL' }, () => {
      safeToast('Получена команда GLOBAL_WIPE_ALL. Обновление...', 'info');
      executeGlobalWipe(false);
    });
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') state.ready = true;
    });
    state.channel = ch;
  }

  function stopBotTimers() {
    if (state.botsStopped) return;
    state.botsStopped = true;

    for (const k of ['botDropTimer', 'liveBotTimer', 'botInterval', 'autoDropTimer', 'botBattleTimer']) {
      if (window[k]) {
        try { clearInterval(window[k]); } catch (_) {}
        try { clearTimeout(window[k]); } catch (_) {}
        window[k] = null;
      }
    }
    if (typeof window.startBotAutoDrops === 'function') window.startBotAutoDrops = () => {};
    if (typeof window.spawnBotDrop === 'function') window.spawnBotDrop = () => {};
  }

  function purgeBotsDom() {
    const selectors = [
      '#leaderboard tr, .leaderboard-row, .leader-item, [class*="leader"] li, [class*="leader"] tr',
      '#chat-messages > div, .chat-messages > div, .chat-message, [class*="chat-msg"]',
      '.live-drop, .live-feed-item, [class*="live-drop"]'
    ];
    for (const sel of selectors) {
      document.querySelectorAll(sel).forEach((el) => {
        if (el.closest(`#${GOD_SECTION_ID}`)) return;
        const txt = (el.textContent || '').trim();
        if (BOT_RE.test(txt) || el.dataset.bot === 'true' || el.dataset.isBot === 'true') {
          el.remove();
        }
      });
    }
    document.querySelectorAll('button, label, [role="radio"], [role="option"]').forEach((el) => {
      if (el.closest(`#${GOD_SECTION_ID}`)) return;
      const t = (el.textContent || '').toLowerCase();
      if (t.includes('против бота') || t.includes('vs bot') || t.includes('bot battle') || t.includes('играть с ботом')) {
        el.style.display = 'none';
        el.disabled = true;
      }
    });
  }

  function hookBotSystems() {
    stopBotTimers();

    const origPush = window.pushLiveDrop;
    if (typeof origPush === 'function' && !origPush.__m16Hooked) {
      const wrapped = function (drop, ...rest) {
        if (!drop || drop.isBot || drop.bot || BOT_RE.test(String(drop.player || drop.user || drop.nick || ''))) {
          return false;
        }
        return origPush.apply(this, [drop, ...rest]);
      };
      wrapped.__m16Hooked = true;
      window.pushLiveDrop = wrapped;
    }

    for (const fnName of ['startBotCaseBattle', 'createBotBattle', 'addBotToBattle']) {
      const fn = window[fnName];
      if (typeof fn === 'function' && !fn.__m16Blocked) {
        const blocked = () => {
          safeToast('Режим против ботов отключён. Только реальные игроки.', 'info');
          return null;
        };
        blocked.__m16Blocked = true;
        window[fnName] = blocked;
      }
    }

    const origLb = window.renderLeaderboard;
    if (typeof origLb === 'function' && !origLb.__m16Filtered) {
      const wrappedLb = function (rows, ...rest) {
        const clean = Array.isArray(rows)
          ? rows.filter((r) => r && !r.isBot && !r.bot && !BOT_RE.test(String(r.name || r.nick || r.username || '')))
          : rows;
        const res = origLb.apply(this, [clean, ...rest]);
        purgeBotsDom();
        return res;
      };
      wrappedLb.__m16Filtered = true;
      window.renderLeaderboard = wrappedLb;
    }

    purgeBotsDom();
  }

  function getGameState() {
    return window.state || window.gameState || window.USER_DATA || null;
  }

  function mountProfileWipeButton() {
    if (!state.isOwner) {
      document.querySelectorAll(`#${WIPE_BTN_ID}`).forEach((el) => el.remove());
      return;
    }

    const modals = Array.from(document.querySelectorAll('.modal, [role="dialog"], [class*="modal"], [class*="profile"]'));
    const profileModal = modals.find((el) => {
      const txt = (el.textContent || '').toLowerCase();
      return (txt.includes('профиль') || txt.includes('profile')) && !txt.includes('абьюз');
    });
    if (!profileModal) return;

    const target = profileModal.querySelector('.modal-body, .modal-content, [class*="body"]') || profileModal;
    if (target.querySelector(`#${WIPE_BTN_ID}`)) return;

    const btn = document.createElement('button');
    btn.id = WIPE_BTN_ID;
    btn.type = 'button';
    btn.textContent = '☢ GLOBAL WIPE (ОБНУЛИТЬ ВСЕХ ИГРОКОВ)';
    btn.style.cssText = [
      'width:100%',
      'box-sizing:border-box',
      'margin-top:14px',
      'padding:13px 16px',
      'border-radius:10px',
      'background:linear-gradient(135deg, #ff002b, #d90429)',
      'border:2px solid #ff4d6d',
      'box-shadow:0 0 24px rgba(255, 0, 43, 0.85)',
      'color:#fff',
      'font-weight:900',
      'font-size:13px',
      'letter-spacing:0.03em',
      'cursor:pointer',
      'text-align:center'
    ].join(';');

    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ok = await verifyOwnerSession();
      if (!ok) {
        removeOwnerOnlyUi();
        return;
      }
      if (!confirm('☢ ВНИМАНИЕ: Обнулить прогресс ВСЕХ игроков онлайн (GLOBAL_WIPE_ALL)?')) return;
      if (!confirm('Подтвердите повторно: это действие нельзя отменить!')) return;
      await executeGlobalWipe(true);
    });

    target.appendChild(btn);
  }

  function findAbuseContainer() {
    const modals = Array.from(document.querySelectorAll('.modal, [role="dialog"], [class*="modal"], [id*="abuse"], [class*="abuse"]'));
    const modal = modals.find((el) => {
      const txt = el.textContent || '';
      return txt.includes('АДМИН-ПАНЕЛЬ') && (txt.includes('АБЬЮЗ') || txt.includes('Обнулить ВСЕМ'));
    });
    if (!modal) return null;

    const scrollable = Array.from(modal.querySelectorAll('div, section')).find((el) => {
      if (el.closest(`#${GOD_SECTION_ID}`)) return false;
      const cs = getComputedStyle(el);
      return (cs.overflowY === 'auto' || cs.overflowY === 'scroll' || el.scrollHeight > el.clientHeight + 20) && el.children.length >= 1;
    });
    return scrollable || modal.querySelector('.modal-body, .modal-content') || modal;
  }

  function mountGodSection() {
    if (!state.isOwner) {
      document.querySelectorAll(`#${GOD_SECTION_ID}`).forEach((el) => el.remove());
      return;
    }

    const container = findAbuseContainer();
    if (!container) return;

    const existing = container.querySelector(`#${GOD_SECTION_ID}`);
    if (existing) {
      if (container.lastElementChild !== existing) container.appendChild(existing);
      return;
    }

    const section = document.createElement('div');
    section.id = GOD_SECTION_ID;
    section.style.cssText = [
      'width:100%',
      'box-sizing:border-box',
      'margin-top:12px',
      'background:rgba(15,23,42,0.8)',
      'border:1px solid rgba(255,255,255,0.08)',
      'border-radius:12px',
      'padding:14px',
      'display:flex',
      'flex-direction:column',
      'gap:8px',
      'color:#f8fafc'
    ].join(';');

    const btnStyle =
      'width:100%;box-sizing:border-box;padding:9px 12px;border-radius:8px;border:1px solid rgba(255,255,255,0.12);background:rgba(30,41,59,0.9);color:#f8fafc;font-size:13px;font-weight:600;cursor:pointer;text-align:center;';

    section.innerHTML = `
      <div style="font-size:13px;font-weight:700;color:#fbbf24">👑 GOD MODE</div>
      <button type="button" data-act="streak" style="${btnStyle}">⚡ 100% Золотой Стрик в следующем раунде</button>
      <button type="button" data-act="bp" style="${btnStyle}">🎖 Макс. уровень Батл Пасса (40 ур.)</button>
      <button type="button" data-act="clear-inv" style="${btnStyle}">🗑 Очистить свой склад</button>
    `;

    section.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const ok = await verifyOwnerSession();
      if (!ok) return;

      const act = btn.getAttribute('data-act');
      const gs = getGameState();

      if (act === 'streak') {
        if (gs && typeof gs === 'object') {
          gs.goldStreak = Math.max(Number(gs.goldStreak || 0), 10);
          gs.forceGoldStreak = true;
          gs.nextRoundGoldStreak = true;
        }
        window.FORCE_GOLD_STREAK = true;
        safeToast('⚡ 100% Золотой Стрик активирован на следующий раунд', 'info');
      } else if (act === 'bp') {
        if (gs && typeof gs === 'object') {
          if (!gs.battlePass || typeof gs.battlePass !== 'object') gs.battlePass = {};
          gs.battlePass.level = 40;
          gs.battlePass.xp = 40000;
          gs.battlePass.gold = true;
          gs.hasGoldPass = true;
        }
        safeSave();
        safeToast('🎖 Установлен максимальный уровень Батл Пасса (40 ур.)', 'info');
      } else if (act === 'clear-inv') {
        const inv = gs && Array.isArray(gs.inventory) ? gs.inventory : Array.isArray(window.inventory) ? window.inventory : null;
        if (inv) inv.length = 0;
        safeInventory();
        safeSave();
        safeToast('🗑 Свой склад очищен', 'info');
      }
    });

    container.appendChild(section);
  }

  document.addEventListener('click', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('button, a, [role="menuitem"]') : null;
    if (!target) return;
    const txt = (target.textContent || '').toLowerCase();
    if (txt.includes('абьюз') || txt.includes('abuse') || txt.includes('админ') || txt.includes('профиль') || txt.includes('profile')) {
      setTimeout(async () => {
        await verifyOwnerSession();
        mountGodSection();
        mountProfileWipeButton();
      }, 150);
    }
  }, true);

  window.addEventListener('load', () => {
    setTimeout(async () => {
      initAdminChannel();
      hookBotSystems();
      await verifyOwnerSession();
      mountGodSection();
      mountProfileWipeButton();
    }, 1000);
  }, { once: true });
(() => {
  'use strict';

  const RARITY_RANGES = {
    common: [0.5, 5],
    uncommon: [5, 35],
    rare: [35, 180],
    epic: [180, 950],
    legendary: [950, 4500],
    arcane: [4500, 28000],
    nameless: [35000, 95000]
  };

  const RARITY_WEIGHTS = {
    common: 44,
    uncommon: 26,
    rare: 15,
    epic: 9,
    legendary: 4.5,
    arcane: 1.3,
    nameless: 0.2
  };

  const NAMELESS_CAP = 100000;
  const KNIFE_CASE_MIN = 15000;
  const KNIFE_CASE_MAX = 35000;
  const KNIFE_NAMELESS_MAX_CHANCE = 0.015;

  function hashString(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967295;
  }

  function normalizeRarity(raw) {
    const r = String(raw || 'common').toLowerCase().trim();
    if (r === 'nameless' || r === 'gold' || r === 'knife' || r === 'contraband') return 'nameless';
    if (r === 'arcane' || r === 'covert' || r === 'red') return 'arcane';
    if (r === 'legendary' || r === 'pink' || r === 'classified') return 'legendary';
    if (r === 'epic' || r === 'purple' || r === 'restricted') return 'epic';
    if (r === 'rare' || r === 'blue' || r === 'mil-spec') return 'rare';
    if (r === 'uncommon' || r === 'light-blue' || r === 'industrial') return 'uncommon';
    return 'common';
  }

  function isKnifeOrGloves(skin) {
    if (!skin || typeof skin !== 'object') return false;
    const text = `${skin.name || ''} ${skin.type || ''} ${skin.category || ''} ${skin.weapon || ''}`.toLowerCase();
    return /knife|karambit|butterfly|tanto|bayonet|kunai|claw|daggers|gloves|glove|нож|керамбит|бабочка|танто|перчат/.test(text);
  }

  function roundSkinPrice(price, rarity) {
    if (rarity === 'common') return Math.round(price * 10) / 10;
    if (rarity === 'uncommon') return Math.round(price * 2) / 2;
    if (rarity === 'rare') return Math.round(price);
    if (rarity === 'epic') return Math.round(price / 5) * 5;
    if (rarity === 'legendary') return Math.round(price / 25) * 25;
    if (rarity === 'arcane') return Math.round(price / 100) * 100;
    return Math.min(NAMELESS_CAP, Math.round(price / 500) * 500);
  }

  function roundCasePrice(price) {
    const n = Math.max(1, Number(price) || 1);
    if (n < 20) return Math.round(n * 2) / 2;
    if (n < 200) return Math.round(n / 5) * 5;
    if (n < 2000) return Math.round(n / 25) * 25;
    if (n < 10000) return Math.round(n / 100) * 100;
    return Math.round(n / 500) * 500;
  }

  function balanceCatalogSkins() {
    const catalog = window.CATALOG_SKINS;
    if (!catalog) return new Map();

    const list = Array.isArray(catalog) ? catalog : Object.values(catalog);
    const byId = new Map();

    for (const skin of list) {
      if (!skin || typeof skin !== 'object') continue;
      const rarity = normalizeRarity(skin.rarity);
      const [minP, maxP] = RARITY_RANGES[rarity] || RARITY_RANGES.common;
      const seed = hashString(`${skin.id || ''}|${skin.name || ''}`);

      let nextPrice = minP + (maxP - minP) * seed;
      if (rarity === 'arcane' && isKnifeOrGloves(skin)) {
        nextPrice = Math.max(10000, Math.min(28000, nextPrice));
      }
      if (rarity === 'nameless') {
        nextPrice = Math.max(35000, Math.min(95000, nextPrice));
      }

      nextPrice = Math.min(NAMELESS_CAP, roundSkinPrice(nextPrice, rarity));
      skin.rarity = rarity;
      skin.price = nextPrice;
      if ('value' in skin) skin.value = nextPrice;
      if (skin.id != null) byId.set(String(skin.id), skin);
    }

    return byId;
  }

  function resolveCaseItems(caseObj, skinById) {
    const rawPool =
      (Array.isArray(caseObj.items) && caseObj.items) ||
      (Array.isArray(caseObj.skins) && caseObj.skins) ||
      (Array.isArray(caseObj.drops) && caseObj.drops) ||
      (Array.isArray(caseObj.pool) && caseObj.pool) ||
      [];

    return rawPool
      .map((entry) => {
        if (!entry) return null;
        if (typeof entry === 'string' || typeof entry === 'number') {
          return skinById.get(String(entry)) || null;
        }
        if (typeof entry === 'object') {
          const ref = entry.id != null ? skinById.get(String(entry.id)) : null;
          const rarity = normalizeRarity(entry.rarity || (ref && ref.rarity));
          const price = Number(entry.price ?? (ref && ref.price) ?? RARITY_RANGES[rarity][0]);
          return {
            id: entry.id ?? (ref && ref.id),
            name: entry.name || (ref && ref.name) || 'Item',
            rarity,
            price: Math.min(NAMELESS_CAP, Math.max(0.5, price)),
            chance: typeof entry.chance === 'number' ? entry.chance : null,
            weight: typeof entry.weight === 'number' ? entry.weight : null,
            _raw: entry
          };
        }
        return null;
      })
      .filter(Boolean);
  }

  function balanceCasesData(skinById) {
    const casesData = window.CASES_DATA;
    if (!casesData) return;

    const cases = Array.isArray(casesData) ? casesData : Object.values(casesData);

    for (const c of cases) {
      if (!c || typeof c !== 'object') continue;
      const items = resolveCaseItems(c, skinById);
      if (!items.length) continue;

      const isKnifeOnlyCase = items.every((it) => isKnifeOrGloves(it) || it.rarity === 'nameless' || it.rarity === 'arcane');
      const hasNameless = items.some((it) => it.rarity === 'nameless');

      let weights = items.map((it) => {
        if (typeof it.weight === 'number' && it.weight > 0) return it.weight;
        if (typeof it.chance === 'number' && it.chance > 0) return it.chance;
        return RARITY_WEIGHTS[it.rarity] || 1;
      });

      if (isKnifeOnlyCase && hasNameless) {
        const totalW = weights.reduce((a, b) => a + b, 0) || 1;
        let namelessW = 0;
        let otherW = 0;
        items.forEach((it, i) => {
          if (it.rarity === 'nameless') namelessW += weights[i];
          else otherW += weights[i];
        });

        const curShare = namelessW / totalW;
        if (curShare > KNIFE_NAMELESS_MAX_CHANCE && otherW > 0) {
          const targetNamelessTotal = (KNIFE_NAMELESS_MAX_CHANCE * otherW) / (1 - KNIFE_NAMELESS_MAX_CHANCE);
          const scale = namelessW > 0 ? targetNamelessTotal / namelessW : 0;
          weights = weights.map((w, i) => (items[i].rarity === 'nameless' ? Math.max(0.0001, w * scale) : w));
        }

        const maxPrice = Math.max(...items.filter((it) => it.rarity === 'nameless').map((it) => it.price));
        const topIndices = items
          .map((it, i) => (it.rarity === 'nameless' && it.price === maxPrice ? i : -1))
          .filter((i) => i !== -1);
        if (topIndices.length > 0) {
          const sumW = weights.reduce((a, b) => a + b, 0) || 1;
          const capPerTop = (KNIFE_NAMELESS_MAX_CHANCE * sumW) / topIndices.length;
          for (const idx of topIndices) {
            if (weights[idx] > capPerTop) weights[idx] = capPerTop;
          }
        }
      }

      const sumWeights = weights.reduce((a, b) => a + b, 0) || 1;
      let expectedValue = 0;

      items.forEach((it, i) => {
        const prob = weights[i] / sumWeights;
        expectedValue += prob * it.price;
        if (it._raw && typeof it._raw === 'object') {
          if ('chance' in it._raw) it._raw.chance = Number((prob * 100).toFixed(4));
          if ('weight' in it._raw) it._raw.weight = Number(weights[i].toFixed(4));
        }
      });

      const margin = 1.15 + hashString(String(c.id || c.name || '')) * 0.15; // 115% - 130%
      let casePrice = expectedValue * margin;

      if (isKnifeOnlyCase) {
        casePrice = Math.max(KNIFE_CASE_MIN, Math.min(KNIFE_CASE_MAX, casePrice));
      }

      casePrice = roundCasePrice(casePrice);
      if ('price' in c) c.price = casePrice;
      if ('cost' in c) c.cost = casePrice;
      c.expectedValue = Math.round(expectedValue * 100) / 100;
    }
  }

  function runEconomyBalance() {
    const skinById = balanceCatalogSkins();
    balanceCasesData(skinById);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runEconomyBalance, { once: true });
  } else {
    runEconomyBalance();
}
})();
  /* Кнопка удаления промокодов и очистки логов в панели «Абьюз» */
  function attachPromoDeleteButtons() {
    const createBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Создать промокод'));
    if (!createBtn) return;
    const promoSection = createBtn.parentElement;
    if (!promoSection) return;

    const rows = Array.from(promoSection.querySelectorAll('div')).filter((d) => /\(\d+\)/.test(d.textContent) && d.children.length >= 2);
    rows.forEach((row) => {
      if (row.querySelector('.sy-del-promo-btn')) return;
      const codeName = (row.firstElementChild?.textContent || '').trim();
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'sy-del-promo-btn';
      delBtn.textContent = '✕';
      delBtn.style.cssText = 'margin-left:8px;background:#ef4444;color:#fff;border:none;border-radius:4px;padding:1px 6px;font-size:11px;font-weight:800;cursor:pointer;';

      delBtn.onclick = (ev) => {
        ev.stopPropagation();
        row.remove();
        Object.keys(localStorage).forEach((k) => {
          if (!k.toLowerCase().includes('promo')) return;
          try {
            const val = JSON.parse(localStorage.getItem(k));
            if (Array.isArray(val)) {
              localStorage.setItem(k, JSON.stringify(val.filter((item) => String(item.code || item.name || '').toLowerCase() !== codeName.toLowerCase())));
            } else if (val && typeof val === 'object') {
              Object.keys(val).forEach((pk) => { if (pk.toLowerCase() === codeName.toLowerCase()) delete val[pk]; });
              localStorage.setItem(k, JSON.stringify(val));
            }
          } catch (_e) {}
        });
        if (typeof window.showToast === 'function') window.showToast(`Промокод ${codeName} удалён`, 'info');
      };
      row.appendChild(delBtn);
    });

    if (rows.length > 0 && !promoSection.querySelector('.sy-clear-all-promos')) {
      const clearAll = document.createElement('button');
      clearAll.type = 'button';
      clearAll.className = 'sy-clear-all-promos';
      clearAll.textContent = '🗑 Очистить все логи промокодов';
      clearAll.style.cssText = 'width:100%;margin-top:8px;background:rgba(239,68,68,0.2);color:#fca5a5;border:1px solid rgba(239,68,68,0.4);border-radius:7px;padding:6px;font-size:12px;font-weight:700;cursor:pointer;';
      clearAll.onclick = () => {
        rows.forEach((r) => r.remove());
        clearAll.remove();
        Object.keys(localStorage).forEach((k) => { if (k.toLowerCase().includes('promo')) localStorage.removeItem(k); });
        if (typeof window.showToast === 'function') window.showToast('Все логи промокодов очищены', 'info');
      };
      promoSection.appendChild(clearAll);
    }
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (btn && (btn.textContent.includes('Абьюз') || btn.textContent.includes('Создать промокод'))) {
      setTimeout(attachPromoDeleteButtons, 150);
    }
  });  
})();
