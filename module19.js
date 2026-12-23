(() => {
  'use strict';

  const TAX_THRESHOLD = 5000;
  const TAX_NORMAL = 0.22;
  const TAX_LUXURY = 0.35;

  const CASE_MULT = 2.2;
  const CASE_WEIGHT_TABLE = {
    common: 52,
    uncommon: 30,
    rare: 14,
    epic: 3.2,
    legendary: 0.65,
    arcane: 0.13,
    nameless: 0.02
  };

  const UPGRADER_MIN_MULT = 2;
  const UPGRADER_REL_MULT = 0.75; // -25% от заявленного шанса
  const CONTRACT_PRICE_MULT = 0.8; // -20% от стоимости крафта

  const REWARD_DIVISOR = 5;
  const REWARD_MIN = 15;
  const REWARD_MAX = 120;

  const BP_XP_PER_LEVEL = 3000;
  const GOLD_PASS_PRICE = 250000;

  const flags = {
    taxLock: false,
    casesScaled: false,
    bpScaled: false,
    rewardsScaled: false,
    booted: false
  };

  function safeToast(msg, type = 'info') {
    if (type === 'win') type = 'info';
    if (typeof window.showToast === 'function') {
      try { window.showToast(msg, type); } catch (_) {}
    }
  }

  function safeHeader() {
    if (typeof window.renderHeader === 'function') {
      try { window.renderHeader(); } catch (_) {}
    }
  }

  function safeSave() {
    if (typeof window.saveState === 'function') {
      try { window.saveState(); } catch (_) {}
    } else if (typeof window.saveGame === 'function') {
      try { window.saveGame(); } catch (_) {}
    }
  }

  function getGameState() {
    return window.state || window.gameState || window.USER_DATA || null;
  }

  function isLiveFeedElement(el) {
    if (!el || !el.closest) return false;
    return Boolean(
      el.closest('[class*="live"], [id*="live"], [class*="ticker"], [id*="ticker"], [class*="feed"], [id*="feed"], [class*="drop"], [id*="drop"], [class*="marquee"], [id*="marquee"]')
    );
  }

  function parseNumericGold(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string') {
      const cleaned = raw.replace(/\s+/g, '').replace(/g$/i, '').replace(/[^\d.,-]/g, '').replace(',', '.');
      const num = parseFloat(cleaned);
      if (Number.isFinite(num)) return num;
    }
    return null;
  }

  function findHeaderBalanceEl() {
    const header = document.querySelector('header');
    if (!header) return null;
    const nodes = Array.from(header.querySelectorAll('span, strong, b, div, button'));
    for (const el of nodes) {
      if (isLiveFeedElement(el) || el.children.length > 0) continue;
      const txt = (el.textContent || '').trim();
      if (/^[\d\s.,]+\s*G$/i.test(txt)) return el;
    }
    return null;
  }

  function getGold() {
    const gs = getGameState();
    if (gs && typeof gs.gold === 'number' && Number.isFinite(gs.gold)) return Math.max(0, Math.round(gs.gold));
    if (typeof window.gold === 'number' && Number.isFinite(window.gold)) return Math.max(0, Math.round(window.gold));
    const el = findHeaderBalanceEl();
    if (el) {
      const parsed = parseNumericGold(el.textContent || '');
      if (parsed !== null) return Math.max(0, Math.round(parsed));
    }
    return 0;
  }

  function setGold(nextVal) {
    const next = Math.max(0, Math.round(Number(nextVal) || 0));
    const gs = getGameState();
    if (gs && typeof gs === 'object') gs.gold = next;
    if (typeof window.gold === 'number') window.gold = next;

    const el = findHeaderBalanceEl();
    if (el) {
      const hadG = /g$/i.test((el.textContent || '').trim());
      el.textContent = hadG ? `${next} G` : String(next);
    }

    safeHeader();
    safeSave();
  }

  function roundNiceCasePrice(val) {
    const n = Math.max(1, Math.round(Number(val) || 0));
    if (n >= 50000) return Math.round(n / 5000) * 5000;
    if (n >= 10000) return Math.round(n / 1000) * 1000;
    if (n >= 2000) return Math.round(n / 250) * 250;
    if (n >= 200) return Math.round(n / 50) * 50;
    return Math.max(10, Math.round(n / 10) * 10);
  }

  function normalizeRarity(raw) {
    const r = String(raw || 'common').toLowerCase().trim();
    if (r === 'nameless' || r === 'gold' || r === 'contraband') return 'nameless';
    if (r === 'arcane' || r === 'covert' || r === 'red') return 'arcane';
    if (r === 'legendary' || r === 'pink' || r === 'classified') return 'legendary';
    if (r === 'epic' || r === 'purple' || r === 'restricted') return 'epic';
    if (r === 'rare' || r === 'blue' || r === 'mil-spec') return 'rare';
    if (r === 'uncommon' || r === 'light-blue' || r === 'industrial') return 'uncommon';
    return 'common';
  }

  function applyExchangeTax(proceeds, priceHint) {
    if (flags.taxLock) return 0;
    const gross = Number(proceeds) || 0;
    if (gross <= 0) return 0;

    const basis = Number(priceHint) > 0 ? Number(priceHint) : gross;
    const rate = basis >= TAX_THRESHOLD ? TAX_LUXURY : TAX_NORMAL;
    const tax = Math.max(1, Math.round(gross * rate));
    const cur = getGold();
    const actualTax = Math.min(cur, tax);

    if (actualTax > 0) {
      flags.taxLock = true;
      try {
        setGold(cur - actualTax);
        safeToast(`Комиссия биржи: -${actualTax} G`, 'info');
      } finally {
        flags.taxLock = false;
      }
    }
    return actualTax;
  }

  function patchCasesEconomy() {
    if (flags.casesScaled) return;
    const casesData = window.CASES_DATA;
    if (!casesData) return;

    const catalog = Array.isArray(window.CATALOG_SKINS) ? window.CATALOG_SKINS : [];
    const rarityById = new Map();
    for (const s of catalog) {
      if (s && s.id != null) rarityById.set(String(s.id), normalizeRarity(s.rarity));
    }

    const cases = Array.isArray(casesData) ? casesData : Object.values(casesData);
    for (const c of cases) {
      if (!c || typeof c !== 'object') continue;

      if (!c.__m14HardPrice) {
        const basePrice = Number(c.price ?? c.cost ?? 0);
        if (basePrice > 0) {
          const nextPrice = roundNiceCasePrice(basePrice * CASE_MULT);
          if ('price' in c) c.price = nextPrice;
          if ('cost' in c) c.cost = nextPrice;
          c.__m14HardPrice = true;
        }
      }

      const pool =
        (Array.isArray(c.items) && c.items) ||
        (Array.isArray(c.skins) && c.skins) ||
        (Array.isArray(c.drops) && c.drops) ||
        (Array.isArray(c.pool) && c.pool) ||
        [];

      if (pool.length > 0) {
        const groups = new Map();
        pool.forEach((entry, idx) => {
          const r =
            entry && typeof entry === 'object'
              ? normalizeRarity(entry.rarity || (entry.id != null ? rarityById.get(String(entry.id)) : 'common'))
              : normalizeRarity(rarityById.get(String(entry)));
          if (!groups.has(r)) groups.set(r, []);
          groups.get(r).push({ entry, idx });
        });

        let totalW = 0;
        const weights = new Array(pool.length).fill(0.01);
        for (const [r, members] of groups.entries()) {
          const groupShare = CASE_WEIGHT_TABLE[r] ?? 1;
          const perItem = groupShare / members.length;
          for (const m of members) {
            weights[m.idx] = perItem;
            totalW += perItem;
          }
        }

        if (totalW > 0) {
          pool.forEach((entry, idx) => {
            const prob = weights[idx] / totalW;
            if (entry && typeof entry === 'object') {
              if ('weight' in entry) entry.weight = Number((prob * 10000).toFixed(4));
              if ('chance' in entry) entry.chance = Number((prob * 100).toFixed(5));
            }
          });
        }
      }
    }

    flags.casesScaled = true;
  }

  function clampHardReward(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return n;
    return Math.min(REWARD_MAX, Math.max(REWARD_MIN, Math.round(n / REWARD_DIVISOR)));
  }

  function patchRewardsAndBattlePass() {
    if (!flags.rewardsScaled) {
      const pools = [
        window.DAILY_REWARDS,
        window.DAILY_BONUS_REWARDS,
        window.dailyRewards,
        window.QUESTS_DATA,
        window.questsData,
        window.MISSIONS_DATA
      ];
      for (const pool of pools) {
        if (!pool) continue;
        const entries = Array.isArray(pool) ? pool : Object.values(pool);
        entries.forEach((item, idx) => {
          if (typeof item === 'number' && Array.isArray(pool)) {
            pool[idx] = clampHardReward(item);
          } else if (item && typeof item === 'object' && !item.__m14HardReward) {
            if (typeof item.gold === 'number') item.gold = clampHardReward(item.gold);
            if (typeof item.reward === 'number') item.reward = clampHardReward(item.reward);
            item.__m14HardReward = true;
          }
        });
      }
      flags.rewardsScaled = true;
    }

    if (!flags.bpScaled) {
      const gs = getGameState();
      const targets = [
        window.BATTLE_PASS_CONFIG,
        window.battlePassConfig,
        window.BattlePass,
        window.Module8,
        window.module8,
        gs && gs.battlePass
      ];
      for (const cfg of targets) {
        if (!cfg || typeof cfg !== 'object') continue;
        if ('xpPerLevel' in cfg) cfg.xpPerLevel = BP_XP_PER_LEVEL;
        if ('goldPassPrice' in cfg) cfg.goldPassPrice = GOLD_PASS_PRICE;
        if ('goldPassCost' in cfg) cfg.goldPassCost = GOLD_PASS_PRICE;
      }
      if (typeof window.GOLD_PASS_PRICE === 'number') window.GOLD_PASS_PRICE = GOLD_PASS_PRICE;
      if (typeof window.BP_XP_PER_LEVEL === 'number') window.BP_XP_PER_LEVEL = BP_XP_PER_LEVEL;
      flags.bpScaled = true;
    }
  }

  function wrapSellHooks() {
    const names = [
      'sellSkin',
      'sellInventoryItem',
      'sellItem',
      'listSkinOnMarket',
      'sellOnMarket',
      'quickSellSkin'
    ];
    for (const name of names) {
      const orig = window[name];
      if (typeof orig !== 'function' || orig.__m14HardTax) continue;
      const wrapped = function (...args) {
        const before = getGold();
        const hint =
          args.find((a) => typeof a === 'number') ||
          (args[0] && typeof args[0] === 'object' ? Number(args[0].price || args[0].value || 0) : 0);
        const res = orig.apply(this, args);
        const after = () => {
          const gained = getGold() - before;
          if (gained > 0) applyExchangeTax(gained, hint);
        };
        if (res && typeof res.then === 'function') {
          return res.then((v) => { after(); return v; });
        }
        after();
        return res;
      };
      wrapped.__m14HardTax = true;
      window[name] = wrapped;
    }
  }

  function wrapRewardHooks() {
    const names = ['claimDailyBonus', 'claimDailyReward', 'collectDailyBonus', 'claimQuestReward', 'claimMissionReward'];
    for (const name of names) {
      const orig = window[name];
      if (typeof orig !== 'function' || orig.__m14HardReward) continue;
      const wrapped = function (...args) {
        patchRewardsAndBattlePass();
        const before = getGold();
        const res = orig.apply(this, args);
        const after = () => {
          const gained = getGold() - before;
          if (gained > 0) {
            const clamped = clampHardReward(gained);
            if (clamped < gained) setGold(before + clamped);
          }
        };
        if (res && typeof res.then === 'function') {
          return res.then((v) => { after(); return v; });
        }
        after();
        return res;
      };
      wrapped.__m14HardReward = true;
      window[name] = wrapped;
    }
  }

  function wrapUpgraderAndContracts() {
    const upgraderNames = ['calcUpgradeChance', 'getUpgradeChance', 'computeUpgradeChance'];
    for (const name of upgraderNames) {
      const orig = window[name];
      if (typeof orig !== 'function' || orig.__m14HardEdge) continue;
      const wrapped = function (...args) {
        const raw = Number(orig.apply(this, args));
        if (!Number.isFinite(raw)) return raw;
        const mult = Number(args[2] ?? args[1] ?? 0);
        if (mult >= UPGRADER_MIN_MULT || raw <= 50) {
          return Math.max(1, Number((raw * UPGRADER_REL_MULT).toFixed(2)));
        }
        return raw;
      };
      wrapped.__m14HardEdge = true;
      window[name] = wrapped;
    }

    const contractNames = ['craftContract', 'executeContract', 'createContractSkin'];
    for (const name of contractNames) {
      const orig = window[name];
      if (typeof orig !== 'function' || orig.__m14ContractCut) continue;
      const wrapped = function (inputs, ...rest) {
        const res = orig.apply(this, [inputs, ...rest]);
        const scaleOutput = (out) => {
          if (!out || typeof out !== 'object') return out;
          if (typeof out.price === 'number' && out.price > 0) {
            out.price = Math.max(0.5, Math.round(out.price * CONTRACT_PRICE_MULT * 10) / 10);
          }
          if (typeof out.value === 'number' && out.value > 0) {
            out.value = Math.max(0.5, Math.round(out.value * CONTRACT_PRICE_MULT * 10) / 10);
          }
          return out;
        };
        if (res && typeof res.then === 'function') {
          return res.then(scaleOutput);
        }
        return scaleOutput(res);
      };
      wrapped.__m14ContractCut = true;
      window[name] = wrapped;
    }
  }

  function bootHardEconomy() {
    if (flags.booted) return;
    flags.booted = true;
    patchCasesEconomy();
    patchRewardsAndBattlePass();
    wrapSellHooks();
    wrapRewardHooks();
    wrapUpgraderAndContracts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(bootHardEconomy, 150), { once: true });
  } else {
    setTimeout(bootHardEconomy, 150);
  }
})();