(() => {
  'use strict';

  // --- Константы конфигурации модуля ---
  const STYLE_ID = 'sy-m15-gold-streak-style';
  const GOLD_STREAK_CHANCE = 0.005; // 0.5% шанс Золотого Стрика
  const GOLD_BONUS_AMOUNT = 2500;   // Бонус +2 500 G при попадании
  const MIN_FULL_SPINS = 6;         // Минимум 6 полных оборотов (360 * N)
  const MAX_FULL_SPINS = 8;         // Максимум 8 полных оборотов

  const state = {
    booted: false,
    activeRound: null, // { isGoldStreak, isWin, positionMode, sectorCenterDeg, targetAngleDeg, targetSkin }
    isGoldStreakActive: false,
    lastRewardAt: 0
  };

  // --- Вспомогательные утилиты ---
  function normalizeDeg(deg) {
    const n = Number(deg) || 0;
    return ((n % 360) + 360) % 360;
  }

  function safeToast(msg, type = 'info') {
    if (type === 'win') type = 'info';
    if (typeof window.showToast === 'function') {
      try {
        window.showToast(msg, type);
      } catch (_) {}
    }
  }

  function getGameState() {
    if (window.state && typeof window.state === 'object') return window.state;
    if (window.gameState && typeof window.gameState === 'object') return window.gameState;
    if (window.USER_DATA && typeof window.USER_DATA === 'object') return window.USER_DATA;
    return null;
  }

  function getGold() {
    const gs = getGameState();
    if (gs && typeof gs.gold === 'number' && Number.isFinite(gs.gold)) return gs.gold;
    if (typeof window.gold === 'number' && Number.isFinite(window.gold)) return window.gold;
    return 0;
  }

  function addGold(amount) {
    const add = Math.max(0, Number(amount) || 0);
    const gs = getGameState();
    const next = Math.round((getGold() + add) * 100) / 100;
    if (gs) gs.gold = next;
    if (typeof window.gold === 'number') window.gold = next;

    if (typeof window.renderHeader === 'function') {
      try { window.renderHeader(); } catch (_) {}
    }
    if (typeof window.saveState === 'function') {
      try { window.saveState(); } catch (_) {}
    } else if (typeof window.saveGame === 'function') {
      try { window.saveGame(); } catch (_) {}
    }
    return next;
  }

  function getInventoryRef() {
    const gs = getGameState();
    if (gs && Array.isArray(gs.inventory)) return gs.inventory;
    if (Array.isArray(window.inventory)) return window.inventory;
    if (gs) {
      gs.inventory = [];
      return gs.inventory;
    }
    window.inventory = [];
    return window.inventory;
  }

  function getPlayerNick() {
    const gs = getGameState();
    const nick = (gs && (gs.nick || gs.username || gs.nickname)) ||
      (window.currentUser && (window.currentUser.nick || window.currentUser.username)) ||
      'Игрок';
    return String(nick).trim().slice(0, 24) || 'Игрок';
  }

  // --- Подбор лучшей награды (целевой скин или топовый бонусный из каталога) ---
  function pickTopCatalogSkin() {
    const raw = window.CATALOG_SKINS;
    const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? Object.values(raw) : [];
    if (!list.length) return null;

    let best = null;
    let bestPrice = -1;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s || typeof s !== 'object') continue;
      const p = Number(s.price ?? s.value ?? 0) || 0;
      if (p > bestPrice) {
        bestPrice = p;
        best = s;
      }
    }
    return best;
  }

  function resolveRewardSkin(targetSkin) {
    const topSkin = pickTopCatalogSkin();
    const targetPrice = targetSkin ? (Number(targetSkin.price ?? targetSkin.value ?? 0) || 0) : 0;
    const topPrice = topSkin ? (Number(topSkin.price ?? topSkin.value ?? 0) || 0) : 0;

    // Если цель не выбрана или дешевле топового бонусного скина — выдаём топовый скин
    const chosen = (!targetSkin || (topSkin && topPrice > targetPrice)) ? topSkin : targetSkin;
    if (!chosen) {
      return {
        uid: `gs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        id: 'gold_streak_bonus_knife',
        name: 'Karambit "Gold Streak"',
        rarity: 'nameless',
        color: '#f5c518',
        price: 50000,
        value: 50000,
        goldStreakBonus: true
      };
    }

    return Object.assign({}, chosen, {
      uid: `gs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      price: Number(chosen.price ?? chosen.value ?? 0) || 0,
      value: Number(chosen.value ?? chosen.price ?? 0) || 0,
      goldStreakBonus: true
    });
  }

  // --- Определение режима колеса («Сверху» или «Снизу») и расчёт точного угла остановки ---
  function detectPositionMode(opts) {
    if (opts && typeof opts.mode === 'string') {
      return /bottom|down|низ|снизу/i.test(opts.mode) ? 'bottom' : 'top';
    }
    if (opts && typeof opts.position === 'string') {
      return /bottom|down|низ|снизу/i.test(opts.position) ? 'bottom' : 'top';
    }
    const gs = getGameState();
    const modeVal = (gs && (gs.upgradeMode || gs.wheelMode)) || window.upgradeMode || window.wheelMode || '';
    if (typeof modeVal === 'string' && /bottom|down|низ|снизу/i.test(modeVal)) return 'bottom';

    const activeBtn = document.querySelector('[class*="mode"].active, [class*="tab"].active, button[aria-pressed="true"]');
    if (activeBtn && /снизу|bottom/i.test(activeBtn.textContent || '')) return 'bottom';
    return 'top';
  }

  /**
   * 100% точный расчёт угла остановки стрелки строго по центру активного золотого сектора.
   * - В режиме «Сверху» центр сектора = 0° (12 часов)
   * - В режиме «Снизу» центр сектора = 180° (6 часов)
   * - Если передан явный startDeg/endDeg или chancePercent, центр вычисляется по фактическому сектору.
   */
  function calculateGuaranteedGoldAngle(opts = {}) {
    const mode = detectPositionMode(opts);
    const defaultCenter = mode === 'bottom' ? 180 : 0;

    let sectorCenterDeg = defaultCenter;
    if (typeof opts.sectorCenterDeg === 'number' && Number.isFinite(opts.sectorCenterDeg)) {
      sectorCenterDeg = normalizeDeg(opts.sectorCenterDeg);
    } else if (
      typeof opts.startDeg === 'number' && Number.isFinite(opts.startDeg) &&
      typeof opts.endDeg === 'number' && Number.isFinite(opts.endDeg)
    ) {
      let span = opts.endDeg - opts.startDeg;
      if (span < 0) span += 360;
      sectorCenterDeg = normalizeDeg(opts.startDeg + span / 2);
    } else if (typeof opts.chancePercent === 'number' && Number.isFinite(opts.chancePercent)) {
      const clamped = Math.max(0.1, Math.min(100, opts.chancePercent));
      const arcDeg = (clamped / 100) * 360;
      // В большинстве колёс сектор начинается от baseStart и центрируется вокруг top(0°) / bottom(180°)
      sectorCenterDeg = typeof opts.sectorStartsAtBase === 'boolean' && opts.sectorStartsAtBase
        ? normalizeDeg(defaultCenter + arcDeg / 2)
        : defaultCenter;
    }

    const fullSpins = Math.max(
      MIN_FULL_SPINS,
      Math.min(MAX_FULL_SPINS, Number(opts.spins) || (MIN_FULL_SPINS + Math.floor(Math.random() * 2)))
    );

    const currentDeg = Number(opts.currentAngleDeg) || 0;
    const baseRotation = Math.ceil(currentDeg / 360) * 360;
    const targetAngleDeg = baseRotation + fullSpins * 360 + sectorCenterDeg;

    return {
      mode,
      sectorCenterDeg,
      fullSpins,
      targetAngleDeg
    };
  }

  // --- Стили золотого свечения колеса ---
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .sy-m15-gold-active {
        box-shadow: 0 0 28px rgba(251, 191, 36, 0.85), inset 0 0 18px rgba(245, 158, 11, 0.45) !important;
        border-color: #fbbf24 !important;
      }
      .sy-m15-gold-drop {
        background: linear-gradient(90deg, rgba(245, 158, 11, 0.25) 0%, rgba(251, 191, 36, 0.12) 100%) !important;
        border: 1px solid #fbbf24 !important;
        color: #fef08a !important;
        font-weight: 800 !important;
      }
    `;
    document.head.appendChild(style);
  }

  function setWheelGoldHighlight(enabled) {
    const wheel = document.querySelector(
      '#upgrade-wheel, .upgrade-wheel, [class*="wheel"], [id*="wheel"]'
    );
    if (!wheel) return;
    wheel.classList.toggle('sy-m15-gold-active', Boolean(enabled));
  }

  // --- Уведомление в LIVE-ленту и чат ---
  function pushGoldStreakLiveAndChat(nick, skinName) {
    const text = `👑 ЗОЛОТОЙ СТРИК 0.5%! ${nick} выбил ${skinName} +${GOLD_BONUS_AMOUNT.toLocaleString('ru-RU')} G!`;

    // 1. LIVE-лента
    const liveFeed = document.querySelector('[class*="live"], [id*="live"], [class*="ticker"], [id*="ticker"], [class*="feed"]');
    if (liveFeed) {
      const card = document.createElement('div');
      card.className = 'sy-m15-gold-drop';
      card.style.cssText = 'padding:4px 10px;border-radius:8px;font-size:11px;white-space:nowrap;flex:0 0 auto;';
      card.textContent = `👑 ${nick}: ${skinName} (+${GOLD_BONUS_AMOUNT} G)`;
      liveFeed.prepend(card);
    }

    // 2. Чат (если есть функция addChatMessage / sendChatMessage / DOM списка сообщений)
    if (typeof window.addChatMessage === 'function') {
      try {
        window.addChatMessage({ author: 'SYSTEM', text, role: 'gold', ts: Date.now() });
      } catch (_) {}
    } else {
      const chatList = document.querySelector('#chat-messages, .chat-messages, [class*="chat-list"], [id*="chat-list"]');
      if (chatList) {
        const msg = document.createElement('div');
        msg.className = 'sy-m15-gold-drop';
        msg.style.cssText = 'padding:6px 10px;border-radius:8px;margin:4px 0;font-size:12px;';
        msg.textContent = text;
        chatList.appendChild(msg);
        chatList.scrollTop = chatList.scrollHeight;
      }
    }
  }

  // --- Старт и завершение раунда ---
  function startRound(opts = {}) {
    const forced = window.FORCE_GOLD_STREAK === true;
    const isGoldStreak = forced || Math.random() < GOLD_STREAK_CHANCE;

    if (!isGoldStreak) {
      state.isGoldStreakActive = false;
      state.activeRound = null;
      setWheelGoldHighlight(false);
      return {
        isGoldStreak: false,
        isWin: Boolean(opts.isWin),
        targetAngleDeg: opts.targetAngleDeg ?? null
      };
    }

    // Сбрасываем одноразовый флаг после активации
    if (forced) {
      window.FORCE_GOLD_STREAK = false;
    }

    const angleInfo = calculateGuaranteedGoldAngle(opts);
    const rewardSkin = resolveRewardSkin(opts.targetSkin || window.selectedUpgradeTarget || null);

    state.isGoldStreakActive = true;
    state.activeRound = {
      isGoldStreak: true,
      isWin: true,
      mode: angleInfo.mode,
      sectorCenterDeg: angleInfo.sectorCenterDeg,
      targetAngleDeg: angleInfo.targetAngleDeg,
      fullSpins: angleInfo.fullSpins,
      rewardSkin
    };

    setWheelGoldHighlight(true);

    return {
      isGoldStreak: true,
      isWin: true,
      mode: angleInfo.mode,
      sectorCenterDeg: angleInfo.sectorCenterDeg,
      fullSpins: angleInfo.fullSpins,
      targetAngleDeg: angleInfo.targetAngleDeg,
      rewardSkin
    };
  }

  function completeRound(targetSkinOverride) {
    if (!state.isGoldStreakActive || !state.activeRound) return null;

    const now = Date.now();
    if (now - state.lastRewardAt < 800) return null;
    state.lastRewardAt = now;

    const round = state.activeRound;
    state.isGoldStreakActive = false;
    state.activeRound = null;
    setWheelGoldHighlight(false);

    const rewardSkin = targetSkinOverride ? resolveRewardSkin(targetSkinOverride) : round.rewardSkin;
    const inv = getInventoryRef();
    inv.push(rewardSkin);

    addGold(GOLD_BONUS_AMOUNT);
    if (typeof window.renderInventory === 'function') {
      try { window.renderInventory(); } catch (_) {}
    }

    const nick = getPlayerNick();
    const skinName = rewardSkin.name || 'Бонусный скин';
    pushGoldStreakLiveAndChat(nick, skinName);
    safeToast(`👑 ЗОЛОТОЙ СТРИК! Получен ${skinName} и +${GOLD_BONUS_AMOUNT} G!`, 'info');

    try {
      window.dispatchEvent(new CustomEvent('so2:gold-streak-won', {
        detail: { nick, skin: rewardSkin, bonusGold: GOLD_BONUS_AMOUNT, targetAngleDeg: round.targetAngleDeg }
      }));
    } catch (_) {}

    return {
      isWin: true,
      isGoldStreak: true,
      skin: rewardSkin,
      bonusGold: GOLD_BONUS_AMOUNT
    };
  }

  function boot() {
    if (state.booted) return;
    state.booted = true;
    injectStyles();
  }

  // --- Публичный API для интеграции с колесом апгрейдера и админкой ---
  window.GoldStreak = {
    startRound,
    completeRound,
    calculateGuaranteedGoldAngle,
    isActive: () => state.isGoldStreakActive,
    getActiveRound: () => state.activeRound,
    forceNext: () => {
      window.FORCE_GOLD_STREAK = true;
      safeToast('👑 Следующий спин: гарантированный Золотой Стрик!', 'info');
    }
  };
  window.Module15 = window.GoldStreak;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
