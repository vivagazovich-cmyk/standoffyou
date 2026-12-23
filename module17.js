(() => {
  'use strict';

  const OWNER_EMAIL = 'gelikdani15@gmail.com';
  const CHANNEL_NAME = 'standoff_you_admin_abuse_v1';
  const BANNER_ID = 'sy-admin-abuse-countdown';
  const STYLE_ID = 'sy-admin-abuse-style';
  const TRIGGER_BTN_ID = 'sy-admin-abuse-trigger-btn';
  const TIME_API_URL = 'https://worldtimeapi.org/api/timezone/Europe/Kyiv';
  const EVENT_DURATION_MS = 60 * 60 * 1000;
  const MANUAL_DURATION_MS = 30 * 60 * 1000;

  const state = {
    clockOffsetMs: 0,
    manualUntilMs: 0,
    supabase: null,
    channel: null,
    ready: false,
    isOwner: false,
    tickTimer: null,
    syncTimer: null
  };

  function safeToast(msg, type = 'info') {
    if (type === 'win') type = 'info';
    if (typeof window.showToast === 'function') {
      try { window.showToast(msg, type); } catch (_) {}
    }
  }

  function resolveSupabase() {
    if (window.supabaseClient && typeof window.supabaseClient.channel === 'function') return window.supabaseClient;
    if (window.sb && typeof window.sb.channel === 'function') return window.sb;
    if (window.supabase && typeof window.supabase.channel === 'function') return window.supabase;
    return null;
  }

  function isJwtNotExpired(token) {
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    try {
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded));
      if (typeof payload.exp === 'number' && payload.exp <= Math.floor(Date.now() / 1000)) {
        return false;
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function readAuthFromStorage() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !/auth-token/i.test(key)) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        let parsed;
        try { parsed = JSON.parse(raw); } catch (_) { continue; }
        const sess = parsed && (parsed.currentSession || parsed.session || parsed);
        const user = sess && (sess.user || (parsed && parsed.user));
        const email = user && typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
        const token = sess && (sess.access_token || sess.accessToken);
        if (email && isJwtNotExpired(token)) return email;
      }
    } catch (_) {}
    return '';
  }

  async function verifyOwner() {
    const sb = resolveSupabase();
    let email = '';

    if (sb && sb.auth) {
      try {
        if (typeof sb.auth.getUser === 'function') {
          const { data, error } = await sb.auth.getUser();
          if (!error && data && data.user && typeof data.user.email === 'string') {
            email = data.user.email.trim().toLowerCase();
          }
        }
        if (!email && typeof sb.auth.getSession === 'function') {
          const { data, error } = await sb.auth.getSession();
          const sess = data && data.session;
          if (!error && sess && sess.user && typeof sess.user.email === 'string') {
            const valid = sess.access_token ? isJwtNotExpired(sess.access_token) : true;
            if (valid) email = sess.user.email.trim().toLowerCase();
          }
        }
      } catch (_) {}
    }

    if (!email) email = readAuthFromStorage();
    state.isOwner = email === OWNER_EMAIL;
    if (!state.isOwner) {
      document.querySelectorAll(`#${TRIGGER_BTN_ID}`).forEach((el) => el.remove());
    }
    return state.isOwner;
  }

  async function syncKyivTime() {
    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeout = controller ? setTimeout(() => controller.abort(), 4500) : null;
      const res = await fetch(TIME_API_URL, {
        cache: 'no-store',
        signal: controller ? controller.signal : undefined
      });
      if (timeout) clearTimeout(timeout);
      if (!res.ok) return;
      const data = await res.json();
      const serverMs =
        typeof data.unixtime === 'number'
          ? data.unixtime * 1000
          : Date.parse(data.datetime || '');
      if (Number.isFinite(serverMs)) {
        state.clockOffsetMs = serverMs - Date.now();
      }
    } catch (_) {}
  }

  function getServerNowMs() {
    return Date.now() + state.clockOffsetMs;
  }

  function getKyivParts(utcMs) {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Kyiv',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hour12: false
    });
    const map = {};
    for (const part of fmt.formatToParts(new Date(utcMs))) {
      if (part.type !== 'literal') map[part.type] = part.value;
    }
    return {
      year: Number(map.year),
      month: Number(map.month),
      day: Number(map.day),
      hour: Number(map.hour),
      minute: Number(map.minute),
      second: Number(map.second),
      weekday: map.weekday
    };
  }

  function kyivLocalToUtcMs(year, month, day, hour, minute, second) {
    let guess = Date.UTC(year, month - 1, day, hour, minute, second);
    for (let i = 0; i < 3; i++) {
      const p = getKyivParts(guess);
      const actual = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
      const target = Date.UTC(year, month - 1, day, hour, minute, second);
      guess += target - actual;
    }
    return guess;
  }

  function getScheduleStatus(nowMs) {
    if (state.manualUntilMs > nowMs) {
      return { mode: 'manual', remainingMs: state.manualUntilMs - nowMs };
    }

    const weekdayIndex = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const p = getKyivParts(nowMs);
    const wd = weekdayIndex[p.weekday] ?? 0;

    const daysToThu = (4 - wd + 7) % 7;
    let candidateStartUtc = kyivLocalToUtcMs(p.year, p.month, p.day + daysToThu, 14, 0, 0);

    if (nowMs >= candidateStartUtc && nowMs < candidateStartUtc + EVENT_DURATION_MS) {
      return { mode: 'active', remainingMs: candidateStartUtc + EVENT_DURATION_MS - nowMs };
    }

    if (nowMs >= candidateStartUtc + EVENT_DURATION_MS) {
      candidateStartUtc = kyivLocalToUtcMs(p.year, p.month, p.day + daysToThu + 7, 14, 0, 0);
    }

    return { mode: 'upcoming', remainingMs: Math.max(0, candidateStartUtc - nowMs) };
  }

  function formatDuration(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;

    const hh = String(hours).padStart(2, '0');
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');

    if (days > 0) return `${days}д ${hh}:${mm}:${ss}`;
    if (hours > 0) return `${hh}:${mm}:${ss}`;
    return `${mm}:${ss}`;
  }

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${BANNER_ID} {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        box-sizing: border-box;
        padding: 8px 14px;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.04em;
        color: #f8fafc;
        background: linear-gradient(90deg, #111827 0%, #1e293b 50%, #111827 100%);
        border-bottom: 1px solid rgba(251, 191, 36, 0.35);
        position: relative;
        z-index: 900;
        text-align: center;
      }
      #${BANNER_ID} .sy-abuse-time {
        color: #fbbf24;
        font-variant-numeric: tabular-nums;
      }
      #${BANNER_ID}.is-live {
        background: linear-gradient(90deg, #7f1d1d 0%, #b45309 50%, #7f1d1d 100%);
        border-bottom-color: #fbbf24;
        color: #fffbeb;
        animation: syAbusePulse 1.1s ease-in-out infinite;
      }
      #${BANNER_ID}.is-live .sy-abuse-time {
        color: #fef08a;
      }
      @keyframes syAbusePulse {
        0%, 100% { filter: brightness(1); box-shadow: 0 0 0 rgba(251, 191, 36, 0); }
        50% { filter: brightness(1.18); box-shadow: 0 0 18px rgba(239, 68, 68, 0.65); }
      }
    `;
    document.head.appendChild(style);
  }

  function isInsideModal(el) {
    if (!el || !el.closest) return false;
    return Boolean(el.closest('.modal, [role="dialog"], [aria-modal="true"], dialog, [class*="modal"], [id*="modal"]'));
  }

  function findTopSiteNav() {
    const candidates = Array.from(document.querySelectorAll('header, nav, .topbar, .navbar, .site-header'));
    for (const el of candidates) {
      if (isInsideModal(el)) continue;
      if (el.parentElement === document.body) return el;
    }
    return candidates.find((el) => !isInsideModal(el)) || null;
  }

  function ensureBanner() {
    if (!document.body) return null;
    injectStyle();

    let el = document.getElementById(BANNER_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = BANNER_ID;
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
    }

    const topNav = findTopSiteNav();
    if (topNav && topNav.parentElement === document.body) {
      if (topNav.nextElementSibling !== el) {
        topNav.insertAdjacentElement('afterend', el);
      }
    } else if (document.body.firstElementChild !== el) {
      document.body.insertAdjacentElement('afterbegin', el);
    }

    return el;
  }

  function renderTick() {
    const el = ensureBanner();
    if (!el) return;
    const status = getScheduleStatus(getServerNowMs());
    const formatted = formatDuration(status.remainingMs);

    if (status.mode === 'manual') {
      el.classList.add('is-live');
      el.innerHTML = `🔥 ADMIN ABUSE ИДЁТ ПРЯМО СЕЙЧАС! (LIVE) <span class="sy-abuse-time">${formatted}</span>`;
    } else if (status.mode === 'active') {
      el.classList.add('is-live');
      el.innerHTML = `🔥 ADMIN ABUSE ИДЁТ ПРЯМО СЕЙЧАС! <span class="sy-abuse-time">${formatted}</span>`;
    } else {
      el.classList.remove('is-live');
      el.innerHTML = `⚡ СЛЕДУЮЩИЙ ADMIN ABUSE (ЧЕТВЕРГ 14:00) ЧЕРЕЗ: <span class="sy-abuse-time">${formatted}</span>`;
    }
  }

  function triggerManualAdminAbuse(broadcastToPeers) {
    state.manualUntilMs = getServerNowMs() + MANUAL_DURATION_MS;
    renderTick();

    if (broadcastToPeers && state.channel && state.ready) {
      try {
        state.channel.send({
          type: 'broadcast',
          event: 'ADMIN_ABUSE_MANUAL',
          payload: {
            durationMs: MANUAL_DURATION_MS,
            untilMs: state.manualUntilMs,
            ts: Date.now()
          }
        });
      } catch (_) {}
      safeToast('🚨 ADMIN ABUSE (30 мин) включён для всех игроков!', 'info');
    }
  }

  function mountOwnerButton() {
    if (!state.isOwner) return;
    const modals = Array.from(document.querySelectorAll('.modal, [role="dialog"], [class*="modal"], [id*="abuse"], [class*="abuse"]'));
    const modal = modals.find((el) => {
      const txt = el.textContent || '';
      return txt.includes('АДМИН-ПАНЕЛЬ') && (txt.includes('АБЬЮЗ') || txt.includes('Обнулить ВСЕМ'));
    });
    if (!modal) return;

    const container =
      Array.from(modal.querySelectorAll('div, section')).find((el) => {
        const cs = getComputedStyle(el);
        return (cs.overflowY === 'auto' || cs.overflowY === 'scroll' || el.scrollHeight > el.clientHeight + 20) && el.children.length >= 1;
      }) || modal.querySelector('.modal-body, .modal-content') || modal;

    if (!container || container.querySelector(`#${TRIGGER_BTN_ID}`)) return;

    const btn = document.createElement('button');
    btn.id = TRIGGER_BTN_ID;
    btn.type = 'button';
    btn.textContent = '🚨 Запустить ADMIN ABUSE прямо сейчас (30 мин)';
    btn.style.cssText =
      'width:100%;box-sizing:border-box;margin-top:10px;padding:10px 12px;border-radius:9px;border:1px solid #fbbf24;background:linear-gradient(135deg,#dc2626,#b45309);color:#fff;font-weight:800;font-size:13px;cursor:pointer;text-align:center;';

    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ok = await verifyOwner();
      if (!ok) return;
      triggerManualAdminAbuse(true);
    });

    container.appendChild(btn);
  }

  function initRealtime() {
    const sb = resolveSupabase();
    if (!sb || state.channel) return;
    state.supabase = sb;

    const ch = sb.channel(CHANNEL_NAME);
    ch.on('broadcast', { event: 'ADMIN_ABUSE_MANUAL' }, ({ payload }) => {
      const dur = Number(payload && payload.durationMs) || MANUAL_DURATION_MS;
      const candidate = Number(payload && payload.untilMs);
      const now = getServerNowMs();
      state.manualUntilMs = candidate > now ? Math.min(candidate, now + dur + 10000) : now + dur;
      renderTick();
      safeToast('🔥 ADMIN ABUSE ИДЁТ ПРЯМО СЕЙЧАС!', 'info');
    });

    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') state.ready = true;
    });
    state.channel = ch;
  }

  document.addEventListener('click', (e) => {
    const target = e.target && e.target.closest ? e.target.closest('button, a, [role="menuitem"]') : null;
    if (!target) return;
    const txt = (target.textContent || '').toLowerCase();
    if (txt.includes('абьюз') || txt.includes('abuse') || txt.includes('админ')) {
      setTimeout(async () => {
        await verifyOwner();
        mountOwnerButton();
      }, 150);
    }
  }, true);

  async function boot() {
    ensureBanner();
    renderTick();
    await syncKyivTime();
    renderTick();
    initRealtime();
    await verifyOwner();
    mountOwnerButton();

    if (!state.tickTimer) {
      state.tickTimer = setInterval(renderTick, 1000);
    }
    if (!state.syncTimer) {
      state.syncTimer = setInterval(syncKyivTime, 5 * 60 * 1000);
    }
  }

  window.AdminAbuseCountdown = {
    syncKyivTime,
    triggerManual: () => triggerManualAdminAbuse(true),
    getStatus: () => getScheduleStatus(getServerNowMs())
  };

  if (document.readyState === 'complete') {
    setTimeout(boot, 250);
  } else {
    window.addEventListener('load', () => setTimeout(boot, 250), { once: true });
  }
})();
