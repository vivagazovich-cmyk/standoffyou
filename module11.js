/* ============================================================================
 * STANDOFF YOU — МОДУЛЬ №11 (module11.js) — ЛЁГКАЯ ВЕРСИЯ БЕЗ ЗАВИСАНИЙ
 * 1. Мгновенный анти-даунгрейд в Апгрейдере через делегирование (capture):
 *    - Перехват кликов по целям и кнопке запуска при targetPrice <= betPrice
 *    - Без MutationObserver, без while(true), без быстрых setInterval
 * 2. Онлайн PvP 1v1 в «⚔ Битва кейсов» (Supabase Realtime: sy_case_battles_pvp):
 *    - Переключатель «🤖 Против бота» / «🌐 Онлайн PvP (Реальный игрок)»
 *    - Создание комнаты (списание Gold), живое лобби, «⚔ Вступить», отмена с возвратом Gold
 *    - Создатель генерирует честные результаты раундов и рассылает BATTLE_START
 *    - Одновременная рулетка у обоих игроков, выдача всех скинов победителю
 * Подключается ПОСЛЕ module10.js. Без салюта при старте.
 * ============================================================================ */
(function StandoffYouModule11() {
  'use strict';

  if (typeof CATALOG_SKINS === 'undefined' || !Array.isArray(CATALOG_SKINS)) return;
  if (typeof CASES_DATA === 'undefined' || !Array.isArray(CASES_DATA)) return;

  const PVP_CHANNEL_NAME = 'sy_case_battles_pvp';
  const ROOM_TTL_MS = 15 * 60 * 1000;

  const m11 = {
    mode: 'bot', // 'bot' | 'pvp'
    sid: getSid(),
    supabase: null,
    channel: null,
    connected: false,
    rooms: new Map(), // roomId -> roomObj
    myRoom: null,     // { roomId, hostSid, hostName, caseIds, totalCost, status, createdAt }
    runningBattleId: null,
    isRunning: false,
    lastToastAt: 0
  };

  /* ------------------------------------------------------------------------
   * 1. УТИЛИТЫ И БЕЗОПАСНОСТЬ
   * ------------------------------------------------------------------------ */
  function getSid() {
    try {
      let id = sessionStorage.getItem('sy_m11_sid') || '';
      if (!id) {
        id = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem('sy_m11_sid', id);
      }
      return id;
    } catch (_e) {
      return `u_mem_${Math.random().toString(36).slice(2, 8)}`;
    }
  }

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

  function toast(msg, type = 'info') {
    const now = Date.now();
    if (type === 'error' && now - m11.lastToastAt < 650) return;
    if (type === 'error') m11.lastToastAt = now;

    if (typeof window.showToast === 'function') {
      try {
        window.showToast(msg, type);
        return;
      } catch (_e) {}
    }
    console.log(`[M11 ${type}]:`, msg);
  }

  function getNick() {
    try {
      if (typeof state !== 'undefined' && state && state.user) {
        const n = state.user.displayName || state.user.username || state.user.name;
        if (n) return String(n).trim().slice(0, 24);
        if (state.user.email) return String(state.user.email).split('@')[0].slice(0, 24);
      }
    } catch (_e) {}
    return `Player_${m11.sid.slice(-4)}`;
  }

  function getSkinById(id) {
    return CATALOG_SKINS.find((s) => s.id === id) || CATALOG_SKINS[0];
  }

  function getCaseById(id) {
    return CASES_DATA.find((c) => c.id === id) || null;
  }

  function renderSkinSvgSafe(skin, cls) {
    if (typeof window.renderSkinSvg === 'function') return window.renderSkinSvg(skin, cls);
    if (typeof renderSkinSvg === 'function') return renderSkinSvg(skin, cls);
    return `<div class="${cls}" style="display:flex;align-items:center;justify-content:center;font-weight:900;">${esc(skin?.name || '')}</div>`;
  }

  function resolveSupabase() {
    if (typeof window.supabase !== 'undefined' && window.supabase && typeof window.supabase.channel === 'function') {
      return window.supabase;
    }
    if (typeof supabase !== 'undefined' && supabase && typeof supabase.channel === 'function') {
      return supabase;
    }
    return null;
  }

  /* ------------------------------------------------------------------------
   * 2. ЛЁГКИЙ АНТИ-ДАУНГРЕЙД В АПГРЕЙДЕРЕ (CAPTURE DELEGATION, 0ms)
   * ------------------------------------------------------------------------ */
  function getBetPrice() {
    try {
      if (typeof state === 'undefined' || !state) return 0;
      const inv = Array.isArray(state.inventory) ? state.inventory : [];
      const src = inv.find((i) => i.uid === state.selectedSourceUid) || inv[0] || null;
      if (!src) return 0;
      const sk = CATALOG_SKINS.find((s) => s.id === src.skinId);
      return sk ? Number(sk.price) || 0 : 0;
    } catch (_e) {
      return 0;
    }
  }

  function getTargetPriceFromDomOrState(clickedEl) {
    // 1) Если кликнули прямо по карточке цели
    if (clickedEl) {
      const skinId = clickedEl.getAttribute('data-skin-id') || clickedEl.dataset.skinId || '';
      if (skinId) {
        const sk = CATALOG_SKINS.find((s) => s.id === skinId);
        if (sk) return Number(sk.price) || 0;
      }
      const dataPrice = Number(clickedEl.getAttribute('data-price') || clickedEl.dataset.price || 0);
      if (dataPrice > 0) return dataPrice;
    }

    // 2) Проверяем состояние
    try {
      if (typeof state !== 'undefined' && state) {
        const tid = state.selectedTargetId || state.targetSkinId || state.upgradeTargetId || '';
        if (tid) {
          const sk = CATALOG_SKINS.find((s) => s.id === tid);
          if (sk) return Number(sk.price) || 0;
        }
      }
    } catch (_e) {}

    // 3) Проверяем активную карточку в DOM
    const activeCard = document.querySelector('#tab-upgrader [data-skin-id].ring-2, #tab-upgrader [data-skin-id].active, #tab-upgrader [data-skin-id][aria-selected="true"]');
    if (activeCard) {
      const sk = CATALOG_SKINS.find((s) => s.id === activeCard.getAttribute('data-skin-id'));
      if (sk) return Number(sk.price) || 0;
    }

    return 0;
  }

  function bindUpgraderGuard() {
    if (document.body.dataset.m11GuardBound) return;
    document.body.dataset.m11GuardBound = '1';

    document.addEventListener(
      'click',
      (e) => {
        const upgTab = document.getElementById('tab-upgrader');
        if (!upgTab || !upgTab.contains(e.target)) return;

        const betPrice = getBetPrice();
        if (betPrice <= 0) return;

        // Перехват клика по карточке в списке «Цель апгрейда»
        const card = e.target.closest ? e.target.closest('[data-skin-id]') : null;
        if (card) {
          const isTargetContainer =
            !!card.closest('[id*="target" i], [class*="target" i], #upgradeTargetsGrid, #upgradeTargetList');
          if (isTargetContainer) {
            const targetPrice = getTargetPriceFromDomOrState(card);
            if (targetPrice > 0 && targetPrice <= betPrice) {
              e.preventDefault();
              e.stopPropagation();
              e.stopImmediatePropagation();
              toast('Нельзя улучшать в худшую сторону! Выберите скин дороже.', 'error');
              return;
            }
          }
        }

        // Перехват клика по кнопке «ЗАПУСТИТЬ АПГРЕЙД»
        const btn = e.target.closest ? e.target.closest('button') : null;
        if (btn) {
          const txt = (btn.textContent || '').trim().toLowerCase();
          const isStartBtn =
            btn.id === 'upgradeBtn' ||
            btn.id === 'startUpgradeBtn' ||
            txt.includes('запустить апгрейд') ||
            txt.includes('начать апгрейд');

          if (isStartBtn) {
            const targetPrice = getTargetPriceFromDomOrState(null);
            if (targetPrice > 0 && targetPrice <= betPrice) {
              e.preventDefault();
              e.stopPropagation();
              e.stopImmediatePropagation();
              toast('Нельзя улучшать в худшую сторону! Выберите скин дороже.', 'error');
            }
          }
        }
      },
      true
    );

    // Аккуратный хук существующих функций апгрейдера (без перерисовки DOM)
    ['selectUpgradeTarget', 'startUpgrade', 'runUpgrade'].forEach((name) => {
      if (typeof window[name] === 'function' && !window[name]._m11Hooked) {
        const orig = window[name];
        window[name] = function m11GuardedFn(skinId) {
          const betPrice = getBetPrice();
          const sk = skinId ? CATALOG_SKINS.find((s) => s.id === skinId) : null;
          const targetPrice = sk ? Number(sk.price) || 0 : getTargetPriceFromDomOrState(null);
          if (betPrice > 0 && targetPrice > 0 && targetPrice <= betPrice) {
            toast('Нельзя улучшать в худшую сторону! Выберите скин дороже.', 'error');
            return;
          }
          return orig.apply(this, arguments);
        };
        window[name]._m11Hooked = true;
      }
    });
  }

  /* ------------------------------------------------------------------------
   * 3. ОНЛАЙН PvP 1v1 В «⚔ БИТВА КЕЙСОВ» (SUPABASE REALTIME)
   * ------------------------------------------------------------------------ */
  function rollCaseSkin(caseObj) {
    const pool = Array.isArray(caseObj?.pool) && caseObj.pool.length
      ? caseObj.pool
      : CATALOG_SKINS.slice(0, 12).map((s) => s.id);

    const weighted = pool.map((id) => {
      const sk = getSkinById(id);
      const r = sk.rarity;
      const w =
        r === 'nameless' ? 2 :
        r === 'arcane' ? 5 :
        r === 'legendary' ? 11 :
        r === 'epic' ? 18 :
        r === 'rare' ? 24 :
        r === 'uncommon' ? 26 : 30;
      return { sk, w };
    });

    const total = weighted.reduce((acc, item) => acc + item.w, 0);
    let pick = Math.random() * total;
    for (let i = 0; i < weighted.length; i++) {
      pick -= weighted[i].w;
      if (pick <= 0) return weighted[i].sk;
    }
    return weighted[weighted.length - 1].sk;
  }

  function injectPvpBar() {
    const battlesTab = document.getElementById('tab-battles');
    if (!battlesTab || document.getElementById('m11PvpBar')) return;
    const card = battlesTab.querySelector('.tactical-card');
    if (!card) return;

    const bar = document.createElement('div');
    bar.id = 'm11PvpBar';
    bar.className = 'sub-panel border-sky-500/35 p-3.5 space-y-3';
    bar.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <button id="m11BtnBot" type="button" class="px-3.5 py-2 rounded-xl btn-gold text-xs font-black">🤖 Против бота</button>
          <button id="m11BtnPvp" type="button" class="px-3.5 py-2 rounded-xl bg-[#0e1524] text-slate-300 border border-slate-700 text-xs font-black">🌐 Онлайн PvP (Реальный игрок)</button>
          <span id="m11RtStatus" class="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold">Realtime: ожидание</span>
        </div>
        <div id="m11PvpControls" class="hidden flex flex-wrap items-center gap-2">
          <button id="m11CreateRoomBtn" type="button" class="px-4 py-2 rounded-xl btn-emerald text-xs font-black uppercase">Создать комнату</button>
          <button id="m11CancelRoomBtn" type="button" class="hidden px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-500/60 text-rose-200 text-xs font-black">✕ Отменить комнату (возврат Gold)</button>
        </div>
      </div>

      <div id="m11LobbyBox" class="hidden space-y-2">
        <div class="flex items-center justify-between text-xs">
          <span class="font-extrabold text-sky-300 uppercase tracking-wider">Лобби комнат (sy_case_battles_pvp)</span>
          <span id="m11RoomsCount" class="text-slate-400 font-bold">Комнат: 0</span>
        </div>
        <div id="m11RoomsGrid" class="grid grid-cols-1 md:grid-cols-2 gap-2.5"></div>
      </div>

      <div id="m11PvpArena" class="hidden rounded-2xl bg-[#060a13] border border-sky-400/40 p-4 space-y-3">
        <div class="grid grid-cols-2 gap-3 text-center">
          <div class="rounded-xl bg-[#0b1222] border border-emerald-500/35 p-2.5">
            <div id="m11HostName" class="text-xs font-black text-emerald-300">Создатель</div>
            <div id="m11HostSum" class="font-display text-lg font-bold text-white tabular-nums">0 G</div>
          </div>
          <div class="rounded-xl bg-[#0b1222] border border-sky-500/35 p-2.5">
            <div id="m11GuestName" class="text-xs font-black text-sky-300">Соперник</div>
            <div id="m11GuestSum" class="font-display text-lg font-bold text-white tabular-nums">0 G</div>
          </div>
        </div>
        <div id="m11RoundTitle" class="text-center text-xs font-black text-amber-300 uppercase">Ожидание раундов...</div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="space-y-1">
            <div class="text-[10px] font-black uppercase text-emerald-300">Лента создателя</div>
            <div class="relative overflow-hidden rounded-xl bg-[#04070e] border border-slate-800 h-[82px]">
              <div class="pointer-events-none absolute left-1/2 top-0 bottom-0 w-[2px] bg-emerald-400 z-10"></div>
              <div id="m11HostTrack" class="case-strip-track items-center h-full px-2"></div>
            </div>
          </div>
          <div class="space-y-1">
            <div class="text-[10px] font-black uppercase text-sky-300">Лента соперника</div>
            <div class="relative overflow-hidden rounded-xl bg-[#04070e] border border-slate-800 h-[82px]">
              <div class="pointer-events-none absolute left-1/2 top-0 bottom-0 w-[2px] bg-sky-400 z-10"></div>
              <div id="m11GuestTrack" class="case-strip-track items-center h-full px-2"></div>
            </div>
          </div>
        </div>
        <div id="m11PvpBanner" class="hidden rounded-xl p-3 text-center text-xs font-black border"></div>
      </div>
    `;

    const firstSub = card.querySelector('.sub-panel');
    if (firstSub) card.insertBefore(bar, firstSub);
    else card.prepend(bar);

    document.getElementById('m11BtnBot').addEventListener('click', () => switchMode('bot'));
    document.getElementById('m11BtnPvp').addEventListener('click', () => switchMode('pvp'));
    document.getElementById('m11CreateRoomBtn').addEventListener('click', createRoom);
    document.getElementById('m11CancelRoomBtn').addEventListener('click', cancelRoom);
  }

  function switchMode(mode) {
    m11.mode = mode === 'pvp' ? 'pvp' : 'bot';

    const btnBot = document.getElementById('m11BtnBot');
    const btnPvp = document.getElementById('m11BtnPvp');
    const controls = document.getElementById('m11PvpControls');
    const lobby = document.getElementById('m11LobbyBox');
    const botCreate = document.getElementById('m5CreateBtn');

    if (btnBot && btnPvp) {
      btnBot.className = m11.mode === 'bot'
        ? 'px-3.5 py-2 rounded-xl btn-gold text-xs font-black'
        : 'px-3.5 py-2 rounded-xl bg-[#0e1524] text-slate-300 border border-slate-700 text-xs font-black';
      btnPvp.className = m11.mode === 'pvp'
        ? 'px-3.5 py-2 rounded-xl btn-emerald text-xs font-black'
        : 'px-3.5 py-2 rounded-xl bg-[#0e1524] text-slate-300 border border-slate-700 text-xs font-black';
    }

    if (controls) controls.classList.toggle('hidden', m11.mode !== 'pvp');
    if (lobby) lobby.classList.toggle('hidden', m11.mode !== 'pvp');
    if (botCreate) botCreate.classList.toggle('hidden', m11.mode === 'pvp');

    if (m11.mode === 'pvp') {
      connectChannel();
      renderLobby();
    }
    syncUi();
  }

  function syncUi() {
    const cancelBtn = document.getElementById('m11CancelRoomBtn');
    const createBtn = document.getElementById('m11CreateRoomBtn');
    const rtStatus = document.getElementById('m11RtStatus');

    if (cancelBtn) cancelBtn.classList.toggle('hidden', !m11.myRoom || m11.isRunning);
    if (createBtn) createBtn.disabled = !!m11.myRoom || m11.isRunning;
    if (rtStatus) {
      rtStatus.textContent = m11.connected ? 'Realtime: онлайн' : 'Realtime: офлайн/локально';
      rtStatus.className = m11.connected
        ? 'px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 text-[10px] font-extrabold'
        : 'px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold';
    }
  }

  function getSelectedBattleCaseIds() {
    const bar = document.getElementById('m5SelectedBar');
    const ids = [];
    if (bar) {
      bar.querySelectorAll('[data-remove-idx]').forEach((btn) => {
        const idx = Number(btn.getAttribute('data-remove-idx'));
        const txt = (btn.textContent || '').replace(/^#\d+\s*/, '').replace(/✕$/, '').trim();
        const found = CASES_DATA.find((c) => c.name === txt);
        if (found) ids[idx] = found.id;
      });
    }
    return ids.filter(Boolean).slice(0, 5);
  }

  function pruneRooms() {
    const now = Date.now();
    m11.rooms.forEach((r, id) => {
      if (!r || now - (r.createdAt || 0) > ROOM_TTL_MS) m11.rooms.delete(id);
    });
  }

  function renderLobby() {
    pruneRooms();
    const grid = document.getElementById('m11RoomsGrid');
    const countEl = document.getElementById('m11RoomsCount');
    if (!grid) return;

    const list = Array.from(m11.rooms.values()).filter((r) => r && r.status === 'waiting');
    if (countEl) countEl.textContent = `Комнат: ${list.length}`;

    if (!list.length) {
      grid.innerHTML =
        '<div class="col-span-full rounded-xl bg-[#070b14] border border-dashed border-slate-700/80 p-3 text-center text-[11px] text-slate-400">Открытых комнат пока нет. Выберите кейсы и нажмите «Создать комнату».</div>';
      return;
    }

    grid.innerHTML = list
      .map((room) => {
        const mine = room.hostSid === m11.sid;
        const names = (room.caseIds || []).map((id) => getCaseById(id)?.name || 'Кейс').join(', ');
        return `
          <div class="rounded-xl bg-[#080d18] border border-sky-500/35 p-3 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-black text-white truncate">${esc(room.hostName || 'Игрок')} ${mine ? '<span class="text-amber-300">(Вы)</span>' : ''}</div>
              <div class="text-[10px] text-slate-400 truncate">${esc(names)}</div>
              <div class="text-[11px] font-bold text-amber-300 tabular-nums mt-0.5">Вход: ${fmtG(room.totalCost)}</div>
            </div>
            ${
              mine
                ? '<span class="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-black shrink-0">Ждёт...</span>'
                : `<button type="button" data-join="${esc(room.roomId)}" class="m11-join-btn px-3.5 py-2 rounded-xl btn-emerald text-xs font-black shrink-0">⚔ Вступить</button>`
            }
          </div>
        `;
      })
      .join('');

    grid.querySelectorAll('.m11-join-btn').forEach((btn) => {
      btn.addEventListener('click', () => joinRoom(btn.getAttribute('data-join')));
    });
  }

  function sendEvent(event, payload) {
    if (!m11.channel || typeof m11.channel.send !== 'function') return;
    try {
      m11.channel.send({ type: 'broadcast', event, payload });
    } catch (_e) {}
  }

  function createRoom() {
    if (m11.myRoom || m11.isRunning || typeof state === 'undefined') return;
    const caseIds = getSelectedBattleCaseIds();
    if (!caseIds.length) {
      toast('Выберите хотя бы 1 кейс для PvP-комнаты', 'error');
      return;
    }

    const totalCost = caseIds.reduce((s, id) => s + (Number(getCaseById(id)?.price) || 0), 0);
    if (Number(state.balance) < totalCost) {
      toast(`Недостаточно Gold: нужно ${fmtG(totalCost)}`, 'error');
      return;
    }

    state.balance = Math.max(0, Math.floor(Number(state.balance) - totalCost));
    if (typeof saveState === 'function') saveState();
    if (typeof renderHeader === 'function') renderHeader();

    const room = {
      roomId: `room_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      hostSid: m11.sid,
      hostName: getNick(),
      caseIds,
      totalCost,
      status: 'waiting',
      createdAt: Date.now()
    };

    m11.myRoom = room;
    m11.rooms.set(room.roomId, room);
    sendEvent('ROOM_CREATED', room);
    renderLobby();
    syncUi();
    toast(`Комната создана (${fmtG(totalCost)} списано). Ожидание игрока...`, 'info');
  }

  function cancelRoom() {
    const room = m11.myRoom;
    if (!room || m11.isRunning || typeof state === 'undefined') return;

    state.balance = Math.floor((Number(state.balance) || 0) + (Number(room.totalCost) || 0));
    if (typeof saveState === 'function') saveState();
    if (typeof renderHeader === 'function') renderHeader();

    m11.rooms.delete(room.roomId);
    sendEvent('ROOM_CANCELLED', { roomId: room.roomId, hostSid: m11.sid });
    m11.myRoom = null;
    renderLobby();
    syncUi();
    toast(`Комната отменена. Возвращено ${fmtG(room.totalCost)}.`, 'info');
  }

  function joinRoom(roomId) {
    if (m11.isRunning || typeof state === 'undefined') return;
    const room = m11.rooms.get(roomId);
    if (!room || room.status !== 'waiting' || room.hostSid === m11.sid) {
      toast('Комната уже недоступна', 'error');
      renderLobby();
      return;
    }

    const totalCost = Number(room.totalCost) || 0;
    if (Number(state.balance) < totalCost) {
      toast(`Недостаточно Gold: нужно ${fmtG(totalCost)}`, 'error');
      return;
    }

    state.balance = Math.max(0, Math.floor(Number(state.balance) - totalCost));
    if (typeof saveState === 'function') saveState();
    if (typeof renderHeader === 'function') renderHeader();

    room.status = 'starting';
    m11.rooms.set(roomId, room);
    renderLobby();

    const guestSid = m11.sid;
    const guestName = getNick();

    sendEvent('ROOM_JOINED', { roomId, guestSid, guestName });

    const cases = (room.caseIds || []).map((id) => getCaseById(id)).filter(Boolean);
    const rounds = cases.map((c) => {
      const hSkin = rollCaseSkin(c);
      const gSkin = rollCaseSkin(c);
      return { caseId: c.id, caseName: c.name, hostSkinId: hSkin.id, guestSkinId: gSkin.id };
    });

    const hostTotal = rounds.reduce((s, r) => s + (Number(getSkinById(r.hostSkinId)?.price) || 0), 0);
    const guestTotal = rounds.reduce((s, r) => s + (Number(getSkinById(r.guestSkinId)?.price) || 0), 0);
    const winnerSide = hostTotal >= guestTotal ? 'host' : 'guest';

    const match = {
      roomId,
      hostSid: room.hostSid,
      hostName: room.hostName,
      guestSid,
      guestName,
      rounds,
      hostTotal,
      guestTotal,
      winnerSide,
      allSkinIds: rounds.flatMap((r) => [r.hostSkinId, r.guestSkinId])
    };

    sendEvent('BATTLE_START', match);
    runBattle(match);
  }

  function buildStripHtml(caseObj, winSkin) {
    const pool = Array.isArray(caseObj?.pool) && caseObj.pool.length
      ? caseObj.pool
      : CATALOG_SKINS.slice(0, 10).map((s) => s.id);
    const items = [];
    for (let i = 0; i < 24; i++) {
      items.push(i === 18 ? winSkin : getSkinById(pool[Math.floor(Math.random() * pool.length)]));
    }
    return items
      .map((s) => {
        const rarCls = (typeof RARITIES !== 'undefined' && RARITIES[s.rarity]?.cls) || 'rarity-common';
        return `
          <div class="skin-card ${rarCls} w-[90px] h-[66px] shrink-0 rounded-xl p-1 flex flex-col items-center justify-center">
            ${renderSkinSvgSafe(s, 'w-12 h-8')}
            <span class="text-[8px] font-black truncate w-full text-center">${esc(s.name)}</span>
          </div>
        `;
      })
      .join('');
  }

  function spinTrack(track, ms) {
    track.style.transition = 'none';
    track.style.transform = 'translateX(0px)';
    void track.offsetWidth;
    const w = track.parentElement ? track.parentElement.clientWidth || 340 : 340;
    const offset = 18 * 98 + 45 - w / 2;
    track.style.transition = `transform ${ms}ms cubic-bezier(0.08, 0.88, 0.14, 1)`;
    track.style.transform = `translateX(-${Math.max(0, offset)}px)`;
  }

  async function runBattle(match) {
    if (!match || m11.runningBattleId === match.roomId) return;
    const mine = match.hostSid === m11.sid || match.guestSid === m11.sid;
    if (!mine) return;

    m11.runningBattleId = match.roomId;
    m11.isRunning = true;
    m11.rooms.delete(match.roomId);
    if (m11.myRoom && m11.myRoom.roomId === match.roomId) m11.myRoom = null;
    renderLobby();
    syncUi();

    const arena = document.getElementById('m11PvpArena');
    const hostTrack = document.getElementById('m11HostTrack');
    const guestTrack = document.getElementById('m11GuestTrack');
    const roundTitle = document.getElementById('m11RoundTitle');
    const banner = document.getElementById('m11PvpBanner');

    if (arena) arena.classList.remove('hidden');
    if (banner) banner.classList.add('hidden');
    document.getElementById('m11HostName').textContent = match.hostName || 'Создатель';
    document.getElementById('m11GuestName').textContent = match.guestName || 'Соперник';
    document.getElementById('m11HostSum').textContent = '0 G';
    document.getElementById('m11GuestSum').textContent = '0 G';

    let sumH = 0;
    let sumG = 0;
    const fast = !!document.getElementById('m5FastModeCheckbox')?.checked;
    const spinMs = fast ? 460 : 1900;
    const pauseMs = fast ? 140 : 400;

    for (let i = 0; i < (match.rounds || []).length; i++) {
      const r = match.rounds[i];
      const cObj = getCaseById(r.caseId) || CASES_DATA[0];
      const hSkin = getSkinById(r.hostSkinId);
      const gSkin = getSkinById(r.guestSkinId);

      if (roundTitle) roundTitle.textContent = `PvP Раунд ${i + 1} / ${match.rounds.length}: ${r.caseName}`;
      if (hostTrack) hostTrack.innerHTML = buildStripHtml(cObj, hSkin);
      if (guestTrack) guestTrack.innerHTML = buildStripHtml(cObj, gSkin);
      if (typeof SoundFX !== 'undefined' && SoundFX.caseStart) SoundFX.caseStart();

      await new Promise((resolve) => {
        requestAnimationFrame(() => {
          if (hostTrack) spinTrack(hostTrack, spinMs);
          if (guestTrack) spinTrack(guestTrack, spinMs);
          setTimeout(resolve, spinMs + pauseMs);
        });
      });

      sumH += Number(hSkin.price) || 0;
      sumG += Number(gSkin.price) || 0;
      document.getElementById('m11HostSum').textContent = fmtG(sumH);
      document.getElementById('m11GuestSum').textContent = fmtG(sumG);
      if (typeof SoundFX !== 'undefined' && SoundFX.caseDrop) SoundFX.caseDrop(hSkin.rarity);
    }

    const isHost = match.hostSid === m11.sid;
    const won = (isHost && match.winnerSide === 'host') || (!isHost && match.winnerSide === 'guest');

    if (banner) {
      banner.classList.remove('hidden');
      if (won && typeof state !== 'undefined') {
        const ids = Array.isArray(match.allSkinIds) ? match.allSkinIds : [];
        ids.forEach((sid, idx) => {
          state.inventory.push({ uid: `m11_pvp_${Date.now()}_${idx}`, skinId: sid });
        });
        if (typeof saveState === 'function') saveState();
        if (typeof renderHeader === 'function') renderHeader();
        if (typeof window.renderInventory === 'function') window.renderInventory();
        if (typeof window.ParticleFX !== 'undefined' && window.ParticleFX.celebrateWin) {
          window.ParticleFX.celebrateWin('nameless');
        }
        banner.className = 'rounded-xl p-3 text-center text-xs font-black border border-emerald-400/60 bg-emerald-500/15 text-emerald-200';
        banner.textContent = `🏆 ПОБЕДА В PvP! Вы забрали все ${ids.length} скинов на склад!`;
        toast(`PvP выиграно! +${ids.length} скинов на склад`, 'win');
      } else {
        const winnerName = match.winnerSide === 'host' ? match.hostName : match.guestName;
        banner.className = 'rounded-xl p-3 text-center text-xs font-black border border-rose-500/60 bg-rose-500/15 text-rose-200';
        banner.textContent = `💀 Победил ${winnerName || 'соперник'} (${fmtG(match.hostTotal)} vs ${fmtG(match.guestTotal)}).`;
        toast('Соперник забрал банк PvP-битвы', 'info');
      }
    }

    m11.isRunning = false;
    syncUi();
  }

  /* ------------------------------------------------------------------------
   * 4. ПОДКЛЮЧЕНИЕ К SUPABASE REALTIME (sy_case_battles_pvp)
   * ------------------------------------------------------------------------ */
  function connectChannel() {
    const client = resolveSupabase();
    if (!client) {
      m11.connected = false;
      syncUi();
      return;
    }

    m11.supabase = client;
    if (m11.channel) {
      syncUi();
      return;
    }

    try {
      const ch = client.channel(PVP_CHANNEL_NAME, { config: { broadcast: { self: false } } });
      ch
        .on('broadcast', { event: 'ROOM_CREATED' }, (ev) => {
          const room = ev?.payload || ev;
          if (!room || !room.roomId) return;
          room.status = 'waiting';
          m11.rooms.set(room.roomId, room);
          renderLobby();
        })
        .on('broadcast', { event: 'ROOM_CANCELLED' }, (ev) => {
          const d = ev?.payload || ev;
          if (!d || !d.roomId) return;
          m11.rooms.delete(d.roomId);
          renderLobby();
        })
        .on('broadcast', { event: 'ROOM_JOINED' }, (ev) => {
          const d = ev?.payload || ev;
          if (!d || !d.roomId) return;
          const r = m11.rooms.get(d.roomId);
          if (r) r.status = 'starting';
          renderLobby();
        })
        .on('broadcast', { event: 'BATTLE_START' }, (ev) => {
          const match = ev?.payload || ev;
          if (!match || !match.roomId) return;
          runBattle(match);
        });

      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          m11.connected = true;
          if (m11.myRoom) sendEvent('ROOM_CREATED', m11.myRoom);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          m11.connected = false;
        }
        syncUi();
      });

      m11.channel = ch;
    } catch (_e) {
      m11.connected = false;
      syncUi();
    }
  }

  /* ------------------------------------------------------------------------
   * 5. ИНИЦИАЛИЗАЦИЯ (БЕЗ САЛЮТА, БЕЗ MutationObserver)
   * ------------------------------------------------------------------------ */
  bindUpgraderGuard();
  injectPvpBar();
  connectChannel();
  renderLobby();

  // Редкая проверка (раз в 8 сек) только на случай переключения вкладок
  setInterval(() => {
    if (!document.getElementById('m11PvpBar')) injectPvpBar();
    if (m11.mode === 'pvp' && !m11.channel) connectChannel();
  }, 8000);

  console.log('[StandoffYou] Module #11 loaded (lightweight, zero-hang).');
})();