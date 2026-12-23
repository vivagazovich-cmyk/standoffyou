/* ============================================================================
 * STANDOFF YOU — МОДУЛЬ №9 (module9.js)
 * 1. Эксклюзивная роль [ТЕСТЕР] для platonlikebloger@gmail.com:
 *    - Автопроверка email (Supabase-сессия / localStorage / state.user)
 *    - Неоновый бейдж «🛠 ТЕСТЕР» в шапке и в чате из Модуля №3
 *    - Кнопка «🐞 Баг-репорт» в шапке с автосбором телеметрии и ошибок консоли
 * 2. Система достижений (26 ачивок) и титулов:
 *    - Вкладка «🏅 Достижения» в прокручиваемой панели навигации
 *    - Автотрекинг событий кейсов, апгрейдов, Битвы кейсов, Рынка, Батл Пасса
 *    - Выбор титула в 1 клик ([Снайпер], [Мажор], [Везунчик], [Трейдер] и др.)
 * 3. Защищённый экспорт и импорт сейва (Base64 + соль + контрольная сумма):
 *    - Кнопки «Экспорт сейва» и «Импорт сейва» в окне Профиля
 *    - Античит-проверка при попытке подделать код сохранения
 * Подключается ПОСЛЕ module8.js. Без салюта при старте.
 * ============================================================================ */
(function StandoffYouModule9() {
  'use strict';

  if (typeof CATALOG_SKINS === 'undefined' || !Array.isArray(CATALOG_SKINS)) return;

  const TESTER_EMAIL = 'platonlikebloger@gmail.com';
  const STORAGE_KEY = 'sy_m9_achievements_v1';
  const SAVE_SALT = 'SY_GUARD_2026_PLATON_SALT_v9';
  const MAX_ERROR_LOG = 15;

  const m9State = {
    unlockedIds: [],
    selectedTitle: '',
    counters: {
      casesOpened: 0,
      upgradesTotal: 0,
      upgradesWon: 0,
      knivesObtained: 0,
      glovesObtained: 0,
      battlesWon: 0,
      marketBuys: 0,
      marketPeakSells: 0,
      stickersApplied: 0,
      bpClaims: 0,
      dailyBonusClaimed: 0,
      contractsSigned: 0,
      maxBalanceReached: 0,
      inventoryPeakCount: 0,
      bugReportsCopied: 0
    },
    errorLogs: []
  };

  /* ------------------------------------------------------------------------
   * 0. ПЕРЕХВАТ ОШИБОК КОНСОЛИ ДЛЯ БАГ-РЕПОРТА ТЕСТЕРА
   * ------------------------------------------------------------------------ */
  function pushErrorLog(source, message, line, col) {
    const entry = {
      time: new Date().toISOString(),
      source: String(source || 'runtime'),
      message: String(message || 'Unknown error').slice(0, 260),
      line: Number(line) || 0,
      col: Number(col) || 0
    };
    m9State.errorLogs.push(entry);
    if (m9State.errorLogs.length > MAX_ERROR_LOG) {
      m9State.errorLogs.shift();
    }
  }

  if (!window._m9ErrorHooked) {
    window._m9ErrorHooked = true;
    const prevOnError = window.onerror;
    window.onerror = function m9OnError(msg, url, line, col, err) {
      pushErrorLog(url || 'window.onerror', (err && err.message) || msg, line, col);
      if (typeof prevOnError === 'function') return prevOnError.apply(this, arguments);
      return false;
    };
    window.addEventListener('unhandledrejection', (ev) => {
      const reason = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : 'unhandledrejection';
      pushErrorLog('promise', reason, 0, 0);
    });
  }

  /* ------------------------------------------------------------------------
   * 1. ЗАГРУЗКА / СОХРАНЕНИЕ СОСТОЯНИЯ МОДУЛЯ №9
   * ------------------------------------------------------------------------ */
  function loadM9State() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        m9State.unlockedIds = Array.isArray(raw.unlockedIds) ? raw.unlockedIds.map(String) : [];
        m9State.selectedTitle = typeof raw.selectedTitle === 'string' ? raw.selectedTitle : '';
        if (raw.counters && typeof raw.counters === 'object') {
          Object.keys(m9State.counters).forEach((k) => {
            m9State.counters[k] = Math.max(0, Number(raw.counters[k]) || 0);
          });
        }
        if (Array.isArray(raw.errorLogs)) {
          m9State.errorLogs = raw.errorLogs.slice(-MAX_ERROR_LOG);
        }
      }
    } catch (_e) {}
  }

  function saveM9State() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        unlockedIds: m9State.unlockedIds,
        selectedTitle: m9State.selectedTitle,
        counters: m9State.counters,
        errorLogs: m9State.errorLogs.slice(-MAX_ERROR_LOG)
      }));
    } catch (_e) {}
  }

  function notifyInfo(msg, type = 'info') {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, type);
    }
  }

  function fmtG(n) {
    return `${Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('ru-RU')} G`;
  }

  /* ------------------------------------------------------------------------
   * 2. ОПРЕДЕЛЕНИЕ ТЕКУЩЕГО ПОЛЬЗОВАТЕЛЯ И РОЛИ [ТЕСТЕР]
   * ------------------------------------------------------------------------ */
  function detectCurrentEmail() {
    // 1) Родной state.user
    try {
      if (typeof state !== 'undefined' && state && state.user && state.user.email) {
        return String(state.user.email).trim().toLowerCase();
      }
    } catch (_e) {}

    // 2) Supabase-ключи в localStorage
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || '';
        if (!key.includes('supabase') && !key.includes('auth') && !key.includes('sb-')) continue;
        const raw = localStorage.getItem(key);
        if (!raw || raw.length > 200000) continue;
        if (raw.toLowerCase().includes(TESTER_EMAIL)) return TESTER_EMAIL;
        if (raw.startsWith('{')) {
          const parsed = JSON.parse(raw);
          const email =
            parsed?.user?.email ||
            parsed?.currentSession?.user?.email ||
            parsed?.session?.user?.email ||
            '';
          if (email) return String(email).trim().toLowerCase();
        }
      }
    } catch (_e) {}

    // 3) Запасной поиск по тексту шапки/профиля
    try {
      const profileText = (document.getElementById('authUserEmail')?.textContent || '').trim().toLowerCase();
      if (profileText.includes('@')) return profileText;
    } catch (_e) {}

    return '';
  }

  function isTesterAccount() {
    return detectCurrentEmail() === TESTER_EMAIL;
  }

  /* ------------------------------------------------------------------------
   * 3. КАТАЛОГ ИЗ 26 ДОСТИЖЕНИЙ И ТИТУЛОВ
   * ------------------------------------------------------------------------ */
  const ACHIEVEMENTS = [
    { id: 'ach_first_blood', title: 'Первая кровь', desc: 'Совершите первый апгрейд оружия', rewardGold: 1000, titleTag: '[Апгрейдер]', check: (c) => c.upgradesTotal >= 1 },
    { id: 'ach_upgrade_streak', title: 'Инженер риска', desc: 'Выиграйте 5 апгрейдов', rewardGold: 4500, titleTag: '[Риск]', check: (c) => c.upgradesWon >= 5 },
    { id: 'ach_jeweler', title: 'Ювелир', desc: 'Получите любой нож на склад', rewardGold: 6000, titleTag: '[Клинок]', check: (c) => c.knivesObtained >= 1 },
    { id: 'ach_gloves_pro', title: 'Боец в перчатках', desc: 'Получите пару перчаток на склад', rewardGold: 7500, titleTag: '[Перчатки]', check: (c) => c.glovesObtained >= 1 },
    { id: 'ach_case_opener_10', title: 'Разведчик кейсов', desc: 'Откройте 10 кейсов', rewardGold: 2500, titleTag: '[Кейсер]', check: (c) => c.casesOpened >= 10 },
    { id: 'ach_case_opener_50', title: 'Король рулетки', desc: 'Откройте 50 кейсов', rewardGold: 15000, titleTag: '[Везунчик]', check: (c) => c.casesOpened >= 50 },
    { id: 'ach_battle_winner', title: 'Гроза кейсов', desc: 'Победите в Битве кейсов 1v1', rewardGold: 8000, titleTag: '[Дуэлянт]', check: (c) => c.battlesWon >= 1 },
    { id: 'ach_battle_lord', title: 'Чемпион арены', desc: 'Выиграйте 5 Битв кейсов', rewardGold: 25000, titleTag: '[Гладиатор]', check: (c) => c.battlesWon >= 5 },
    { id: 'ach_wall_street_buy', title: 'Биржевой брокер', desc: 'Купите скин на Живом рынке', rewardGold: 3000, titleTag: '[Трейдер]', check: (c) => c.marketBuys >= 1 },
    { id: 'ach_wall_street_peak', title: 'Волк с Уолл-стрит', desc: 'Продайте скин на пике курса (+20%+)', rewardGold: 12000, titleTag: '[Волк]', check: (c) => c.marketPeakSells >= 1 },
    { id: 'ach_rich_50k', title: 'Деловой игрок', desc: 'Накопите 50 000 G на балансе', rewardGold: 5000, titleTag: '[Капитал]', check: (c) => c.maxBalanceReached >= 50000 },
    { id: 'ach_rich_250k', title: 'Мажор', desc: 'Накопите 250 000 G на балансе', rewardGold: 20000, titleTag: '[Мажор]', check: (c) => c.maxBalanceReached >= 250000 },
    { id: 'ach_millionaire', title: 'Миллионер', desc: 'Накопите 1 000 000 G на балансе', rewardGold: 75000, titleTag: '[Миллионер]', check: (c) => c.maxBalanceReached >= 1000000 },
    { id: 'ach_sniper_eye', title: 'Холодный расчёт', desc: 'Соберите 15+ предметов на складе', rewardGold: 5500, titleTag: '[Снайпер]', check: (c) => c.inventoryPeakCount >= 15 },
    { id: 'ach_armory_40', title: 'Арсенал батальона', desc: 'Соберите 40+ предметов на складе', rewardGold: 18000, titleTag: '[Арсенал]', check: (c) => c.inventoryPeakCount >= 40 },
    { id: 'ach_sticker_artist', title: 'Кастомайзер', desc: 'Примените 3 наклейки или брелока', rewardGold: 4000, titleTag: '[Дизайнер]', check: (c) => c.stickersApplied >= 3 },
    { id: 'ach_sticker_master', title: 'Мастер стиля', desc: 'Примените 15 наклеек или брелоков', rewardGold: 16000, titleTag: '[Стилист]', check: (c) => c.stickersApplied >= 15 },
    { id: 'ach_bp_claimer', title: 'Боец сезона', desc: 'Заберите 5 наград Батл Пасса', rewardGold: 6500, titleTag: '[Ветеран]', check: (c) => c.bpClaims >= 5 },
    { id: 'ach_bp_veteran', title: 'Легенда Батл Пасса', desc: 'Заберите 20 наград Батл Пасса', rewardGold: 30000, titleTag: '[Легенда]', check: (c) => c.bpClaims >= 20 },
    { id: 'ach_daily_fan', title: 'Постоянство', desc: 'Заберите ежедневный бонус', rewardGold: 2000, titleTag: '[Гость]', check: (c) => c.dailyBonusClaimed >= 1 },
    { id: 'ach_contracts_1', title: 'Сделка оформлена', desc: 'Подпишите первый контракт обмена', rewardGold: 3500, titleTag: '[Контрактёр]', check: (c) => c.contractsSigned >= 1 },
    { id: 'ach_contracts_5', title: 'Синдикат обмена', desc: 'Подпишите 5 контрактов обмена', rewardGold: 14000, titleTag: '[Синдикат]', check: (c) => c.contractsSigned >= 5 },
    { id: 'ach_lucky_upgrades_15', title: 'Укротитель удачи', desc: 'Выиграйте 15 апгрейдов', rewardGold: 22000, titleTag: '[Фортуна]', check: (c) => c.upgradesWon >= 15 },
    { id: 'ach_market_shark', title: 'Акула рынка', desc: 'Совершите 10 покупок на Рынке', rewardGold: 19000, titleTag: '[Акула]', check: (c) => c.marketBuys >= 10 },
    { id: 'ach_collector_knives_5', title: 'Коллекционер лезвий', desc: 'Получите 5 ножей за сессии', rewardGold: 35000, titleTag: '[Палач]', check: (c) => c.knivesObtained >= 5 },
    { id: 'ach_tester_report', title: 'Глаз тестера', desc: 'Сформируйте баг-репорт для админа', rewardGold: 5000, titleTag: '[QA]', check: (c) => c.bugReportsCopied >= 1 }
  ];

  function syncSnapshotCounters() {
    if (typeof state === 'undefined' || !state) return;
    const bal = Math.max(0, Number(state.balance) || 0);
    if (bal > m9State.counters.maxBalanceReached) {
      m9State.counters.maxBalanceReached = bal;
    }

    const inv = Array.isArray(state.inventory) ? state.inventory : [];
    if (inv.length > m9State.counters.inventoryPeakCount) {
      m9State.counters.inventoryPeakCount = inv.length;
    }

    let knives = 0;
    let gloves = 0;
    for (let i = 0; i < inv.length; i++) {
      const sk = CATALOG_SKINS.find((s) => s.id === inv[i].skinId);
      if (!sk) continue;
      if (sk.type === 'knife') knives++;
      if (sk.type === 'glove') gloves++;
    }
    if (knives > m9State.counters.knivesObtained) m9State.counters.knivesObtained = knives;
    if (gloves > m9State.counters.glovesObtained) m9State.counters.glovesObtained = gloves;

    if (state.stats && typeof state.stats === 'object') {
      m9State.counters.casesOpened = Math.max(m9State.counters.casesOpened, Number(state.stats.casesOpened) || 0);
      m9State.counters.upgradesTotal = Math.max(m9State.counters.upgradesTotal, Number(state.stats.upgradesDone) || 0);
      m9State.counters.upgradesWon = Math.max(m9State.counters.upgradesWon, Number(state.stats.winsCount) || 0);
    }
  }

  function evaluateAchievements(silent = false) {
    syncSnapshotCounters();
    let newlyUnlocked = 0;

    for (let i = 0; i < ACHIEVEMENTS.length; i++) {
      const ach = ACHIEVEMENTS[i];
      if (m9State.unlockedIds.includes(ach.id)) continue;
      if (ach.check(m9State.counters)) {
        m9State.unlockedIds.push(ach.id);
        newlyUnlocked++;

        if (typeof state !== 'undefined' && state) {
          state.balance = Math.floor((Number(state.balance) || 0) + ach.rewardGold);
          if (typeof saveState === 'function') saveState();
          if (typeof renderHeader === 'function') renderHeader();
        }
        if (!m9State.selectedTitle) {
          m9State.selectedTitle = ach.titleTag;
        }
        if (!silent) {
          notifyInfo(`🏅 Достижение: «${ach.title}» (+${fmtG(ach.rewardGold)})`, 'info');
        }
      }
    }

    if (newlyUnlocked > 0) {
      saveM9State();
      renderNameBadges();
      renderAchievementsTab();
    }
  }

  /* ------------------------------------------------------------------------
   * 4. БЕЙДЖИ [ТЕСТЕР] И ТИТУЛА В ШАПКЕ + ЧАТЕ МОДУЛЯ №3
   * ------------------------------------------------------------------------ */
  function getActiveTitleText() {
    if (isTesterAccount()) return '🛠 ТЕСТЕР';
    return m9State.selectedTitle || '';
  }

  function renderNameBadges() {
    const tester = isTesterAccount();
    const activeTitle = m9State.selectedTitle === '[Апгрейдер]' ? '' : (m9State.selectedTitle || '');

    // Бейджи в шапке
    const headerContainer = document.querySelector('header .flex.items-center.gap-1\\.5.min-w-0');
    if (headerContainer) {
      let badgeBox = document.getElementById('m9HeaderRoleBadges');
      if (!badgeBox) {
        badgeBox = document.createElement('div');
        badgeBox.id = 'm9HeaderRoleBadges';
        badgeBox.style.cssText = 'display:inline-flex;align-items:center;gap:4px;shrink:0;';
        headerContainer.insertBefore(badgeBox, headerContainer.firstChild);
      }

      const parts = [];
      if (tester) {
        parts.push(`<span style="padding:2px 8px;border-radius:999px;background:rgba(34,211,238,0.16);border:1px solid #22d3ee;color:#67e8f9;font-size:10px;font-weight:900;letter-spacing:0.06em;box-shadow:0 0 12px rgba(34,211,238,0.45);white-space:nowrap;">🛠 ТЕСТЕР</span>`);
      }
      if (activeTitle) {
        parts.push(`<span style="padding:2px 7px;border-radius:999px;background:rgba(245,158,11,0.14);border:1px solid rgba(251,191,36,0.55);color:#fde68a;font-size:10px;font-weight:800;white-space:nowrap;">${activeTitle}</span>`);
      }
      badgeBox.innerHTML = parts.join('');
    }

    // Кнопка «🐞 Баг-репорт» только для platonlikebloger@gmail.com
    let bugBtn = document.getElementById('m9BugReportBtn');
    if (tester && headerContainer) {
      if (!bugBtn) {
        bugBtn = document.createElement('button');
        bugBtn.id = 'm9BugReportBtn';
        bugBtn.type = 'button';
        bugBtn.textContent = '🐞 Баг-репорт';
        bugBtn.style.cssText = 'padding:5px 9px;border-radius:12px;background:rgba(236,72,153,0.18);border:1px solid rgba(244,114,182,0.7);color:#fbcfe8;font-size:11px;font-weight:900;white-space:nowrap;cursor:pointer;box-shadow:0 0 12px rgba(236,72,153,0.28);';
        bugBtn.addEventListener('click', openBugReportModal);
        const bonusBtn = document.getElementById('scHeaderBonusBtn');
        if (bonusBtn && bonusBtn.nextSibling) {
          headerContainer.insertBefore(bugBtn, bonusBtn.nextSibling);
        } else {
          headerContainer.appendChild(bugBtn);
        }
      }
      bugBtn.style.display = 'inline-flex';
    } else if (bugBtn) {
      bugBtn.style.display = 'none';
    }

    // Подсветка сообщений игрока в живом чате из Модуля №3
    const chatLog = document.getElementById('scChatLog');
    if (chatLog) {
      const items = chatLog.children;
      for (let i = 0; i < items.length; i++) {
        const box = items[i];
        const strong = box.querySelector('strong');
        if (!strong) continue;
        const badgeSpan = strong.nextElementSibling;
        if (badgeSpan && badgeSpan.textContent === 'YOU') {
          let tag = box.querySelector('.m9-chat-role-tag');
          if (!tag) {
            tag = document.createElement('span');
            tag.className = 'm9-chat-role-tag';
            tag.style.cssText = 'margin-left:5px;padding:1px 5px;border-radius:6px;font-size:8px;font-weight:900;vertical-align:middle;';
            strong.appendChild(tag);
          }
          if (tester) {
            tag.textContent = '🛠 ТЕСТЕР';
            tag.style.background = 'rgba(34,211,238,0.2)';
            tag.style.border = '1px solid #22d3ee';
            tag.style.color = '#67e8f9';
          } else if (activeTitle) {
            tag.textContent = activeTitle;
            tag.style.background = 'rgba(245,158,11,0.18)';
            tag.style.border = '1px solid rgba(251,191,36,0.5)';
            tag.style.color = '#fde68a';
          } else {
            tag.remove();
          }
        }
      }
    }
  }

  /* ------------------------------------------------------------------------
   * 5. МОДАЛЬНОЕ ОКНО «🐞 БАГ-РЕПОРТ» ДЛЯ ТЕСТЕРА
   * ------------------------------------------------------------------------ */
  function getActiveTabName() {
    const sections = document.querySelectorAll('main section[id^="tab-"]');
    for (let i = 0; i < sections.length; i++) {
      if (!sections[i].classList.contains('hidden')) {
        return sections[i].id.replace('tab-', '');
      }
    }
    return 'unknown';
  }

  function buildBugReportPayload(description) {
    const email = detectCurrentEmail() || 'guest';
    const invLen = (typeof state !== 'undefined' && Array.isArray(state.inventory)) ? state.inventory.length : 0;
    const bal = (typeof state !== 'undefined') ? Number(state.balance) || 0 : 0;
    const activeTab = getActiveTabName();

    return [
      '🐞 STANDOFF YOU — BUG REPORT (QA)',
      `👤 Tester: ${email}`,
      `🕒 Time: ${new Date().toLocaleString('ru-RU')}`,
      `📑 Active Tab: ${activeTab}`,
      `💰 Balance: ${fmtG(bal)}`,
      `🎒 Inventory Items: ${invLen}`,
      `🏅 Title: ${m9State.selectedTitle || 'none'}`,
      `🌐 Viewport: ${window.innerWidth}x${window.innerHeight}`,
      '',
      '📝 Описание бага:',
      (description || '').trim() || '(не заполнено)',
      '',
      '🧯 Последние ошибки консоли:',
      m9State.errorLogs.length
        ? m9State.errorLogs.map((e, idx) => `${idx + 1}. [${e.time}] ${e.source}:${e.line} — ${e.message}`).join('\n')
        : 'Ошибок не зафиксировано.'
    ].join('\n');
  }

  function createBugReportModal() {
    if (document.getElementById('m9BugModal')) return;

    const modal = document.createElement('div');
    modal.id = 'm9BugModal';
    modal.style.cssText = 'display:none;position:fixed;inset:0;z-index:9998;background:rgba(3,6,13,0.88);backdrop-filter:blur(10px);align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <div style="width:100%;max-width:520px;background:linear-gradient(165deg,#111827,#070b14);border:1px solid rgba(34,211,238,0.45);border-radius:22px;padding:18px;box-shadow:0 24px 60px rgba(0,0,0,0.85);color:#f8fafc;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <div style="font-size:16px;font-weight:900;color:#67e8f9;">🐞 Баг-репорт • Роль ТЕСТЕР</div>
          <button id="m9BugCloseBtn" type="button" style="width:30px;height:30px;border-radius:10px;background:#1e293b;border:none;color:#e2e8f0;font-weight:900;cursor:pointer;">✕</button>
        </div>
        <label style="display:block;font-size:11px;font-weight:800;color:#cbd5e1;margin-bottom:6px;">Опишите, что пошло не так и как воспроизвести:</label>
        <textarea id="m9BugDescInput" rows="3" placeholder="Например: при открытии кейса на мобильном..." style="width:100%;background:#060912;border:1px solid #334155;border-radius:12px;padding:10px;color:#f8fafc;font-size:12px;resize:vertical;outline:none;margin-bottom:10px;"></textarea>
        <div style="font-size:10px;font-weight:800;color:#94a3b8;text-transform:uppercase;margin-bottom:4px;">Автоматический телеметрический снимок:</div>
        <pre id="m9BugSnapshotPre" style="max-height:190px;overflow:auto;background:#05080f;border:1px solid rgba(148,163,184,0.2);border-radius:12px;padding:10px;font-size:10px;line-height:1.45;color:#bae6fd;margin:0 0 12px;white-space:pre-wrap;"></pre>
        <button id="m9BugCopyBtn" type="button" style="width:100%;padding:12px;border-radius:14px;background:linear-gradient(135deg,#22d3ee,#0284c7);border:none;color:#051424;font-weight:900;font-size:12px;cursor:pointer;">📋 Скопировать отчёт для Админа</button>
      </div>
    `;
    document.body.appendChild(modal);

    const descInput = document.getElementById('m9BugDescInput');
    const snapPre = document.getElementById('m9BugSnapshotPre');

    const refreshPreview = () => {
      snapPre.textContent = buildBugReportPayload(descInput.value);
    };

    descInput.addEventListener('input', refreshPreview);
    document.getElementById('m9BugCloseBtn').addEventListener('click', () => { modal.style.display = 'none'; });
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });

    document.getElementById('m9BugCopyBtn').addEventListener('click', async () => {
      const payload = buildBugReportPayload(descInput.value);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(payload);
        } else {
          const ta = document.createElement('textarea');
          ta.value = payload;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        m9State.counters.bugReportsCopied += 1;
        saveM9State();
        evaluateAchievements(false);
        notifyInfo('Отчёт для Админа скопирован в буфер обмена!', 'info');
      } catch (_e) {
        notifyInfo('Не удалось скопировать отчёт', 'err');
      }
    });
  }

  function openBugReportModal() {
    if (!isTesterAccount()) return;
    createBugReportModal();
    const descInput = document.getElementById('m9BugDescInput');
    const snapPre = document.getElementById('m9BugSnapshotPre');
    if (descInput && snapPre) {
      snapPre.textContent = buildBugReportPayload(descInput.value);
    }
    document.getElementById('m9BugModal').style.display = 'flex';
  }

  /* ------------------------------------------------------------------------
   * 6. ВКЛАДКА «🏅 Достижения» И ВЫБОР ТИТУЛОВ
   * ------------------------------------------------------------------------ */
  function injectAchievementsTabAndSection() {
    const nav = document.querySelector('header nav');
    const main = document.querySelector('main');
    if (!nav || !main) return;

    if (!document.querySelector('.tab-btn[data-tab="achievements"]')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.tab = 'achievements';
      btn.className = 'tab-btn px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition bg-[#0e1524] text-slate-300 border border-slate-800 hover:border-amber-400/40';
      btn.innerHTML = '<span>🏅 Достижения</span>';
      btn.addEventListener('click', () => window.switchTab('achievements'));
      nav.appendChild(btn);
    }

    if (!document.getElementById('tab-achievements')) {
      const sec = document.createElement('section');
      sec.id = 'tab-achievements';
      sec.className = 'hidden space-y-4 tab-animate';
      sec.innerHTML = `
        <div class="tactical-card p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="font-display text-lg sm:text-xl font-bold tracking-wide text-white uppercase">🏅 Достижения и титулы</h2>
              <p class="text-[11px] text-slate-400">Выполняйте 26 достижений, получайте награды в Gold и выбирайте титул рядом с ником.</p>
            </div>
            <div id="m9AchProgressBadge" class="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-xs font-black text-amber-300">0 / 26 открыто</div>
          </div>

          <div class="sub-panel p-3.5 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-extrabold text-slate-200">Активный титул: <strong id="m9ActiveTitleLabel" class="text-amber-300">Не выбран</strong></span>
              <button id="m9ClearTitleBtn" type="button" class="px-3 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300 hover:text-white">Снять титул</button>
            </div>
            <div id="m9TitlesBar" class="flex flex-wrap gap-1.5"></div>
          </div>

          <div id="m9AchievementsGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"></div>
        </div>
      `;
      main.appendChild(sec);

      document.getElementById('m9ClearTitleBtn').addEventListener('click', () => {
        m9State.selectedTitle = '';
        saveM9State();
        renderNameBadges();
        renderAchievementsTab();
      });
    }

    if (typeof window.switchTab === 'function' && !window.switchTab._m9Wrapped) {
      const prevSwitch = window.switchTab;
      window.switchTab = function m9SwitchTab(tab) {
        if (tab === 'achievements') {
          if (typeof SoundFX !== 'undefined' && SoundFX.click) SoundFX.click();
          ['upgrader', 'cases', 'contracts', 'mines', 'rocket', 'quests', 'leaderboard', 'inventory', 'battles', 'stickers', 'market', 'battlepass', 'achievements'].forEach((t) => {
            document.getElementById(`tab-${t}`)?.classList.toggle('hidden', t !== 'achievements');
          });
          document.querySelectorAll('.tab-btn').forEach((btn) => {
            const active = btn.dataset.tab === 'achievements';
            btn.className = 'tab-btn px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition ' +
              (active ? 'btn-gold' : 'bg-[#0e1524] text-slate-300 border border-slate-800 hover:border-amber-400/40');
          });
          evaluateAchievements(true);
          renderAchievementsTab();
          return;
        }
        document.getElementById('tab-achievements')?.classList.add('hidden');
        return prevSwitch.apply(this, arguments);
      };
      window.switchTab._m9Wrapped = true;
    }
  }

  function renderAchievementsTab() {
    const badge = document.getElementById('m9AchProgressBadge');
    const titleLabel = document.getElementById('m9ActiveTitleLabel');
    const titlesBar = document.getElementById('m9TitlesBar');
    const grid = document.getElementById('m9AchievementsGrid');
    if (!grid) return;

    const unlockedSet = new Set(m9State.unlockedIds);
    if (badge) badge.textContent = `${unlockedSet.size} / ${ACHIEVEMENTS.length} открыто`;
    if (titleLabel) {
      titleLabel.textContent = (m9State.selectedTitle && m9State.selectedTitle !== '[Апгрейдер]')
        ? m9State.selectedTitle
        : 'Не выбран';
    }

    const unlockedTitles = ACHIEVEMENTS
      .filter((a) => unlockedSet.has(a.id) && a.titleTag !== '[Апгрейдер]')
      .map((a) => a.titleTag);
    if (titlesBar) {
      titlesBar.innerHTML = unlockedTitles.length
        ? unlockedTitles.map((tag) => {
            const active = m9State.selectedTitle === tag;
            return `<button type="button" data-title-tag="${tag}" class="m9-title-btn px-2.5 py-1 rounded-lg text-[11px] font-black border transition ${active ? 'btn-gold' : 'bg-[#090f1d] border-slate-700 text-amber-200 hover:border-amber-400/60'}">${tag}</button>`;
          }).join('')
        : '<span class="text-[11px] text-slate-500">Выполняйте достижения, чтобы разблокировать титулы.</span>';

      titlesBar.querySelectorAll('.m9-title-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          m9State.selectedTitle = btn.dataset.titleTag;
          saveM9State();
          renderNameBadges();
          renderAchievementsTab();
        });
      });
    }

    grid.innerHTML = ACHIEVEMENTS.map((ach) => {
      const done = unlockedSet.has(ach.id);
      return `
        <div class="rounded-2xl p-3.5 border space-y-2 ${done ? 'bg-gradient-to-b from-emerald-500/12 to-[#090f1d] border-emerald-400/60' : 'bg-[#080d18] border-slate-800 opacity-80'}">
          <div class="flex items-center justify-between gap-2">
            <span class="font-display text-xs font-black text-white">${ach.title}</span>
            <span class="px-2 py-0.5 rounded-md text-[10px] font-black ${done ? 'bg-emerald-400 text-slate-950' : 'bg-slate-800 text-slate-400'}">${done ? '✓ Открыто' : ach.titleTag}</span>
          </div>
          <p class="text-[11px] text-slate-400">${ach.desc}</p>
          <div class="flex items-center justify-between text-[10px] font-bold">
            <span class="text-amber-300">Награда: +${fmtG(ach.rewardGold)}</span>
            <span class="text-slate-400">Титул: ${ach.titleTag}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  /* ------------------------------------------------------------------------
   * 7. ЗАЩИЩЁННЫЙ ЭКСПОРТ / ИМПОРТ СЕЙВА (BASE64 + СОЛЬ + КОНТРОЛЬНАЯ СУММА)
   * ------------------------------------------------------------------------ */
  function computeChecksum(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 = (h2 + Math.imul(ch ^ (i + 17), 0x85ebca6b)) >>> 0;
    }
    return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
  }

  function toBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function fromBase64Utf8(b64) {
    const bin = atob(b64.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function exportProtectedSave() {
    if (typeof state === 'undefined' || !state) return '';
    const payloadObj = {
      v: 9,
      ts: Date.now(),
      state: {
        balance: Number(state.balance) || 0,
        inventory: Array.isArray(state.inventory) ? state.inventory : [],
        stats: state.stats || {},
        user: state.user || null
      },
      m9: {
        unlockedIds: m9State.unlockedIds,
        selectedTitle: m9State.selectedTitle,
        counters: m9State.counters
      }
    };
    const jsonStr = JSON.stringify(payloadObj);
    const sig = computeChecksum(`${SAVE_SALT}:${jsonStr}`);
    const envelope = JSON.stringify({ payload: toBase64Utf8(jsonStr), sig });
    return `SY9.${toBase64Utf8(envelope)}`;
  }

  function importProtectedSave(code) {
    try {
      const clean = String(code || '').trim();
      if (!clean.startsWith('SY9.')) {
        return { ok: false, error: '🛡 Античит: файл сохранения повреждён или изменён!' };
      }
      const envelopeJson = fromBase64Utf8(clean.slice(4));
      const envelope = JSON.parse(envelopeJson);
      if (!envelope || typeof envelope.payload !== 'string' || typeof envelope.sig !== 'string') {
        return { ok: false, error: '🛡 Античит: файл сохранения повреждён или изменён!' };
      }

      const jsonStr = fromBase64Utf8(envelope.payload);
      const expectedSig = computeChecksum(`${SAVE_SALT}:${jsonStr}`);
      if (envelope.sig !== expectedSig) {
        return { ok: false, error: '🛡 Античит: файл сохранения повреждён или изменён!' };
      }

      const parsed = JSON.parse(jsonStr);
      if (!parsed || !parsed.state || typeof parsed.state.balance !== 'number' || !Array.isArray(parsed.state.inventory)) {
        return { ok: false, error: '🛡 Античит: файл сохранения повреждён или изменён!' };
      }

      if (typeof state !== 'undefined' && state) {
        state.balance = Math.max(0, Math.floor(parsed.state.balance));
        state.inventory = parsed.state.inventory;
        if (parsed.state.stats && typeof parsed.state.stats === 'object') {
          state.stats = Object.assign({}, state.stats || {}, parsed.state.stats);
        }
        if (typeof saveState === 'function') saveState();
        if (typeof renderHeader === 'function') renderHeader();
        if (typeof window.renderInventory === 'function') window.renderInventory();
      }

      if (parsed.m9 && typeof parsed.m9 === 'object') {
        m9State.unlockedIds = Array.isArray(parsed.m9.unlockedIds) ? parsed.m9.unlockedIds : m9State.unlockedIds;
        const importedTitle = typeof parsed.m9.selectedTitle === 'string' ? parsed.m9.selectedTitle : m9State.selectedTitle;
        m9State.selectedTitle = importedTitle === '[Апгрейдер]' ? '' : importedTitle;
        if (parsed.m9.counters && typeof parsed.m9.counters === 'object') {
          Object.assign(m9State.counters, parsed.m9.counters);
        }
        saveM9State();
      }

      renderNameBadges();
      renderAchievementsTab();
      return { ok: true };
    } catch (_e) {
      return { ok: false, error: '🛡 Античит: файл сохранения повреждён или изменён!' };
    }
  }

  function injectProfileSaveGuardUI() {
    const authModal = document.getElementById('authModal');
    if (!authModal) return;
    const card = authModal.querySelector('.tactical-card');
    if (!card || document.getElementById('m9SaveGuardPanel')) return;

    const panel = document.createElement('div');
    panel.id = 'm9SaveGuardPanel';
    panel.className = 'sub-panel border-emerald-500/35 p-3 space-y-2';
    panel.innerHTML = `
      <div class="text-[11px] font-extrabold text-emerald-300">🛡 Защищённый сейв (Анти-подделка)</div>
      <div class="grid grid-cols-2 gap-2">
        <button id="m9ExportSaveBtn" type="button" class="py-2 rounded-xl btn-emerald font-black text-[11px]">Экспорт сейва</button>
        <button id="m9ImportSaveBtn" type="button" class="py-2 rounded-xl btn-gold font-black text-[11px]">Импорт сейва</button>
      </div>
      <textarea id="m9SaveCodeBox" rows="2" placeholder="Код сохранения SY9.... появится здесь или вставьте его для импорта" class="w-full bg-[#060912] border border-slate-700 rounded-xl p-2 text-[10px] text-slate-200 font-mono outline-none"></textarea>
      <div id="m9SaveStatusMsg" class="text-[10px] font-bold text-slate-400"></div>
    `;
    card.appendChild(panel);

    const box = document.getElementById('m9SaveCodeBox');
    const statusMsg = document.getElementById('m9SaveStatusMsg');

    document.getElementById('m9ExportSaveBtn').addEventListener('click', async () => {
      const code = exportProtectedSave();
      box.value = code;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(code);
      } catch (_e) {}
      statusMsg.textContent = '✓ Сейв экспортирован и защищён контрольной суммой.';
      statusMsg.style.color = '#34d399';
      notifyInfo('Защищённый сейв скопирован!', 'info');
    });

    document.getElementById('m9ImportSaveBtn').addEventListener('click', () => {
      const res = importProtectedSave(box.value);
      if (!res.ok) {
        statusMsg.textContent = res.error;
        statusMsg.style.color = '#f87171';
        notifyInfo(res.error, 'err');
        return;
      }
      statusMsg.textContent = '✓ Сейв успешно проверен и загружен!';
      statusMsg.style.color = '#34d399';
      notifyInfo('Сейв успешно загружен!', 'info');
    });
  }

  /* ------------------------------------------------------------------------
   * 8. АВТОТРЕКИНГ ИГРОВЫХ СОБЫТИЙ ДЛЯ ДОСТИЖЕНИЙ
   * ------------------------------------------------------------------------ */
  function hookAchievementEvents() {
    if (!document.body.dataset.m9ClickBound) {
      document.body.dataset.m9ClickBound = '1';
      document.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('button') : null;
        if (!btn) return;
        const id = btn.id || '';
        const txt = (btn.textContent || '').toLowerCase();

        if (id === 'spinCaseBtn' || txt.includes('открыть кейс')) {
          m9State.counters.casesOpened += 1;
        } else if (id === 'upgradeBtn' || txt.includes('апгрейд')) {
          m9State.counters.upgradesTotal += 1;
        } else if (id === 'm5CreateBtn' || txt.includes('создать битву')) {
          setTimeout(() => {
            const banner = document.getElementById('m5WinnerBanner');
            if (banner && banner.textContent && banner.textContent.includes('Вы забрали')) {
              m9State.counters.battlesWon += 1;
              saveM9State();
              evaluateAchievements(false);
            }
          }, 3600);
        } else if (btn.classList.contains('m7-buy-btn')) {
          m9State.counters.marketBuys += 1;
        } else if (btn.classList.contains('m7-sell-btn')) {
          const card = btn.closest('.skin-card');
          if (card && card.textContent && card.textContent.includes('ПИК')) {
            m9State.counters.marketPeakSells += 1;
          }
        } else if (btn.classList.contains('m6-apply-btn')) {
          m9State.counters.stickersApplied += 1;
        } else if (btn.classList.contains('m8-claim-btn') || id === 'm8ClaimAllBtn') {
          m9State.counters.bpClaims += 1;
        } else if (id === 'm9BugCopyBtn') {
          m9State.counters.bugReportsCopied += 1;
        } else if (txt.includes('подписать контракт')) {
          m9State.counters.contractsSigned += 1;
        }

        saveM9State();
        evaluateAchievements(false);
      }, true);
    }

    if (typeof window.pushLiveDrop === 'function' && !window.pushLiveDrop._m9Hooked) {
      const origDrop = window.pushLiveDrop;
      window.pushLiveDrop = function m9PushDrop(userName, skin) {
        const isPlayer = userName === 'Вы' || (typeof state !== 'undefined' && state.user && userName === (state.user.displayName || state.user.email));
        if (isPlayer && skin) {
          if (skin.type === 'knife') m9State.counters.knivesObtained += 1;
          if (skin.type === 'glove') m9State.counters.glovesObtained += 1;
          if (skin.rarity === 'arcane' || skin.rarity === 'nameless') {
            m9State.counters.upgradesWon += 1;
          }
          saveM9State();
          evaluateAchievements(false);
        }
        return origDrop.apply(this, arguments);
      };
      window.pushLiveDrop._m9Hooked = true;
    }
  }

  /* ------------------------------------------------------------------------
   * 9. ИНИЦИАЛИЗАЦИЯ БЕЗ САЛЮТА ПРИ СТАРТЕ
   * ------------------------------------------------------------------------ */
  loadM9State();
  if (m9State.selectedTitle === '[Апгрейдер]') {
    m9State.selectedTitle = '';
    saveM9State();
  }
  injectAchievementsTabAndSection();
  createBugReportModal();
  injectProfileSaveGuardUI();
  hookAchievementEvents();
  evaluateAchievements(true);
  renderNameBadges();
  renderAchievementsTab();

  setInterval(() => {
    injectProfileSaveGuardUI();
    renderNameBadges();
    syncSnapshotCounters();
    saveM9State();
  }, 1500);

  console.log('[StandoffYou] Module #9 loaded: Tester role, 26 achievements, titles & guarded save ready.');
})();