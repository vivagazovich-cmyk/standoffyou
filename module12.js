/* ============================================================================
 * STANDOFF YOU — МОДУЛЬ №12 (module12.js)
 * Мега-пак на 1 120 уникальных скинов (35 моделей × 32 раскраски),
 * 25 новых тематических кейсов и оптимизация рендера длинных списков.
 * Подключается ПОСЛЕ module11.js. Без MutationObserver и без салюта при старте.
 * ============================================================================ */
(function StandoffYouModule12() {
  'use strict';

  if (typeof CATALOG_SKINS === 'undefined' || !Array.isArray(CATALOG_SKINS)) return;
  if (typeof CASES_DATA === 'undefined' || !Array.isArray(CASES_DATA)) return;

  /* ------------------------------------------------------------------------
   * 1. ПОЛНЫЙ СПИСОК ИЗ 35 МОДЕЛЕЙ ОРУЖИЯ И ПЕРЧАТОК
   * ------------------------------------------------------------------------ */
  const WEAPON_MODELS = [
    { key: 'karambit', name: 'Karambit', type: 'knife', basePrice: 12000 },
    { key: 'm9_bayonet', name: 'M9 Bayonet', type: 'knife', basePrice: 10500 },
    { key: 'butterfly', name: 'Butterfly', type: 'knife', basePrice: 10800 },
    { key: 'kunai', name: 'Kunai', type: 'knife', basePrice: 8200 },
    { key: 'scorpion', name: 'Scorpion', type: 'knife', basePrice: 7800 },
    { key: 'tanto', name: 'Tanto', type: 'knife', basePrice: 8900 },
    { key: 'dual_daggers', name: 'Dual Daggers', type: 'knife', basePrice: 7400 },
    { key: 'kukri', name: 'Kukri', type: 'knife', basePrice: 8400 },
    { key: 'fang', name: 'Fang', type: 'knife', basePrice: 7100 },
    { key: 'sting', name: 'Sting', type: 'knife', basePrice: 6900 },

    { key: 'gloves_autumn', name: 'Gloves Autumn', type: 'glove', basePrice: 9200 },
    { key: 'gloves_champion', name: 'Gloves Champion', type: 'glove', basePrice: 11400 },
    { key: 'gloves_geometric', name: 'Gloves Geometric', type: 'glove', basePrice: 8600 },
    { key: 'gloves_living_flame', name: 'Gloves Living Flame', type: 'glove', basePrice: 12600 },
    { key: 'gloves_neuro', name: 'Gloves Neuro', type: 'glove', basePrice: 9800 },
    { key: 'gloves_steam_rider', name: 'Gloves Steam Rider', type: 'glove', basePrice: 10400 },
    { key: 'gloves_burning_fists', name: 'Gloves Burning Fists', type: 'glove', basePrice: 14500 },

    { key: 'akr', name: 'AKR', type: 'rifle', basePrice: 3200 },
    { key: 'akr12', name: 'AKR12', type: 'rifle', basePrice: 3400 },
    { key: 'm4', name: 'M4', type: 'rifle', basePrice: 3100 },
    { key: 'm4a1', name: 'M4A1', type: 'rifle', basePrice: 3500 },
    { key: 'm16', name: 'M16', type: 'rifle', basePrice: 2800 },
    { key: 'famas', name: 'FAMAS', type: 'rifle', basePrice: 2200 },

    { key: 'awm', name: 'AWM', type: 'sniper', basePrice: 5400 },
    { key: 'm40', name: 'M40', type: 'sniper', basePrice: 3900 },
    { key: 'm110', name: 'M110', type: 'sniper', basePrice: 4300 },

    { key: 'deagle', name: 'Desert Eagle', type: 'pistol', basePrice: 1900 },
    { key: 'usp', name: 'USP', type: 'pistol', basePrice: 1250 },
    { key: 'glock', name: 'Glock', type: 'pistol', basePrice: 950 },
    { key: 'p350', name: 'P350', type: 'pistol', basePrice: 820 },
    { key: 'five_seven', name: 'Five-Seven', type: 'pistol', basePrice: 1050 },

    { key: 'mp7', name: 'MP7', type: 'smg', basePrice: 1450 },
    { key: 'p90', name: 'P90', type: 'smg', basePrice: 1750 },
    { key: 'ump45', name: 'UMP45', type: 'smg', basePrice: 1350 },
    { key: 'sm1014', name: 'SM1014', type: 'shotgun', basePrice: 2100 }
  ];

  /* ------------------------------------------------------------------------
   * 2. ПОЛНЫЙ СПИСОК ИЗ 32 УНИКАЛЬНЫХ РАСКРАСОК
   * ------------------------------------------------------------------------ */
  const FINISH_PALETTE = [
    { name: 'Dragon Glass', rarity: 'nameless', mult: 145, color: '#ef4444' },
    { name: 'Gold', rarity: 'nameless', mult: 165, color: '#facc15' },
    { name: 'Treasure Hunter', rarity: 'nameless', mult: 135, color: '#f59e0b' },
    { name: 'Necromancer', rarity: 'arcane', mult: 78, color: '#a855f7' },
    { name: 'Cyber', rarity: 'arcane', mult: 64, color: '#22d3ee' },
    { name: 'Nebula', rarity: 'arcane', mult: 72, color: '#c084fc' },
    { name: 'Emerald', rarity: 'legendary', mult: 24, color: '#10b981' },
    { name: 'Inferno', rarity: 'arcane', mult: 68, color: '#fb923c' },
    { name: 'Arctic', rarity: 'rare', mult: 4.6, color: '#7dd3fc' },
    { name: 'Samurai', rarity: 'legendary', mult: 29, color: '#dc2626' },
    { name: 'Yakuza', rarity: 'arcane', mult: 84, color: '#e11d48' },
    { name: 'Venom', rarity: 'epic', mult: 11.5, color: '#22c55e' },
    { name: 'Blaze', rarity: 'legendary', mult: 26, color: '#f97316' },
    { name: 'Galaxy', rarity: 'arcane', mult: 75, color: '#6366f1' },
    { name: 'Royal', rarity: 'legendary', mult: 31, color: '#eab308' },
    { name: 'Toxic', rarity: 'epic', mult: 10.8, color: '#84cc16' },
    { name: 'Phoenix', rarity: 'arcane', mult: 82, color: '#fb7185' },
    { name: 'Prism', rarity: 'legendary', mult: 27, color: '#38bdf8' },
    { name: 'Tiger', rarity: 'epic', mult: 12.2, color: '#d97706' },
    { name: 'Carbon', rarity: 'uncommon', mult: 1.9, color: '#64748b' },
    { name: 'Graffiti', rarity: 'rare', mult: 4.2, color: '#ec4899' },
    { name: 'Sunset', rarity: 'epic', mult: 11.0, color: '#f43f5e' },
    { name: 'Frost', rarity: 'rare', mult: 4.9, color: '#60a5fa' },
    { name: 'Onyx', rarity: 'uncommon', mult: 2.1, color: '#334155' },
    { name: 'Sapphire', rarity: 'legendary', mult: 25, color: '#2563eb' },
    { name: 'Ruby', rarity: 'legendary', mult: 28, color: '#e11d48' },
    { name: 'Jade', rarity: 'epic', mult: 12.6, color: '#059669' },
    { name: 'Bloodsport', rarity: 'arcane', mult: 66, color: '#f43f5e' },
    { name: 'Hyper Beast', rarity: 'arcane', mult: 79, color: '#d946ef' },
    { name: 'Mecha', rarity: 'legendary', mult: 23, color: '#06b6d4' },
    { name: 'Phantom', rarity: 'epic', mult: 13.4, color: '#818cf8' },
    { name: 'Void', rarity: 'common', mult: 0.45, color: '#475569' }
  ];

  /* ------------------------------------------------------------------------
   * 3. ГЕНЕРАЦИЯ 1 120 УНИКАЛЬНЫХ СКИНОВ (35 × 32) БЕЗ ДУБЛИКАТОВ ПО NAME
   * ------------------------------------------------------------------------ */
  const existingNames = new Set(CATALOG_SKINS.map((s) => String(s.name || '').toLowerCase()));
  const existingIds = new Set(CATALOG_SKINS.map((s) => String(s.id || '')));

  const buckets = {
    cyber: [],
    dragon: [],
    samurai: [],
    toxic: [],
    galaxy: [],
    royal: [],
    frost: [],
    venom: [],
    knife: [],
    glove: [],
    school: [],
    nameless: [],
    arcane: [],
    sniper: [],
    pistol: [],
    smg: [],
    allNew: []
  };

  let addedSkinsCount = 0;

  for (let wIdx = 0; wIdx < WEAPON_MODELS.length; wIdx++) {
    const model = WEAPON_MODELS[wIdx];
    for (let fIdx = 0; fIdx < FINISH_PALETTE.length; fIdx++) {
      const fin = FINISH_PALETTE[fIdx];
      const fullName = `${model.name} "${fin.name}"`;
      const nameKey = fullName.toLowerCase();
      if (existingNames.has(nameKey)) continue;

      const id = `m12_${model.key}_${fIdx}`;
      if (existingIds.has(id)) continue;

      const jitter = 0.92 + (((wIdx * 13 + fIdx * 7) % 17) * 0.01);
      const price = Math.max(5, Math.round(model.basePrice * fin.mult * jitter));

      const skin = {
        id,
        name: fullName,
        type: model.type,
        rarity: fin.rarity,
        price,
        accent: fin.color
      };

      CATALOG_SKINS.push(skin);
      existingNames.add(nameKey);
      existingIds.add(id);
      addedSkinsCount++;
      buckets.allNew.push(id);

      if (model.type === 'knife') buckets.knife.push(id);
      if (model.type === 'glove') buckets.glove.push(id);
      if (model.type === 'sniper') buckets.sniper.push(id);
      if (model.type === 'pistol') buckets.pistol.push(id);
      if (model.type === 'smg' || model.type === 'shotgun') buckets.smg.push(id);

      if (fin.rarity === 'nameless') buckets.nameless.push(id);
      if (fin.rarity === 'arcane') buckets.arcane.push(id);
      if (price <= 4500) buckets.school.push(id);

      const fLower = fin.name.toLowerCase();
      if (fLower.includes('cyber') || fLower.includes('mecha') || fLower.includes('prism')) buckets.cyber.push(id);
      if (fLower.includes('dragon') || fLower.includes('phoenix') || fLower.includes('inferno')) buckets.dragon.push(id);
      if (fLower.includes('samurai') || fLower.includes('yakuza')) buckets.samurai.push(id);
      if (fLower.includes('toxic') || fLower.includes('venom') || fLower.includes('emerald')) buckets.toxic.push(id);
      if (fLower.includes('galaxy') || fLower.includes('nebula') || fLower.includes('void')) buckets.galaxy.push(id);
      if (fLower.includes('gold') || fLower.includes('royal') || fLower.includes('treasure')) buckets.royal.push(id);
      if (fLower.includes('frost') || fLower.includes('arctic') || fLower.includes('sapphire')) buckets.frost.push(id);
      if (fLower.includes('venom') || fLower.includes('bloodsport') || fLower.includes('ruby')) buckets.venom.push(id);
    }
  }

  function samplePool(arr, count = 10, seedOffset = 0) {
    const src = Array.isArray(arr) && arr.length ? arr : buckets.allNew;
    if (!src.length) return CATALOG_SKINS.slice(0, 6).map((s) => s.id);
    const out = [];
    const step = Math.max(1, Math.floor(src.length / count));
    for (let i = 0; i < count; i++) {
      out.push(src[(i * step + seedOffset) % src.length]);
    }
    return out;
  }

  /* ------------------------------------------------------------------------
   * 4. 25 НОВЫХ ТЕМАТИЧЕСКИХ КЕЙСОВ И БОКСОВ В CASES_DATA
   * ------------------------------------------------------------------------ */
  const existingCaseIds = new Set(CASES_DATA.map((c) => c.id));
  const existingCaseNames = new Set(CASES_DATA.map((c) => String(c.name || '').toLowerCase()));

  const NEW_CASES_M12 = [
    { id: 'm12_cyberpunk_case', name: 'Cyberpunk Case', price: 6500, accent: '#22d3ee', desc: 'Кибер-скины, Mecha и Prism из мега-пака №12', pool: samplePool(buckets.cyber, 10, 1) },
    { id: 'm12_dragon_empire_case', name: 'Dragon Empire Case', price: 14500, accent: '#ef4444', desc: 'Dragon Glass, Phoenix и Inferno', pool: samplePool(buckets.dragon, 10, 2) },
    { id: 'm12_samurai_box', name: 'Samurai Box', price: 9800, accent: '#dc2626', desc: 'Клинки и винтовки в стиле Samurai и Yakuza', pool: samplePool(buckets.samurai, 10, 3) },
    { id: 'm12_toxic_waste_case', name: 'Toxic Waste Case', price: 4200, accent: '#84cc16', desc: 'Ядовитые раскраски Toxic, Venom и Emerald', pool: samplePool(buckets.toxic, 10, 4) },
    { id: 'm12_galaxy_case', name: 'Galaxy Case', price: 11200, accent: '#6366f1', desc: 'Космос: Galaxy, Nebula и Void', pool: samplePool(buckets.galaxy, 10, 5) },
    { id: 'm12_royal_gold_box', name: 'Royal Gold Box', price: 18500, accent: '#facc15', desc: 'Золото, Royal и Treasure Hunter', pool: samplePool(buckets.royal, 10, 6) },
    { id: 'm12_frostbite_case', name: 'Frostbite Case', price: 5400, accent: '#60a5fa', desc: 'Ледяной дроп: Frost, Arctic и Sapphire', pool: samplePool(buckets.frost, 10, 7) },
    { id: 'm12_venom_strike_case', name: 'Venom Strike Case', price: 8900, accent: '#e11d48', desc: 'Агрессивные Venom, Bloodsport и Ruby', pool: samplePool(buckets.venom, 10, 8) },
    { id: 'm12_knife_mania_case', name: 'Knife Mania Case', price: 24000, accent: '#f59e0b', desc: 'Все 10 моделей ножей из мега-пака №12', pool: samplePool(buckets.knife, 12, 9) },
    { id: 'm12_glove_master_box', name: 'Glove Master Box', price: 22500, accent: '#fb923c', desc: '7 боевых серий перчаток', pool: samplePool(buckets.glove, 10, 10) },
    { id: 'm12_nameless_legends', name: 'Nameless Legends', price: 45000, accent: '#fde047', desc: 'Сверхредкий пул Nameless-артефактов', risky: true, pool: samplePool(buckets.nameless, 10, 11) },
    { id: 'm12_school_break_case', name: 'School Break Case', price: 1200, accent: '#34d399', desc: 'Доступный кейс для перемены с шансом на топ', pool: samplePool(buckets.school, 10, 12) },
    { id: 'm12_arcane_reactor_v2', name: 'Arcane Reactor V2', price: 19000, accent: '#a855f7', desc: 'Энергия Arcane-скинов', pool: samplePool(buckets.arcane, 10, 13) },
    { id: 'm12_sniper_elite_case', name: 'Sniper Elite Case', price: 7800, accent: '#38bdf8', desc: 'AWM, M40 и M110 в редких раскрасках', pool: samplePool(buckets.sniper, 10, 14) },
    { id: 'm12_pistol_rush_v2', name: 'Pistol Rush V2', price: 3100, accent: '#fbbf24', desc: 'Desert Eagle, USP, Glock, P350, Five-Seven', pool: samplePool(buckets.pistol, 10, 15) },
    { id: 'm12_smg_blitz_box', name: 'SMG Blitz Box', price: 3600, accent: '#14b8a6', desc: 'MP7, P90, UMP45 и SM1014', pool: samplePool(buckets.smg, 10, 16) },
    { id: 'm12_karambit_vault_v2', name: 'Karambit Vault V2', price: 28000, accent: '#f43f5e', desc: 'Хранилище керамбитов нового поколения', pool: buckets.knife.filter((id) => id.includes('karambit')).slice(0, 10) },
    { id: 'm12_butterfly_vault_v2', name: 'Butterfly Vault V2', price: 26000, accent: '#ec4899', desc: 'Коллекция Butterfly из мега-пака', pool: buckets.knife.filter((id) => id.includes('butterfly')).slice(0, 10) },
    { id: 'm12_m9_vault_v2', name: 'M9 Bayonet Vault V2', price: 25500, accent: '#c084fc', desc: 'Штык-ножи M9 Bayonet', pool: buckets.knife.filter((id) => id.includes('m9_bayonet')).slice(0, 10) },
    { id: 'm12_hyper_beast_box', name: 'Hyper Beast Box', price: 15800, accent: '#d946ef', desc: 'Яркие Hyper Beast и Graffiti', pool: samplePool(buckets.allNew, 10, 19) },
    { id: 'm12_crimson_syndicate', name: 'Crimson Syndicate', price: 13400, accent: '#e11d48', desc: 'Багровые и огненные раскраски', pool: samplePool(buckets.venom, 10, 21) },
    { id: 'm12_stealth_ops_case', name: 'Stealth Ops Case', price: 5900, accent: '#64748b', desc: 'Carbon, Onyx и Phantom для скрытных рейдов', pool: samplePool(buckets.frost, 10, 23) },
    { id: 'm12_jade_dynasty_box', name: 'Jade Dynasty Box', price: 8400, accent: '#059669', desc: 'Нефритовые и изумрудные трофеи', pool: samplePool(buckets.toxic, 10, 25) },
    { id: 'm12_sunset_mirage_case', name: 'Sunset Mirage Case', price: 6200, accent: '#fb923c', desc: 'Тёплый закат и неоновые акценты', pool: samplePool(buckets.cyber, 10, 27) },
    { id: 'm12_omega_mega_box', name: 'Omega Mega Box', price: 55000, accent: '#fef08a', desc: 'Финальный мега-бокс модуля №12', risky: true, pool: samplePool(buckets.nameless, 12, 29) }
  ];

  let addedCasesCount = 0;
  for (let i = 0; i < NEW_CASES_M12.length; i++) {
    const c = NEW_CASES_M12[i];
    const nKey = String(c.name || '').toLowerCase();
    if (existingCaseIds.has(c.id) || existingCaseNames.has(nKey)) continue;
    if (!Array.isArray(c.pool) || c.pool.length < 2) {
      c.pool = samplePool(buckets.allNew, 8, i);
    }
    CASES_DATA.push(c);
    existingCaseIds.add(c.id);
    existingCaseNames.add(nKey);
    addedCasesCount++;
  }

  /* ------------------------------------------------------------------------
   * 5. ОПТИМИЗАЦИЯ РЕНДЕРА ДЛИННЫХ СПИСКОВ (ЛИМИТ 120 КАРТОЧЕК БЕЗ ПОИСКА)
   * ------------------------------------------------------------------------ */
  const RENDER_CAP = 120;

  function patchLongListRendering() {
    if (typeof window.renderFullCatalog === 'function' && !window.renderFullCatalog._m12Capped) {
      const origCatalog = window.renderFullCatalog;
      window.renderFullCatalog = function m12CappedCatalog() {
        const grid = document.getElementById('fullCatalogGrid');
        const searchEl = document.getElementById('catalogSearchInput') || document.getElementById('fullCatalogSearch');
        const q = searchEl ? String(searchEl.value || '').trim() : '';

        if (!grid || q.length > 0 || CATALOG_SKINS.length <= RENDER_CAP) {
          return origCatalog.apply(this, arguments);
        }

        const slice = CATALOG_SKINS.slice(0, RENDER_CAP);
        const origArr = CATALOG_SKINS.splice(0, CATALOG_SKINS.length, ...slice);
        try {
          origCatalog.apply(this, arguments);
        } finally {
          CATALOG_SKINS.splice(0, CATALOG_SKINS.length, ...origArr);
        }

        if (!document.getElementById('m12CatalogCapNote')) {
          const note = document.createElement('div');
          note.id = 'm12CatalogCapNote';
          note.className = 'col-span-full text-center text-[11px] text-amber-300 font-bold py-2';
          note.textContent = `Показаны первые ${RENDER_CAP} из ${CATALOG_SKINS.length} скинов для плавности. Используйте поиск или фильтр для остальных.`;
          grid.appendChild(note);
        }
      };
      window.renderFullCatalog._m12Capped = true;
    }
  }

  patchLongListRendering();

  try {
    if (typeof window.renderCasesGrid === 'function') window.renderCasesGrid();
    if (typeof window.renderFullCatalog === 'function') window.renderFullCatalog();
  } catch (_e) {}

  console.log(`[StandoffYou] Module #12 loaded: +${addedSkinsCount} skins (total ${CATALOG_SKINS.length}), +${addedCasesCount} cases.`);
})();