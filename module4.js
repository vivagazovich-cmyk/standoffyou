/* ============================================================================
 * STANDOFF CRAFT — МОДУЛЬ №4 (module4.js)
 * Модальное окно «Осмотр оружия» (3D-наклон, Float, быстрая продажа),
 * ежедневный бонус («🎁 Бонус» в шапке с мини-рулеткой и таймером),
 * панель личной статистики и «Флекс-отчёт» с копированием в буфер обмена,
 * +100 вручную прописанных скинов и 10 тематических кейсов.
 * Подключается ПОСЛЕ module3.js. Без салюта при старте.
 * ============================================================================ */
(function StandoffCraftModule4() {
  'use strict';

  if (typeof CATALOG_SKINS === 'undefined' || !Array.isArray(CATALOG_SKINS)) return;

  const existingIds = new Set(CATALOG_SKINS.map(s => s.id));
  const BONUS_COOLDOWN_KEY = 'sc_m4_daily_bonus_ts_v1';
  const STATS_KEY = 'sc_m4_personal_stats_v1';

  /* ------------------------------------------------------------------------
   * 1. ДОПОЛНИТЕЛЬНАЯ КОЛЛЕКЦИЯ: 100+ ВРУЧНУЮ ПРОПИСАННЫХ СКИНОВ
   * ------------------------------------------------------------------------ */
  const EXTRA_SKINS_M4 = [
    // --- CYBERPUNK / NEON ---
    { id: 'm4_karambit_cyber_overdrive', name: 'Karambit "Cyber Overdrive"', type: 'knife', rarity: 'nameless', price: 3340000 },
    { id: 'm4_m9_neon_samurai', name: 'M9 Bayonet "Neon Samurai"', type: 'knife', rarity: 'nameless', price: 2860000 },
    { id: 'm4_butterfly_synthwave', name: 'Butterfly "Synthwave"', type: 'knife', rarity: 'arcane', price: 940000 },
    { id: 'm4_gloves_holo_grid', name: 'Gloves "Holo Grid"', type: 'glove', rarity: 'arcane', price: 860000 },
    { id: 'm4_akr_cyber_pulse_x', name: 'AKR "Cyber Pulse X"', type: 'rifle', rarity: 'arcane', price: 710000 },
    { id: 'm4_m4a1_neon_circuit', name: 'M4A1 "Neon Circuit"', type: 'rifle', rarity: 'arcane', price: 685000 },
    { id: 'm4_awm_laser_rail', name: 'AWM "Laser Rail"', type: 'sniper', rarity: 'arcane', price: 795000 },
    { id: 'm4_deagle_grid_50', name: 'Desert Eagle "Grid .50"', type: 'pistol', rarity: 'legendary', price: 26400 },
    { id: 'm4_usp_matrix_s', name: 'USP "Matrix-S"', type: 'pistol', rarity: 'legendary', price: 19200 },
    { id: 'm4_glock_volt_18', name: 'Glock "Volt-18"', type: 'pistol', rarity: 'epic', price: 5300 },

    // --- DRAGON LORE / MYTHIC ---
    { id: 'm4_awm_dragon_lore_prime', name: 'AWM "Dragon Lore Prime"', type: 'sniper', rarity: 'nameless', price: 3550000 },
    { id: 'm4_karambit_wyvern_claw', name: 'Karambit "Wyvern Claw"', type: 'knife', rarity: 'nameless', price: 3180000 },
    { id: 'm4_m9_drake_fang', name: 'M9 Bayonet "Drake Fang"', type: 'knife', rarity: 'arcane', price: 990000 },
    { id: 'm4_butterfly_ember_drake', name: 'Butterfly "Ember Drake"', type: 'knife', rarity: 'arcane', price: 880000 },
    { id: 'm4_kunai_dragon_scale', name: 'Kunai "Dragon Scale"', type: 'knife', rarity: 'arcane', price: 730000 },
    { id: 'm4_tanto_wyrm_edge', name: 'Tanto "Wyrm Edge"', type: 'knife', rarity: 'arcane', price: 750000 },
    { id: 'm4_gloves_dragon_wrath', name: 'Gloves "Dragon Wrath"', type: 'glove', rarity: 'nameless', price: 2990000 },
    { id: 'm4_akr_ancient_wyrm', name: 'AKR "Ancient Wyrm"', type: 'rifle', rarity: 'nameless', price: 1980000 },
    { id: 'm4_m4_mythic_crest', name: 'M4 "Mythic Crest"', type: 'rifle', rarity: 'legendary', price: 33500 },
    { id: 'm4_deagle_fire_drake', name: 'Desert Eagle "Fire Drake"', type: 'pistol', rarity: 'arcane', price: 560000 },

    // --- GOLD RUSH ---
    { id: 'm4_karambit_24k_bullion', name: 'Karambit "24K Bullion"', type: 'knife', rarity: 'nameless', price: 3600000 },
    { id: 'm4_m9_aurum_crown', name: 'M9 Bayonet "Aurum Crown"', type: 'knife', rarity: 'nameless', price: 3050000 },
    { id: 'm4_butterfly_midas_flip', name: 'Butterfly "Midas Flip"', type: 'knife', rarity: 'nameless', price: 2770000 },
    { id: 'm4_kukri_pharaoh_gold', name: 'Kukri "Pharaoh Gold"', type: 'knife', rarity: 'arcane', price: 845000 },
    { id: 'm4_fang_sun_idol', name: 'Fang "Sun Idol"', type: 'knife', rarity: 'arcane', price: 725000 },
    { id: 'm4_sting_golden_barb', name: 'Sting "Golden Barb"', type: 'knife', rarity: 'arcane', price: 695000 },
    { id: 'm4_daggers_twin_ingots', name: 'Dual Daggers "Twin Ingots"', type: 'knife', rarity: 'arcane', price: 760000 },
    { id: 'm4_scorpion_dune_gold', name: 'Scorpion "Dune Gold"', type: 'knife', rarity: 'arcane', price: 740000 },
    { id: 'm4_gloves_sovereign_gold', name: 'Gloves "Sovereign Gold"', type: 'glove', rarity: 'nameless', price: 3110000 },
    { id: 'm4_akr_eldorado', name: 'AKR "El Dorado"', type: 'rifle', rarity: 'nameless', price: 1890000 },
    { id: 'm4_m4a1_gilded_whisper', name: 'M4A1 "Gilded Whisper"', type: 'rifle', rarity: 'arcane', price: 820000 },
    { id: 'm4_awm_royal_mint', name: 'AWM "Royal Mint"', type: 'sniper', rarity: 'arcane', price: 895000 },
    { id: 'm4_deagle_bullion_50', name: 'Desert Eagle "Bullion .50"', type: 'pistol', rarity: 'arcane', price: 495000 },
    { id: 'm4_usp_gold_leaf', name: 'USP "Gold Leaf"', type: 'pistol', rarity: 'legendary', price: 22400 },
    { id: 'm4_glock_coin_rush', name: 'Glock "Coin Rush"', type: 'pistol', rarity: 'epic', price: 6150 },

    // --- ELITE SNIPER / TACTICAL ---
    { id: 'm4_awm_phantom_scope', name: 'AWM "Phantom Scope"', type: 'sniper', rarity: 'nameless', price: 2380000 },
    { id: 'm4_awm_crimson_bolt', name: 'AWM "Crimson Bolt"', type: 'sniper', rarity: 'arcane', price: 760000 },
    { id: 'm4_awm_emerald_optics', name: 'AWM "Emerald Optics"', type: 'sniper', rarity: 'arcane', price: 645000 },
    { id: 'm4_awm_cobalt_marksman', name: 'AWM "Cobalt Marksman"', type: 'sniper', rarity: 'legendary', price: 34800 },
    { id: 'm4_awm_stealth_suppressor', name: 'AWM "Stealth Suppressor"', type: 'sniper', rarity: 'epic', price: 9600 },
    { id: 'm4_awm_desert_zero', name: 'AWM "Desert Zero"', type: 'sniper', rarity: 'rare', price: 2650 },
    { id: 'm4_awm_cadet_sight', name: 'AWM "Cadet Sight"', type: 'sniper', rarity: 'uncommon', price: 540 },
    { id: 'm4_awm_dust_frame', name: 'AWM "Dust Frame"', type: 'sniper', rarity: 'common', price: 75 },

    // --- KNIVES & GLOVES EXPANSION ---
    { id: 'm4_karambit_eclipse_ring', name: 'Karambit "Eclipse Ring"', type: 'knife', rarity: 'arcane', price: 855000 },
    { id: 'm4_karambit_venom_hook', name: 'Karambit "Venom Hook"', type: 'knife', rarity: 'legendary', price: 44800 },
    { id: 'm4_karambit_slate_ops', name: 'Karambit "Slate Ops"', type: 'knife', rarity: 'epic', price: 11200 },
    { id: 'm4_m9_arctic_bayonet', name: 'M9 Bayonet "Arctic Bayonet"', type: 'knife', rarity: 'legendary', price: 39200 },
    { id: 'm4_m9_obsidian_saw', name: 'M9 Bayonet "Obsidian Saw"', type: 'knife', rarity: 'epic', price: 10400 },
    { id: 'm4_butterfly_solar_wing', name: 'Butterfly "Solar Wing"', type: 'knife', rarity: 'legendary', price: 41600 },
    { id: 'm4_butterfly_cobalt_arc', name: 'Butterfly "Cobalt Arc"', type: 'knife', rarity: 'epic', price: 9900 },
    { id: 'm4_kunai_crimson_jade', name: 'Kunai "Crimson Jade"', type: 'knife', rarity: 'legendary', price: 31800 },
    { id: 'm4_kunai_night_ops', name: 'Kunai "Night Ops"', type: 'knife', rarity: 'rare', price: 2350 },
    { id: 'm4_scorpion_plasma_tail', name: 'Scorpion "Plasma Tail"', type: 'knife', rarity: 'legendary', price: 29600 },
    { id: 'm4_scorpion_sand_sting', name: 'Scorpion "Sand Sting"', type: 'knife', rarity: 'rare', price: 1980 },
    { id: 'm4_tanto_frost_katana', name: 'Tanto "Frost Katana"', type: 'knife', rarity: 'legendary', price: 33900 },
    { id: 'm4_tanto_steel_guard', name: 'Tanto "Steel Guard"', type: 'knife', rarity: 'rare', price: 2210 },
    { id: 'm4_daggers_crimson_pair', name: 'Dual Daggers "Crimson Pair"', type: 'knife', rarity: 'legendary', price: 27400 },
    { id: 'm4_daggers_ops_twin', name: 'Dual Daggers "Ops Twin"', type: 'knife', rarity: 'rare', price: 1820 },
    { id: 'm4_kukri_jungle_king', name: 'Kukri "Jungle King"', type: 'knife', rarity: 'legendary', price: 30200 },
    { id: 'm4_kukri_iron_arc', name: 'Kukri "Iron Arc"', type: 'knife', rarity: 'rare', price: 2090 },
    { id: 'm4_fang_viper_tooth', name: 'Fang "Viper Tooth"', type: 'knife', rarity: 'legendary', price: 26800 },
    { id: 'm4_fang_steel_claw', name: 'Fang "Steel Claw"', type: 'knife', rarity: 'rare', price: 1760 },
    { id: 'm4_sting_cobalt_pin', name: 'Sting "Cobalt Pin"', type: 'knife', rarity: 'legendary', price: 25100 },
    { id: 'm4_sting_grey_needle', name: 'Sting "Grey Needle"', type: 'knife', rarity: 'rare', price: 1690 },
    { id: 'm4_gloves_inferno_grip', name: 'Gloves "Inferno Grip"', type: 'glove', rarity: 'arcane', price: 790000 },
    { id: 'm4_gloves_cobalt_strike', name: 'Gloves "Cobalt Strike"', type: 'glove', rarity: 'legendary', price: 36400 },
    { id: 'm4_gloves_ranger_ops', name: 'Gloves "Ranger Ops"', type: 'glove', rarity: 'epic', price: 8900 },
    { id: 'm4_gloves_cadet_wrap', name: 'Gloves "Cadet Wrap"', type: 'glove', rarity: 'uncommon', price: 480 },

    // --- RIFLES & PISTOLS EXPANSION ---
    { id: 'm4_akr_dragon_roar', name: 'AKR "Dragon Roar"', type: 'rifle', rarity: 'arcane', price: 865000 },
    { id: 'm4_akr_venom_bolt', name: 'AKR "Venom Bolt"', type: 'rifle', rarity: 'legendary', price: 30900 },
    { id: 'm4_akr_cobalt_rail', name: 'AKR "Cobalt Rail"', type: 'rifle', rarity: 'epic', price: 7800 },
    { id: 'm4_akr_slate_guard', name: 'AKR "Slate Guard"', type: 'rifle', rarity: 'rare', price: 2120 },
    { id: 'm4_akr_dust_ak', name: 'AKR "Dust AK"', type: 'rifle', rarity: 'common', price: 62 },
    { id: 'm4_m4a1_dragon_whisper', name: 'M4A1 "Dragon Whisper"', type: 'rifle', rarity: 'nameless', price: 1840000 },
    { id: 'm4_m4a1_emerald_ops', name: 'M4A1 "Emerald Ops"', type: 'rifle', rarity: 'legendary', price: 32400 },
    { id: 'm4_m4a1_carbon_can', name: 'M4A1 "Carbon Can"', type: 'rifle', rarity: 'epic', price: 8300 },
    { id: 'm4_m4_solar_carbine', name: 'M4 "Solar Carbine"', type: 'rifle', rarity: 'legendary', price: 27900 },
    { id: 'm4_m4_urban_line', name: 'M4 "Urban Line"', type: 'rifle', rarity: 'rare', price: 1940 },
    { id: 'm4_m4_rookie_mk', name: 'M4 "Rookie MK"', type: 'rifle', rarity: 'common', price: 54 },
    { id: 'm4_deagle_phoenix_50', name: 'Desert Eagle "Phoenix .50"', type: 'pistol', rarity: 'arcane', price: 615000 },
    { id: 'm4_deagle_cobalt_hawk', name: 'Desert Eagle "Cobalt Hawk"', type: 'pistol', rarity: 'legendary', price: 23900 },
    { id: 'm4_deagle_shadow_mag', name: 'Desert Eagle "Shadow Mag"', type: 'pistol', rarity: 'epic', price: 6400 },
    { id: 'm4_deagle_steel_50', name: 'Desert Eagle "Steel .50"', type: 'pistol', rarity: 'common', price: 48 },
    { id: 'm4_usp_solar_match', name: 'USP "Solar Match"', type: 'pistol', rarity: 'arcane', price: 495000 },
    { id: 'm4_usp_crimson_can', name: 'USP "Crimson Can"', type: 'pistol', rarity: 'legendary', price: 18600 },
    { id: 'm4_usp_shadow_ops', name: 'USP "Shadow Ops"', type: 'pistol', rarity: 'epic', price: 5150 },
    { id: 'm4_usp_recruiter', name: 'USP "Recruiter"', type: 'pistol', rarity: 'common', price: 38 },
    { id: 'm4_glock_dragon_18', name: 'Glock "Dragon-18"', type: 'pistol', rarity: 'arcane', price: 410000 },
    { id: 'm4_glock_emerald_18', name: 'Glock "Emerald-18"', type: 'pistol', rarity: 'legendary', price: 17100 },
    { id: 'm4_glock_obsidian_18', name: 'Glock "Obsidian-18"', type: 'pistol', rarity: 'epic', price: 4850 },
    { id: 'm4_glock_cadet_18', name: 'Glock "Cadet-18"', type: 'pistol', rarity: 'common', price: 29 },
    { id: 'm4_karambit_aurora_halo', name: 'Karambit "Aurora Halo"', type: 'knife', rarity: 'nameless', price: 3420000 },
    { id: 'm4_m9_phoenix_blade', name: 'M9 Bayonet "Phoenix Blade"', type: 'knife', rarity: 'arcane', price: 930000 },
    { id: 'm4_butterfly_nebula_arc', name: 'Butterfly "Nebula Arc"', type: 'knife', rarity: 'arcane', price: 845000 },
    { id: 'm4_gloves_phantom_fist', name: 'Gloves "Phantom Fist"', type: 'glove', rarity: 'arcane', price: 825000 },
    { id: 'm4_akr_apex_bolt', name: 'AKR "Apex Bolt"', type: 'rifle', rarity: 'arcane', price: 765000 },
    { id: 'm4_m4a1_eclipse_can', name: 'M4A1 "Eclipse Can"', type: 'rifle', rarity: 'arcane', price: 740000 },
    { id: 'm4_awm_nebula_shot', name: 'AWM "Nebula Shot"', type: 'sniper', rarity: 'arcane', price: 855000 },
    { id: 'm4_deagle_aurora_50', name: 'Desert Eagle "Aurora .50"', type: 'pistol', rarity: 'legendary', price: 25200 },
    { id: 'm4_usp_nebula_s', name: 'USP "Nebula-S"', type: 'pistol', rarity: 'legendary', price: 20400 },
    { id: 'm4_glock_aurora_18', name: 'Glock "Aurora-18"', type: 'pistol', rarity: 'legendary', price: 18100 },
    { id: 'm4_kunai_solar_spike', name: 'Kunai "Solar Spike"', type: 'knife', rarity: 'arcane', price: 665000 },
    { id: 'm4_scorpion_crimson_tail', name: 'Scorpion "Crimson Tail"', type: 'knife', rarity: 'arcane', price: 625000 }
  ];

  const addedM4Skins = [];
  for (let i = 0; i < EXTRA_SKINS_M4.length; i++) {
    const sk = EXTRA_SKINS_M4[i];
    if (existingIds.has(sk.id)) continue;
    existingIds.add(sk.id);
    CATALOG_SKINS.push(sk);
    addedM4Skins.push(sk);
  }
  CATALOG_SKINS.sort((a, b) => a.price - b.price);

  /* ------------------------------------------------------------------------
   * 2. 10 НОВЫХ ТЕМАТИЧЕСКИХ КЕЙСОВ (CASES_DATA.push)
   * ------------------------------------------------------------------------ */
  if (typeof CASES_DATA !== 'undefined' && Array.isArray(CASES_DATA)) {
    const existingCaseIds = new Set(CASES_DATA.map(c => c.id));
    const pickByIds = (ids, fallbackCount = 8) => {
      const valid = ids.filter(id => CATALOG_SKINS.some(s => s.id === id));
      if (valid.length >= 2) return valid;
      return CATALOG_SKINS.slice(-fallbackCount).map(s => s.id);
    };

    const NEW_M4_CASES = [
      { id: 'm4_cyberpunk_case', name: 'Cyberpunk Case', price: 2900, accent: '#22d3ee', desc: 'Неоновые клинки, перчатки и винтовки будущего', pool: pickByIds(['m4_karambit_cyber_overdrive', 'm4_m9_neon_samurai', 'm4_butterfly_synthwave', 'm4_gloves_holo_grid', 'm4_akr_cyber_pulse_x', 'm4_m4a1_neon_circuit', 'm4_awm_laser_rail', 'm4_deagle_grid_50', 'm4_usp_matrix_s', 'm4_glock_volt_18']) },
      { id: 'm4_dragon_lore_box', name: 'Dragon Lore Box', price: 6800, accent: '#ef4444', desc: 'Мифические драконьи лезвия и легендарный AWM', pool: pickByIds(['m4_awm_dragon_lore_prime', 'm4_karambit_wyvern_claw', 'm4_m9_drake_fang', 'm4_butterfly_ember_drake', 'm4_kunai_dragon_scale', 'm4_tanto_wyrm_edge', 'm4_gloves_dragon_wrath', 'm4_akr_ancient_wyrm', 'm4_deagle_fire_drake']) },
      { id: 'm4_gold_rush_case', name: 'Gold Rush Case', price: 5900, accent: '#facc15', desc: 'Золотая лихорадка: 24K слитки, Midas и Sovereign', pool: pickByIds(['m4_karambit_24k_bullion', 'm4_m9_aurum_crown', 'm4_butterfly_midas_flip', 'm4_kukri_pharaoh_gold', 'm4_gloves_sovereign_gold', 'm4_akr_eldorado', 'm4_m4a1_gilded_whisper', 'm4_awm_royal_mint', 'm4_deagle_bullion_50']) },
      { id: 'm4_elite_sniper_case', name: 'Elite Sniper Case', price: 2400, accent: '#38bdf8', desc: 'Точные снайперские винтовки AWM от Common до Nameless', pool: pickByIds(['m4_awm_phantom_scope', 'm4_awm_crimson_bolt', 'm4_awm_emerald_optics', 'm4_awm_cobalt_marksman', 'm4_awm_stealth_suppressor', 'm4_awm_desert_zero', 'm4_awm_cadet_sight', 'm4_awm_dust_frame']) },
      { id: 'm4_blade_masters_box', name: 'Blade Masters Box', price: 4700, accent: '#f59e0b', desc: 'Мастерская холодного оружия: Kukri, Fang, Sting, Tanto', pool: pickByIds(['m4_kukri_pharaoh_gold', 'm4_fang_sun_idol', 'm4_sting_golden_barb', 'm4_daggers_twin_ingots', 'm4_scorpion_dune_gold', 'm4_tanto_frost_katana', 'm4_kunai_crimson_jade']) },
      { id: 'm4_phantom_ops_case', name: 'Phantom Ops Case', price: 3300, accent: '#a855f7', desc: 'Скрытые операции и призрачные раскраски', pool: pickByIds(['m4_gloves_phantom_fist', 'm4_awm_phantom_scope', 'm4_m4a1_eclipse_can', 'm4_akr_apex_bolt', 'm4_karambit_eclipse_ring', 'm4_usp_shadow_ops']) },
      { id: 'm4_pistol_masters_box', name: 'Pistol Masters Box', price: 980, accent: '#34d399', desc: 'Элитные Desert Eagle, USP и Glock для дуэлей', pool: pickByIds(['m4_deagle_phoenix_50', 'm4_usp_solar_match', 'm4_glock_dragon_18', 'm4_deagle_cobalt_hawk', 'm4_usp_crimson_can', 'm4_glock_emerald_18', 'm4_deagle_steel_50', 'm4_glock_cadet_18']) },
      { id: 'm4_aurora_vault', name: 'Aurora Vault', price: 5200, accent: '#e879f9', desc: 'Северное сияние и редчайшие Nameless-трофеи', pool: pickByIds(['m4_karambit_aurora_halo', 'm4_m9_phoenix_blade', 'm4_butterfly_nebula_arc', 'm4_awm_nebula_shot', 'm4_deagle_aurora_50', 'm4_usp_nebula_s', 'm4_glock_aurora_18']) },
      { id: 'm4_gladiator_gloves_box', name: 'Gladiator Gloves Box', price: 4100, accent: '#fb923c', desc: 'Боевые перчатки с усиленной защитой', pool: pickByIds(['m4_gloves_holo_grid', 'm4_gloves_dragon_wrath', 'm4_gloves_sovereign_gold', 'm4_gloves_inferno_grip', 'm4_gloves_cobalt_strike', 'm4_gloves_ranger_ops', 'm4_gloves_cadet_wrap']) },
      { id: 'm4_ultra_jackpot_box', name: 'Ultra Jackpot Box', price: 15000, accent: '#fde047', desc: 'Максимальный джекпот из топовых скинов Модуля №4', risky: true, pool: pickByIds(['m4_karambit_24k_bullion', 'm4_awm_dragon_lore_prime', 'm4_karambit_aurora_halo', 'm4_gloves_sovereign_gold', 'm4_m4a1_dragon_whisper', 'm4_akr_ancient_wyrm']) }
    ];

    for (let i = 0; i < NEW_M4_CASES.length; i++) {
      const c = NEW_M4_CASES[i];
      if (!existingCaseIds.has(c.id)) {
        existingCaseIds.add(c.id);
        CASES_DATA.push(c);
      }
    }
  }

  /* ------------------------------------------------------------------------
   * 3. ЛИЧНАЯ СТАТИСТИКА И ФЛЕКС-ОТЧЁТ (localStorage)
   * ------------------------------------------------------------------------ */
  function loadM4Stats() {
    try {
      const raw = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
      return {
        casesOpened: Number(raw.casesOpened) || 0,
        upgradesWon: Number(raw.upgradesWon) || 0,
        upgradesTotal: Number(raw.upgradesTotal) || 0,
        bestSkinId: raw.bestSkinId || null,
        bestSkinPrice: Number(raw.bestSkinPrice) || 0
      };
    } catch (_e) {
      return { casesOpened: 0, upgradesWon: 0, upgradesTotal: 0, bestSkinId: null, bestSkinPrice: 0 };
    }
  }

  function saveM4Stats(st) {
    try { localStorage.setItem(STATS_KEY, JSON.stringify(st)); } catch (_e) {}
  }

  const m4Stats = loadM4Stats();

  function recordSkinInStats(skin) {
    if (!skin) return;
    const p = Number(skin.price) || 0;
    if (p >= m4Stats.bestSkinPrice) {
      m4Stats.bestSkinPrice = p;
      m4Stats.bestSkinId = skin.id;
      saveM4Stats(m4Stats);
    }
  }

  // Синхронизируем стартовый инвентарь с рекордом
  if (typeof state !== 'undefined' && Array.isArray(state.inventory)) {
    state.inventory.forEach(it => {
      const sk = CATALOG_SKINS.find(s => s.id === it.skinId);
      if (sk) recordSkinInStats(sk);
    });
  }

  // Оборачиваем pushLiveDrop для автотрекинга кейсов/апгрейдов
  if (typeof window.pushLiveDrop === 'function') {
    const prevPush = window.pushLiveDrop;
    window.pushLiveDrop = function m4WrappedPushLiveDrop(userName, skin) {
      const isPlayer = userName === 'Вы' || (typeof state !== 'undefined' && state.user && userName === (state.user.displayName || state.user.email));
      if (isPlayer && skin) recordSkinInStats(skin);
      return prevPush.apply(this, arguments);
    };
  }

  function buildFlexReportText() {
    const nick = (typeof state !== 'undefined' && state.user && (state.user.displayName || state.user.email)) || 'Игрок';
    const bal = (typeof state !== 'undefined' && Number(state.balance)) || 0;
    const inv = (typeof state !== 'undefined' && Array.isArray(state.inventory)) ? state.inventory : [];
    const skins = inv.map(i => CATALOG_SKINS.find(s => s.id === i.skinId)).filter(Boolean);
    const invValue = skins.reduce((acc, s) => acc + (Number(s.price) || 0), 0);

    const topKnives = skins
      .filter(s => s.type === 'knife')
      .sort((a, b) => b.price - a.price)
      .slice(0, 3);

    const totalUpgrades = Math.max((typeof state !== 'undefined' && state.stats?.upgradesDone) || 0, m4Stats.upgradesTotal);
    const winsUpgrades = Math.max((typeof state !== 'undefined' && state.stats?.winsCount) || 0, m4Stats.upgradesWon);
    const winrate = totalUpgrades > 0 ? ((winsUpgrades / totalUpgrades) * 100).toFixed(1) : '0.0';
    const casesTotal = Math.max((typeof state !== 'undefined' && state.stats?.casesOpened) || 0, m4Stats.casesOpened);
    const bestSkin = CATALOG_SKINS.find(s => s.id === m4Stats.bestSkinId);

    const knivesLine = topKnives.length
      ? topKnives.map((k, idx) => `${idx + 1}. ${k.name} (${Math.floor(k.price).toLocaleString('ru-RU')} G)`).join(', ')
      : 'пока нет ножей';

    return [
      `🏆 STANDOFF CRAFT — ФЛЕКС-ОТЧЁТ`,
      `👤 Игрок: ${nick}`,
      `💰 Баланс: ${Math.floor(bal).toLocaleString('ru-RU')} G`,
      `🎒 Склад: ${skins.length} скинов (${Math.floor(invValue).toLocaleString('ru-RU')} G)`,
      `📦 Открыто кейсов: ${casesTotal}`,
      `📈 Винрейт апгрейдов: ${winrate}%`,
      `🔥 Топ-3 ножа: ${knivesLine}`,
      `💎 Рекордный дроп: ${bestSkin ? `${bestSkin.name} (${Math.floor(bestSkin.price).toLocaleString('ru-RU')} G)` : '—'}`
    ].join('\n');
  }

  /* ------------------------------------------------------------------------
   * 4. МОДАЛЬНОЕ ОКНО «ОСМОТР ОРУЖИЯ» (3D-НАКЛОН, FLOAT, БЫСТРАЯ ПРОДАЖА)
   * ------------------------------------------------------------------------ */
  let currentInspectUid = null;
  let currentInspectSkinId = null;

  function createInspectModal() {
    if (document.getElementById('scInspectModal')) return;

    const wrap = document.createElement('div');
    wrap.id = 'scInspectModal';
    wrap.style.cssText = 'display:none;position:fixed;inset:0;z-index:9995;background:rgba(3,6,13,0.88);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:16px;';
    wrap.innerHTML = `
      <div style="width:100%;max-width:460px;background:linear-gradient(165deg,#121a2d,#080c16);border:1px solid rgba(245,176,65,0.35);border-radius:22px;padding:18px;box-shadow:0 24px 60px rgba(0,0,0,0.8);color:#f8fafc;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <div>
            <div style="font-size:10px;font-weight:800;letter-spacing:0.14em;color:#fbbf24;text-transform:uppercase;">Осмотр оружия • 3D</div>
            <h3 id="scInspectTitle" style="margin:2px 0 0;font-size:17px;font-weight:900;">Skin Name</h3>
          </div>
          <button id="scInspectCloseBtn" type="button" style="width:32px;height:32px;border-radius:10px;background:#1e293b;border:none;color:#e2e8f0;font-weight:900;cursor:pointer;">✕</button>
        </div>

        <div id="scInspectStage" style="perspective:800px;background:radial-gradient(circle at 50% 45%,rgba(245,176,65,0.18),rgba(5,8,15,0.95) 75%);border:1px solid rgba(148,163,184,0.18);border-radius:18px;padding:24px 16px;display:flex;align-items:center;justify-content:center;min-height:190px;cursor:grab;user-select:none;">
          <div id="scInspectCard3D" style="transition:transform 0.12s ease-out;transform-style:preserve-3d;display:flex;align-items:center;justify-content:center;"></div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px;text-align:center;">
          <div style="background:#070b14;border:1px solid rgba(148,163,184,0.14);border-radius:12px;padding:8px;">
            <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;">Редкость</div>
            <div id="scInspectRarity" style="font-size:12px;font-weight:900;color:#fbbf24;margin-top:2px;">—</div>
          </div>
          <div style="background:#070b14;border:1px solid rgba(148,163,184,0.14);border-radius:12px;padding:8px;">
            <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;">Float</div>
            <div id="scInspectFloat" style="font-size:12px;font-weight:900;color:#34d399;margin-top:2px;font-variant-numeric:tabular-nums;">0.0000</div>
          </div>
          <div style="background:#070b14;border:1px solid rgba(148,163,184,0.14);border-radius:12px;padding:8px;">
            <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;">Цена</div>
            <div id="scInspectPrice" style="font-size:12px;font-weight:900;color:#fde047;margin-top:2px;">0 G</div>
          </div>
        </div>

        <div style="display:flex;gap:8px;margin-top:14px;">
          <button id="scInspectSellBtn" type="button" style="flex:1;padding:11px;border-radius:14px;background:linear-gradient(135deg,#34d399,#059669);border:none;color:#052e16;font-weight:900;font-size:12px;cursor:pointer;">💰 Быстрая продажа</button>
          <button id="scInspectStatsBtn" type="button" style="padding:11px 14px;border-radius:14px;background:#1e293b;border:1px solid rgba(245,176,65,0.35);color:#fde68a;font-weight:800;font-size:12px;cursor:pointer;">📊 Стата</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    const stage = document.getElementById('scInspectStage');
    const card3d = document.getElementById('scInspectCard3D');

    function applyTilt(clientX, clientY) {
      const rect = stage.getBoundingClientRect();
      const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      card3d.style.transform = `rotateY(${nx * 24}deg) rotateX(${-ny * 20}deg) scale(1.06)`;
    }

    stage.addEventListener('pointermove', (e) => applyTilt(e.clientX, e.clientY));
    stage.addEventListener('pointerleave', () => { card3d.style.transform = 'rotateY(0deg) rotateX(0deg) scale(1)'; });

    document.getElementById('scInspectCloseBtn').addEventListener('click', () => {
      wrap.style.display = 'none';
    });
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) wrap.style.display = 'none';
    });

    document.getElementById('scInspectSellBtn').addEventListener('click', () => {
      if (currentInspectUid && typeof window.sellInventoryItem === 'function') {
        window.sellInventoryItem(currentInspectUid);
        wrap.style.display = 'none';
      } else {
        if (typeof window.showToast === 'function') window.showToast('Продавать можно скины со своего склада', 'info');
      }
    });

    document.getElementById('scInspectStatsBtn').addEventListener('click', () => {
      wrap.style.display = 'none';
      openStatsModal();
    });
  }

  window.openInspectModal = function openInspectModal(skinId, uid = null) {
    createInspectModal();
    const skin = CATALOG_SKINS.find(s => s.id === skinId);
    if (!skin) return;

    currentInspectSkinId = skin.id;
    currentInspectUid = uid;

    const rarInfo = (typeof RARITIES !== 'undefined' && RARITIES[skin.rarity]) || { label: skin.rarity, color: '#fbbf24' };
    const floatVal = (Math.random() * (skin.rarity === 'nameless' || skin.rarity === 'arcane' ? 0.065 : 0.42) + 0.001).toFixed(4);

    document.getElementById('scInspectTitle').textContent = skin.name;
    document.getElementById('scInspectRarity').textContent = rarInfo.label;
    document.getElementById('scInspectRarity').style.color = rarInfo.color;
    document.getElementById('scInspectFloat').textContent = floatVal;
    document.getElementById('scInspectPrice').textContent = `${Math.floor(skin.price).toLocaleString('ru-RU')} G`;

    const svgRenderer = (typeof window.renderSkinSvg === 'function') ? window.renderSkinSvg : renderSkinSvg;
    document.getElementById('scInspectCard3D').innerHTML = svgRenderer(skin, 'w-56 h-32');

    const sellBtn = document.getElementById('scInspectSellBtn');
    sellBtn.style.opacity = uid ? '1' : '0.45';
    sellBtn.textContent = uid ? `💰 Продать за ${Math.floor(skin.price).toLocaleString('ru-RU')} G` : 'Только просмотр (не на складе)';

    document.getElementById('scInspectModal').style.display = 'flex';
  };

  // Добавляем кнопку «🔍» и двойной клик на карточки склада и каталога
  function attachInspectTriggers() {
    if (typeof state !== 'undefined' && Array.isArray(state.inventory)) {
      const invCards = document.querySelectorAll('#inventoryGrid > div.skin-card');
      invCards.forEach((card, idx) => {
        const item = state.inventory[idx];
        if (!item || card.dataset.m4InspectBound) return;
        card.dataset.m4InspectBound = '1';
        card.addEventListener('dblclick', () => window.openInspectModal(item.skinId, item.uid));

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = '🔍';
        btn.title = 'Осмотр 3D';
        btn.style.cssText = 'position:absolute;top:6px;left:6px;width:24px;height:24px;border-radius:8px;background:rgba(9,13,22,0.85);border:1px solid rgba(245,176,65,0.45);color:#fde68a;font-size:11px;cursor:pointer;z-index:2;';
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          window.openInspectModal(item.skinId, item.uid);
        });
        card.appendChild(btn);
      });
    }

    const catCards = document.querySelectorAll('#fullCatalogGrid > div.skin-card');
    catCards.forEach((card, idx) => {
      const sk = CATALOG_SKINS[idx];
      if (!sk || card.dataset.m4CatInspectBound) return;
      card.dataset.m4CatInspectBound = '1';
      card.addEventListener('dblclick', () => window.openInspectModal(sk.id, null));
    });
  }

  /* ------------------------------------------------------------------------
   * 5. ЕЖЕДНЕВНЫЙ БОНУС («🎁 Бонус» В ШАПКЕ + МИНИ-РУЛЕТКА + ТАЙМЕР)
   * ------------------------------------------------------------------------ */
  const BONUS_PRIZES = [
    { label: '250 G', gold: 250, color: '#94a3b8' },
    { label: '750 G', gold: 750, color: '#38bdf8' },
    { label: '1 500 G', gold: 1500, color: '#34d399' },
    { label: '3 500 G', gold: 3500, color: '#a855f7' },
    { label: '7 500 G', gold: 7500, color: '#ec4899' },
    { label: '15 000 G', gold: 15000, color: '#fde047' },
    { label: 'Редкий скин', skinRarity: 'arcane', color: '#ef4444' }
  ];

  function createBonusModal() {
    if (document.getElementById('scBonusModal')) return;

    const wrap = document.createElement('div');
    wrap.id = 'scBonusModal';
    wrap.style.cssText = 'display:none;position:fixed;inset:0;z-index:9996;background:rgba(3,6,13,0.88);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:16px;';
    wrap.innerHTML = `
      <div style="width:100%;max-width:420px;background:linear-gradient(165deg,#121a2d,#080c16);border:1px solid rgba(245,176,65,0.45);border-radius:22px;padding:18px;box-shadow:0 24px 60px rgba(0,0,0,0.8);color:#f8fafc;text-align:center;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 style="margin:0;font-size:17px;font-weight:900;color:#fde047;">🎁 Ежедневный бонус</h3>
          <button id="scBonusCloseBtn" type="button" style="width:30px;height:30px;border-radius:10px;background:#1e293b;border:none;color:#e2e8f0;font-weight:900;cursor:pointer;">✕</button>
        </div>
        <p style="margin:0 0 12px;font-size:12px;color:#94a3b8;">Крутите мини-рулетку раз в 24 часа: от 250 G до 15 000 G или Arcane-скин!</p>
        <div id="scBonusStrip" style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:14px;"></div>
        <div id="scBonusTimer" style="font-size:12px;font-weight:800;color:#34d399;margin-bottom:12px;">Готово к получению!</div>
        <button id="scBonusSpinBtn" type="button" style="width:100%;padding:12px;border-radius:14px;background:linear-gradient(135deg,#fde047,#f59e0b);border:none;color:#090d16;font-weight:900;font-size:13px;cursor:pointer;">Забрать бонус</button>
      </div>
    `;
    document.body.appendChild(wrap);

    document.getElementById('scBonusCloseBtn').addEventListener('click', () => { wrap.style.display = 'none'; });
    wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.style.display = 'none'; });

    const strip = document.getElementById('scBonusStrip');
    strip.innerHTML = BONUS_PRIZES.map((p, idx) => `
      <div id="scBonusCell_${idx}" style="padding:10px 6px;border-radius:12px;background:#070b14;border:1px solid ${p.color}55;font-size:11px;font-weight:900;color:${p.color};">${p.label}</div>
    `).join('');

    document.getElementById('scBonusSpinBtn').addEventListener('click', () => {
      const now = Date.now();
      const last = Number(localStorage.getItem(BONUS_COOLDOWN_KEY) || 0);
      const dayMs = 24 * 60 * 60 * 1000;
      if (now - last < dayMs) {
        if (typeof window.showToast === 'function') window.showToast('Бонус ещё не готов, подождите таймер', 'info');
        return;
      }

      const spinBtn = document.getElementById('scBonusSpinBtn');
      spinBtn.disabled = true;

      const winIdx = Math.floor(Math.random() * BONUS_PRIZES.length);
      let step = 0;
      const totalSteps = 18 + winIdx;
      const timer = setInterval(() => {
        BONUS_PRIZES.forEach((_, i) => {
          const el = document.getElementById(`scBonusCell_${i}`);
          if (el) el.style.boxShadow = i === step % BONUS_PRIZES.length ? '0 0 16px #fde047' : 'none';
        });
        if (typeof SoundFX !== 'undefined' && SoundFX.caseTick) SoundFX.caseTick();
        step++;
        if (step > totalSteps) {
          clearInterval(timer);
          localStorage.setItem(BONUS_COOLDOWN_KEY, String(Date.now()));
          const prize = BONUS_PRIZES[winIdx];

          if (typeof state !== 'undefined') {
            if (prize.gold) {
              state.balance = (Number(state.balance) || 0) + prize.gold;
              if (typeof window.showToast === 'function') window.showToast(`Ежедневный бонус: +${prize.gold.toLocaleString('ru-RU')} G!`, 'win');
            } else {
              const pool = CATALOG_SKINS.filter(s => s.rarity === 'arcane');
              const sk = pool[Math.floor(Math.random() * pool.length)] || CATALOG_SKINS[CATALOG_SKINS.length - 1];
              state.inventory.push({ uid: `m4_bonus_${Date.now()}`, skinId: sk.id });
              recordSkinInStats(sk);
              if (typeof window.showToast === 'function') window.showToast(`Бонус-скин: ${sk.name}!`, 'win');
            }
            if (typeof saveState === 'function') saveState();
            if (typeof renderHeader === 'function') renderHeader();
            if (typeof window.renderInventory === 'function') window.renderInventory();
          }
          updateBonusTimerLabel();
        }
      }, 85);
    });
  }

  function updateBonusTimerLabel() {
    const el = document.getElementById('scBonusTimer');
    const btn = document.getElementById('scBonusSpinBtn');
    if (!el || !btn) return;
    const last = Number(localStorage.getItem(BONUS_COOLDOWN_KEY) || 0);
    const rem = 24 * 60 * 60 * 1000 - (Date.now() - last);
    if (rem <= 0) {
      el.textContent = 'Готово к получению!';
      el.style.color = '#34d399';
      btn.disabled = false;
    } else {
      const h = Math.floor(rem / 3600000);
      const m = Math.floor((rem % 3600000) / 60000);
      el.textContent = `Следующий бонус через ${h}ч ${m}м`;
      el.style.color = '#fbbf24';
      btn.disabled = true;
    }
  }

  /* ------------------------------------------------------------------------
   * 6. ПАНЕЛЬ ЛИЧНОЙ СТАТИСТИКИ И ФЛЕКС-ОТЧЁТ
   * ------------------------------------------------------------------------ */
  function createStatsModal() {
    if (document.getElementById('scStatsModal')) return;

    const wrap = document.createElement('div');
    wrap.id = 'scStatsModal';
    wrap.style.cssText = 'display:none;position:fixed;inset:0;z-index:9996;background:rgba(3,6,13,0.88);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:16px;';
    wrap.innerHTML = `
      <div style="width:100%;max-width:460px;background:linear-gradient(165deg,#121a2d,#080c16);border:1px solid rgba(52,211,153,0.4);border-radius:22px;padding:18px;box-shadow:0 24px 60px rgba(0,0,0,0.8);color:#f8fafc;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:17px;font-weight:900;color:#34d399;">📊 Личная статистика</h3>
          <button id="scStatsCloseBtn" type="button" style="width:30px;height:30px;border-radius:10px;background:#1e293b;border:none;color:#e2e8f0;font-weight:900;cursor:pointer;">✕</button>
        </div>
        <pre id="scStatsPreview" style="white-space:pre-wrap;background:#060912;border:1px solid rgba(148,163,184,0.2);border-radius:14px;padding:12px;font-size:11px;line-height:1.5;color:#e2e8f0;margin:0 0 12px;font-family:Inter,system-ui,sans-serif;"></pre>
        <button id="scCopyStatsBtn" type="button" style="width:100%;padding:12px;border-radius:14px;background:linear-gradient(135deg,#34d399,#059669);border:none;color:#052e16;font-weight:900;font-size:12px;cursor:pointer;">📋 Скопировать статистику для чата</button>
      </div>
    `;
    document.body.appendChild(wrap);

    document.getElementById('scStatsCloseBtn').addEventListener('click', () => { wrap.style.display = 'none'; });
    wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.style.display = 'none'; });

    document.getElementById('scCopyStatsBtn').addEventListener('click', async () => {
      const txt = buildFlexReportText();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(txt);
        } else {
          const ta = document.createElement('textarea');
          ta.value = txt;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        if (typeof window.showToast === 'function') window.showToast('Флекс-отчёт скопирован в буфер!', 'info');
      } catch (_e) {
        if (typeof window.showToast === 'function') window.showToast('Не удалось скопировать отчёт', 'err');
      }
    });
  }

  function openStatsModal() {
    createStatsModal();
    document.getElementById('scStatsPreview').textContent = buildFlexReportText();
    document.getElementById('scStatsModal').style.display = 'flex';
  }

  /* ------------------------------------------------------------------------
   * 7. КНОПКА «🎁 Бонус» В ШАПКЕ И ПЕРЕРИСОВКА БЕЗ САЛЮТА
   * ------------------------------------------------------------------------ */
  function injectHeaderBonusButton() {
    if (document.getElementById('scHeaderBonusBtn')) return;
    const headerRight = document.querySelector('header .flex.items-center.gap-1\\.5.min-w-0');
    if (!headerRight) return;

    const bonusBtn = document.createElement('button');
    bonusBtn.id = 'scHeaderBonusBtn';
    bonusBtn.type = 'button';
    bonusBtn.textContent = '🎁 Бонус';
    bonusBtn.className = 'px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 font-black text-[11px] shrink-0 whitespace-nowrap active:scale-95 transition';
    bonusBtn.addEventListener('click', () => {
      createBonusModal();
      updateBonusTimerLabel();
      document.getElementById('scBonusModal').style.display = 'flex';
    });

    headerRight.insertBefore(bonusBtn, headerRight.firstChild);
  }

  injectHeaderBonusButton();
  createInspectModal();
  createBonusModal();
  createStatsModal();

  try {
    if (typeof renderHeader === 'function') renderHeader();
    if (typeof renderArena === 'function') renderArena();
    if (typeof window.renderCasesGrid === 'function') window.renderCasesGrid();
    if (typeof window.renderInventory === 'function') window.renderInventory();
    if (typeof renderFullCatalog === 'function') renderFullCatalog();
  } catch (_e) {}

  attachInspectTriggers();
  setInterval(attachInspectTriggers, 1200);

  console.log(`[StandoffCraft] Module #4 loaded: +${addedM4Skins.length} skins, +10 cases, 3D Inspect, Daily Bonus & Flex Stats ready.`);
})();