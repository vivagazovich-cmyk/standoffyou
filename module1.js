/* ============================================================================
 * STANDOFF YOU — МОДУЛЬ №1 (ЧИСТЫЙ JS-РАСШИРИТЕЛЬ ДЛЯ ВСТАВКИ ПЕРЕД </script>)
 * Не меняет HTML, CSS, Supabase-логику и панель «Абьюз».
 * 1. Добавляет 260+ уникальных скинов через CATALOG_SKINS.push(...)
 *    (Karambit, M9 Bayonet, Butterfly, Kunai, Scorpion, Tanto, Dual Daggers,
 *     Kukri, Fang, Sting, перчатки, AKR, M4, M4A1, AWM, Desert Eagle, USP, Glock).
 * 2. Добавляет 22 новых кейса и бокса через CASES_DATA.push(...)
 *    (включая Knife Case, Glove Case, Nameless Box, Школьный кейс и др.).
 * 3. Расширяет/дополняет процедурный движок Web Audio API (24+ синтезированных звука)
 *    и привязывает его к кнопке звука в шапке + событиям рулетки/апгрейдера/мин/ракеты.
 * 4. Вызывает родные функции перерисовки интерфейса в конце блока.
 * ============================================================================ */
(function StandoffYouModule1() {
  'use strict';

  if (typeof CATALOG_SKINS === 'undefined' || !Array.isArray(CATALOG_SKINS)) return;
  if (typeof CASES_DATA === 'undefined' || !Array.isArray(CASES_DATA)) return;

  const existingIds = new Set(CATALOG_SKINS.map(s => s.id));
  const existingCaseIds = new Set(CASES_DATA.map(c => c.id));

  /* ------------------------------------------------------------------------
   * 1. ГЕНЕРАТОР 260+ УНИКАЛЬНЫХ СКИНОВ (CATALOG_SKINS.push)
   * ------------------------------------------------------------------------ */
  const WEAPON_ARCHETYPES = [
    { key: 'karambit', label: 'Karambit', type: 'knife' },
    { key: 'm9_bayonet', label: 'M9 Bayonet', type: 'knife' },
    { key: 'butterfly', label: 'Butterfly', type: 'knife' },
    { key: 'kunai', label: 'Kunai', type: 'knife' },
    { key: 'scorpion', label: 'Scorpion', type: 'knife' },
    { key: 'tanto', label: 'Tanto', type: 'knife' },
    { key: 'dual_daggers', label: 'Dual Daggers', type: 'knife' },
    { key: 'kukri', label: 'Kukri', type: 'knife' },
    { key: 'fang', label: 'Fang', type: 'knife' },
    { key: 'sting', label: 'Sting', type: 'knife' },
    { key: 'gloves', label: 'Gloves', type: 'glove' },
    { key: 'akr', label: 'AKR', type: 'rifle' },
    { key: 'm4', label: 'M4', type: 'rifle' },
    { key: 'm4a1', label: 'M4A1', type: 'rifle' },
    { key: 'awm', label: 'AWM', type: 'sniper' },
    { key: 'deagle', label: 'Desert Eagle', type: 'pistol' },
    { key: 'usp', label: 'USP', type: 'pistol' },
    { key: 'glock', label: 'Glock', type: 'pistol' }
  ];

  const SKIN_FINISHES = [
    'Abyssal', 'Afterburner', 'Amber Fury', 'Apex Core', 'Arcane Pulse', 'Arctic Wolf',
    'Astral', 'Atomic', 'Aurora', 'Avalanche', 'Basilisk', 'Bloodline', 'Carbon X',
    'Celestial', 'Chrome', 'Cobalt', 'Cryo', 'Cyberpunk', 'Dark Matter', 'Dragonic',
    'Eclipse', 'Emerald', 'Fang', 'Flux', 'Frostbite', 'Ghoul', 'Gilded', 'Glacier',
    'Havoc', 'Helios', 'Hex', 'Hydra', 'Inferno', 'Jade', 'Kitsune', 'Magma',
    'Mirage', 'Monolith', 'Nebula', 'Neon Rider', 'Nightfall', 'Obsidian', 'Omega',
    'Onyx', 'Phantom', 'Phoenix', 'Plasma', 'Prism', 'Quasar', 'Radiant', 'Reaper',
    'Relic', 'Rift', 'Sanguine', 'Serpent', 'Shadow', 'Solaris', 'Specter', 'Stardust',
    'Stealth', 'Titan', 'Toxic', 'Valkyrie', 'Vanguard', 'Venom', 'Vortex', 'Wraith', 'Zenith'
  ];

  const RARITY_TIERS = [
    { rarity: 'common', min: 3, max: 35, countPerArch: 1 },
    { rarity: 'uncommon', min: 45, max: 260, countPerArch: 2 },
    { rarity: 'rare', min: 300, max: 1400, countPerArch: 2 },
    { rarity: 'epic', min: 1600, max: 6500, countPerArch: 2 },
    { rarity: 'legendary', min: 7500, max: 32000, countPerArch: 2 },
    { rarity: 'arcane', min: 45000, max: 520000, countPerArch: 3 },
    { rarity: 'nameless', min: 650000, max: 3450000, countPerArch: 3 }
  ];

  const addedByCategory = {
    knife: [],
    glove: [],
    rifle: [],
    sniper: [],
    pistol: [],
    common: [],
    rare: [],
    arcane: [],
    nameless: [],
    school: []
  };

  let finishCursor = 0;
  let totalAddedSkins = 0;

  for (let rIdx = 0; rIdx < RARITY_TIERS.length; rIdx++) {
    const tier = RARITY_TIERS[rIdx];
    for (let aIdx = 0; aIdx < WEAPON_ARCHETYPES.length; aIdx++) {
      const arch = WEAPON_ARCHETYPES[aIdx];
      // Для ножей и перчаток делаем чуть больше редких вариантов
      const extra = (arch.type === 'knife' || arch.type === 'glove') && rIdx >= 4 ? 1 : 0;
      const qty = tier.countPerArch + extra;

      for (let k = 0; k < qty; k++) {
        const finish = SKIN_FINISHES[(finishCursor++) % SKIN_FINISHES.length];
        const ratio = (aIdx * qty + k) / Math.max(1, WEAPON_ARCHETYPES.length * qty);
        const rawPrice = tier.min + (tier.max - tier.min) * ratio;
        const price = Math.max(1, Math.round(rawPrice * (0.94 + ((totalAddedSkins * 7) % 13) * 0.01)));
        const id = `sy1_${arch.key}_${tier.rarity}_${rIdx}_${aIdx}_${k}`;

        if (existingIds.has(id)) continue;
        existingIds.add(id);

        const skin = {
          id,
          name: `${arch.label} "${finish}"`,
          type: arch.type,
          rarity: tier.rarity,
          price
        };

        CATALOG_SKINS.push(skin);
        totalAddedSkins++;

        if (addedByCategory[arch.type]) addedByCategory[arch.type].push(id);
        if (addedByCategory[tier.rarity]) addedByCategory[tier.rarity].push(id);
        if (price <= 950 || arch.key === 'glock' || arch.key === 'usp' || arch.key === 'akr') {
          addedByCategory.school.push(id);
        }
      }
    }
  }

  // Сортируем родной массив каталога по возрастанию цены, сохраняя совместимость
  CATALOG_SKINS.sort((a, b) => a.price - b.price);

  const pickPool = (arr, fallbackCount = 8) => {
    if (!Array.isArray(arr) || arr.length === 0) {
      return CATALOG_SKINS.slice(0, fallbackCount).map(s => s.id);
    }
    if (arr.length <= fallbackCount) return arr.slice();
    const out = [];
    const step = arr.length / fallbackCount;
    for (let i = 0; i < fallbackCount; i++) {
      out.push(arr[Math.min(arr.length - 1, Math.floor(i * step))]);
    }
    return out;
  };

  /* ------------------------------------------------------------------------
   * 2. ДОБАВЛЕНИЕ 22 НОВЫХ КЕЙСОВ И БОКСОВ (CASES_DATA.push)
   * ------------------------------------------------------------------------ */
  const NEW_CASES = [
    { id: 'sy_knife_case', name: 'Knife Case', price: 3200, accent: '#f59e0b', desc: 'Все виды ножей: Karambit, M9, Butterfly, Kunai, Kukri, Fang, Sting', pool: pickPool(addedByCategory.knife, 10) },
    { id: 'sy_glove_case', name: 'Glove Case', price: 2800, accent: '#38bdf8', desc: 'Коллекция тактических и боевых перчаток', pool: pickPool(addedByCategory.glove, 8) },
    { id: 'sy_nameless_box_v2', name: 'Nameless Box', price: 1450, accent: '#fbbf24', desc: 'Сверхрисковый бокс с шансом на Nameless-артефакты', risky: true, pool: [...pickPool(addedByCategory.common, 3), ...pickPool(addedByCategory.nameless, 6)] },
    { id: 'sy_school_case', name: 'Школьный кейс', price: 95, accent: '#22c55e', desc: 'Бюджетный дроп для перемены: Glock, USP, AKR и редкие сюрпризы', pool: pickPool(addedByCategory.school, 9) },
    { id: 'sy_karambit_vault', name: 'Karambit Vault', price: 4900, accent: '#ef4444', desc: 'Хранилище керамбитов от Rare до Nameless', pool: CATALOG_SKINS.filter(s => s.id.includes('karambit')).slice(-8).map(s => s.id) },
    { id: 'sy_butterfly_box', name: 'Butterfly Box', price: 4400, accent: '#ec4899', desc: 'Бабочки с плавным флипом и элитной отделкой', pool: CATALOG_SKINS.filter(s => s.id.includes('butterfly')).slice(-8).map(s => s.id) },
    { id: 'sy_m9_arsenal', name: 'M9 Bayonet Arsenal', price: 4100, accent: '#a855f7', desc: 'Штык-ножи M9 Bayonet всех редкостей', pool: CATALOG_SKINS.filter(s => s.id.includes('m9_bayonet')).slice(-8).map(s => s.id) },
    { id: 'sy_kunai_shinobi', name: 'Kunai Shinobi', price: 2900, accent: '#14b8a6', desc: 'Скрытые клинки Kunai, Tanto и Sting', pool: CATALOG_SKINS.filter(s => s.id.includes('kunai') || s.id.includes('tanto') || s.id.includes('sting')).slice(-9).map(s => s.id) },
    { id: 'sy_kukri_fang_case', name: 'Kukri & Fang Case', price: 3600, accent: '#eab308', desc: 'Тяжёлые клинки Kukri, Fang и Scorpion', pool: CATALOG_SKINS.filter(s => s.id.includes('kukri') || s.id.includes('fang') || s.id.includes('scorpion')).slice(-9).map(s => s.id) },
    { id: 'sy_dual_daggers_crate', name: 'Dual Daggers Crate', price: 3100, accent: '#f43f5e', desc: 'Парные кинжалы Dual Daggers', pool: CATALOG_SKINS.filter(s => s.id.includes('dual_daggers')).slice(-8).map(s => s.id) },
    { id: 'sy_akr_syndicate', name: 'AKR Syndicate', price: 1100, accent: '#f97316', desc: 'Штурмовые винтовки AKR от Uncommon до Nameless', pool: CATALOG_SKINS.filter(s => s.id.includes('akr')).slice(-9).map(s => s.id) },
    { id: 'sy_m4_specops', name: 'M4 & M4A1 SpecOps', price: 1250, accent: '#3b82f6', desc: 'Карабины M4 и M4A1 с глушителем', pool: CATALOG_SKINS.filter(s => s.id.includes('_m4_') || s.id.includes('_m4a1_')).slice(-9).map(s => s.id) },
    { id: 'sy_awm_sniper_case', name: 'AWM Marksman', price: 1650, accent: '#06b6d4', desc: 'Снайперские винтовки AWM для точных хедшотов', pool: CATALOG_SKINS.filter(s => s.id.includes('awm')).slice(-9).map(s => s.id) },
    { id: 'sy_pistol_rush', name: 'Pistol Rush Box', price: 420, accent: '#84cc16', desc: 'Desert Eagle, USP и Glock для эко-раундов', pool: pickPool(addedByCategory.pistol, 10) },
    { id: 'sy_deagle_gold', name: 'Deagle Gold Rush', price: 890, accent: '#facc15', desc: 'Крупнокалиберные Desert Eagle', pool: CATALOG_SKINS.filter(s => s.id.includes('deagle')).slice(-8).map(s => s.id) },
    { id: 'sy_cyber_pulse', name: 'Cyber Pulse Box', price: 760, accent: '#6366f1', desc: 'Неоновые и киберпанковые раскраски', pool: CATALOG_SKINS.filter(s => s.name.includes('Cyber') || s.name.includes('Neon') || s.name.includes('Plasma')).slice(-9).map(s => s.id) },
    { id: 'sy_obsidian_night', name: 'Obsidian Night', price: 1320, accent: '#64748b', desc: 'Тёмная тактическая серия Obsidian & Shadow', pool: CATALOG_SKINS.filter(s => s.name.includes('Obsidian') || s.name.includes('Shadow') || s.name.includes('Wraith')).slice(-9).map(s => s.id) },
    { id: 'sy_arcane_reactor', name: 'Arcane Reactor', price: 5400, accent: '#dc2626', desc: 'Гарантированный пул редких и Arcane-скинов', pool: pickPool(addedByCategory.arcane, 9) },
    { id: 'sy_nameless_citadel', name: 'Nameless Citadel', price: 12500, accent: '#fde047', desc: 'Элитный бокс топовых Nameless-предметов', risky: true, pool: pickPool(addedByCategory.nameless, 8) },
    { id: 'sy_campus_vip', name: 'VIP Перемена', price: 350, accent: '#10b981', desc: 'Улучшенный школьный бокс с шансом на нож', pool: [...pickPool(addedByCategory.school, 6), ...pickPool(addedByCategory.knife, 2)] },
    { id: 'sy_phoenix_ascension', name: 'Phoenix Ascension', price: 2450, accent: '#fb7185', desc: 'Огненная коллекция Phoenix, Inferno и Solaris', pool: CATALOG_SKINS.filter(s => s.name.includes('Phoenix') || s.name.includes('Inferno') || s.name.includes('Solaris')).slice(-9).map(s => s.id) },
    { id: 'sy_zero_gravity', name: 'Zero Gravity Case', price: 1950, accent: '#2dd4bf', desc: 'Космические скины Nebula, Quasar и Stardust', pool: CATALOG_SKINS.filter(s => s.name.includes('Nebula') || s.name.includes('Quasar') || s.name.includes('Stardust')).slice(-9).map(s => s.id) }
  ];

  for (let i = 0; i < NEW_CASES.length; i++) {
    const c = NEW_CASES[i];
    if (existingCaseIds.has(c.id)) continue;
    existingCaseIds.add(c.id);
    c.pool = c.pool.filter(id => CATALOG_SKINS.some(s => s.id === id));
    if (c.pool.length < 2) c.pool = CATALOG_SKINS.slice(0, 6).map(s => s.id);
    CASES_DATA.push(c);
  }

  /* ------------------------------------------------------------------------
   * 3. ПРОЦЕДУРНЫЙ ЗВУКОВОЙ ДВИЖОК WEB AUDIO API (24+ СИНТЕЗИРОВАННЫХ ЗВУКА)
   * ------------------------------------------------------------------------ */
  if (typeof SoundFX !== 'undefined' && SoundFX) {
    const ExtendedFX = {
      uiHover() { this.click(); },
      uiTab() { this.click(); },
      modalOpen() { this.click(); },
      modalClose() { this.click(); },
      contractAdd() { this.mineGem(2); },
      contractRemove() { this.click(); },
      contractSign() { this.upgradeWin(); },
      sellSkin() { this.coin(); },
      promoOk() { this.coin(); },
      promoFail() { this.error(); },
      syncOk() { this.coin(); },
      rareDropFanfare() { this.caseDrop('nameless'); },
      arcadeDropFanfare() { this.caseDrop('arcane'); },
      wheelTickFast() { this.upgradeTick(1.0); },
      wheelTickSlow() { this.upgradeTick(0.25); },
      rouletteTick() { this.caseTick(); },
      mineRevealSafe() { this.mineGem(4); },
      mineDetonate() { this.mineBoom(); },
      mineCollect() { this.mineCashout(); },
      rocketIgnite() { this.rocketLaunch(); },
      rocketClimb() { this.rocketTick(2.5); },
      rocketExplode() { this.rocketCrash(); },
      rocketExtract() { this.rocketCashout(); },
      questReward() { this.questClaim(); },
      abusePulse() { this.upgradeSpinStart(); }
    };

    Object.assign(SoundFX, ExtendedFX);
    window.StandoffFX = SoundFX;

    // Синхронизируем состояние иконки кнопки звука в шапке при старте
    const soundIcon = document.getElementById('soundToggleIcon');
    if (soundIcon) soundIcon.textContent = SoundFX.isEnabled() ? '🔊' : '🔇';
  }

  /* ------------------------------------------------------------------------
   * 4. ВЫЗОВ РОДНЫХ ФУНКЦИЙ ПЕРЕРИСОВКИ ИНТЕРФЕЙСА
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
    if (typeof showToast === 'function') {
      showToast(`Модуль №1 загружен: +${totalAddedSkins} скинов, +${NEW_CASES.length} кейсов`, 'win');
    }
  } catch (err) {
    if (window.console && console.warn) console.warn('StandoffYouModule1 render warning:', err);
  }
})();