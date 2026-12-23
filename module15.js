(() => {
  'use strict';

  function initSafeQuickMenu() {
    if (document.getElementById('sy-quick-modes-wrap')) return;

    const allButtons = Array.from(document.querySelectorAll('button'));
    const anchorBtn = allButtons.find((b) => {
      const t = (b.textContent || '').toLowerCase();
      return (t.includes('склад') || t.includes('лидеры') || t.includes('кейсы')) && b.offsetParent !== null;
    });

    if (!anchorBtn || !anchorBtn.parentElement) return;

    const extraModes = [
      { label: '⚔ Битва кейсов', keys: ['битва кейсов', 'case battle'] },
      { label: '📈 Рынок скинов', keys: ['рынок', 'market'] },
      { label: '🏷 Наклейки', keys: ['наклейки', 'stickers'] },
      { label: '🎖 Батл Пасс', keys: ['батл пасс', 'battle pass'] },
      { label: '🏅 Достижения', keys: ['достижения', 'achievements'] }
    ];

    allButtons.forEach((b) => {
      const txt = (b.textContent || '').toLowerCase();
      if (extraModes.some((m) => m.keys.some((k) => txt.includes(k)))) {
        b.style.display = 'none';
      }
    });

    const wrap = document.createElement('div');
    wrap.id = 'sy-quick-modes-wrap';
    wrap.style.cssText = 'display:inline-flex;align-items:center;margin-left:6px;';

    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = anchorBtn.className;
    mainBtn.textContent = '⚡ Ещё режимы ▾';
    mainBtn.style.cssText = 'cursor:pointer;white-space:nowrap;';

    const dropdown = document.createElement('div');
    dropdown.style.cssText =
      'display:none;position:fixed;min-width:205px;background:#0f172a;border:1px solid rgba(56,189,248,0.55);border-radius:12px;padding:6px;box-shadow:0 16px 40px rgba(0,0,0,0.85);flex-direction:column;gap:4px;z-index:999999;';

    extraModes.forEach((mode) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = mode.label;
      item.style.cssText =
        'background:transparent;border:none;color:#e2e8f0;text-align:left;padding:9px 12px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;';
      item.onmouseenter = () => (item.style.background = 'rgba(56,189,248,0.2)');
      item.onmouseleave = () => (item.style.background = 'transparent');
      item.onclick = (e) => {
        e.stopPropagation();
        dropdown.style.display = 'none';
        const target = Array.from(document.querySelectorAll('button')).find((b) => {
          if (wrap.contains(b) || dropdown.contains(b)) return false;
          const txt = (b.textContent || '').toLowerCase();
          return mode.keys.some((k) => txt.includes(k));
        });
        if (target) {
          target.click();
        } else if (typeof window.showToast === 'function') {
          window.showToast('Режим скоро откроется, проверь module14.js', 'info');
        }
      };
      dropdown.appendChild(item);
    });

    mainBtn.onclick = (e) => {
      e.stopPropagation();
      const isOpen = dropdown.style.display === 'flex';
      if (isOpen) {
        dropdown.style.display = 'none';
      } else {
        const rect = mainBtn.getBoundingClientRect();
        dropdown.style.top = `${rect.bottom + 6}px`;
        dropdown.style.left = `${Math.max(10, rect.right - 205)}px`;
        dropdown.style.display = 'flex';
      }
    };

    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target) && !dropdown.contains(e.target)) {
        dropdown.style.display = 'none';
      }
    });

    wrap.appendChild(mainBtn);
    document.body.appendChild(dropdown);
    anchorBtn.parentElement.appendChild(wrap);
  }

  if (document.readyState === 'complete') {
    setTimeout(initSafeQuickMenu, 1000);
  } else {
    window.addEventListener('load', () => setTimeout(initSafeQuickMenu, 1000), { once: true });
  }
})();