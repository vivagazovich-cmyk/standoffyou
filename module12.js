(() => {
  'use strict';

  const PATCH_VERSION = '1.2.0';
  const PATCH_NAME = 'Winter Shine';
  const STATTRACK_MULT = 1.6;

  const RARITIES = {
    common: { id: 'common', label: 'Common', labelRu: 'Обычный', color: '#b0c3d9', order: 1 },
    uncommon: { id: 'uncommon', label: 'Uncommon', labelRu: 'Необычный', color: '#5e98d9', order: 2 },
    rare: { id: 'rare', label: 'Rare', labelRu: 'Редкий', color: '#4b69ff', order: 3 },
    epic: { id: 'epic', label: 'Epic', labelRu: 'Эпический', color: '#8847ff', order: 4 },
    legendary: { id: 'legendary', label: 'Legendary', labelRu: 'Легендарный', color: '#d32ce6', order: 5 },
    arcane: { id: 'arcane', label: 'Arcane', labelRu: 'Аркана', color: '#eb4b4b', order: 6 },
    nameless: { id: 'nameless', label: 'Nameless', labelRu: 'Безымянный', color: '#f5c518', order: 7 }
  };

  const PATTERN_PRESETS = [
    'Standard',
    'Frost Peak',
    'Blue Gem',
    'Gold Vein',
    'Carbon Core',
    'Crimson Wave',
    'Emerald Edge',
    'Shadow Mesh',
    'Solar Flare',
    'Void Pulse'
  ];

  // Tuple format: [weapon, skin, rarity, price, collection, isNew]
  const WEAPON_TUPLES = [
    // --- PISTOLS (7): G22, USP, P350, F/S, TEC-9, Desert Eagle, Berettas ---
    ['G22', 'Pixel Camo', 'common', 3, 'Origin', false],
    ['G22', 'Yellow Line', 'common', 4, 'Furious', false],
    ['G22', 'Pattern', 'uncommon', 7, 'Rival', false],
    ['G22', 'Carbon', 'uncommon', 10, 'Empire', false],
    ['G22', 'Scale', 'rare', 22, 'Scorpion', false],
    ['G22', 'Monster', 'rare', 32, 'Revenge', false],
    ['G22', 'Starfall', 'rare', 38, 'Fable', false],
    ['G22', 'Nest', 'epic', 95, 'Origin', false],
    ['G22', 'Ice Storm', 'epic', 145, 'Winter Shine', true],
    ['G22', 'Haunt', 'legendary', 340, 'Division', false],
    ['G22', 'Casual', 'arcane', 680, 'Sharp', false],
    ['G22', 'Frost Wyrm', 'arcane', 1050, 'Rival', false],
    ['G22', 'Frozen', 'arcane', 1480, 'Legends', false],
    ['G22', 'Relic', 'nameless', 28500, 'Nameless', false],

    ['USP', 'Line', 'common', 4, 'Origin', false],
    ['USP', '2 Years', 'uncommon', 9, 'Legends', false],
    ['USP', 'Fiend', 'uncommon', 11, 'Fable', false],
    ['USP', 'Digital Burst', 'rare', 28, 'Division', false],
    ['USP', 'Ray', 'rare', 34, 'Valor', false],
    ['USP', 'Chameleon', 'epic', 92, 'Chameleon', false],
    ['USP', 'Ghosts', 'epic', 120, 'Chameleon', false],
    ['USP', 'Pisces', 'epic', 155, 'Fable', false],
    ['USP', 'Griffin', 'legendary', 290, 'Dynasty', false],
    ['USP', 'Stone Cold', 'legendary', 410, 'Sharp', false],
    ['USP', 'Geometric', 'arcane', 780, 'Empire', false],
    ['USP', 'Genesis', 'arcane', 1390, 'Legends', false],
    ['USP', 'Blue Crystal', 'arcane', 1950, 'Winter Shine', true],

    ['P350', 'Savannah', 'common', 3, 'Origin', false],
    ['P350', 'Rally', 'common', 5, 'Furious', false],
    ['P350', 'Skull', 'uncommon', 8, 'Rival', false],
    ['P350', 'Sandspirit', 'rare', 24, 'Revenge', false],
    ['P350', 'Rhino', 'rare', 30, 'Revenge', false],
    ['P350', 'Neon', 'epic', 88, 'Origin', false],
    ['P350', 'Poison', 'epic', 115, 'Scorpion', false],
    ['P350', 'Oni', 'legendary', 240, 'Dynasty', false],
    ['P350', 'Impact', 'legendary', 360, 'Valor', false],
    ['P350', 'Winter Sport', 'legendary', 440, 'Winter Shine', true],
    ['P350', 'Blizzard', 'arcane', 920, 'Legends', false],
    ['P350', 'Forest Spirit', 'arcane', 1180, 'Furious', false],

    ['F/S', 'Rust', 'common', 3, 'Empire', false],
    ['F/S', 'Pixel', 'common', 4, 'Sharp', false],
    ['F/S', 'Zebra', 'uncommon', 9, 'Revenge', false],
    ['F/S', 'Camo Storm', 'uncommon', 12, 'Division', false],
    ['F/S', 'Enforcer', 'rare', 25, 'Valor', false],
    ['F/S', 'Tactical', 'rare', 36, 'Fable', false],
    ['F/S', 'Wraith', 'epic', 84, 'Dynasty', false],
    ['F/S', 'Frost', 'epic', 110, 'Chameleon', false],
    ['F/S', 'Demonic', 'legendary', 260, 'Sharp', false],
    ['F/S', 'Prism', 'legendary', 390, 'Division', false],
    ['F/S', 'Poison', 'arcane', 720, 'Scorpion', false],
    ['F/S', 'Venom', 'arcane', 980, 'Fable', false],

    ['TEC-9', 'Splinter', 'common', 3, 'Furious', false],
    ['TEC-9', 'Dalmatian', 'common', 5, 'Rival', false],
    ['TEC-9', 'Aurora', 'uncommon', 10, 'Fable', false],
    ['TEC-9', 'Tropic', 'uncommon', 13, 'Division', false],
    ['TEC-9', 'Restless', 'rare', 26, 'Sharp', false],
    ['TEC-9', 'Glacier', 'rare', 35, 'Valor', false],
    ['TEC-9', 'Breeze', 'epic', 78, 'Dynasty', false],
    ['TEC-9', 'Reactor', 'epic', 118, 'Empire', false],
    ['TEC-9', 'Disguise', 'legendary', 245, 'Chameleon', false],
    ['TEC-9', 'Neon', 'legendary', 320, 'Revenge', false],
    ['TEC-9', 'Fable', 'legendary', 410, 'Fable', false],
    ['TEC-9', 'Necromancer', 'arcane', 890, 'Rival', false],

    ['Desert Eagle', 'Iron', 'common', 6, 'Origin', false],
    ['Desert Eagle', 'Blood', 'uncommon', 14, 'Furious', false],
    ['Desert Eagle', 'Thunder', 'uncommon', 18, 'Scorpion', false],
    ['Desert Eagle', 'Winner', 'rare', 45, 'Legends', false],
    ['Desert Eagle', 'Ace', 'rare', 52, 'Fable', false],
    ['Desert Eagle', 'Morgan', 'epic', 128, 'Division', false],
    ['Desert Eagle', 'Predator', 'epic', 145, 'Rival', false],
    ['Desert Eagle', 'Glory', 'epic', 165, 'Sharp', false],
    ['Desert Eagle', 'Red Dragon', 'legendary', 360, 'Furious', false],
    ['Desert Eagle', 'Orochi', 'legendary', 440, 'Empire', false],
    ['Desert Eagle', 'Violet Flame', 'arcane', 960, 'Chameleon', false],
    ['Desert Eagle', 'Dragon Glass', 'arcane', 1320, 'Rival', false],
    ['Desert Eagle', 'Yakuza', 'arcane', 1680, 'Dynasty', false],

    ['Berettas', 'Urban', 'common', 3, 'Division', false],
    ['Berettas', 'Cobalt', 'common', 5, 'Valor', false],
    ['Berettas', 'Dusk', 'uncommon', 10, 'Empire', false],
    ['Berettas', 'Ember', 'uncommon', 13, 'Revenge', false],
    ['Berettas', 'Viper', 'rare', 29, 'Scorpion', false],
    ['Berettas', 'Hybrid', 'rare', 38, 'Chameleon', false],
    ['Berettas', 'Damascus', 'epic', 92, 'Sharp', false],
    ['Berettas', 'Frost Bite', 'epic', 125, 'Division', false],
    ['Berettas', 'Gilded', 'legendary', 270, 'Dynasty', false],
    ['Berettas', 'Neon Wave', 'legendary', 350, 'Valor', false],
    ['Berettas', 'Royal', 'arcane', 820, 'Legends', false],

    // --- SMGs (6): Akimbo Uzi, MAC10, MP5, MP7, P90, UMP45 ---
    ['Akimbo Uzi', 'Rusty', 'common', 4, 'Revenge', false],
    ['Akimbo Uzi', 'Carbon', 'common', 6, 'Empire', false],
    ['Akimbo Uzi', 'Graffiti', 'uncommon', 12, 'Division', false],
    ['Akimbo Uzi', 'Amber', 'rare', 28, 'Dynasty', false],
    ['Akimbo Uzi', 'Strike', 'rare', 34, 'Valor', false],
    ['Akimbo Uzi', 'Viper', 'epic', 86, 'Scorpion', false],
    ['Akimbo Uzi', 'Racer', 'epic', 112, 'Sharp', false],
    ['Akimbo Uzi', 'Glacier', 'legendary', 285, 'Chameleon', false],
    ['Akimbo Uzi', 'Neon Pulse', 'legendary', 370, 'Division', false],
    ['Akimbo Uzi', 'Shogun', 'arcane', 840, 'Dynasty', false],

    ['MAC10', 'Rust', 'common', 3, 'Empire', false],
    ['MAC10', 'Dust', 'common', 4, 'Revenge', false],
    ['MAC10', 'Smoke', 'uncommon', 9, 'Sharp', false],
    ['MAC10', 'Crimson', 'uncommon', 12, 'Dynasty', false],
    ['MAC10', 'Arctic Camo', 'rare', 26, 'Winter Shine', true],
    ['MAC10', 'Cyber', 'rare', 31, 'Division', false],
    ['MAC10', 'Goldfish', 'epic', 78, 'Valor', false],
    ['MAC10', 'Neon', 'epic', 105, 'Chameleon', false],
    ['MAC10', 'Shark', 'legendary', 235, 'Scorpion', false],
    ['MAC10', 'Ruby', 'legendary', 310, 'Legends', false],
    ['MAC10', 'Fatal', 'arcane', 690, 'Empire', false],

    ['MP5', 'Grit', 'common', 3, 'Valor', false],
    ['MP5', 'Stripe', 'common', 5, 'Division', false],
    ['MP5', 'Dusk', 'uncommon', 10, 'Revenge', false],
    ['MP5', 'Cobalt', 'uncommon', 14, 'Empire', false],
    ['MP5', 'Project', 'rare', 29, 'Sharp', false],
    ['MP5', 'Zone', 'rare', 36, 'Scorpion', false],
    ['MP5', 'Frost', 'epic', 88, 'Legends', false],
    ['MP5', 'Digital Burst', 'epic', 130, 'Winter Shine', true],
    ['MP5', 'Tiger', 'legendary', 275, 'Dynasty', false],
    ['MP5', 'Reactor', 'legendary', 340, 'Chameleon', false],
    ['MP5', 'Northern Fury', 'arcane', 760, 'Valor', false],

    ['MP7', 'Offroad', 'common', 3, 'Origin', false],
    ['MP7', 'Banana', 'common', 4, 'Furious', false],
    ['MP7', 'Thorn', 'uncommon', 8, 'Fable', false],
    ['MP7', 'Graffiti', 'uncommon', 12, 'Rival', false],
    ['MP7', 'Winter', 'rare', 24, 'Division', false],
    ['MP7', 'Goat', 'rare', 32, 'Winter Shine', true],
    ['MP7', '2 Years', 'epic', 82, 'Legends', false],
    ['MP7', 'Arcade', 'epic', 108, 'Empire', false],
    ['MP7', 'Blizzard', 'legendary', 240, 'Revenge', false],
    ['MP7', 'Revival', 'legendary', 310, 'Valor', false],
    ['MP7', 'Fright', 'legendary', 365, 'Chameleon', false],
    ['MP7', 'Lich', 'arcane', 790, 'Fable', false],

    ['P90', 'Jungle', 'common', 3, 'Fable', false],
    ['P90', 'Pilot', 'common', 5, 'Origin', false],
    ['P90', 'Iron Sight', 'uncommon', 10, 'Furious', false],
    ['P90', 'Fissure', 'uncommon', 13, 'Rival', false],
    ['P90', 'Radiation', 'rare', 28, 'Scorpion', false],
    ['P90', 'Emerald', 'rare', 38, 'Empire', false],
    ['P90', 'Purple Mist', 'epic', 94, 'Revenge', false],
    ['P90', 'Ice Age', 'epic', 124, 'Division', false],
    ['P90', 'Tiger', 'legendary', 265, 'Dynasty', false],
    ['P90', 'Samurai', 'legendary', 355, 'Valor', false],
    ['P90', 'Ghoul', 'arcane', 940, 'Origin', false],

    ['UMP45', 'Iron', 'common', 3, 'Origin', false],
    ['UMP45', 'Gas', 'common', 4, 'Furious', false],
    ['UMP45', 'Pixel V2', 'uncommon', 9, 'Fable', false],
    ['UMP45', 'Peaceful', 'uncommon', 12, 'Rival', false],
    ['UMP45', 'Shark', 'rare', 27, 'Scorpion', false],
    ['UMP45', 'Flame', 'rare', 35, 'Revenge', false],
    ['UMP45', 'Blaze', 'epic', 82, 'Empire', false],
    ['UMP45', 'White Carbon', 'epic', 112, 'Sharp', false],
    ['UMP45', 'Cerberus', 'epic', 135, 'Fable', false],
    ['UMP45', 'Winged', 'legendary', 290, 'Dynasty', false],
    ['UMP45', 'Cyberpunk', 'legendary', 380, 'Chameleon', false],
    ['UMP45', 'Beast', 'arcane', 860, 'Rival', false],

    // --- RIFLES (8): AKR, AKR12, FAMAS, FN FAL, M4, M4A1, M16, VAL ---
    ['AKR', 'Worm', 'common', 5, 'Fable', false],
    ['AKR', 'Nano', 'common', 7, 'Origin', false],
    ['AKR', 'Tiger', 'uncommon', 16, 'Furious', false],
    ['AKR', 'Scale', 'uncommon', 21, 'Scorpion', false],
    ['AKR', 'Tag King', 'rare', 48, 'Empire', false],
    ['AKR', 'Evolution', 'rare', 62, 'Revenge', false],
    ['AKR', 'Sport', 'epic', 148, 'Furious', false],
    ['AKR', 'Carbon', 'epic', 185, 'Rival', false],
    ['AKR', 'Scylla', 'epic', 210, 'Division', false],
    ['AKR', 'Night Fury', 'legendary', 490, 'Valor', false],
    ['AKR', 'Fabric Storm', 'legendary', 620, 'Legends', false],
    ['AKR', 'Dragon', 'arcane', 1380, 'Scorpion', false],
    ['AKR', 'Necromancer', 'arcane', 1950, 'Rival', false],
    ['AKR', 'Treasure Hunter', 'arcane', 7200, 'Origin', false],
    ['AKR', 'Gold Relic', 'nameless', 34000, 'Nameless', false],

    ['AKR12', 'Pixel Camo', 'common', 4, 'Sharp', false],
    ['AKR12', 'Mechanic', 'common', 6, 'Empire', false],
    ['AKR12', 'Spring', 'uncommon', 13, 'Revenge', false],
    ['AKR12', 'Armored', 'uncommon', 18, 'Division', false],
    ['AKR12', 'Roar', 'rare', 42, 'Scorpion', false],
    ['AKR12', 'Frost', 'rare', 54, 'Valor', false],
    ['AKR12', 'Aurora', 'epic', 132, 'Dynasty', false],
    ['AKR12', 'Railgun', 'epic', 168, 'Legends', false],
    ['AKR12', 'Geometric', 'legendary', 390, 'Empire', false],
    ['AKR12', 'Nanami', 'legendary', 460, 'Dynasty', false],
    ['AKR12', 'Mimicry', 'arcane', 1150, 'Chameleon', false],
    ['AKR12', 'Riot', 'arcane', 2400, 'Division', false],

    ['FAMAS', 'Gunsmoke', 'common', 3, 'Origin', false],
    ['FAMAS', 'Hull', 'common', 5, 'Furious', false],
    ['FAMAS', 'Handcraft', 'uncommon', 12, 'Empire', false],
    ['FAMAS', 'Tactical', 'uncommon', 15, 'Rival', false],
    ['FAMAS', 'Blade', 'rare', 34, 'Sharp', false],
    ['FAMAS', 'Blizzard', 'rare', 46, 'Division', false],
    ['FAMAS', 'Autumn', 'epic', 105, 'Revenge', false],
    ['FAMAS', 'Beagle', 'epic', 125, 'Furious', false],
    ['FAMAS', 'Anger', 'epic', 142, 'Empire', false],
    ['FAMAS', 'Monster', 'legendary', 310, 'Scorpion', false],
    ['FAMAS', 'Neon', 'legendary', 385, 'Valor', false],
    ['FAMAS', 'Fury', 'arcane', 960, 'Furious', false],

    ['FN FAL', 'Acid Carbon', 'common', 4, 'Fable', false],
    ['FN FAL', 'Green', 'common', 5, 'Revenge', false],
    ['FN FAL', 'Dune', 'uncommon', 11, 'Scorpion', false],
    ['FN FAL', 'Leather', 'uncommon', 14, 'Empire', false],
    ['FN FAL', 'Silver', 'rare', 34, 'Sharp', false],
    ['FN FAL', 'Polar Night', 'rare', 46, 'Winter Shine', true],
    ['FN FAL', 'Tactical', 'epic', 102, 'Fable', false],
    ['FN FAL', 'Basilisk', 'epic', 132, 'Division', false],
    ['FN FAL', 'Frost', 'legendary', 295, 'Valor', false],
    ['FN FAL', 'Obsidian', 'legendary', 390, 'Dynasty', false],
    ['FN FAL', 'Scratch V2', 'arcane', 980, 'Chameleon', false],
    ['FN FAL', 'Phoenix Risen', 'arcane', 1240, 'Legends', false],

    ['M4', 'Tiger', 'common', 5, 'Origin', false],
    ['M4', 'Wolf', 'common', 7, 'Furious', false],
    ['M4', 'Predator', 'uncommon', 16, 'Rival', false],
    ['M4', 'Demon', 'uncommon', 20, 'Scorpion', false],
    ['M4', 'Icebound', 'rare', 46, 'Division', false],
    ['M4', 'Flock', 'rare', 58, 'Chameleon', false],
    ['M4', 'Revival', 'epic', 145, 'Valor', false],
    ['M4', 'Dragon Glass', 'epic', 220, 'Winter Shine', true],
    ['M4', 'Grand Prix', 'legendary', 420, 'Empire', false],
    ['M4', 'Lizard', 'legendary', 490, 'Fable', false],
    ['M4', 'PRO', 'legendary', 680, 'Furious', false],
    ['M4', 'Night Wolf', 'arcane', 1180, 'Scorpion', false],
    ['M4', 'Necromancer', 'arcane', 1520, 'Legends', false],
    ['M4', 'Samurai', 'arcane', 1760, 'Fable', false],

    ['M4A1', 'Pixel', 'common', 5, 'Revenge', false],
    ['M4A1', 'Glacier', 'common', 7, 'Division', false],
    ['M4A1', 'Onyx', 'uncommon', 15, 'Empire', false],
    ['M4A1', 'Phantom', 'uncommon', 22, 'Valor', false],
    ['M4A1', 'Stainless', 'rare', 52, 'Chameleon', false],
    ['M4A1', 'Mermaid', 'rare', 68, 'Dynasty', false],
    ['M4A1', 'Sour', 'epic', 148, 'Sharp', false],
    ['M4A1', 'Immortal', 'epic', 180, 'Scorpion', false],
    ['M4A1', 'Year of Tiger', 'legendary', 410, 'Legends', false],
    ['M4A1', 'Kitsune', 'legendary', 540, 'Dynasty', false],
    ['M4A1', 'King V703', 'arcane', 1120, 'Valor', false],
    ['M4A1', 'Bubblegum', 'arcane', 1650, 'Legends', false],

    ['M16', 'Camo', 'common', 4, 'Origin', false],
    ['M16', 'Graphite', 'common', 6, 'Furious', false],
    ['M16', 'Arctic', 'uncommon', 13, 'Rival', false],
    ['M16', 'Shard', 'uncommon', 17, 'Sharp', false],
    ['M16', 'Lava Lamp', 'rare', 42, 'Winter Shine', true],
    ['M16', 'Facet', 'rare', 50, 'Empire', false],
    ['M16', 'Cinder', 'epic', 115, 'Revenge', false],
    ['M16', 'Nebula', 'epic', 148, 'Division', false],
    ['M16', 'Royal', 'legendary', 340, 'Dynasty', false],
    ['M16', 'Triumphant', 'legendary', 420, 'Valor', false],
    ['M16', 'Winged', 'arcane', 940, 'Legends', false],
    ['M16', 'Iron Will', 'arcane', 1290, 'Legends', false],

    ['VAL', 'Quartz', 'common', 5, 'Chameleon', false],
    ['VAL', 'Vector', 'common', 7, 'Division', false],
    ['VAL', 'Shadow', 'uncommon', 15, 'Valor', false],
    ['VAL', 'Cobalt', 'uncommon', 19, 'Empire', false],
    ['VAL', 'Scorpion', 'rare', 44, 'Scorpion', false],
    ['VAL', 'Lotus', 'rare', 58, 'Dynasty', false],
    ['VAL', 'Crimson', 'epic', 138, 'Revenge', false],
    ['VAL', 'Frostbite', 'epic', 172, 'Sharp', false],
    ['VAL', 'Forged', 'legendary', 430, 'Legends', false],
    ['VAL', 'Joker', 'arcane', 990, 'Chameleon', false],
    ['VAL', 'Gilded Gale', 'arcane', 1750, 'Chameleon', false],

    // --- SHOTGUNS / LMG (4): FabM, SM1014, SPAS, M60 ---
    ['FabM', 'Rust', 'common', 3, 'Origin', false],
    ['FabM', 'Slate', 'common', 4, 'Furious', false],
    ['FabM', 'Tundra', 'uncommon', 9, 'Rival', false],
    ['FabM', 'Stripe', 'uncommon', 11, 'Empire', false],
    ['FabM', 'Amber', 'rare', 26, 'Revenge', false],
    ['FabM', 'Vortex', 'rare', 34, 'Sharp', false],
    ['FabM', 'Fatal', 'epic', 78, 'Division', false],
    ['FabM', 'Cursed', 'epic', 96, 'Valor', false],
    ['FabM', 'Parrot', 'legendary', 230, 'Chameleon', false],
    ['FabM', 'Flight', 'arcane', 620, 'Dynasty', false],

    ['SM1014', 'Blaster', 'common', 3, 'Fable', false],
    ['SM1014', 'Branches', 'common', 4, 'Origin', false],
    ['SM1014', 'Tropic', 'uncommon', 9, 'Furious', false],
    ['SM1014', 'Wave', 'uncommon', 12, 'Rival', false],
    ['SM1014', 'Arctic', 'rare', 25, 'Scorpion', false],
    ['SM1014', 'Shark', 'rare', 33, 'Sharp', false],
    ['SM1014', 'Northern', 'epic', 84, 'Division', false],
    ['SM1014', 'Glam Rock', 'epic', 128, 'Winter Shine', true],
    ['SM1014', 'Pathfinder', 'legendary', 240, 'Empire', false],
    ['SM1014', 'Quake', 'legendary', 310, 'Revenge', false],
    ['SM1014', 'Necromancer', 'arcane', 720, 'Legends', false],

    ['SPAS', 'Carbon', 'common', 3, 'Empire', false],
    ['SPAS', 'Sandstorm', 'common', 5, 'Revenge', false],
    ['SPAS', 'Volt', 'uncommon', 10, 'Sharp', false],
    ['SPAS', 'Glacier', 'uncommon', 14, 'Division', false],
    ['SPAS', 'Vibe', 'rare', 31, 'Dynasty', false],
    ['SPAS', 'Inferno', 'rare', 40, 'Valor', false],
    ['SPAS', 'Octopus', 'epic', 92, 'Chameleon', false],
    ['SPAS', 'Griffin', 'epic', 118, 'Scorpion', false],
    ['SPAS', 'Zeus', 'legendary', 285, 'Legends', false],
    ['SPAS', 'Raider', 'arcane', 680, 'Division', false],

    ['M60', 'Copper', 'common', 4, 'Empire', false],
    ['M60', 'Arctic', 'common', 5, 'Division', false],
    ['M60', 'Hazard', 'uncommon', 11, 'Sharp', false],
    ['M60', 'Turret', 'uncommon', 14, 'Revenge', false],
    ['M60', 'Grunge', 'rare', 32, 'Empire', false],
    ['M60', 'Titan', 'rare', 44, 'Valor', false],
    ['M60', 'Steam', 'epic', 102, 'Chameleon', false],
    ['M60', 'Ares', 'epic', 128, 'Dynasty', false],
    ['M60', 'Mecha', 'legendary', 290, 'Division', false],
    ['M60', 'Demonic', 'arcane', 740, 'Scorpion', false],

    // --- SNIPER RIFLES (4): AWM, Mallard, M40, M110 ---
    ['AWM', 'Elevation', 'common', 8, 'Origin', false],
    ['AWM', 'Scratch', 'uncommon', 20, 'Furious', false],
    ['AWM', 'Winter Sport', 'rare', 58, 'Legends', false],
    ['AWM', 'Polar Night', 'rare', 74, 'Division', false],
    ['AWM', 'Gear', 'epic', 175, 'Furious', false],
    ['AWM', 'Phoenix', 'epic', 220, 'Valor', false],
    ['AWM', 'Hohei Taisho', 'epic', 260, 'Chameleon', false],
    ['AWM', 'Sport', 'legendary', 640, 'Legends', false],
    ['AWM', 'Dragon', 'legendary', 790, 'Scorpion', false],
    ['AWM', 'Boom', 'arcane', 1380, 'Empire', false],
    ['AWM', 'Genesis', 'arcane', 1980, 'Legends', false],
    ['AWM', 'Poseidon', 'arcane', 2650, 'Legends', false],
    ['AWM', 'Necromancer', 'arcane', 3200, 'Winter Shine', true],
    ['AWM', 'Treasure Hunter', 'nameless', 42000, 'Nameless', false],

    ['Mallard', 'Marsh', 'common', 5, 'Division', false],
    ['Mallard', 'Obsidian', 'common', 7, 'Valor', false],
    ['Mallard', 'Cinder', 'uncommon', 15, 'Revenge', false],
    ['Mallard', 'Falcon', 'uncommon', 19, 'Dynasty', false],
    ['Mallard', 'Glacier', 'rare', 48, 'Sharp', false],
    ['Mallard', 'Viper', 'rare', 64, 'Scorpion', false],
    ['Mallard', 'Neon', 'epic', 155, 'Chameleon', false],
    ['Mallard', 'Scorpion', 'epic', 192, 'Scorpion', false],
    ['Mallard', 'Gilded', 'legendary', 420, 'Empire', false],
    ['Mallard', 'Deep Freeze', 'legendary', 680, 'Winter Shine', true],

    ['M40', 'Grip', 'common', 3, 'Origin', false],
    ['M40', 'Stripes', 'common', 5, 'Furious', false],
    ['M40', 'Thorn', 'uncommon', 11, 'Rival', false],
    ['M40', 'Arctic', 'uncommon', 14, 'Division', false],
    ['M40', 'Venom', 'rare', 32, 'Scorpion', false],
    ['M40', 'Sunset', 'rare', 42, 'Valor', false],
    ['M40', 'Beagle', 'epic', 96, 'Fable', false],
    ['M40', 'Quake', 'epic', 118, 'Revenge', false],
    ['M40', 'PRO', 'legendary', 310, 'Furious', false],
    ['M40', 'Monster', 'legendary', 390, 'Empire', false],
    ['M40', 'Cursed', 'arcane', 880, 'Dynasty', false],
    ['M40', 'Disguise', 'arcane', 1120, 'Chameleon', false],

    ['M110', 'Dune', 'common', 4, 'Empire', false],
    ['M110', 'Amber', 'common', 6, 'Revenge', false],
    ['M110', 'Shatter', 'uncommon', 12, 'Sharp', false],
    ['M110', 'Obsidian', 'uncommon', 16, 'Division', false],
    ['M110', 'Cyber', 'rare', 38, 'Fable', false],
    ['M110', 'Z9', 'rare', 48, 'Valor', false],
    ['M110', 'Flow', 'epic', 115, 'Dynasty', false],
    ['M110', 'Ice Fang', 'epic', 145, 'Scorpion', false],
    ['M110', 'Pursuit', 'legendary', 340, 'Chameleon', false],
    ['M110', 'Year of Tiger', 'legendary', 420, 'Legends', false],
    ['M110', 'Celestial', 'arcane', 960, 'Legends', false]
  ];

  // ALL 15 Knife Models (with Winter Shine 1.2.0 + classics + Nameless)
  const KNIFE_TUPLES = [
    ['Butterfly', 'Legacy', 'arcane', 4600, 'Fable', false],
    ['Butterfly', 'Dragon Glass', 'arcane', 5900, 'Fable', false],
    ['Butterfly', 'Black Widow', 'arcane', 4900, 'Fable', false],
    ['Butterfly', 'Starfall', 'arcane', 5400, 'Fable', false],
    ['Butterfly', 'Cold Flame', 'arcane', 6200, 'Legends', false],
    ['Butterfly', 'Golden', 'nameless', 48000, 'Nameless', false],

    ['Dual Daggers', 'Blue Crystal', 'arcane', 5200, 'Winter Shine', true],
    ['Dual Daggers', 'Acid', 'arcane', 2400, 'Sharp', false],
    ['Dual Daggers', 'Demonic Steel', 'arcane', 2650, 'Sharp', false],
    ['Dual Daggers', 'Harmony', 'arcane', 2900, 'Dynasty', false],
    ['Dual Daggers', 'Molten', 'arcane', 3200, 'Valor', false],

    ['Fang', 'Lumos Shard', 'arcane', 5600, 'Winter Shine', true],
    ['Fang', 'Lapis Lazuli', 'arcane', 3800, 'Legends', false],
    ['Fang', 'Haunt', 'arcane', 3400, 'Division', false],
    ['Fang', 'Obsidian', 'arcane', 3100, 'Revenge', false],
    ['Fang', 'Serpent', 'arcane', 3600, 'Scorpion', false],

    ['Flip', 'Arctic', 'arcane', 2700, 'Division', false],
    ['Flip', 'Dragon Glass', 'arcane', 3300, 'Furious', false],
    ['Flip', 'Stone Cold', 'arcane', 2900, 'Valor', false],
    ['Flip', 'Vortex', 'arcane', 2600, 'Empire', false],
    ['Flip', 'Snowfall', 'arcane', 3050, 'Winter Shine', true],

    ['jKommando', 'Ancient', 'arcane', 3100, 'Rival', false],
    ['jKommando', 'Reaper', 'arcane', 3450, 'Rival', false],
    ['jKommando', 'Floral', 'arcane', 2950, 'Rival', false],
    ['jKommando', 'Luxury', 'arcane', 3600, 'Rival', false],
    ['jKommando', 'Frozen', 'arcane', 4100, 'Legends', false],

    ['Ka-Bar', 'Tactical', 'arcane', 2350, 'Division', false],
    ['Ka-Bar', 'Crimson', 'arcane', 2750, 'Revenge', false],
    ['Ka-Bar', 'Frost', 'arcane', 2900, 'Winter Shine', true],
    ['Ka-Bar', 'Carbon', 'arcane', 2500, 'Empire', false],

    ['Karambit', 'Blue Crystal', 'arcane', 8900, 'Winter Shine', true],
    ['Karambit', 'Jade Stone', 'arcane', 6400, 'Legends', false],
    ['Karambit', 'Claw', 'arcane', 5200, 'Furious', false],
    ['Karambit', 'Dragon Glass', 'arcane', 6800, 'Furious', false],
    ['Karambit', 'Scratch', 'arcane', 4800, 'Furious', false],
    ['Karambit', 'Universe', 'arcane', 5900, 'Furious', false],
    ['Karambit', 'Snow Camo', 'arcane', 5400, 'Origin', false],
    ['Karambit', 'Gold', 'nameless', 65000, 'Nameless', false],

    ['Kukri', 'Regalia', 'arcane', 4900, 'Winter Shine', true],
    ['Kukri', 'Winged Sun', 'arcane', 3700, 'Legends', false],
    ['Kukri', 'Ares', 'arcane', 2950, 'Valor', false],
    ['Kukri', 'Dune', 'arcane', 2600, 'Revenge', false],
    ['Kukri', 'Glacier', 'arcane', 3250, 'Division', false],

    ['Kunai', 'Cold Flame', 'arcane', 3850, 'Legends', false],
    ['Kunai', 'Luxury', 'arcane', 3400, 'Empire', false],
    ['Kunai', 'Bone', 'arcane', 2900, 'Revenge', false],
    ['Kunai', 'Prism', 'arcane', 3600, 'Chameleon', false],
    ['Kunai', 'Radiation', 'arcane', 3100, 'Sharp', false],

    ['M9 Bayonet', 'Amber Koi', 'arcane', 6900, 'Dynasty', false],
    ['M9 Bayonet', 'Kitsune Dreams', 'arcane', 7200, 'Dynasty', false],
    ['M9 Bayonet', 'Frozen', 'arcane', 6100, 'Origin', false],
    ['M9 Bayonet', 'Kumo', 'arcane', 5800, 'Legends', false],
    ['M9 Bayonet', 'Scratch', 'arcane', 5400, 'Origin', false],
    ['M9 Bayonet', 'Golden', 'nameless', 58000, 'Nameless', false],

    ['Mantis', 'Impact', 'arcane', 4600, 'Valor', false],
    ['Mantis', 'Scratch V2', 'arcane', 4200, 'Chameleon', false],
    ['Mantis', 'Nest', 'arcane', 3450, 'Dynasty', false],
    ['Mantis', 'Eclipse', 'arcane', 3900, 'Division', false],
    ['Mantis', 'Imperial Gold', 'nameless', 46000, 'Nameless', false],

    ['Scorpion', 'Deep Freeze', 'arcane', 6100, 'Winter Shine', true],
    ['Scorpion', 'Ancient', 'arcane', 3950, 'Scorpion', false],
    ['Scorpion', 'Golden Glyph', 'arcane', 4400, 'Legends', false],
    ['Scorpion', 'Starfall', 'arcane', 3600, 'Scorpion', false],
    ['Scorpion', 'Cold Flame', 'arcane', 3800, 'Scorpion', false],
    ['Scorpion', 'Scratch', 'arcane', 3200, 'Scorpion', false],

    ['Stiletto', 'Glam Rock', 'arcane', 4850, 'Winter Shine', true],
    ['Stiletto', 'Damascus', 'arcane', 3300, 'Sharp', false],
    ['Stiletto', 'Viper', 'arcane', 2950, 'Revenge', false],
    ['Stiletto', 'Aurora', 'arcane', 3600, 'Chameleon', false],
    ['Stiletto', 'Tie-Dye', 'arcane', 3450, 'Valor', false],

    ['Sting', 'Mimicry', 'arcane', 2950, 'Chameleon', false],
    ['Sting', 'Fleck', 'arcane', 2400, 'Sharp', false],
    ['Sting', 'Shale', 'arcane', 2600, 'Revenge', false],
    ['Sting', 'Corrode', 'arcane', 2750, 'Division', false],

    ['Tanto', 'Dojo', 'arcane', 3500, 'Dynasty', false],
    ['Tanto', 'Malahit', 'arcane', 3800, 'Empire', false],
    ['Tanto', 'Flow', 'arcane', 3250, 'Dynasty', false],
    ['Tanto', 'Restless', 'arcane', 3100, 'Revenge', false],
    ['Tanto', 'Yakuza', 'arcane', 4100, 'Dynasty', false]
  ];

  // ALL 7 Glove Models & ALL 18 Requested Glove Skins
  const GLOVE_TUPLES = [
    ['Дракон', 'Blue Crystal', 'arcane', 5400, 'Winter Shine', true],
    ['Дракон', 'Necromancer', 'arcane', 4950, 'Winter Shine', true],
    ['Дракон', 'Phoenix Risen', 'arcane', 4200, 'Gloves', false],
    ['Дракон', 'Living Flame', 'arcane', 4600, 'Gloves', false],
    ['Дракон', 'Champion', 'arcane', 3900, 'Gloves', false],
    ['Дракон', 'Burning Fists', 'arcane', 3600, 'Gloves', false],

    ['Липучка', 'Blue Crystal', 'arcane', 4100, 'Winter Shine', true],
    ['Липучка', 'Autumn', 'arcane', 2400, 'Gloves', false],
    ['Липучка', 'Geometric', 'arcane', 2750, 'Gloves', false],
    ['Липучка', 'Steam Rider', 'arcane', 2900, 'Empire', false],
    ['Липучка', 'Camo', 'arcane', 2100, 'Gloves', false],
    ['Липучка', 'Handcraft', 'arcane', 2550, 'Gloves', false],

    ['Обмотки', 'Necromancer', 'arcane', 3800, 'Winter Shine', true],
    ['Обмотки', 'Burning Fists', 'arcane', 2950, 'Gloves', false],
    ['Обмотки', 'Thug', 'arcane', 2250, 'Gloves', false],
    ['Обмотки', 'Fossil', 'arcane', 2450, 'Gloves', false],
    ['Обмотки', 'Handcraft', 'arcane', 2600, 'Gloves', false],
    ['Обмотки', 'Raider', 'arcane', 2850, 'Division', false],

    ['Панцирь', 'Living Flame', 'arcane', 4300, 'Gloves', false],
    ['Панцирь', 'Neuro', 'arcane', 3400, 'Gloves', false],
    ['Панцирь', 'Champion', 'arcane', 3700, 'Gloves', false],
    ['Панцирь', 'Punk', 'arcane', 2650, 'Empire', false],
    ['Панцирь', 'Acid', 'arcane', 2450, 'Chameleon', false],
    ['Панцирь', 'Raider', 'arcane', 2700, 'Gloves', false],

    ['Пупырки', 'Autumn', 'arcane', 2300, 'Gloves', false],
    ['Пупырки', 'Retro Wave', 'arcane', 3100, 'Gloves', false],
    ['Пупырки', 'Geometric', 'arcane', 2650, 'Gloves', false],
    ['Пупырки', 'Punk', 'arcane', 2400, 'Gloves', false],
    ['Пупырки', 'Camo', 'arcane', 1950, 'Gloves', false],
    ['Пупырки', 'Thug', 'arcane', 2150, 'Gloves', false],

    ['Хамелеон', 'Blue Crystal', 'arcane', 4850, 'Winter Shine', true],
    ['Хамелеон', 'Retro Wave', 'arcane', 3500, 'Chameleon', false],
    ['Хамелеон', 'Neuro', 'arcane', 3300, 'Gloves', false],
    ['Хамелеон', 'Acid', 'arcane', 2800, 'Chameleon', false],
    ['Хамелеон', 'Fossil', 'arcane', 2500, 'Gloves', false],
    ['Хамелеон', 'Steam Rider', 'arcane', 2950, 'Gloves', false],

    ['Шахматы', 'Necromancer', 'arcane', 4200, 'Winter Shine', true],
    ['Шахматы', 'Phoenix Risen', 'arcane', 3950, 'Gloves', false],
    ['Шахматы', 'Geometric', 'arcane', 2850, 'Gloves', false],
    ['Шахматы', 'Champion', 'arcane', 3400, 'Gloves', false],
    ['Шахматы', 'Steam Rider', 'arcane', 2700, 'Gloves', false],
    ['Шахматы', 'Handcraft', 'arcane', 2450, 'Gloves', false]
  ];

  // 16 Case definitions: 12 container collections + 4 special sets
  const CASE_SPECS = [
    { id: 'origin', name: 'Origin Case', collection: 'Origin', price: 1500, special: false },
    { id: 'furious', name: 'Furious Case', collection: 'Furious', price: 850, special: false },
    { id: 'rival', name: 'Rival Case', collection: 'Rival', price: 450, special: false },
    { id: 'fable', name: 'Fable Case', collection: 'Fable', price: 220, special: false },
    { id: 'scorpion', name: 'Scorpion Case', collection: 'Scorpion', price: 180, special: false },
    { id: 'empire', name: 'Empire Case', collection: 'Empire', price: 200, special: false },
    { id: 'sharp', name: 'Sharp Case', collection: 'Sharp', price: 160, special: false },
    { id: 'revenge', name: 'Revenge Case', collection: 'Revenge', price: 190, special: false },
    { id: 'dynasty', name: 'Dynasty Case', collection: 'Dynasty', price: 240, special: false },
    { id: 'chameleon', name: 'Chameleon Case', collection: 'Chameleon', price: 260, special: false },
    { id: 'division', name: 'Division Case', collection: 'Division', price: 280, special: false },
    { id: 'valor', name: 'Valor Case', collection: 'Valor', price: 320, special: false },
    { id: 'winter_shine_120', name: 'Winter Shine 1.2.0 Case', collection: 'Winter Shine', price: 500, special: true },
    { id: 'legends_case', name: 'Legends Case', collection: 'Legends', price: 1200, special: true },
    { id: 'gloves_collection', name: 'Gloves Collection Case', collection: 'Gloves', price: 1800, special: true },
    { id: 'nameless_vault', name: 'Nameless Vault', collection: 'Nameless', price: 5000, special: true }
  ];

  const WEAPON_TYPE_MAP = {
    'G22': 'pistol',
    'USP': 'pistol',
    'P350': 'pistol',
    'F/S': 'pistol',
    'TEC-9': 'pistol',
    'Desert Eagle': 'pistol',
    'Berettas': 'pistol',
    'Akimbo Uzi': 'smg',
    'MAC10': 'smg',
    'MP5': 'smg',
    'MP7': 'smg',
    'P90': 'smg',
    'UMP45': 'smg',
    'AKR': 'rifle',
    'AKR12': 'rifle',
    'FAMAS': 'rifle',
    'FN FAL': 'rifle',
    'M4': 'rifle',
    'M4A1': 'rifle',
    'M16': 'rifle',
    'VAL': 'rifle',
    'FabM': 'shotgun',
    'SM1014': 'shotgun',
    'SPAS': 'shotgun',
    'M60': 'lmg',
    'AWM': 'sniper',
    'Mallard': 'sniper',
    'M40': 'sniper',
    'M110': 'sniper'
  };

  function slugify(str) {
    const cyr = {
      'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo',
      'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
      'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
      'ф': 'f', 'х': 'h', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sch',
      'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya'
    };
    return String(str || '')
      .toLowerCase()
      .split('')
      .map((ch) => (cyr[ch] !== undefined ? cyr[ch] : ch))
      .join('')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function stableHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function roundPrice(val) {
    const n = Number(val) || 0;
    return n >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
  }

  function normKey(str) {
    return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function buildSkinObject(tuple, category) {
    const [weapon, skin, rarity, price, collection, isNew] = tuple;
    const fullName = `${weapon} "${skin}"`;
    const id = `so2_${category}_${slugify(weapon)}_${slugify(skin)}`;
    const h = stableHash(id);
    const meta = RARITIES[rarity] || RARITIES.common;
    const stEligible = category !== 'gloves';
    const patternIndex = h % 1000;
    const patternName = PATTERN_PRESETS[h % PATTERN_PRESETS.length];
    const type =
      category === 'knife'
        ? 'knife'
        : category === 'gloves'
          ? 'gloves'
          : WEAPON_TYPE_MAP[weapon] || 'weapon';

    return {
      id,
      name: fullName,
      weapon,
      skin,
      category,
      type,
      rarity,
      color: meta.color,
      price,
      value: price,
      collection,
      patch: isNew ? PATCH_VERSION : '1.2.0',
      isNew: Boolean(isNew),
      stattrack: false,
      stattrackEligible: stEligible,
      stattrackSwitchable: stEligible,
      stattrackMultiplier: STATTRACK_MULT,
      stattrackPrice: stEligible ? roundPrice(price * STATTRACK_MULT) : null,
      pattern: patternIndex,
      patternName,
      patternRange: [0, 999],
      patterns: PATTERN_PRESETS.slice(0, 4)
    };
  }

  function createAllSkins() {
    const list = [];
    for (const t of WEAPON_TUPLES) list.push(buildSkinObject(t, 'weapon'));
    for (const t of KNIFE_TUPLES) list.push(buildSkinObject(t, 'knife'));
    for (const t of GLOVE_TUPLES) list.push(buildSkinObject(t, 'gloves'));
    return list;
  }

  function hydrateCatalog(newSkins) {
    if (!window.CATALOG_SKINS) {
      window.CATALOG_SKINS = [];
    }
    const target = window.CATALOG_SKINS;
    const isArr = Array.isArray(target);
    const existing = isArr ? target : Object.values(target);

    const seenIds = new Set();
    const seenNames = new Set();
    for (const item of existing) {
      if (!item || typeof item !== 'object') continue;
      if (item.id != null) seenIds.add(normKey(item.id));
      if (item.name) seenNames.add(normKey(item.name));
    }

    let added = 0;
    for (const skin of newSkins) {
      const idKey = normKey(skin.id);
      const nameKey = normKey(skin.name);
      if (seenIds.has(idKey) || seenNames.has(nameKey)) continue;

      if (isArr) {
        target.push(skin);
      } else {
        target[skin.id] = skin;
      }
      seenIds.add(idKey);
      seenNames.add(nameKey);
      added += 1;
    }

    return {
      total: isArr ? target.length : Object.keys(target).length,
      added
    };
  }

  function uniqueById(arr) {
    const seen = new Set();
    const out = [];
    for (const s of arr) {
      if (!s || seen.has(s.id)) continue;
      seen.add(s.id);
      out.push(s);
    }
    return out;
  }

  function buildCaseItems(spec, allSkins) {
    const P = spec.price;
    const minMid = P * 0.55;
    const maxMid = P * 0.85;

    const weapons = allSkins.filter((s) => s.category === 'weapon');
    const knives = allSkins.filter((s) => s.category === 'knife' && s.rarity === 'arcane');
    const gloves = allSkins.filter((s) => s.category === 'gloves' && s.rarity === 'arcane');
    const nameless = allSkins.filter((s) => s.rarity === 'nameless');

    const inCollection = (s) => normKey(s.collection) === normKey(spec.collection);

    // Tier 1: Cheap loot (72%)
    let cheapPool = weapons.filter(
      (s) => inCollection(s) && (s.rarity === 'common' || s.rarity === 'uncommon' || (s.rarity === 'rare' && s.price < minMid))
    );
    if (cheapPool.length < 4) {
      const extra = weapons
        .filter((s) => (s.rarity === 'common' || s.rarity === 'uncommon' || s.rarity === 'rare') && s.price < minMid)
        .sort((a, b) => a.price - b.price);
      cheapPool = uniqueById(cheapPool.concat(extra.slice(0, 8)));
    }
    if (cheapPool.length === 0) {
      cheapPool = weapons.filter((s) => s.rarity === 'common' || s.rarity === 'uncommon').slice(0, 6);
    }

    // Tier 2: Mid loot (23%, strictly targeting 55%-85% of case price)
    let midPool = weapons.filter((s) => inCollection(s) && s.price >= minMid && s.price <= maxMid);
    if (midPool.length < 3) {
      const globalMid = weapons.filter((s) => s.price >= minMid && s.price <= maxMid);
      midPool = uniqueById(midPool.concat(globalMid.slice(0, 6)));
    }
    if (midPool.length === 0) {
      const targetMid = P * 0.7;
      midPool = weapons
        .slice()
        .sort((a, b) => Math.abs(a.price - targetMid) - Math.abs(b.price - targetMid))
        .slice(0, 4);
    }

    // Tier 3a: Profit weapons (4.15%)
    let profitWeapons = weapons.filter(
      (s) => inCollection(s) && (s.rarity === 'legendary' || s.rarity === 'arcane') && s.price > maxMid
    );
    if (profitWeapons.length < 2) {
      const globalHigh = weapons
        .filter((s) => (s.rarity === 'legendary' || s.rarity === 'arcane') && s.price >= P)
        .sort((a, b) => a.price - b.price);
      profitWeapons = uniqueById(profitWeapons.concat(globalHigh.slice(0, 5)));
    }

    // Tier 3b: Arcane knives & gloves (0.70%)
    let specialPool;
    if (spec.id === 'gloves_collection') {
      specialPool = gloves.slice();
    } else if (spec.id === 'winter_shine_120') {
      specialPool = uniqueById(
        knives.filter((s) => inCollection(s)).concat(gloves.filter((s) => inCollection(s)))
      );
    } else if (spec.id === 'nameless_vault') {
      specialPool = uniqueById(
        knives.filter((s) => s.price >= 4500).concat(gloves.filter((s) => s.price >= 3800))
      );
    } else {
      const colSpecial = knives.filter(inCollection).concat(gloves.filter(inCollection));
      specialPool = colSpecial.length > 0 ? colSpecial : knives.slice(0, 6).concat(gloves.slice(0, 4));
    }

    // Tier 3c: Nameless (0.15%)
    let namelessPool = nameless.slice();
    if (spec.id !== 'nameless_vault' && namelessPool.length > 3) {
      const seed = stableHash(spec.id) % namelessPool.length;
      namelessPool = [
        namelessPool[seed],
        namelessPool[(seed + 1) % namelessPool.length],
        namelessPool[(seed + 2) % namelessPool.length]
      ];
    }

    const tierDefs = [
      { key: 'cheap', items: uniqueById(cheapPool), totalChance: 72.0 },
      { key: 'mid', items: uniqueById(midPool), totalChance: 23.0 },
      { key: 'profit_weapon', items: uniqueById(profitWeapons), totalChance: 4.15 },
      { key: 'profit_arcane_special', items: uniqueById(specialPool), totalChance: 0.7 },
      { key: 'profit_nameless', items: uniqueById(namelessPool), totalChance: 0.15 }
    ];

    const entries = [];
    for (const td of tierDefs) {
      if (!td.items.length) continue;
      const perChance = td.totalChance / td.items.length;
      let running = 0;

      td.items.forEach((skin, idx) => {
        const isLast = idx === td.items.length - 1;
        const chance = isLast
          ? Number((td.totalChance - running).toFixed(5))
          : Number(perChance.toFixed(5));
        running += chance;

        entries.push({
          id: skin.id,
          name: skin.name,
          weapon: skin.weapon,
          skin: skin.skin,
          category: skin.category,
          type: skin.type,
          rarity: skin.rarity,
          color: skin.color,
          price: skin.price,
          value: skin.price,
          collection: skin.collection,
          tier: td.key,
          chance: Math.max(0.0001, chance),
          weight: Math.max(1, Math.round(chance * 1000)),
          stattrackEligible: skin.stattrackEligible,
          stattrackPrice: skin.stattrackPrice,
          patternRange: skin.patternRange,
          isNew: skin.isNew
        });
      });
    }

    return entries;
  }

  function createAllCases(allSkins) {
    return CASE_SPECS.map((spec) => {
      const items = buildCaseItems(spec, allSkins);
      return {
        id: spec.id,
        name: spec.name,
        title: spec.name,
        collection: spec.collection,
        price: spec.price,
        cost: spec.price,
        isSpecial: spec.special,
        patch: spec.id === 'winter_shine_120' ? PATCH_VERSION : '1.2.0',
        odds: {
          cheap: 72.0,
          mid: 23.0,
          profitTotal: 5.0,
          profitWeapons: 4.15,
          arcaneSpecial: 0.7,
          nameless: 0.15
        },
        items
      };
    });
  }

  function hydrateCases(newCases) {
    if (!window.CASES_DATA) {
      window.CASES_DATA = [];
    }
    const target = window.CASES_DATA;
    const isArr = Array.isArray(target);
    const existing = isArr ? target : Object.values(target);

    const seenIds = new Set();
    const seenNames = new Set();
    for (const c of existing) {
      if (!c || typeof c !== 'object') continue;
      if (c.id != null) seenIds.add(normKey(c.id));
      if (c.name) seenNames.add(normKey(c.name));
      if (c.title) seenNames.add(normKey(c.title));
    }

    let added = 0;
    for (const cs of newCases) {
      const idKey = normKey(cs.id);
      const nameKey = normKey(cs.name);
      if (seenIds.has(idKey) || seenNames.has(nameKey)) continue;

      if (isArr) {
        target.push(cs);
      } else {
        target[cs.id] = cs;
      }
      seenIds.add(idKey);
      seenNames.add(nameKey);
      added += 1;
    }

    return {
      total: isArr ? target.length : Object.keys(target).length,
      added
    };
  }

  function rollPattern(seedOverride) {
    const num =
      typeof seedOverride === 'number' && Number.isFinite(seedOverride)
        ? Math.abs(Math.floor(seedOverride)) % 1000
        : Math.floor(Math.random() * 1000);
    return {
      pattern: num,
      patternName: PATTERN_PRESETS[num % PATTERN_PRESETS.length]
    };
  }

  function applyStatTrack(skin, kills = 0) {
    if (!skin || typeof skin !== 'object' || skin.category === 'gloves') return skin;
    const basePrice = Number(skin.basePrice || skin.price || 0);
    return Object.assign({}, skin, {
      basePrice,
      stattrack: true,
      stattrackMultiplier: STATTRACK_MULT,
      kills: Math.max(0, Math.floor(Number(kills) || 0)),
      price: roundPrice(basePrice * STATTRACK_MULT),
      value: roundPrice(basePrice * STATTRACK_MULT),
      displayName: `StatTrack™ ${skin.name}`
    });
  }

  function swapStatTrackCounters(skinA, skinB) {
    if (!skinA || !skinB || !skinA.stattrack || !skinB.stattrack) return false;
    if (normKey(skinA.weapon) !== normKey(skinB.weapon)) return false;
    const tmp = skinA.kills || 0;
    skinA.kills = skinB.kills || 0;
    skinB.kills = tmp;
    return true;
  }

  function rollCaseDrop(caseId, options = {}) {
    const data = window.CASES_DATA;
    const cases = Array.isArray(data) ? data : Object.values(data || {});
    const found = cases.find((c) => c && (normKey(c.id) === normKey(caseId) || normKey(c.name) === normKey(caseId)));
    if (!found || !Array.isArray(found.items) || !found.items.length) return null;

    let totalWeight = 0;
    for (const it of found.items) {
      totalWeight += Number(it.weight || it.chance * 1000 || 1);
    }
    let roll = Math.random() * totalWeight;
    let picked = found.items[0];
    for (const it of found.items) {
      roll -= Number(it.weight || it.chance * 1000 || 1);
      if (roll <= 0) {
        picked = it;
        break;
      }
    }

    const pat = rollPattern();
    let result = Object.assign({}, picked, {
      pattern: pat.pattern,
      patternName: pat.patternName,
      caseId: found.id
    });

    const stChance = typeof options.stattrackChance === 'number' ? options.stattrackChance : 0.1;
    if (result.stattrackEligible && Math.random() < stChance) {
      result = applyStatTrack(result, 0);
    }
    return result;
  }

  function refreshStorefrontUI() {
    const fnNames = [
      'renderCases',
      'renderCasesList',
      'renderCaseCards',
      'refreshCases',
      'updateCasesUI',
      'renderMarket',
      'renderMarketList',
      'refreshMarket',
      'updateMarketUI',
      'renderCatalog',
      'renderSkins',
      'renderShop',
      'renderAll'
    ];
    for (const name of fnNames) {
      if (typeof window[name] === 'function') {
        try {
          window[name]();
        } catch (_) {}
      }
    }
  }

  function bootDatabase() {
    const catalogSnapshot = createAllSkins();
    const casesSnapshot = createAllCases(catalogSnapshot);

    const catStats = hydrateCatalog(catalogSnapshot);
    const caseStats = hydrateCases(casesSnapshot);

    window.SO2_RARITIES = RARITIES;
    window.SO2_DB_120 = {
      version: PATCH_VERSION,
      name: PATCH_NAME,
      rarities: RARITIES,
      stattrackMultiplier: STATTRACK_MULT,
      patterns: PATTERN_PRESETS,
      counts: {
        weapons: WEAPON_TUPLES.length,
        knives: KNIFE_TUPLES.length,
        gloves: GLOVE_TUPLES.length,
        catalogAdded: catStats.added,
        catalogTotal: catStats.total,
        casesAdded: caseStats.added,
        casesTotal: caseStats.total
      },
      rollPattern,
      applyStatTrack,
      swapStatTrackCounters,
      rollCaseDrop,
      refreshUI: refreshStorefrontUI
    };

    refreshStorefrontUI();

    try {
      document.dispatchEvent(
        new CustomEvent('so2:db-updated', {
          detail: window.SO2_DB_120.counts
        })
      );
    } catch (_) {}
  }

  bootDatabase();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      bootDatabase();
    }, { once: true });
  }
})();
