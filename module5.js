/* ============================================================================
 * STANDOFF CRAFT — МОДУЛЬ №5 (module5.js)
 * Битва кейсов (Case Battles 1v1) против умного бота:
 * - Вкладка «⚔ Битва кейсов» в шапке навигации рядом с «Кейсами» и «Апгрейдером»
 * - Выбор от 1 до 5 кейсов из CASES_DATA с расчётом общей стоимости входа
 * - Параллельные ленты рулетки (Игрок vs Бот) раунд за раундом
 * - Победитель забирает все скины (свои и бота) на склад + ParticleFX
 * - Режим «Быстрая битва»
 * Подключается ПОСЛЕ module4.js. Без салюта при старте.
 * ============================================================================ */
(function StandoffCraftModule5() {
  'use strict';

  if (typeof CATALOG_SKINS === 'undefined' || !Array.isArray(CATALOG_SKINS)) return;
  if (typeof CASES_DATA === 'undefined' || !Array.isArray(CASES_DATA)) return;

  const MAX_BATTLE_CASES = 5;
  const BOT_PROFILES = [
    { name: 'Kitsune_Ops', lvl: 42 },
    { name: 'KarambitKing', lvl: 57 },
    { name: '7а_Снайпер', lvl: 29 },
    { name: 'ShadowBlade', lvl: 64 },
    { name: 'VortexSO2', lvl: 38 },
    { name: 'NovaStriker', lvl: 51 },
    { name: 'DragonFang_RU', lvl: 73 },
    { name: 'CyberPulse', lvl: 46 }
  ];

  const battleState = {
    selectedCaseIds: [],
    isRunning: false,
    fastMode: false,
    bot: BOT_PROFILES[0],
    playerTotal: 0,
    botTotal: 0,
    playerDrops: [],
    botDrops: []
  };

  const skinMap = () => {
    const map = new Map();
    for (let i = 0; i < CATALOG_SKINS.length; i++) {
      map.set(CATALOG_SKINS[i].id, CATALOG_SKINS[i]);
    }
    return map;
  };

  function getSkin(id, map) {
    return map.get(id) || CATALOG_SKINS[0];
  }

  function fmtG(n) {
    return `${Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('ru-RU')} G`;
  }

  function safeRenderSvg(skin, cls) {
    if (typeof window.renderSkinSvg === 'function') return window.renderSkinSvg(skin, cls);
    if (typeof renderSkinSvg === 'function') return renderSkinSvg(skin, cls);
    return `<div class="${cls}" style="display:flex;align-items:center;justify-content:center;font-weight:900;">${skin.name}</div>`;
  }

  function pickBotForCases(selectedIds) {
    const hash = selectedIds.join('|').split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    return BOT_PROFILES[hash % BOT_PROFILES.length];
  }

  function rollCaseSkin(caseObj, map) {
    const pool = Array.isArray(caseObj.pool) && caseObj.pool.length ? caseObj.pool : CATALOG_SKINS.slice(0, 12).map(s => s.id);
    // Умный бот имеет лёгкую взвешенность к редким предметам в дорогих кейсах, сохраняя честность RNG
    const weighted = pool.map(id => {
      const sk = getSkin(id, map);
      const r = sk.rarity;
      const weight =
        r === 'nameless' ? 2 :
        r === 'arcane' ? 5 :
        r === 'legendary' ? 11 :
        r === 'epic' ? 18 :
        r === 'rare' ? 24 :
        r === 'uncommon' ? 26 : 30;
      return { sk, weight };
    });
    const totalW = weighted.reduce((sum, item) => sum + item.weight, 0);
    let roll = Math.random() * totalW;
    for (let i = 0; i < weighted.length; i++) {
      roll -= weighted[i].weight;
      if (roll <= 0) return weighted[i].sk;
    }
    return weighted[weighted.length - 1].sk;
  }

  /* ------------------------------------------------------------------------
   * 1. ВКЛАДКА В НАВИГАЦИИ И СЕКЦИЯ «БИТВА КЕЙСОВ»
   * ------------------------------------------------------------------------ */
  function injectTabAndSection() {
    const nav = document.querySelector('header nav');
    const main = document.querySelector('main');
    if (!nav || !main) return;

    if (!document.querySelector('.tab-btn[data-tab="battles"]')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.tab = 'battles';
      btn.className = 'tab-btn px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition bg-[#0e1524] text-slate-300 border border-slate-800 hover:border-amber-400/40';
      btn.innerHTML = '<span>⚔ Битва кейсов</span>';
      btn.addEventListener('click', () => window.switchTab('battles'));

      const casesBtn = nav.querySelector('.tab-btn[data-tab="cases"]');
      if (casesBtn && casesBtn.nextSibling) {
        nav.insertBefore(btn, casesBtn.nextSibling);
      } else {
        nav.appendChild(btn);
      }
    }

    if (!document.getElementById('tab-battles')) {
      const sec = document.createElement('section');
      sec.id = 'tab-battles';
      sec.className = 'hidden space-y-4 tab-animate';
      sec.innerHTML = `
        <div class="tactical-card p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="font-display text-lg sm:text-xl font-bold tracking-wide text-white uppercase">⚔ Битва кейсов 1v1</h2>
              <p class="text-[11px] text-slate-400">Выберите от 1 до 5 кейсов. Победитель забирает все скины — свои и бота.</p>
            </div>
            <label class="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#070a12] border border-slate-700/80 text-xs font-extrabold text-amber-300 cursor-pointer select-none">
              <input id="m5FastModeCheckbox" type="checkbox" class="accent-amber-400 w-4 h-4" />
              <span>Быстрая битва</span>
            </label>
          </div>

          <div class="sub-panel p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-4 text-xs">
              <div><span class="text-slate-400">Выбрано:</span> <strong id="m5SelectedCount" class="font-display text-white">0 / 5</strong></div>
              <div><span class="text-slate-400">Стоимость входа:</span> <strong id="m5TotalCost" class="font-display text-amber-300">0 G</strong></div>
              <div><span class="text-slate-400">Соперник:</span> <strong id="m5BotPreview" class="font-display text-sky-300">${battleState.bot.name} (LVL ${battleState.bot.lvl})</strong></div>
            </div>
            <div class="flex items-center gap-2">
              <button id="m5ClearBtn" type="button" class="px-3 py-2 rounded-xl bg-slate-800/80 border border-slate-700 text-xs font-bold text-slate-300 hover:text-white">Очистить</button>
              <button id="m5CreateBtn" type="button" class="px-5 py-2.5 rounded-xl btn-emerald font-display font-bold text-xs uppercase tracking-wider disabled:opacity-40">Создать битву</button>
            </div>
          </div>

          <div id="m5SelectedBar" class="flex flex-wrap items-center gap-2 min-h-[34px]"></div>

          <div id="m5ArenaPanel" class="hidden sub-panel border-amber-400/35 p-4 space-y-4">
            <div class="grid grid-cols-2 gap-3 text-center">
              <div class="rounded-2xl bg-[#070b14] border border-emerald-500/35 p-3">
                <div id="m5PlayerLabel" class="text-xs font-black text-emerald-300">Вы</div>
                <div id="m5PlayerTotal" class="font-display text-xl font-bold text-white tabular-nums mt-0.5">0 G</div>
              </div>
              <div class="rounded-2xl bg-[#070b14] border border-sky-500/35 p-3">
                <div id="m5BotLabel" class="text-xs font-black text-sky-300">Бот</div>
                <div id="m5BotTotal" class="font-display text-xl font-bold text-white tabular-nums mt-0.5">0 G</div>
              </div>
            </div>

            <div id="m5RoundStatus" class="text-center text-xs font-black text-amber-300 uppercase tracking-wider">Подготовка раунда...</div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div class="space-y-1.5">
                <div class="text-[10px] font-black uppercase text-emerald-300">Лента игрока</div>
                <div class="relative overflow-hidden rounded-xl bg-[#05080f] border border-slate-800 h-[84px]">
                  <div class="pointer-events-none absolute left-1/2 top-0 bottom-0 w-[2px] bg-emerald-400 z-10"></div>
                  <div id="m5PlayerTrack" class="case-strip-track items-center h-full px-2"></div>
                </div>
              </div>
              <div class="space-y-1.5">
                <div class="text-[10px] font-black uppercase text-sky-300">Лента бота</div>
                <div class="relative overflow-hidden rounded-xl bg-[#05080f] border border-slate-800 h-[84px]">
                  <div class="pointer-events-none absolute left-1/2 top-0 bottom-0 w-[2px] bg-sky-400 z-10"></div>
                  <div id="m5BotTrack" class="case-strip-track items-center h-full px-2"></div>
                </div>
              </div>
            </div>

            <div id="m5DropsHistory" class="grid grid-cols-1 md:grid-cols-2 gap-3"></div>
            <div id="m5WinnerBanner" class="hidden rounded-2xl p-4 text-center border"></div>
          </div>

          <div class="space-y-2">
            <div class="text-xs font-extrabold text-slate-300 uppercase tracking-wider">Каталог кейсов для битвы (кликните, чтобы добавить до 5)</div>
            <div id="m5CasesGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"></div>
          </div>
        </div>
      `;
      main.appendChild(sec);

      const fastCb = document.getElementById('m5FastModeCheckbox');
      fastCb.addEventListener('change', () => {
        battleState.fastMode = !!fastCb.checked;
      });

      document.getElementById('m5ClearBtn').addEventListener('click', () => {
        if (battleState.isRunning) return;
        battleState.selectedCaseIds = [];
        renderBattleSelection();
      });

      document.getElementById('m5CreateBtn').addEventListener('click', startBattle);
    }

    // Оборачиваем switchTab для поддержки вкладки battles
    if (typeof window.switchTab === 'function' && !window.switchTab._m5Wrapped) {
      const origSwitchTab = window.switchTab;
      window.switchTab = function m5SwitchTab(tab) {
        if (tab === 'battles') {
          if (typeof SoundFX !== 'undefined' && SoundFX.click) SoundFX.click();
          ['upgrader', 'cases', 'contracts', 'mines', 'rocket', 'quests', 'leaderboard', 'inventory', 'battles'].forEach(t => {
            document.getElementById(`tab-${t}`)?.classList.toggle('hidden', t !== 'battles');
          });
          document.querySelectorAll('.tab-btn').forEach(btn => {
            const active = btn.dataset.tab === 'battles';
            btn.className = 'tab-btn px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition ' +
              (active ? 'btn-gold' : 'bg-[#0e1524] text-slate-300 border border-slate-800 hover:border-amber-400/40');
          });
          renderBattleCasesGrid();
          renderBattleSelection();
          return;
        }
        document.getElementById('tab-battles')?.classList.add('hidden');
        return origSwitchTab.apply(this, arguments);
      };
      window.switchTab._m5Wrapped = true;
    }
  }

  /* ------------------------------------------------------------------------
   * 2. ОТРИСОВКА ВЫБОРА КЕЙСОВ
   * ------------------------------------------------------------------------ */
  function renderBattleSelection() {
    const countEl = document.getElementById('m5SelectedCount');
    const costEl = document.getElementById('m5TotalCost');
    const botEl = document.getElementById('m5BotPreview');
    const barEl = document.getElementById('m5SelectedBar');
    const createBtn = document.getElementById('m5CreateBtn');
    if (!countEl || !costEl || !barEl || !createBtn) return;

    const selectedObjs = battleState.selectedCaseIds
      .map(id => CASES_DATA.find(c => c.id === id))
      .filter(Boolean);

    const totalCost = selectedObjs.reduce((sum, c) => sum + (Number(c.price) || 0), 0);
    battleState.bot = pickBotForCases(battleState.selectedCaseIds);

    countEl.textContent = `${selectedObjs.length} / ${MAX_BATTLE_CASES}`;
    costEl.textContent = fmtG(totalCost);
    if (botEl) botEl.textContent = `${battleState.bot.name} (LVL ${battleState.bot.lvl})`;

    barEl.innerHTML = selectedObjs.length
      ? selectedObjs.map((c, idx) => `
          <button type="button" data-remove-idx="${idx}" class="px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-[11px] font-extrabold flex items-center gap-1.5 hover:bg-rose-500/20 hover:border-rose-400 transition">
            <span>#${idx + 1} ${c.name}</span>
            <span class="text-slate-400">✕</span>
          </button>
        `).join('')
      : '<span class="text-[11px] text-slate-500">Кейсы не выбраны — нажмите на карточку ниже (1–5 шт.)</span>';

    barEl.querySelectorAll('[data-remove-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (battleState.isRunning) return;
        const idx = Number(btn.dataset.removeIdx);
        battleState.selectedCaseIds.splice(idx, 1);
        renderBattleSelection();
      });
    });

    createBtn.disabled = battleState.isRunning || selectedObjs.length === 0;
  }

  function renderBattleCasesGrid() {
    const grid = document.getElementById('m5CasesGrid');
    if (!grid) return;
    grid.innerHTML = CASES_DATA.map(c => `
      <div class="case-card p-3 space-y-2.5 flex flex-col justify-between" style="--case-accent:${c.accent || '#f5b041'};--case-glow:${c.accent || '#f5b041'}25">
        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="font-display text-sm font-bold text-white truncate">${c.name}</span>
            <span class="font-display text-xs font-bold text-amber-300 shrink-0">${fmtG(c.price)}</span>
          </div>
          <p class="text-[11px] text-slate-400 line-clamp-2">${c.desc || 'Кейс для битвы 1v1'}</p>
        </div>
        <button type="button" data-case-id="${c.id}" class="m5-add-case-btn w-full py-2 rounded-xl btn-gold font-display font-bold text-xs uppercase tracking-wider">+ Добавить в битву</button>
      </div>
    `).join('');

    grid.querySelectorAll('.m5-add-case-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (battleState.isRunning) return;
        if (battleState.selectedCaseIds.length >= MAX_BATTLE_CASES) {
          if (typeof window.showToast === 'function') window.showToast(`Максимум ${MAX_BATTLE_CASES} кейса в битве`, 'err');
          return;
        }
        battleState.selectedCaseIds.push(btn.dataset.caseId);
        if (typeof SoundFX !== 'undefined' && SoundFX.click) SoundFX.click();
        renderBattleSelection();
      });
    });
  }

  /* ------------------------------------------------------------------------
   * 3. МЕХАНИКА РАУНДОВ 1v1 И НАГРАДА ПОБЕДИТЕЛЮ
   * ------------------------------------------------------------------------ */
  function buildStripHtml(caseObj, winSkin, map) {
    const pool = Array.isArray(caseObj.pool) && caseObj.pool.length ? caseObj.pool : CATALOG_SKINS.slice(0, 10).map(s => s.id);
    const items = [];
    for (let k = 0; k < 26; k++) {
      items.push(k === 20 ? winSkin : getSkin(pool[Math.floor(Math.random() * pool.length)], map));
    }
    return items.map(s => `
      <div class="skin-card ${(typeof RARITIES !== 'undefined' && RARITIES[s.rarity]?.cls) || 'rarity-common'} w-[92px] h-[68px] shrink-0 rounded-xl p-1 flex flex-col items-center justify-center">
        ${safeRenderSvg(s, 'w-12 h-8')}
        <span class="text-[8px] font-black truncate w-full text-center">${s.name}</span>
      </div>
    `).join('');
  }

  function animateTrack(track, durationMs) {
    track.style.transition = 'none';
    track.style.transform = 'translateX(0px)';
    void track.offsetWidth;
    const containerW = track.parentElement ? track.parentElement.clientWidth || 360 : 360;
    const offset = 20 * 100 + 46 - containerW / 2;
    track.style.transition = `transform ${durationMs}ms cubic-bezier(0.08, 0.88, 0.14, 1)`;
    track.style.transform = `translateX(-${Math.max(0, offset)}px)`;
  }

  function renderDropsHistory() {
    const box = document.getElementById('m5DropsHistory');
    if (!box) return;
    const col = (title, list, accent) => `
      <div class="rounded-xl bg-[#070b14] border border-slate-800 p-2.5 space-y-1.5">
        <div class="text-[10px] font-black uppercase ${accent}">${title}</div>
        <div class="flex flex-wrap gap-1.5">
          ${list.map(s => `<span class="px-2 py-1 rounded-lg bg-[#0d1424] border border-slate-700/70 text-[10px] font-bold text-slate-200">${s.name} <strong class="text-amber-300">${fmtG(s.price)}</strong></span>`).join('')}
        </div>
      </div>
    `;
    box.innerHTML = col('Дроп игрока', battleState.playerDrops, 'text-emerald-300') + col('Дроп бота', battleState.botDrops, 'text-sky-300');
  }

  async function startBattle() {
    if (battleState.isRunning || typeof state === 'undefined') return;
    const map = skinMap();
    const cases = battleState.selectedCaseIds.map(id => CASES_DATA.find(c => c.id === id)).filter(Boolean);
    if (!cases.length) return;

    const totalCost = cases.reduce((sum, c) => sum + (Number(c.price) || 0), 0);
    if (Number(state.balance) < totalCost) {
      if (typeof window.showToast === 'function') window.showToast(`Недостаточно голды: нужно ${fmtG(totalCost)}`, 'err');
      return;
    }

    state.balance = Math.max(0, Math.floor(Number(state.balance) - totalCost));
    if (typeof saveState === 'function') saveState();
    if (typeof renderHeader === 'function') renderHeader();

    battleState.isRunning = true;
    battleState.bot = pickBotForCases(battleState.selectedCaseIds);
    battleState.playerTotal = 0;
    battleState.botTotal = 0;
    battleState.playerDrops = [];
    battleState.botDrops = [];

    renderBattleSelection();

    const arena = document.getElementById('m5ArenaPanel');
    const winnerBanner = document.getElementById('m5WinnerBanner');
    const statusEl = document.getElementById('m5RoundStatus');
    const playerTrack = document.getElementById('m5PlayerTrack');
    const botTrack = document.getElementById('m5BotTrack');

    arena.classList.remove('hidden');
    winnerBanner.classList.add('hidden');
    document.getElementById('m5PlayerLabel').textContent = (state.user && (state.user.displayName || state.user.email)) || 'Вы';
    document.getElementById('m5BotLabel').textContent = `${battleState.bot.name} (LVL ${battleState.bot.lvl})`;
    document.getElementById('m5PlayerTotal').textContent = '0 G';
    document.getElementById('m5BotTotal').textContent = '0 G';
    renderDropsHistory();

    const roundDur = battleState.fastMode ? 420 : 2100;
    const pauseDur = battleState.fastMode ? 120 : 450;

    for (let r = 0; r < cases.length; r++) {
      const c = cases[r];
      statusEl.textContent = `Раунд ${r + 1} из ${cases.length}: ${c.name}`;

      const pSkin = rollCaseSkin(c, map);
      const bSkin = rollCaseSkin(c, map);

      playerTrack.innerHTML = buildStripHtml(c, pSkin, map);
      botTrack.innerHTML = buildStripHtml(c, bSkin, map);

      if (typeof SoundFX !== 'undefined' && SoundFX.caseStart) SoundFX.caseStart();

      await new Promise(resolve => {
        requestAnimationFrame(() => {
          animateTrack(playerTrack, roundDur);
          animateTrack(botTrack, roundDur);
          setTimeout(resolve, roundDur + pauseDur);
        });
      });

      battleState.playerDrops.push(pSkin);
      battleState.botDrops.push(bSkin);
      battleState.playerTotal += Number(pSkin.price) || 0;
      battleState.botTotal += Number(bSkin.price) || 0;

      document.getElementById('m5PlayerTotal').textContent = fmtG(battleState.playerTotal);
      document.getElementById('m5BotTotal').textContent = fmtG(battleState.botTotal);
      renderDropsHistory();

      if (typeof SoundFX !== 'undefined' && SoundFX.caseDrop) SoundFX.caseDrop(pSkin.rarity);
    }

    const allSkins = [...battleState.playerDrops, ...battleState.botDrops];
    const playerWon = battleState.playerTotal >= battleState.botTotal;

    winnerBanner.classList.remove('hidden');
    if (playerWon) {
      for (let i = 0; i < allSkins.length; i++) {
        state.inventory.push({ uid: `m5_${Date.now()}_${i}`, skinId: allSkins[i].id });
      }
      if (typeof saveState === 'function') saveState();
      if (typeof renderHeader === 'function') renderHeader();
      if (typeof window.renderInventory === 'function') window.renderInventory();
      if (typeof window.ParticleFX !== 'undefined' && window.ParticleFX.celebrateWin) {
        window.ParticleFX.celebrateWin('nameless');
      }
      statusEl.textContent = '🏆 ПОБЕДА В БИТВЕ КЕЙСОВ!';
      winnerBanner.className = 'rounded-2xl p-4 text-center border border-emerald-400/60 bg-emerald-500/15 text-emerald-200 font-black text-sm';
      winnerBanner.textContent = `Вы забрали все ${allSkins.length} скинов (${fmtG(battleState.playerTotal + battleState.botTotal)}) на склад!`;
      if (typeof window.showToast === 'function') window.showToast(`Битва выиграна! +${allSkins.length} скинов на склад`, 'win');
    } else {
      statusEl.textContent = `💀 ПОБЕДИЛ ${battleState.bot.name}`;
      winnerBanner.className = 'rounded-2xl p-4 text-center border border-rose-500/60 bg-rose-500/15 text-rose-200 font-black text-sm';
      winnerBanner.textContent = `${battleState.bot.name} забрал банк (${fmtG(battleState.botTotal)} против ${fmtG(battleState.playerTotal)}).`;
      if (typeof window.showToast === 'function') window.showToast(`Бот забрал банк битвы`, 'info');
    }

    battleState.isRunning = false;
    renderBattleSelection();
  }

  /* ------------------------------------------------------------------------
   * 4. ИНИЦИАЛИЗАЦИЯ БЕЗ САЛЮТА ПРИ СТАРТЕ
   * ------------------------------------------------------------------------ */
  injectTabAndSection();
  renderBattleCasesGrid();
  renderBattleSelection();

  console.log('[StandoffCraft] Module #5 loaded: Case Battles 1v1 ready.');
})();