/* ============================================================================
 * STANDOFF CRAFT — МОДУЛЬ №7 (module7.js)
 * Живой рынок и курсы скинов (трейдинг):
 * - Вкладка «📈 Рынок» в прокручиваемой панели навигации
 * - Динамическая биржа: 20 скинов из CATALOG_SKINS, обновление каждые 45 сек
 * - Курсы от -35% до +45% + мини-индикатор тренда + «Купить по курсу»
 * - Секция склада с актуальными курсами, подсветкой пика (+20%+) и комиссией 5%
 * Подключается ПОСЛЕ module6.js. Без салюта при старте.
 * ============================================================================ */
(function StandoffCraftModule7() {
  'use strict';

  if (typeof CATALOG_SKINS === 'undefined' || !Array.isArray(CATALOG_SKINS) || !CATALOG_SKINS.length) return;

  const CYCLE_SECONDS = 45;
  const MARKET_FEE_RATE = 0.05;
  const PEAK_THRESHOLD_PCT = 20;
  const STORAGE_KEY = 'sc_m7_market_state_v1';

  const marketState = {
    listings: [], // { skinId, deltaPct, prevDeltaPct, trend }
    remainingSec: CYCLE_SECONDS,
    lastTickTs: Date.now(),
    history: [] // { time, label, deltaPct }
  };

  function fmtG(n) {
    return `${Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('ru-RU')} G`;
  }

  function safeRenderSvg(skin, cls) {
    if (typeof window.renderSkinSvg === 'function') return window.renderSkinSvg(skin, cls);
    if (typeof renderSkinSvg === 'function') return renderSkinSvg(skin, cls);
    return `<div class="${cls}" style="display:flex;align-items:center;justify-content:center;font-weight:900;">${skin.name}</div>`;
  }

  function getSkinById(id) {
    return CATALOG_SKINS.find(s => s.id === id) || CATALOG_SKINS[0];
  }

  function randomDeltaPct(prev) {
    // Распределение от -35% до +45% с лёгким смещением к средним значениям
    const raw = (Math.random() * 80) - 35;
    const clamped = Math.max(-35, Math.min(45, raw));
    if (typeof prev === 'number') {
      const blended = prev * 0.25 + clamped * 0.75;
      return Number(Math.max(-35, Math.min(45, blended)).toFixed(1));
    }
    return Number(clamped.toFixed(1));
  }

  function pickMarketPool(count = 20) {
    const eligible = CATALOG_SKINS.filter(s =>
      Number(s.price) >= 120 &&
      (s.type === 'rifle' || s.type === 'sniper' || s.type === 'knife' || s.type === 'glove' || s.rarity === 'rare' || s.rarity === 'epic' || s.rarity === 'legendary' || s.rarity === 'arcane' || s.rarity === 'nameless')
    );
    const source = eligible.length >= count ? eligible : CATALOG_SKINS;
    const copy = source.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy.slice(0, count);
  }

  function saveMarketState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        listings: marketState.listings,
        remainingSec: marketState.remainingSec,
        savedAt: Date.now()
      }));
    } catch (_e) {}
  }

  function generateListings(keepPreviousDeltas = false) {
    const prevMap = new Map();
    marketState.listings.forEach(item => prevMap.set(item.skinId, item.deltaPct));

    const picked = pickMarketPool(20);
    marketState.listings = picked.map(sk => {
      const prevDelta = prevMap.has(sk.id) ? prevMap.get(sk.id) : null;
      const deltaPct = randomDeltaPct(keepPreviousDeltas ? prevDelta : null);
      let trend = 'flat';
      if (prevDelta !== null) {
        if (deltaPct - prevDelta > 1.5) trend = 'up';
        else if (deltaPct - prevDelta < -1.5) trend = 'down';
      } else {
        trend = deltaPct >= 0 ? 'up' : 'down';
      }
      return {
        skinId: sk.id,
        deltaPct,
        prevDeltaPct: prevDelta,
        trend
      };
    });

    const avgDelta = marketState.listings.reduce((acc, x) => acc + x.deltaPct, 0) / Math.max(1, marketState.listings.length);
    const nowStr = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    marketState.history.unshift({ time: nowStr, deltaPct: Number(avgDelta.toFixed(1)) });
    if (marketState.history.length > 10) marketState.history.length = 10;

    marketState.remainingSec = CYCLE_SECONDS;
    marketState.lastTickTs = Date.now();
    saveMarketState();
  }

  function loadMarketState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (raw && Array.isArray(raw.listings) && raw.listings.length >= 10) {
        const elapsedSec = Math.floor((Date.now() - (Number(raw.savedAt) || Date.now())) / 1000);
        const cyclesPassed = Math.floor(elapsedSec / CYCLE_SECONDS);
        marketState.listings = raw.listings.filter(x => CATALOG_SKINS.some(s => s.id === x.skinId));
        if (cyclesPassed > 0) {
          generateListings(true);
        } else {
          marketState.remainingSec = Math.max(1, (Number(raw.remainingSec) || CYCLE_SECONDS) - (elapsedSec % CYCLE_SECONDS));
        }
        return;
      }
    } catch (_e) {}
    generateListings(false);
  }

  function getRateForSkinId(skinId) {
    const found = marketState.listings.find(x => x.skinId === skinId);
    if (found) return found;
    // Для скинов из склада, которых нет в топ-20, вычисляем детерминированный + живой курс на основе текущего цикла
    const seed = String(skinId).split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const cycleWave = Math.sin((seed + (marketState.history.length * 7)) * 0.73) * 28;
    const micro = (((seed * 13) % 21) - 10) * 1.4;
    const deltaPct = Number(Math.max(-35, Math.min(45, cycleWave + micro)).toFixed(1));
    return {
      skinId,
      deltaPct,
      prevDeltaPct: deltaPct,
      trend: deltaPct >= 5 ? 'up' : deltaPct <= -5 ? 'down' : 'flat'
    };
  }

  function calcMarketPrice(basePrice, deltaPct) {
    const p = Number(basePrice) || 0;
    return Math.max(1, Math.round(p * (1 + deltaPct / 100)));
  }

  function calcSellNetPrice(basePrice, deltaPct) {
    const gross = calcMarketPrice(basePrice, deltaPct);
    return Math.max(1, Math.round(gross * (1 - MARKET_FEE_RATE)));
  }

  function renderTrendSparkline(deltaPct, trend) {
    const norm = Math.max(0, Math.min(1, (deltaPct + 35) / 80));
    const h1 = Math.round(18 + norm * 35);
    const h2 = Math.round(28 + (trend === 'up' ? -10 : 10));
    const h3 = Math.round(10 + norm * 85);
    const col = deltaPct >= PEAK_THRESHOLD_PCT ? '#34d399' : deltaPct <= -15 ? '#f87171' : '#fbbf24';
    const arrow = trend === 'up' ? '↗' : trend === 'down' ? '↘' : '→';
    return `
      <span style="display:inline-flex;align-items:flex-end;gap:2px;height:14px;padding:0 4px;" title="Тренд курса">
        <i style="display:block;width:3px;height:${Math.max(4, Math.min(14, Math.round(h1 * 0.14)))}px;border-radius:2px;background:${col};opacity:0.55;"></i>
        <i style="display:block;width:3px;height:${Math.max(4, Math.min(14, Math.round(h2 * 0.14)))}px;border-radius:2px;background:${col};opacity:0.8;"></i>
        <i style="display:block;width:3px;height:${Math.max(4, Math.min(14, Math.round(h3 * 0.14)))}px;border-radius:2px;background:${col};"></i>
        <span style="font-size:10px;line-height:1;color:${col};font-weight:900;margin-left:2px;">${arrow}</span>
      </span>
    `;
  }

  /* ------------------------------------------------------------------------
   * 1. ВКЛАДКА «📈 Рынок» В НАВИГАЦИИ
   * ------------------------------------------------------------------------ */
  function injectMarketTabAndSection() {
    const nav = document.querySelector('header nav');
    const main = document.querySelector('main');
    if (!nav || !main) return;

    if (!document.querySelector('.tab-btn[data-tab="market"]')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.tab = 'market';
      btn.className = 'tab-btn px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition bg-[#0e1524] text-slate-300 border border-slate-800 hover:border-amber-400/40';
      btn.innerHTML = '<span>📈 Рынок</span>';
      btn.addEventListener('click', () => window.switchTab('market'));

      const stickersBtn = nav.querySelector('.tab-btn[data-tab="stickers"]');
      const battlesBtn = nav.querySelector('.tab-btn[data-tab="battles"]');
      if (stickersBtn && stickersBtn.nextSibling) {
        nav.insertBefore(btn, stickersBtn.nextSibling);
      } else if (battlesBtn && battlesBtn.nextSibling) {
        nav.insertBefore(btn, battlesBtn.nextSibling);
      } else {
        nav.appendChild(btn);
      }
    }

    if (!document.getElementById('tab-market')) {
      const sec = document.createElement('section');
      sec.id = 'tab-market';
      sec.className = 'hidden space-y-4 tab-animate';
      sec.innerHTML = `
        <div class="tactical-card p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="font-display text-lg sm:text-xl font-bold tracking-wide text-white uppercase">📈 Живой рынок скинов</h2>
              <p class="text-[11px] text-slate-400">Курсы от <strong class="text-rose-400">-35%</strong> до <strong class="text-emerald-400">+45%</strong>. Комиссия биржи при продаже: <strong class="text-amber-300">5%</strong>.</p>
            </div>
            <div class="flex items-center gap-2">
              <div class="px-3 py-1.5 rounded-xl bg-[#070b14] border border-amber-400/40 text-xs font-black text-amber-300 tabular-nums">
                ⏱ Обновление: <span id="m7MarketTimer">${CYCLE_SECONDS}s</span>
              </div>
              <button id="m7RefreshBtn" type="button" class="px-3 py-1.5 rounded-xl btn-gold text-xs font-black">↻ Обновить сейчас</button>
            </div>
          </div>

          <div id="m7MarketHistoryBar" class="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[10px]"></div>

          <div id="m7MarketGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"></div>
        </div>

        <div class="tactical-card p-4 sm:p-5 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-display text-base sm:text-lg font-bold uppercase text-emerald-300">💼 Ваш склад на бирже (продажа на пике)</h3>
              <p class="text-[11px] text-slate-400">Скины с курсом <strong class="text-emerald-300">▲ +20% и выше</strong> подсвечены как пик цены. Продажа идёт с комиссией 5%.</p>
            </div>
            <span id="m7PeakCountBadge" class="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs font-black text-emerald-300">Пиков: 0</span>
          </div>
          <div id="m7InventoryMarketGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"></div>
        </div>
      `;
      main.appendChild(sec);

      document.getElementById('m7RefreshBtn').addEventListener('click', () => {
        if (typeof SoundFX !== 'undefined' && SoundFX.click) SoundFX.click();
        generateListings(true);
        renderMarketTab();
        if (typeof window.showToast === 'function') window.showToast('Курсы рынка обновлены', 'info');
      });
    }

    if (typeof window.switchTab === 'function' && !window.switchTab._m7Wrapped) {
      const prevSwitch = window.switchTab;
      window.switchTab = function m7SwitchTab(tab) {
        if (tab === 'market') {
          if (typeof SoundFX !== 'undefined' && SoundFX.click) SoundFX.click();
          ['upgrader', 'cases', 'contracts', 'mines', 'rocket', 'quests', 'leaderboard', 'inventory', 'battles', 'stickers', 'market'].forEach(t => {
            document.getElementById(`tab-${t}`)?.classList.toggle('hidden', t !== 'market');
          });
          document.querySelectorAll('.tab-btn').forEach(btn => {
            const active = btn.dataset.tab === 'market';
            btn.className = 'tab-btn px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition ' +
              (active ? 'btn-gold' : 'bg-[#0e1524] text-slate-300 border border-slate-800 hover:border-amber-400/40');
          });
          renderMarketTab();
          return;
        }
        document.getElementById('tab-market')?.classList.add('hidden');
        return prevSwitch.apply(this, arguments);
      };
      window.switchTab._m7Wrapped = true;
    }
  }

  /* ------------------------------------------------------------------------
   * 2. ОТРИСОВКА БИРЖИ И СКЛАДА НА ПИКЕ ЦЕНЫ
   * ------------------------------------------------------------------------ */
  function renderMarketHistoryBar() {
    const bar = document.getElementById('m7MarketHistoryBar');
    if (!bar) return;
    if (!marketState.history.length) {
      bar.innerHTML = '';
      return;
    }
    bar.innerHTML = '<span class="text-slate-400 font-bold shrink-0">Средний индекс:</span>' + marketState.history.map(h => {
      const pos = h.deltaPct >= 0;
      return `<span class="px-2 py-0.5 rounded-lg border shrink-0 tabular-nums font-bold ${pos ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300' : 'bg-rose-500/10 border-rose-500/35 text-rose-300'}">${h.time} ${pos ? '▲ +' : '▼ '}${h.deltaPct}%</span>`;
    }).join('');
  }

  function renderMarketListings() {
    const grid = document.getElementById('m7MarketGrid');
    if (!grid) return;

    grid.innerHTML = marketState.listings.map(entry => {
      const sk = getSkinById(entry.skinId);
      const rarCls = (typeof RARITIES !== 'undefined' && RARITIES[sk.rarity]?.cls) || 'rarity-common';
      const marketPrice = calcMarketPrice(sk.price, entry.deltaPct);
      const isDiscount = entry.deltaPct <= -15;
      const isPeak = entry.deltaPct >= PEAK_THRESHOLD_PCT;
      const badgeColor = entry.deltaPct >= 0 ? 'text-emerald-300 bg-emerald-500/15 border-emerald-400/40' : 'text-rose-300 bg-rose-500/15 border-rose-500/40';
      const sign = entry.deltaPct >= 0 ? `▲ +${entry.deltaPct.toFixed(1)}%` : `▼ ${entry.deltaPct.toFixed(1)}%`;

      return `
        <div class="skin-card ${rarCls} rounded-2xl p-3 flex flex-col justify-between gap-2.5 ${isDiscount ? 'ring-1 ring-rose-400/50' : isPeak ? 'ring-1 ring-emerald-400/50' : ''}">
          <div class="flex items-center justify-between gap-1">
            <span class="px-2 py-0.5 rounded-md border text-[10px] font-black tabular-nums ${badgeColor}">${sign}</span>
            ${renderTrendSparkline(entry.deltaPct, entry.trend)}
          </div>
          <div class="flex flex-col items-center text-center gap-1">
            ${safeRenderSvg(sk, 'w-16 h-11')}
            <div class="text-xs font-black text-white truncate w-full">${sk.name}</div>
            <div class="text-[10px] text-slate-400 line-through tabular-nums">База: ${fmtG(sk.price)}</div>
            <div class="font-display text-sm font-bold text-amber-300 tabular-nums">${fmtG(marketPrice)}</div>
          </div>
          <button type="button" data-buy-skin="${sk.id}" data-buy-price="${marketPrice}" class="m7-buy-btn w-full py-2 rounded-xl ${isDiscount ? 'btn-emerald' : 'btn-gold'} font-display font-bold text-xs uppercase">
            Купить по курсу
          </button>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('.m7-buy-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof state === 'undefined') return;
        const skinId = btn.dataset.buySkin;
        const price = Number(btn.dataset.buyPrice) || 0;
        const sk = getSkinById(skinId);
        if (Number(state.balance) < price) {
          if (typeof window.showToast === 'function') window.showToast(`Нужно ${fmtG(price)}`, 'err');
          return;
        }
        state.balance = Math.max(0, Math.floor(Number(state.balance) - price));
        state.inventory.push({ uid: `m7_buy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, skinId: sk.id });
        if (typeof saveState === 'function') saveState();
        if (typeof renderHeader === 'function') renderHeader();
        if (typeof window.renderInventory === 'function') window.renderInventory();
        if (typeof SoundFX !== 'undefined' && SoundFX.coin) SoundFX.coin();
        if (typeof window.showToast === 'function') window.showToast(`Куплено на рынке: ${sk.name} за ${fmtG(price)}`, 'win');
        renderInventoryMarketGrid();
      });
    });
  }

  function renderInventoryMarketGrid() {
    const grid = document.getElementById('m7InventoryMarketGrid');
    const badge = document.getElementById('m7PeakCountBadge');
    if (!grid || typeof state === 'undefined') return;

    const inv = Array.isArray(state.inventory) ? state.inventory : [];
    if (!inv.length) {
      if (badge) badge.textContent = 'Пиков: 0';
      grid.innerHTML = '<div class="col-span-full text-center text-xs text-slate-500 py-6">Ваш склад пуст</div>';
      return;
    }

    let peakCount = 0;
    const cardsHtml = inv.map(item => {
      const sk = getSkinById(item.skinId);
      const rate = getRateForSkinId(sk.id);
      const isPeak = rate.deltaPct >= PEAK_THRESHOLD_PCT;
      if (isPeak) peakCount++;

      const grossPrice = calcMarketPrice(sk.price, rate.deltaPct);
      const netPrice = calcSellNetPrice(sk.price, rate.deltaPct);
      const diffVsBase = netPrice - Number(sk.price || 0);
      const rarCls = (typeof RARITIES !== 'undefined' && RARITIES[sk.rarity]?.cls) || 'rarity-common';
      const sign = rate.deltaPct >= 0 ? `▲ +${rate.deltaPct.toFixed(1)}%` : `▼ ${rate.deltaPct.toFixed(1)}%`;

      return `
        <div class="skin-card ${rarCls} rounded-2xl p-3 flex flex-col justify-between gap-2 ${isPeak ? 'ring-2 ring-emerald-400 shadow-[0_0_22px_rgba(16,185,129,0.28)]' : ''}">
          <div class="flex items-center justify-between gap-1">
            <span class="px-2 py-0.5 rounded-md border text-[10px] font-black tabular-nums ${rate.deltaPct >= 0 ? 'text-emerald-300 bg-emerald-500/15 border-emerald-400/40' : 'text-rose-300 bg-rose-500/15 border-rose-500/40'}">${sign}</span>
            ${isPeak ? '<span class="px-1.5 py-0.5 rounded bg-emerald-400 text-slate-950 text-[9px] font-black uppercase">ПИК</span>' : renderTrendSparkline(rate.deltaPct, rate.trend)}
          </div>
          <div class="flex flex-col items-center text-center gap-1">
            ${safeRenderSvg(sk, 'w-16 h-10')}
            <div class="text-xs font-black text-white truncate w-full">${sk.name}</div>
            <div class="text-[10px] text-slate-400 tabular-nums">База: ${fmtG(sk.price)} • Биржа: ${fmtG(grossPrice)}</div>
            <div class="font-display text-xs font-bold ${diffVsBase >= 0 ? 'text-emerald-300' : 'text-amber-300'} tabular-nums">
              К выплате (-5%): ${fmtG(netPrice)} ${diffVsBase >= 0 ? `(+${fmtG(diffVsBase)})` : ''}
            </div>
          </div>
          <button type="button" data-sell-uid="${item.uid}" data-sell-net="${netPrice}" class="m7-sell-btn w-full py-2 rounded-xl ${isPeak ? 'btn-emerald' : 'bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white'} font-display font-bold text-xs uppercase">
            Продать за ${fmtG(netPrice)}
          </button>
        </div>
      `;
    }).join('');

    if (badge) badge.textContent = `Пиков: ${peakCount}`;
    grid.innerHTML = cardsHtml;

    grid.querySelectorAll('.m7-sell-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof state === 'undefined' || !Array.isArray(state.inventory)) return;
        const uid = btn.dataset.sellUid;
        const net = Number(btn.dataset.sellNet) || 0;
        const idx = state.inventory.findIndex(i => i.uid === uid);
        if (idx === -1) return;

        const sk = getSkinById(state.inventory[idx].skinId);
        state.inventory.splice(idx, 1);
        if (state.selectedSourceUid === uid) {
          state.selectedSourceUid = state.inventory[0]?.uid || null;
        }
        state.balance = Math.floor(Number(state.balance) + net);

        if (typeof saveState === 'function') saveState();
        if (typeof renderHeader === 'function') renderHeader();
        if (typeof window.renderInventory === 'function') window.renderInventory();
        if (typeof renderArena === 'function') renderArena();
        if (typeof SoundFX !== 'undefined' && SoundFX.coin) SoundFX.coin();
        if (typeof window.showToast === 'function') window.showToast(`Продано на пике: ${sk.name} (+${fmtG(net)})`, 'win');
        renderInventoryMarketGrid();
      });
    });
  }

  function renderMarketTab() {
    const timerEl = document.getElementById('m7MarketTimer');
    if (timerEl) timerEl.textContent = `${marketState.remainingSec}s`;
    renderMarketHistoryBar();
    renderMarketListings();
    renderInventoryMarketGrid();
  }

  /* ------------------------------------------------------------------------
   * 3. ТАЙМЕР ОБНОВЛЕНИЯ КАЖДЫЕ 45 СЕКУНД + ИНИЦИАЛИЗАЦИЯ
   * ------------------------------------------------------------------------ */
  loadMarketState();
  injectMarketTabAndSection();
  renderMarketTab();

  setInterval(() => {
    marketState.remainingSec -= 1;
    if (marketState.remainingSec <= 0) {
      generateListings(true);
      const sec = document.getElementById('tab-market');
      if (sec && !sec.classList.contains('hidden')) {
        renderMarketTab();
      }
    } else {
      const timerEl = document.getElementById('m7MarketTimer');
      if (timerEl) timerEl.textContent = `${marketState.remainingSec}s`;
      saveMarketState();
    }
  }, 1000);

  console.log('[StandoffCraft] Module #7 loaded: Live Market & Trading (45s cycle, -35%/+45%, 5% fee) ready.');
})();