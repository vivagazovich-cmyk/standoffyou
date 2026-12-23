/* ============================================================================
 * STANDOFF CRAFT — МОДУЛЬ №8 (module8.js)
 * Боевой пропуск (Battle Pass на 40 уровней):
 * - Вкладка «🎖 Батл Пасс [Ур. N]» в прокручиваемой панели навигации
 * - Шкала прогресса (1000 XP на уровень) + авто-фарм XP за кейсы, апгрейд,
 *   Мины, Ракету, Битву кейсов и сделки на Рынке (с сохранением в localStorage)
 * - Две ветки наград на все 40 уровней: Free и Gold Pass (25 000 G навсегда)
 * - На 10, 20, 30 и 40 уровнях Gold Pass — эксклюзивные ножи и перчатки
 * - Кнопка «Забрать все доступные награды» в один клик
 * Подключается ПОСЛЕ module7.js. Без салюта при старте.
 * ============================================================================ */
(function StandoffCraftModule8() {
  'use strict';

  if (typeof CATALOG_SKINS === 'undefined' || !Array.isArray(CATALOG_SKINS) || !CATALOG_SKINS.length) return;

  const XP_PER_LEVEL = 1000;
  const MAX_LEVEL = 40;
  const GOLD_PASS_PRICE = 25000;
  const STORAGE_KEY = 'sc_m8_battle_pass_v1';

  const bpState = {
    xp: 0,
    hasGoldPass: false,
    claimedFree: [], // array of levels (1..40)
    claimedGold: []  // array of levels (1..40)
  };

  function loadBpState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        bpState.xp = Math.max(0, Math.floor(Number(raw.xp) || 0));
        bpState.hasGoldPass = !!raw.hasGoldPass;
        bpState.claimedFree = Array.isArray(raw.claimedFree) ? raw.claimedFree.map(Number) : [];
        bpState.claimedGold = Array.isArray(raw.claimedGold) ? raw.claimedGold.map(Number) : [];
      }
    } catch (_e) {}
  }

  function saveBpState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        xp: bpState.xp,
        hasGoldPass: bpState.hasGoldPass,
        claimedFree: bpState.claimedFree,
        claimedGold: bpState.claimedGold
      }));
    } catch (_e) {}
  }

  function applyStandoffYouRebrand() {
    try {
      document.title = 'STANDOFF YOU — Tactical Economy Simulator';
      const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
      const replacements = [
        [/STANDOFF\s*CRAFT/gi, 'STANDOFF YOU'],
        [/Standoff\s*Craft/g, 'STANDOFF YOU']
      ];
      let node;
      while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (!parent || parent.tagName === 'SCRIPT' || parent.tagName === 'STYLE') continue;
        let text = node.nodeValue || '';
        let changed = false;
        for (let i = 0; i < replacements.length; i++) {
          const [rx, rep] = replacements[i];
          if (rx.test(text)) {
            text = text.replace(rx, rep);
            changed = true;
          }
        }
        if (changed) node.nodeValue = text;
      }
    } catch (_e) {}
  }

  function getLevelInfo() {
    const maxXp = XP_PER_LEVEL * MAX_LEVEL;
    const clampedXp = Math.min(maxXp, Math.max(0, bpState.xp));
    const level = Math.min(MAX_LEVEL, Math.floor(clampedXp / XP_PER_LEVEL) + 1);
    const isMax = bpState.xp >= maxXp;
    const xpInLevel = isMax ? XP_PER_LEVEL : (clampedXp % XP_PER_LEVEL);
    const pct = Math.max(0, Math.min(100, (xpInLevel / XP_PER_LEVEL) * 100));
    return { level, xpInLevel, xpPerLevel: XP_PER_LEVEL, pct, isMax };
  }

  function fmtG(n) {
    return `${Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('ru-RU')} G`;
  }

  function safeRenderSvg(skin, cls) {
    if (typeof window.renderSkinSvg === 'function') return window.renderSkinSvg(skin, cls);
    if (typeof renderSkinSvg === 'function') return renderSkinSvg(skin, cls);
    return `<div class="${cls}" style="display:flex;align-items:center;justify-content:center;font-weight:900;">${skin.name}</div>`;
  }

  function findSkinByHint(hints, fallbackRarity) {
    const lowerHints = hints.map(h => h.toLowerCase());
    for (let i = 0; i < lowerHints.length; i++) {
      const h = lowerHints[i];
      const found = CATALOG_SKINS.find(s => String(s.name || '').toLowerCase().includes(h));
      if (found) return found;
    }
    const pool = CATALOG_SKINS.filter(s => s.rarity === fallbackRarity);
    return pool[0] || CATALOG_SKINS[CATALOG_SKINS.length - 1];
  }

  function findCaseByHint(hints) {
    if (typeof CASES_DATA === 'undefined' || !Array.isArray(CASES_DATA) || !CASES_DATA.length) return null;
    const lowerHints = hints.map(h => h.toLowerCase());
    for (let i = 0; i < lowerHints.length; i++) {
      const found = CASES_DATA.find(c => String(c.name || '').toLowerCase().includes(lowerHints[i]));
      if (found) return found;
    }
    return CASES_DATA[0];
  }

  /* ------------------------------------------------------------------------
   * 1. ПОЛНАЯ ТАБЛИЦА НАГРАД НА ВСЕ 40 УРОВНЕЙ (FREE + GOLD PASS)
   * ------------------------------------------------------------------------ */
  function buildBattlePassLevels() {
    const levels = [];
    const milestoneGoldSkins = {
      10: { type: 'skin', skin: findSkinByHint(['karambit "gold', 'gold royale', 'karambit'], 'nameless'), badge: 'ЭКСКЛЮЗИВ #10' },
      20: { type: 'skin', skin: findSkinByHint(['butterfly "legacy', 'butterfly'], 'nameless'), badge: 'ЭКСКЛЮЗИВ #20' },
      30: { type: 'skin', skin: findSkinByHint(['m9 bayonet "ancient', 'm9 bayonet'], 'nameless'), badge: 'ЭКСКЛЮЗИВ #30' },
      40: { type: 'skin', skin: findSkinByHint(['gloves "burning fists', 'burning fists', 'gloves'], 'nameless'), badge: 'ФИНАЛ #40' }
    };

    const freeSkinsPool = CATALOG_SKINS.filter(s => s.rarity === 'rare' || s.rarity === 'epic' || s.rarity === 'uncommon');
    const goldSkinsPool = CATALOG_SKINS.filter(s => s.rarity === 'legendary' || s.rarity === 'arcane' || s.rarity === 'nameless');
    const schoolCase = findCaseByHint(['школьный', 'campus', 'pistol']);
    const knifeCase = findCaseByHint(['knife', 'karambit', 'dragon']);

    for (let lvl = 1; lvl <= MAX_LEVEL; lvl++) {
      // Бесплатная ветка: Gold, бесплатные кейсы, редкие скины
      let freeReward;
      if (lvl % 10 === 0 && knifeCase) {
        freeReward = { type: 'case', caseObj: knifeCase, label: `Кейс: ${knifeCase.name}` };
      } else if (lvl % 5 === 0) {
        const sk = freeSkinsPool[(lvl * 3) % Math.max(1, freeSkinsPool.length)] || CATALOG_SKINS[0];
        freeReward = { type: 'skin', skin: sk, label: sk.name };
      } else if (lvl % 3 === 0 && schoolCase) {
        freeReward = { type: 'case', caseObj: schoolCase, label: `Кейс: ${schoolCase.name}` };
      } else {
        const goldAmt = 250 + lvl * 95;
        freeReward = { type: 'gold', gold: goldAmt, label: fmtG(goldAmt) };
      }

      // Премиум-ветка (Gold Pass)
      let goldReward;
      if (milestoneGoldSkins[lvl]) {
        const ms = milestoneGoldSkins[lvl];
        goldReward = { type: 'skin', skin: ms.skin, label: ms.skin.name, milestone: ms.badge };
      } else if (lvl % 5 === 0) {
        const sk = goldSkinsPool[(lvl * 5) % Math.max(1, goldSkinsPool.length)] || CATALOG_SKINS[CATALOG_SKINS.length - 1];
        goldReward = { type: 'skin', skin: sk, label: sk.name };
      } else if (lvl % 2 === 0) {
        const goldAmt = 1500 + lvl * 350;
        goldReward = { type: 'gold', gold: goldAmt, label: fmtG(goldAmt) };
      } else {
        const sk = goldSkinsPool[(lvl * 2) % Math.max(1, goldSkinsPool.length)] || CATALOG_SKINS[CATALOG_SKINS.length - 1];
        goldReward = { type: 'skin', skin: sk, label: sk.name };
      }

      levels.push({ level: lvl, free: freeReward, gold: goldReward });
    }
    return levels;
  }

  const BATTLE_PASS_LEVELS = buildBattlePassLevels();

  /* ------------------------------------------------------------------------
   * 2. НАЧИСЛЕНИЕ XP И ПЕРЕХВАТ ИГРОВЫХ СОБЫТИЙ
   * ------------------------------------------------------------------------ */
  function grantBattlePassXp(amount, reason = '') {
    const add = Math.max(0, Math.floor(Number(amount) || 0));
    if (!add) return;

    const prevLevel = getLevelInfo().level;
    const maxXp = XP_PER_LEVEL * MAX_LEVEL;
    bpState.xp = Math.min(maxXp, bpState.xp + add);
    saveBpState();

    const nextLevel = getLevelInfo().level;
    updateNavBadge();

    const sec = document.getElementById('tab-battlepass');
    if (sec && !sec.classList.contains('hidden')) {
      renderBattlePassTab();
    }

    if (nextLevel > prevLevel) {
      if (typeof window.ParticleFX !== 'undefined' && window.ParticleFX.celebrateWin) {
        window.ParticleFX.celebrateWin('legendary');
      }
      if (typeof window.showToast === 'function') {
        window.showToast(`🎖 Новый уровень Батл Пасса: Ур. ${nextLevel}!`, 'win');
      }
    } else if (reason && typeof window.showToast === 'function') {
      // Тихое информирование только при крупных сделках/победах
      if (add >= 120) {
        window.showToast(`+${add} XP в Батл Пасс (${reason})`, 'info');
      }
    }
  }

  function hookGameActivityForXp() {
    // 1) Кейсы (spinCurrentCase)
    if (typeof window.spinCurrentCase === 'function' && !window.spinCurrentCase._m8Hooked) {
      const orig = window.spinCurrentCase;
      window.spinCurrentCase = function m8SpinCase() {
        grantBattlePassXp(140, 'кейсы');
        return orig.apply(this, arguments);
      };
      window.spinCurrentCase._m8Hooked = true;
    }

    // 2) Апгрейдер (startUpgrade / runUpgrade)
    ['startUpgrade', 'runUpgrade', 'triggerUpgradeSpin'].forEach(fnName => {
      if (typeof window[fnName] === 'function' && !window[fnName]._m8Hooked) {
        const orig = window[fnName];
        window[fnName] = function m8UpgradeHook() {
          grantBattlePassXp(160, 'апгрейд');
          return orig.apply(this, arguments);
        };
        window[fnName]._m8Hooked = true;
      }
    });

    // 3) Делегированное отслеживание кликов по Минам, Ракете, Битве кейсов и Рынку
    if (!document.body.dataset.m8XpClickBound) {
      document.body.dataset.m8XpClickBound = '1';
      document.addEventListener('click', (e) => {
        const target = e.target && e.target.closest ? e.target.closest('button') : null;
        if (!target) return;
        const id = target.id || '';
        const txt = (target.textContent || '').toLowerCase();

        if (id === 'm5CreateBtn' || txt.includes('создать битву')) {
          grantBattlePassXp(220, 'битва кейсов');
        } else if (target.classList.contains('m7-buy-btn') || target.classList.contains('m7-sell-btn') || txt.includes('купить по курсу')) {
          grantBattlePassXp(130, 'рынок');
        } else if (txt.includes('забрать') && (document.getElementById('tab-mines') && !document.getElementById('tab-mines').classList.contains('hidden'))) {
          grantBattlePassXp(180, 'победа в минах');
        } else if (txt.includes('забрать') && (document.getElementById('tab-rocket') && !document.getElementById('tab-rocket').classList.contains('hidden'))) {
          grantBattlePassXp(190, 'победа в ракете');
        }
      }, true);
    }

    // 4) Доп. XP за редкие дропы и победы через pushLiveDrop
    if (typeof window.pushLiveDrop === 'function' && !window.pushLiveDrop._m8Hooked) {
      const origDrop = window.pushLiveDrop;
      window.pushLiveDrop = function m8PushDrop(userName, skin) {
        const isPlayer = userName === 'Вы' || (typeof state !== 'undefined' && state.user && userName === (state.user.displayName || state.user.email));
        if (isPlayer && skin) {
          grantBattlePassXp(90, 'дроп');
        }
        return origDrop.apply(this, arguments);
      };
      window.pushLiveDrop._m8Hooked = true;
    }
  }

  /* ------------------------------------------------------------------------
   * 3. ВКЛАДКА «🎖 Батл Пасс [Ур. N]» И ИНТЕРФЕЙС
   * ------------------------------------------------------------------------ */
  function updateNavBadge() {
    const btn = document.querySelector('.tab-btn[data-tab="battlepass"]');
    if (!btn) return;
    const { level } = getLevelInfo();
    btn.innerHTML = `<span>🎖 Батл Пасс <strong class="text-amber-300">[Ур. ${level}]</strong></span>`;
  }

  function injectTabAndSection() {
    const nav = document.querySelector('header nav');
    const main = document.querySelector('main');
    if (!nav || !main) return;

    if (!document.querySelector('.tab-btn[data-tab="battlepass"]')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.tab = 'battlepass';
      btn.className = 'tab-btn px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition bg-[#0e1524] text-slate-300 border border-slate-800 hover:border-amber-400/40';
      btn.addEventListener('click', () => window.switchTab('battlepass'));

      const marketBtn = nav.querySelector('.tab-btn[data-tab="market"]');
      if (marketBtn && marketBtn.nextSibling) {
        nav.insertBefore(btn, marketBtn.nextSibling);
      } else {
        nav.appendChild(btn);
      }
    }
    updateNavBadge();

    if (!document.getElementById('tab-battlepass')) {
      const sec = document.createElement('section');
      sec.id = 'tab-battlepass';
      sec.className = 'hidden space-y-4 tab-animate';
      sec.innerHTML = `
        <div class="tactical-card p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="font-display text-lg sm:text-xl font-bold tracking-wide text-white uppercase">🎖 Боевой пропуск • Сезон 40 уровней</h2>
              <p class="text-[11px] text-slate-400">Опыт (1000 XP / уровень) фармится автоматически: кейсы (+140), апгрейд (+160), Мины (+180), Ракета (+190), Битва кейсов (+220), Рынок (+130).</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button id="m8BuyGoldPassBtn" type="button" class="px-4 py-2 rounded-xl btn-gold font-display font-bold text-xs uppercase">
                👑 Купить Gold Pass (${fmtG(GOLD_PASS_PRICE)})
              </button>
              <button id="m8ClaimAllBtn" type="button" class="px-4 py-2 rounded-xl btn-emerald font-display font-bold text-xs uppercase">
                🎁 Забрать все доступные награды
              </button>
            </div>
          </div>

          <div class="sub-panel p-3.5 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-black">
              <span id="m8LevelText" class="text-amber-300">Уровень 1 / 40</span>
              <span id="m8XpText" class="text-slate-300 tabular-nums">0 / 1 000 XP</span>
              <span id="m8ClaimableCount" class="text-emerald-300">Доступно наград: 0</span>
            </div>
            <div class="w-full h-3.5 rounded-full bg-[#060912] border border-slate-700/80 overflow-hidden">
              <div id="m8XpBar" class="h-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 transition-all duration-300" style="width:0%"></div>
            </div>
          </div>

          <div id="m8LevelsGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"></div>
        </div>
      `;
      main.appendChild(sec);

      document.getElementById('m8BuyGoldPassBtn').addEventListener('click', buyGoldPass);
      document.getElementById('m8ClaimAllBtn').addEventListener('click', claimAllAvailableRewards);
    }

    if (typeof window.switchTab === 'function' && !window.switchTab._m8Wrapped) {
      const prevSwitch = window.switchTab;
      window.switchTab = function m8SwitchTab(tab) {
        if (tab === 'battlepass') {
          if (typeof SoundFX !== 'undefined' && SoundFX.click) SoundFX.click();
          ['upgrader', 'cases', 'contracts', 'mines', 'rocket', 'quests', 'leaderboard', 'inventory', 'battles', 'stickers', 'market', 'battlepass'].forEach(t => {
            document.getElementById(`tab-${t}`)?.classList.toggle('hidden', t !== 'battlepass');
          });
          document.querySelectorAll('.tab-btn').forEach(btn => {
            const active = btn.dataset.tab === 'battlepass';
            btn.className = 'tab-btn px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition ' +
              (active ? 'btn-gold' : 'bg-[#0e1524] text-slate-300 border border-slate-800 hover:border-amber-400/40');
          });
          renderBattlePassTab();
          return;
        }
        document.getElementById('tab-battlepass')?.classList.add('hidden');
        return prevSwitch.apply(this, arguments);
      };
      window.switchTab._m8Wrapped = true;
    }
  }

  /* ------------------------------------------------------------------------
   * 4. ПОКУПКА GOLD PASS И ВЫДАЧА НАГРАД
   * ------------------------------------------------------------------------ */
  function buyGoldPass() {
    if (bpState.hasGoldPass) {
      if (typeof window.showToast === 'function') window.showToast('Gold Pass уже активирован!', 'info');
      return;
    }
    if (typeof state === 'undefined') return;
    if (Number(state.balance) < GOLD_PASS_PRICE) {
      if (typeof window.showToast === 'function') window.showToast(`Нужно ${fmtG(GOLD_PASS_PRICE)}`, 'err');
      return;
    }

    state.balance = Math.max(0, Math.floor(Number(state.balance) - GOLD_PASS_PRICE));
    bpState.hasGoldPass = true;
    saveBpState();

    if (typeof saveState === 'function') saveState();
    if (typeof renderHeader === 'function') renderHeader();
    if (typeof SoundFX !== 'undefined' && SoundFX.upgradeWin) SoundFX.upgradeWin();
    if (typeof window.ParticleFX !== 'undefined' && window.ParticleFX.celebrateWin) {
      window.ParticleFX.celebrateWin('nameless');
    }
    if (typeof window.showToast === 'function') window.showToast('👑 Gold Pass активирован навсегда!', 'win');
    renderBattlePassTab();
  }

  function grantRewardItem(reward, lvl, track) {
    if (typeof state === 'undefined') return;
    if (reward.type === 'gold') {
      state.balance = Math.floor(Number(state.balance) + (Number(reward.gold) || 0));
    } else if (reward.type === 'skin' && reward.skin) {
      state.inventory.push({ uid: `m8_${track}_${lvl}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, skinId: reward.skin.id });
    } else if (reward.type === 'case' && reward.caseObj) {
      const pool = Array.isArray(reward.caseObj.pool) && reward.caseObj.pool.length ? reward.caseObj.pool : [CATALOG_SKINS[0].id];
      const pickId = pool[Math.floor(Math.random() * pool.length)];
      state.inventory.push({ uid: `m8_case_${lvl}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, skinId: pickId });
    }
  }

  function claimSingleReward(lvl, track) {
    const entry = BATTLE_PASS_LEVELS.find(x => x.level === lvl);
    if (!entry || typeof state === 'undefined') return;
    const { level } = getLevelInfo();
    if (level < lvl) return;

    if (track === 'free') {
      if (bpState.claimedFree.includes(lvl)) return;
      bpState.claimedFree.push(lvl);
      grantRewardItem(entry.free, lvl, 'free');
    } else {
      if (!bpState.hasGoldPass || bpState.claimedGold.includes(lvl)) return;
      bpState.claimedGold.push(lvl);
      grantRewardItem(entry.gold, lvl, 'gold');
    }

    saveBpState();
    if (typeof saveState === 'function') saveState();
    if (typeof renderHeader === 'function') renderHeader();
    if (typeof window.renderInventory === 'function') window.renderInventory();
    if (typeof SoundFX !== 'undefined' && SoundFX.coin) SoundFX.coin();
    renderBattlePassTab();
  }

  function claimAllAvailableRewards() {
    if (typeof state === 'undefined') return;
    const { level } = getLevelInfo();
    let claimedCount = 0;

    BATTLE_PASS_LEVELS.forEach(entry => {
      if (entry.level <= level) {
        if (!bpState.claimedFree.includes(entry.level)) {
          bpState.claimedFree.push(entry.level);
          grantRewardItem(entry.free, entry.level, 'free');
          claimedCount++;
        }
        if (bpState.hasGoldPass && !bpState.claimedGold.includes(entry.level)) {
          bpState.claimedGold.push(entry.level);
          grantRewardItem(entry.gold, entry.level, 'gold');
          claimedCount++;
        }
      }
    });

    if (!claimedCount) {
      if (typeof window.showToast === 'function') window.showToast('Нет доступных для получения наград', 'info');
      return;
    }

    saveBpState();
    if (typeof saveState === 'function') saveState();
    if (typeof renderHeader === 'function') renderHeader();
    if (typeof window.renderInventory === 'function') window.renderInventory();
    if (typeof SoundFX !== 'undefined' && SoundFX.upgradeWin) SoundFX.upgradeWin();
    if (typeof window.ParticleFX !== 'undefined' && window.ParticleFX.celebrateWin) {
      window.ParticleFX.celebrateWin('arcane');
    }
    if (typeof window.showToast === 'function') window.showToast(`Забрано наград: ${claimedCount}!`, 'win');
    renderBattlePassTab();
  }

  /* ------------------------------------------------------------------------
   * 5. ОТРИСОВКА ВСЕХ 40 УРОВНЕЙ
   * ------------------------------------------------------------------------ */
  function renderRewardVisual(reward) {
    if (reward.type === 'skin' && reward.skin) {
      return safeRenderSvg(reward.skin, 'w-12 h-8');
    }
    if (reward.type === 'case') {
      return `<span class="text-xl">📦</span>`;
    }
    return `<span class="text-xl">🪙</span>`;
  }

  function renderBattlePassTab() {
    const info = getLevelInfo();
    updateNavBadge();

    const lvlEl = document.getElementById('m8LevelText');
    const xpEl = document.getElementById('m8XpText');
    const barEl = document.getElementById('m8XpBar');
    const buyBtn = document.getElementById('m8BuyGoldPassBtn');
    const claimableEl = document.getElementById('m8ClaimableCount');
    const grid = document.getElementById('m8LevelsGrid');

    if (lvlEl) lvlEl.textContent = `Уровень ${info.level} / ${MAX_LEVEL}`;
    if (xpEl) xpEl.textContent = `${info.xpInLevel.toLocaleString('ru-RU')} / ${XP_PER_LEVEL.toLocaleString('ru-RU')} XP`;
    if (barEl) barEl.style.width = `${info.pct.toFixed(1)}%`;

    if (buyBtn) {
      if (bpState.hasGoldPass) {
        buyBtn.textContent = '👑 Gold Pass активен';
        buyBtn.className = 'px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400 text-emerald-200 font-display font-bold text-xs uppercase';
      } else {
        buyBtn.textContent = `👑 Купить Gold Pass (${fmtG(GOLD_PASS_PRICE)})`;
      }
    }

    let claimableTotal = 0;
    if (!grid) return;

    grid.innerHTML = BATTLE_PASS_LEVELS.map(entry => {
      const unlocked = info.level >= entry.level;
      const freeClaimed = bpState.claimedFree.includes(entry.level);
      const goldClaimed = bpState.claimedGold.includes(entry.level);
      const canFree = unlocked && !freeClaimed;
      const canGold = unlocked && bpState.hasGoldPass && !goldClaimed;
      if (canFree) claimableTotal++;
      if (canGold) claimableTotal++;

      const isMilestone = !!entry.gold.milestone;

      return `
        <div class="rounded-2xl p-3 border space-y-2.5 ${isMilestone ? 'bg-gradient-to-b from-amber-500/15 to-[#090e1a] border-amber-400/70' : unlocked ? 'bg-[#0b1220] border-slate-700' : 'bg-[#070b14] border-slate-800/70 opacity-75'}">
          <div class="flex items-center justify-between">
            <span class="font-display text-xs font-black uppercase text-white">Уровень ${entry.level}</span>
            ${entry.gold.milestone ? `<span class="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black">${entry.gold.milestone}</span>` : `<span class="text-[10px] font-bold ${unlocked ? 'text-emerald-300' : 'text-slate-500'}">${unlocked ? 'Открыт' : 'Закрыт'}</span>`}
          </div>

          <div class="rounded-xl bg-[#060912] border border-slate-800 p-2 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              ${renderRewardVisual(entry.free)}
              <div class="min-w-0">
                <div class="text-[9px] font-black uppercase text-slate-400">Free</div>
                <div class="text-[10px] font-bold text-slate-200 truncate">${entry.free.label}</div>
              </div>
            </div>
            <button type="button" data-lvl="${entry.level}" data-track="free" ${canFree ? '' : 'disabled'} class="m8-claim-btn px-2 py-1 rounded-lg text-[10px] font-black shrink-0 ${freeClaimed ? 'bg-slate-800 text-slate-500' : canFree ? 'btn-emerald' : 'bg-slate-900 text-slate-600 border border-slate-800'}">
              ${freeClaimed ? '✓' : 'Взять'}
            </button>
          </div>

          <div class="rounded-xl bg-[#110d07] border border-amber-400/35 p-2 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              ${renderRewardVisual(entry.gold)}
              <div class="min-w-0">
                <div class="text-[9px] font-black uppercase text-amber-300">Gold Pass</div>
                <div class="text-[10px] font-bold text-amber-100 truncate">${entry.gold.label}</div>
              </div>
            </div>
            <button type="button" data-lvl="${entry.level}" data-track="gold" ${canGold ? '' : 'disabled'} class="m8-claim-btn px-2 py-1 rounded-lg text-[10px] font-black shrink-0 ${goldClaimed ? 'bg-slate-800 text-slate-500' : canGold ? 'btn-gold' : 'bg-slate-900 text-slate-600 border border-amber-500/20'}">
              ${goldClaimed ? '✓' : !bpState.hasGoldPass ? '🔒' : 'Взять'}
            </button>
          </div>
        </div>
      `;
    }).join('');

    if (claimableEl) claimableEl.textContent = `Доступно наград: ${claimableTotal}`;

    grid.querySelectorAll('.m8-claim-btn').forEach(btn => {
      if (btn.disabled) return;
      btn.addEventListener('click', () => {
        claimSingleReward(Number(btn.dataset.lvl), btn.dataset.track);
      });
    });
  }

  /* ------------------------------------------------------------------------
   * 6. ИНИЦИАЛИЗАЦИЯ БЕЗ САЛЮТА ПРИ СТАРТЕ
   * ------------------------------------------------------------------------ */
  applyStandoffYouRebrand();
  loadBpState();
  injectTabAndSection();
  hookGameActivityForXp();
  renderBattlePassTab();
  setTimeout(applyStandoffYouRebrand, 600);

  console.log('[StandoffYou] Module #8 loaded: Battle Pass (40 levels, Free + Gold Pass, auto-XP) & rebrand ready.');
})();