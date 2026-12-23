/* ============================================================================
 * STANDOFF YOU — МОДУЛЬ №3 (module3.js)
 * Эксклюзивная коллекция именных скинов (120+ вручную прописанных объектов)
 * и расширение админ-панели «Абьюз».
 * Подключается ПОСЛЕ module2.js. Без чата, без ботов и без салюта при старте.
 * ============================================================================ */
(function StandoffYouModule3() {
  'use strict';

  if (typeof CATALOG_SKINS === 'undefined' || !Array.isArray(CATALOG_SKINS)) return;

  const existingIds = new Set(CATALOG_SKINS.map(s => s.id));

  /* ------------------------------------------------------------------------
   * 1. ЭКСКЛЮЗИВНАЯ КОЛЛЕКЦИЯ ИМЕННЫХ СКИНОВ (124 ВРУЧНУЮ ПРОПИСАННЫХ)
   * ------------------------------------------------------------------------ */
  const NAMED_SKINS = [
    // --- KARAMBIT ---
    { id: 'm3_karambit_gold', name: 'Karambit "Gold"', type: 'knife', rarity: 'nameless', price: 3350000 },
    { id: 'm3_karambit_dragon_glass', name: 'Karambit "Dragon Glass"', type: 'knife', rarity: 'nameless', price: 3080000 },
    { id: 'm3_karambit_gold_royale', name: 'Karambit "Gold Royale"', type: 'knife', rarity: 'nameless', price: 3250000 },
    { id: 'm3_karambit_obsidian_crown', name: 'Karambit "Obsidian Crown"', type: 'knife', rarity: 'nameless', price: 2790000 },
    { id: 'm3_karambit_nebula_rift', name: 'Karambit "Nebula Rift"', type: 'knife', rarity: 'nameless', price: 2610000 },
    { id: 'm3_karambit_solaris_halo', name: 'Karambit "Solaris Halo"', type: 'knife', rarity: 'nameless', price: 3120000 },
    { id: 'm3_karambit_emerald_fang', name: 'Karambit "Emerald Fang"', type: 'knife', rarity: 'arcane', price: 980000 },
    { id: 'm3_karambit_inferno_claw', name: 'Karambit "Inferno Claw"', type: 'knife', rarity: 'arcane', price: 890000 },
    { id: 'm3_karambit_cyber_edge', name: 'Karambit "Cyber Edge"', type: 'knife', rarity: 'arcane', price: 760000 },
    { id: 'm3_karambit_crimson_vow', name: 'Karambit "Crimson Vow"', type: 'knife', rarity: 'arcane', price: 640000 },
    { id: 'm3_karambit_prism_soul', name: 'Karambit "Prism Soul"', type: 'knife', rarity: 'arcane', price: 815000 },
    { id: 'm3_karambit_frost_bite', name: 'Karambit "Frost Bite"', type: 'knife', rarity: 'legendary', price: 42000 },
    { id: 'm3_karambit_kitsune_claw', name: 'Karambit "Kitsune Claw"', type: 'knife', rarity: 'legendary', price: 36500 },

    // --- M9 BAYONET ---
    { id: 'm3_m9_ancient', name: 'M9 Bayonet "Ancient"', type: 'knife', rarity: 'nameless', price: 2590000 },
    { id: 'm3_m9_ancient_relic', name: 'M9 Bayonet "Ancient Relic"', type: 'knife', rarity: 'nameless', price: 2480000 },
    { id: 'm3_m9_solaris_blade', name: 'M9 Bayonet "Solaris Blade"', type: 'knife', rarity: 'nameless', price: 2290000 },
    { id: 'm3_m9_nebula_executioner', name: 'M9 Bayonet "Nebula Executioner"', type: 'knife', rarity: 'nameless', price: 2710000 },
    { id: 'm3_m9_dragon_glass_prime', name: 'M9 Bayonet "Dragon Glass Prime"', type: 'knife', rarity: 'arcane', price: 920000 },
    { id: 'm3_m9_wraith_steel', name: 'M9 Bayonet "Wraith Steel"', type: 'knife', rarity: 'arcane', price: 785000 },
    { id: 'm3_m9_cobalt_strike', name: 'M9 Bayonet "Cobalt Strike"', type: 'knife', rarity: 'arcane', price: 615000 },
    { id: 'm3_m9_crimson_fang', name: 'M9 Bayonet "Crimson Fang"', type: 'knife', rarity: 'arcane', price: 695000 },
    { id: 'm3_m9_jade_sentinel', name: 'M9 Bayonet "Jade Sentinel"', type: 'knife', rarity: 'legendary', price: 38000 },
    { id: 'm3_m9_phoenix_ash', name: 'M9 Bayonet "Phoenix Ash"', type: 'knife', rarity: 'legendary', price: 31500 },
    { id: 'm3_m9_nightfall_ops', name: 'M9 Bayonet "Nightfall Ops"', type: 'knife', rarity: 'epic', price: 9800 },

    // --- BUTTERFLY ---
    { id: 'm3_butterfly_legacy', name: 'Butterfly "Legacy"', type: 'knife', rarity: 'nameless', price: 2640000 },
    { id: 'm3_butterfly_legacy_gold', name: 'Butterfly "Legacy Gold"', type: 'knife', rarity: 'nameless', price: 2560000 },
    { id: 'm3_butterfly_starfall_nova', name: 'Butterfly "Starfall Nova"', type: 'knife', rarity: 'nameless', price: 2180000 },
    { id: 'm3_butterfly_dragon_wing', name: 'Butterfly "Dragon Wing"', type: 'knife', rarity: 'arcane', price: 870000 },
    { id: 'm3_butterfly_neon_flip', name: 'Butterfly "Neon Flip"', type: 'knife', rarity: 'arcane', price: 720000 },
    { id: 'm3_butterfly_venom_edge', name: 'Butterfly "Venom Edge"', type: 'knife', rarity: 'arcane', price: 540000 },
    { id: 'm3_butterfly_inferno_wing', name: 'Butterfly "Inferno Wing"', type: 'knife', rarity: 'arcane', price: 830000 },
    { id: 'm3_butterfly_emerald_flare', name: 'Butterfly "Emerald Flare"', type: 'knife', rarity: 'arcane', price: 660000 },
    { id: 'm3_butterfly_prism_shard', name: 'Butterfly "Prism Shard"', type: 'knife', rarity: 'legendary', price: 34500 },
    { id: 'm3_butterfly_arctic_wing', name: 'Butterfly "Arctic Wing"', type: 'knife', rarity: 'legendary', price: 27900 },
    { id: 'm3_butterfly_carbon_x', name: 'Butterfly "Carbon X"', type: 'knife', rarity: 'epic', price: 8600 },

    // --- KUNAI ---
    { id: 'm3_kunai_poison', name: 'Kunai "Poison"', type: 'knife', rarity: 'nameless', price: 1960000 },
    { id: 'm3_kunai_poison_viper', name: 'Kunai "Poison Viper"', type: 'knife', rarity: 'nameless', price: 1890000 },
    { id: 'm3_kunai_crimson_shuriken', name: 'Kunai "Crimson Shuriken"', type: 'knife', rarity: 'arcane', price: 695000 },
    { id: 'm3_kunai_astral_needle', name: 'Kunai "Astral Needle"', type: 'knife', rarity: 'arcane', price: 530000 },
    { id: 'm3_kunai_gold_fang', name: 'Kunai "Gold Fang"', type: 'knife', rarity: 'arcane', price: 610000 },
    { id: 'm3_kunai_shadow_shinobi', name: 'Kunai "Shadow Shinobi"', type: 'knife', rarity: 'legendary', price: 26400 },
    { id: 'm3_kunai_eclipse_shard', name: 'Kunai "Eclipse Shard"', type: 'knife', rarity: 'legendary', price: 29400 },
    { id: 'm3_kunai_emerald_spike', name: 'Kunai "Emerald Spike"', type: 'knife', rarity: 'epic', price: 7400 },
    { id: 'm3_kunai_titan_steel', name: 'Kunai "Titan Steel"', type: 'knife', rarity: 'rare', price: 1950 },

    // --- SCORPION ---
    { id: 'm3_scorpion_cold_flame_x', name: 'Scorpion "Cold Flame X"', type: 'knife', rarity: 'nameless', price: 1970000 },
    { id: 'm3_scorpion_gold_crest', name: 'Scorpion "Gold Crest"', type: 'knife', rarity: 'nameless', price: 1860000 },
    { id: 'm3_scorpion_magma_tail', name: 'Scorpion "Magma Tail"', type: 'knife', rarity: 'arcane', price: 655000 },
    { id: 'm3_scorpion_cyber_sting', name: 'Scorpion "Cyber Sting"', type: 'knife', rarity: 'arcane', price: 495000 },
    { id: 'm3_scorpion_void_stinger', name: 'Scorpion "Void Stinger"', type: 'knife', rarity: 'arcane', price: 575000 },
    { id: 'm3_scorpion_amber_fang', name: 'Scorpion "Amber Fang"', type: 'knife', rarity: 'legendary', price: 25100 },
    { id: 'm3_scorpion_onyx_shell', name: 'Scorpion "Onyx Shell"', type: 'knife', rarity: 'epic', price: 6800 },
    { id: 'm3_scorpion_glacier_pin', name: 'Scorpion "Glacier Pin"', type: 'knife', rarity: 'rare', price: 1780 },

    // --- TANTO ---
    { id: 'm3_tanto_yakuza', name: 'Tanto "Yakuza"', type: 'knife', rarity: 'nameless', price: 2210000 },
    { id: 'm3_tanto_yakuza_gold', name: 'Tanto "Yakuza Gold"', type: 'knife', rarity: 'nameless', price: 2120000 },
    { id: 'm3_tanto_katana_eclipse', name: 'Tanto "Katana Eclipse"', type: 'knife', rarity: 'arcane', price: 710000 },
    { id: 'm3_tanto_blood_moon', name: 'Tanto "Blood Moon"', type: 'knife', rarity: 'arcane', price: 515000 },
    { id: 'm3_tanto_aurora_edge', name: 'Tanto "Aurora Edge"', type: 'knife', rarity: 'arcane', price: 635000 },
    { id: 'm3_tanto_jade_samurai', name: 'Tanto "Jade Samurai"', type: 'knife', rarity: 'legendary', price: 28900 },
    { id: 'm3_tanto_cyber_ronin', name: 'Tanto "Cyber Ronin"', type: 'knife', rarity: 'legendary', price: 31800 },
    { id: 'm3_tanto_pulse_edge', name: 'Tanto "Pulse Edge"', type: 'knife', rarity: 'epic', price: 7900 },
    { id: 'm3_tanto_chrome_guard', name: 'Tanto "Chrome Guard"', type: 'knife', rarity: 'rare', price: 2100 },

    // --- DUAL DAGGERS ---
    { id: 'm3_daggers_harmony', name: 'Dual Daggers "Harmony"', type: 'knife', rarity: 'nameless', price: 1990000 },
    { id: 'm3_daggers_harmony_prime', name: 'Dual Daggers "Harmony Prime"', type: 'knife', rarity: 'nameless', price: 1840000 },
    { id: 'm3_daggers_gold_mirage', name: 'Dual Daggers "Gold Mirage"', type: 'knife', rarity: 'nameless', price: 1930000 },
    { id: 'm3_daggers_twin_inferno', name: 'Dual Daggers "Twin Inferno"', type: 'knife', rarity: 'arcane', price: 620000 },
    { id: 'm3_daggers_nebula_pair', name: 'Dual Daggers "Nebula Pair"', type: 'knife', rarity: 'arcane', price: 475000 },
    { id: 'm3_daggers_emerald_twins', name: 'Dual Daggers "Emerald Twins"', type: 'knife', rarity: 'arcane', price: 540000 },
    { id: 'm3_daggers_volt_fangs', name: 'Dual Daggers "Volt Fangs"', type: 'knife', rarity: 'legendary', price: 23800 },
    { id: 'm3_daggers_stealth_duo', name: 'Dual Daggers "Stealth Duo"', type: 'knife', rarity: 'epic', price: 6500 },
    { id: 'm3_daggers_cobalt_twin', name: 'Dual Daggers "Cobalt Twin"', type: 'knife', rarity: 'rare', price: 1650 },

    // --- KUKRI ---
    { id: 'm3_kukri_imperial_gold', name: 'Kukri "Imperial Gold"', type: 'knife', rarity: 'nameless', price: 2040000 },
    { id: 'm3_kukri_dragon_cleaver', name: 'Kukri "Dragon Cleaver"', type: 'knife', rarity: 'arcane', price: 675000 },
    { id: 'm3_kukri_toxic_jungle', name: 'Kukri "Toxic Jungle"', type: 'knife', rarity: 'arcane', price: 485000 },
    { id: 'm3_kukri_crimson_reaper', name: 'Kukri "Crimson Reaper"', type: 'knife', rarity: 'arcane', price: 595000 },
    { id: 'm3_kukri_valkyrie_arc', name: 'Kukri "Valkyrie Arc"', type: 'knife', rarity: 'legendary', price: 26200 },
    { id: 'm3_kukri_star_cleaver', name: 'Kukri "Star Cleaver"', type: 'knife', rarity: 'legendary', price: 27500 },
    { id: 'm3_kukri_obsidian_hook', name: 'Kukri "Obsidian Hook"', type: 'knife', rarity: 'epic', price: 7100 },

    // --- FANG ---
    { id: 'm3_fang_hydra_gold', name: 'Fang "Hydra Gold"', type: 'knife', rarity: 'nameless', price: 1790000 },
    { id: 'm3_fang_crimson_bite', name: 'Fang "Crimson Bite"', type: 'knife', rarity: 'arcane', price: 590000 },
    { id: 'm3_fang_dragon_tooth', name: 'Fang "Dragon Tooth"', type: 'knife', rarity: 'arcane', price: 645000 },
    { id: 'm3_fang_aurora_tooth', name: 'Fang "Aurora Tooth"', type: 'knife', rarity: 'legendary', price: 22900 },
    { id: 'm3_fang_cobalt_bite', name: 'Fang "Cobalt Bite"', type: 'knife', rarity: 'legendary', price: 24900 },
    { id: 'm3_fang_cyber_claw', name: 'Fang "Cyber Claw"', type: 'knife', rarity: 'epic', price: 6200 },

    // --- STING ---
    { id: 'm3_sting_solaris_needle', name: 'Sting "Solaris Needle"', type: 'knife', rarity: 'nameless', price: 1720000 },
    { id: 'm3_sting_venom_spike', name: 'Sting "Venom Spike"', type: 'knife', rarity: 'arcane', price: 550000 },
    { id: 'm3_sting_plasma_tip', name: 'Sting "Plasma Tip"', type: 'knife', rarity: 'legendary', price: 21400 },
    { id: 'm3_sting_amber_spark', name: 'Sting "Amber Spark"', type: 'knife', rarity: 'legendary', price: 22300 },
    { id: 'm3_sting_phantom_gray', name: 'Sting "Phantom Gray"', type: 'knife', rarity: 'epic', price: 5900 },
    { id: 'm3_sting_emerald_dart', name: 'Sting "Emerald Dart"', type: 'knife', rarity: 'epic', price: 6400 },

    // --- GLOVES ---
    { id: 'm3_gloves_burning_fists', name: 'Gloves "Burning Fists"', type: 'glove', rarity: 'nameless', price: 2890000 },
    { id: 'm3_gloves_phoenix_gold_x', name: 'Gloves "Phoenix Gold X"', type: 'glove', rarity: 'nameless', price: 2650000 },
    { id: 'm3_gloves_dragon_scale', name: 'Gloves "Dragon Scale"', type: 'glove', rarity: 'nameless', price: 2510000 },
    { id: 'm3_gloves_champion_pro', name: 'Gloves "Champion Pro"', type: 'glove', rarity: 'arcane', price: 960000 },
    { id: 'm3_gloves_nebula_wraps', name: 'Gloves "Nebula Wraps"', type: 'glove', rarity: 'arcane', price: 810000 },
    { id: 'm3_gloves_emerald_knuckles', name: 'Gloves "Emerald Knuckles"', type: 'glove', rarity: 'arcane', price: 670000 },
    { id: 'm3_gloves_cyber_gauntlets', name: 'Gloves "Cyber Gauntlets"', type: 'glove', rarity: 'arcane', price: 560000 },
    { id: 'm3_gloves_obsidian_warden', name: 'Gloves "Obsidian Warden"', type: 'glove', rarity: 'arcane', price: 745000 },
    { id: 'm3_gloves_solaris_grip', name: 'Gloves "Solaris Grip"', type: 'glove', rarity: 'arcane', price: 880000 },
    { id: 'm3_gloves_crimson_riot', name: 'Gloves "Crimson Riot"', type: 'glove', rarity: 'legendary', price: 39500 },
    { id: 'm3_gloves_arctic_recon', name: 'Gloves "Arctic Recon"', type: 'glove', rarity: 'legendary', price: 31000 },
    { id: 'm3_gloves_tactical_grip', name: 'Gloves "Tactical Grip"', type: 'glove', rarity: 'epic', price: 9200 },
    { id: 'm3_gloves_carbon_liner', name: 'Gloves "Carbon Liner"', type: 'glove', rarity: 'rare', price: 2400 },

    // --- AKR ---
    { id: 'm3_akr_treasure_hunter', name: 'AKR "Treasure Hunter"', type: 'rifle', rarity: 'nameless', price: 1820000 },
    { id: 'm3_akr_treasure_hunter_x', name: 'AKR "Treasure Hunter X"', type: 'rifle', rarity: 'nameless', price: 1640000 },
    { id: 'm3_akr_gold_citadel', name: 'AKR "Gold Citadel"', type: 'rifle', rarity: 'nameless', price: 1750000 },
    { id: 'm3_akr_dragon_emperor', name: 'AKR "Dragon Emperor"', type: 'rifle', rarity: 'arcane', price: 740000 },
    { id: 'm3_akr_necromancer_prime', name: 'AKR "Necromancer Prime"', type: 'rifle', rarity: 'arcane', price: 580000 },
    { id: 'm3_akr_cyber_ak', name: 'AKR "Cyber AK"', type: 'rifle', rarity: 'arcane', price: 340000 },
    { id: 'm3_akr_phantom_king', name: 'AKR "Phantom King"', type: 'rifle', rarity: 'arcane', price: 690000 },
    { id: 'm3_akr_sport_v3', name: 'AKR "Sport V3"', type: 'rifle', rarity: 'legendary', price: 24500 },
    { id: 'm3_akr_magma_core', name: 'AKR "Magma Core"', type: 'rifle', rarity: 'legendary', price: 28100 },
    { id: 'm3_akr_inferno_bolt', name: 'AKR "Inferno Bolt"', type: 'rifle', rarity: 'epic', price: 6900 },
    { id: 'm3_akr_emerald_rail', name: 'AKR "Emerald Rail"', type: 'rifle', rarity: 'rare', price: 1850 },
    { id: 'm3_akr_school_edition', name: 'AKR "School Edition"', type: 'rifle', rarity: 'uncommon', price: 390 },

    // --- M4 & M4A1 ---
    { id: 'm3_m4_samurai_god', name: 'M4 "Samurai God"', type: 'rifle', rarity: 'nameless', price: 1580000 },
    { id: 'm3_m4a1_phantom_suppressor', name: 'M4A1 "Phantom Suppressor"', type: 'rifle', rarity: 'arcane', price: 790000 },
    { id: 'm3_m4a1_gold_whisper', name: 'M4A1 "Gold Whisper"', type: 'rifle', rarity: 'arcane', price: 610000 },
    { id: 'm3_m4_nebula_carbine', name: 'M4 "Nebula Carbine"', type: 'rifle', rarity: 'arcane', price: 385000 },
    { id: 'm3_m4a1_apex_zero', name: 'M4A1 "Apex Zero"', type: 'rifle', rarity: 'arcane', price: 720000 },
    { id: 'm3_m4a1_cryo_stealth', name: 'M4A1 "Cryo Stealth"', type: 'rifle', rarity: 'legendary', price: 26800 },
    { id: 'm3_m4a1_nova_whisper', name: 'M4A1 "Nova Whisper"', type: 'rifle', rarity: 'legendary', price: 29700 },
    { id: 'm3_m4_cyber_sentinel', name: 'M4 "Cyber Sentinel"', type: 'rifle', rarity: 'legendary', price: 25600 },
    { id: 'm3_m4_obsidian_mk', name: 'M4 "Obsidian MK"', type: 'rifle', rarity: 'epic', price: 7300 },
    { id: 'm3_m4a1_cobalt_ops', name: 'M4A1 "Cobalt Ops"', type: 'rifle', rarity: 'rare', price: 2050 },
    { id: 'm3_m4_cadet_line', name: 'M4 "Cadet Line"', type: 'rifle', rarity: 'uncommon', price: 440 },

    // --- AWM ---
    { id: 'm3_awm_genesis', name: 'AWM "Genesis"', type: 'sniper', rarity: 'nameless', price: 2150000 },
    { id: 'm3_awm_genesis_overlord', name: 'AWM "Genesis Overlord"', type: 'sniper', rarity: 'nameless', price: 1920000 },
    { id: 'm3_awm_phoenix_lance', name: 'AWM "Phoenix Lance"', type: 'sniper', rarity: 'nameless', price: 2090000 },
    { id: 'm3_awm_dragon_scope', name: 'AWM "Dragon Scope"', type: 'sniper', rarity: 'arcane', price: 840000 },
    { id: 'm3_awm_treasure_hunter_pro', name: 'AWM "Treasure Hunter Pro"', type: 'sniper', rarity: 'arcane', price: 630000 },
    { id: 'm3_awm_valkyrie_shot', name: 'AWM "Valkyrie Shot"', type: 'sniper', rarity: 'arcane', price: 780000 },
    { id: 'm3_awm_sport_carbon', name: 'AWM "Sport Carbon"', type: 'sniper', rarity: 'legendary', price: 29400 },
    { id: 'm3_awm_obsidian_eye', name: 'AWM "Obsidian Eye"', type: 'sniper', rarity: 'legendary', price: 31200 },
    { id: 'm3_awm_aurora_rail', name: 'AWM "Aurora Rail"', type: 'sniper', rarity: 'epic', price: 8100 },
    { id: 'm3_awm_ice_bolt', name: 'AWM "Ice Bolt"', type: 'sniper', rarity: 'rare', price: 2280 },

    // --- DESERT EAGLE ---
    { id: 'm3_deagle_blaze_eternal', name: 'Desert Eagle "Blaze Eternal"', type: 'pistol', rarity: 'nameless', price: 1410000 },
    { id: 'm3_deagle_dragon_breath', name: 'Desert Eagle "Dragon Breath"', type: 'pistol', rarity: 'arcane', price: 520000 },
    { id: 'm3_deagle_gold_bar', name: 'Desert Eagle "Gold Bar"', type: 'pistol', rarity: 'arcane', price: 310000 },
    { id: 'm3_deagle_phantom_50', name: 'Desert Eagle "Phantom .50"', type: 'pistol', rarity: 'arcane', price: 445000 },
    { id: 'm3_deagle_cyber_magnum', name: 'Desert Eagle "Cyber Magnum"', type: 'pistol', rarity: 'legendary', price: 19500 },
    { id: 'm3_deagle_astral_hawk', name: 'Desert Eagle "Astral Hawk"', type: 'pistol', rarity: 'legendary', price: 21800 },
    { id: 'm3_deagle_crimson_heavy', name: 'Desert Eagle "Crimson Heavy"', type: 'pistol', rarity: 'epic', price: 5400 },
    { id: 'm3_deagle_emerald_slug', name: 'Desert Eagle "Emerald Slug"', type: 'pistol', rarity: 'epic', price: 5850 },
    { id: 'm3_deagle_slate_50', name: 'Desert Eagle "Slate .50"', type: 'pistol', rarity: 'rare', price: 1450 },

    // --- USP ---
    { id: 'm3_usp_genesis_silenced', name: 'USP "Genesis Silenced"', type: 'pistol', rarity: 'arcane', price: 420000 },
    { id: 'm3_usp_dragon_seal', name: 'USP "Dragon Seal"', type: 'pistol', rarity: 'arcane', price: 470000 },
    { id: 'm3_usp_neon_agent', name: 'USP "Neon Agent"', type: 'pistol', rarity: 'legendary', price: 16200 },
    { id: 'm3_usp_wraith_mark', name: 'USP "Wraith Mark"', type: 'pistol', rarity: 'legendary', price: 17400 },
    { id: 'm3_usp_emerald_match', name: 'USP "Emerald Match"', type: 'pistol', rarity: 'epic', price: 4700 },
    { id: 'm3_usp_carbon_tactical', name: 'USP "Carbon Tactical"', type: 'pistol', rarity: 'rare', price: 1220 },
    { id: 'm3_usp_glacier_ops', name: 'USP "Glacier Ops"', type: 'pistol', rarity: 'rare', price: 1340 },
    { id: 'm3_usp_desk_warrior', name: 'USP "Desk Warrior"', type: 'pistol', rarity: 'uncommon', price: 260 },

    // --- GLOCK ---
    { id: 'm3_glock_gold_rush', name: 'Glock "Gold Rush"', type: 'pistol', rarity: 'arcane', price: 365000 },
    { id: 'm3_glock_cyber_18', name: 'Glock "Cyber 18"', type: 'pistol', rarity: 'legendary', price: 14800 },
    { id: 'm3_glock_nova_burst', name: 'Glock "Nova Burst"', type: 'pistol', rarity: 'legendary', price: 15900 },
    { id: 'm3_glock_magma_slide', name: 'Glock "Magma Slide"', type: 'pistol', rarity: 'epic', price: 4100 },
    { id: 'm3_glock_toxic_spray', name: 'Glock "Toxic Spray"', type: 'pistol', rarity: 'epic', price: 4650 },
    { id: 'm3_glock_cobalt_frame', name: 'Glock "Cobalt Frame"', type: 'pistol', rarity: 'rare', price: 980 },
    { id: 'm3_glock_hall_pass', name: 'Glock "Hall Pass"', type: 'pistol', rarity: 'uncommon', price: 210 },
    { id: 'm3_glock_chalk_dust', name: 'Glock "Chalk Dust"', type: 'pistol', rarity: 'common', price: 45 }
  ];

  const addedNamedSkins = [];
  for (let i = 0; i < NAMED_SKINS.length; i++) {
    const sk = NAMED_SKINS[i];
    if (existingIds.has(sk.id)) continue;
    existingIds.add(sk.id);
    CATALOG_SKINS.push(sk);
    addedNamedSkins.push(sk);
  }
  CATALOG_SKINS.sort((a, b) => a.price - b.price);

  // Добавляем эксклюзивный кейс именных скинов, если его ещё нет
  if (typeof CASES_DATA !== 'undefined' && Array.isArray(CASES_DATA)) {
    if (!CASES_DATA.some(c => c.id === 'm3_named_legends_case')) {
      CASES_DATA.push({
        id: 'm3_named_legends_case',
        name: 'Named Legends Box',
        price: 5500,
        accent: '#f59e0b',
        desc: 'Именные ножи, перчатки и винтовки из коллекции Модуля №3',
        pool: addedNamedSkins.slice(-12).map(s => s.id)
      });
    }
  }

  /* ------------------------------------------------------------------------
   * 2. ПРОКАЧКА АДМИН-ПАНЕЛИ «АБЬЮЗ» (СЕКЦИЯ «⚡ Расширенный Абьюз»)
   * ------------------------------------------------------------------------ */
  function enhanceAbuseModal() {
    const modal = document.getElementById('abuseModal');
    if (!modal) return;
    const card = modal.querySelector('.tactical-card');
    if (!card || document.getElementById('m3ExtendedAbuseSection')) return;

    const sec = document.createElement('div');
    sec.id = 'm3ExtendedAbuseSection';
    sec.className = 'sub-panel border-amber-400/45 p-3 space-y-2.5';
    sec.innerHTML = `
      <div class="text-xs font-extrabold text-amber-300">⚡ Расширенный Абьюз (Модуль №3)</div>
      <div class="flex gap-2">
        <input id="m3SkinSearchInput" type="text" placeholder="Поиск скина в каталоге..." class="flex-1 bg-[#070a12] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white" />
        <button id="m3GiveSkinBtn" type="button" class="px-3 py-2 rounded-xl btn-emerald font-black text-[11px] shrink-0">Выдать себе на склад</button>
      </div>
      <select id="m3SkinSearchSelect" class="w-full bg-[#070a12] border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white"></select>
      <div class="grid grid-cols-2 gap-2">
        <button id="m3StormDropsBtn" type="button" class="py-2 rounded-xl bg-purple-600 text-white font-black text-[11px]">🌪 Запустить шторм дропов в LIVE</button>
        <button id="m3Give100kBtn" type="button" class="py-2 rounded-xl btn-gold font-black text-[11px]">💎 Выдать +100 000 G</button>
      </div>
    `;
    card.appendChild(sec);

    const searchInput = document.getElementById('m3SkinSearchInput');
    const selectEl = document.getElementById('m3SkinSearchSelect');

    function populateSearchSelect() {
      const q = (searchInput.value || '').trim().toLowerCase();
      const matches = CATALOG_SKINS
        .filter(s => !q || s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q))
        .slice(-120)
        .reverse();
      selectEl.innerHTML = matches
        .map(s => `<option value="${s.id}">${s.name} — ${Number(s.price).toLocaleString('ru-RU')} G (${s.rarity})</option>`)
        .join('');
    }

    populateSearchSelect();
    searchInput.addEventListener('input', populateSearchSelect);

    document.getElementById('m3GiveSkinBtn').addEventListener('click', () => {
      const skinId = selectEl.value;
      const skin = CATALOG_SKINS.find(s => s.id === skinId);
      if (!skin || typeof state === 'undefined') return;
      state.inventory.push({ uid: `m3_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, skinId: skin.id });
      if (typeof saveState === 'function') saveState();
      if (typeof renderHeader === 'function') renderHeader();
      if (typeof window.renderInventory === 'function') window.renderInventory();
      if (typeof window.showToast === 'function') window.showToast(`Выдан скин: ${skin.name}`, 'info');
    });

    document.getElementById('m3StormDropsBtn').addEventListener('click', () => {
      const knives = CATALOG_SKINS.filter(s => s.type === 'knife' && (s.rarity === 'arcane' || s.rarity === 'nameless' || s.rarity === 'legendary'));
      const pool = knives.length ? knives : CATALOG_SKINS.slice(-10);
      for (let i = 0; i < 10; i++) {
        const pick = pool[Math.floor(Math.random() * pool.length)];
        setTimeout(() => {
          if (typeof window.pushLiveDrop === 'function') window.pushLiveDrop('LIVE_STORM', pick);
          else if (typeof pushLiveDrop === 'function') pushLiveDrop('LIVE_STORM', pick);
        }, i * 160);
      }
      if (typeof window.showToast === 'function') window.showToast('Запущен шторм из 10 редких ножей в LIVE!', 'info');
    });

    document.getElementById('m3Give100kBtn').addEventListener('click', () => {
      if (typeof state === 'undefined') return;
      state.balance = (Number(state.balance) || 0) + 100000;
      if (typeof saveState === 'function') saveState();
      if (typeof renderHeader === 'function') renderHeader();
      if (typeof window.showToast === 'function') window.showToast('Начислено +100 000 G!', 'info');
    });
  }

  /* ------------------------------------------------------------------------
   * 3. ИНИЦИАЛИЗАЦИЯ БЕЗ САЛЮТА ПРИ СТАРТЕ
   * ------------------------------------------------------------------------ */
  enhanceAbuseModal();

  try {
    if (typeof renderHeader === 'function') renderHeader();
    if (typeof renderArena === 'function') renderArena();
    if (typeof window.renderCasesGrid === 'function') window.renderCasesGrid();
    if (typeof renderFullCatalog === 'function') renderFullCatalog();
  } catch (_e) {}

  console.log(`[StandoffYou] Module #3 loaded: +${addedNamedSkins.length} named skins & extended abuse ready (no chat/bots).`);
})();