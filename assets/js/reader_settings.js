(function() {
  const van = window.van;
  if (!van) return;
  const { div, button, label, h3 } = van.tags;

  const STORAGE_KEY = 'cr-reader-settings';

  const defaults = {
    fontSize: '18',
    lineHeight: '1.8',
    fontFamily: 'Georgia, serif',
    bgColor: '#ffffff',
    textColor: '#222222',
    margin: '16',
    align: 'left',
    hyphenate: false
  };

  function loadSettings() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? { ...defaults, ...JSON.parse(saved) } : { ...defaults };
    } catch { return { ...defaults }; }
  }

  function saveSettings(s) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch {}
  }

  function applySettings(s) {
    document.body.style.setProperty('font-size', s.fontSize + 'px', 'important');
    document.body.style.setProperty('line-height', s.lineHeight, 'important');
    document.body.style.setProperty('font-family', s.fontFamily, 'important');
    document.body.style.setProperty('background-color', s.bgColor, 'important');
    document.body.style.setProperty('color', s.textColor, 'important');
    document.body.style.setProperty('padding-left', s.margin + 'px', 'important');
    document.body.style.setProperty('padding-right', s.margin + 'px', 'important');
    document.body.style.setProperty('text-align', s.align, 'important');
    document.body.style.setProperty('hyphens', s.hyphenate ? 'auto' : 'none', 'important');
    document.body.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, blockquote, td, th, figcaption, section, article')
      .forEach(el => {
        el.style.setProperty('font-size', s.fontSize + 'px', 'important');
        el.style.setProperty('line-height', s.lineHeight, 'important');
        el.style.setProperty('font-family', s.fontFamily, 'important');
        el.style.setProperty('color', s.textColor, 'important');
      });
  }

  const margins = ['0', '8', '16', '24', '32', '48', '64'];
  const fontSizes = ['14', '16', '18', '20', '22', '24', '28'];
  const lineHeights = ['1.2', '1.4', '1.6', '1.8', '2.0', '2.2'];
  const fontFamilies = [
    ['Georgia, serif', 'Georgia'],
    ['serif', 'Serif'],
    ['sans-serif', 'Sans-Serif'],
    ['"Open Sans", sans-serif', 'Open Sans'],
    ['"Merriweather", serif', 'Merriweather'],
    ['"Roboto", sans-serif', 'Roboto'],
    ['"Noto Serif", serif', 'Noto Serif'],
    ['monospace', 'Monospace']
  ];
  const bgColors = [
    ['#ffffff', 'Weiß'],
    ['#f5f0e8', 'Creme'],
    ['#e8e8e8', 'Hellgrau'],
    ['#2b2b2b', 'Dunkel'],
    ['#1a1a2e', 'Nachtblau']
  ];
  const textColors = [
    ['#222222', 'Dunkel'],
    ['#333333', 'Grau'],
    ['#555555', 'Mittelgrau'],
    ['#e0e0e0', 'Hell'],
    ['#ffffff', 'Weiß']
  ];

  let settings = loadSettings();
  applySettings(settings);
  let menuOpen = false;
  let uiVisible = true;

  function getHeaderOffset() {
    if (!uiVisible) return 30;
    const pt = document.body.style.paddingTop;
    const h = pt ? parseInt(pt) : 0;
    return h > 0 ? h + 8 : 60;
  }

  const btn = document.createElement('button');
  btn.textContent = '⚙';
  btn.style.cssText = [
    'position: fixed',
    'z-index: 2147483647',
    'width: 40px',
    'height: 40px',
    'border-radius: 50%',
    'border: none',
    'background: rgba(0,0,0,0.06)',
    'cursor: pointer',
    'font-size: 20px',
    'display: flex',
    'align-items: center',
    'justify-content: center',
    'color: #666',
    'backdrop-filter: blur(4px)',
    'transition: background 0.2s, top 0.3s',
    'right: 12px',
    'top: ' + getHeaderOffset() + 'px',
    'line-height: 1'
  ].join('; ');

  const menu = document.createElement('div');
  menu.style.cssText = [
    'position: fixed',
    'z-index: 2147483646',
    'width: 300px',
    'max-height: calc(100vh - 80px)',
    'overflow-y: auto',
    'background: #fff',
    'box-shadow: -4px 0 24px rgba(0,0,0,0.15)',
    'border-radius: 12px 0 0 12px',
    'padding: 20px',
    'transition: right 0.3s ease',
    'font-family: system-ui, sans-serif',
    'font-size: 14px',
    'color: #333',
    'box-sizing: border-box',
    'right: -320px',
    'top: ' + getHeaderOffset() + 'px'
  ].join('; ');

  function updatePositions() {
    const offset = getHeaderOffset();
    btn.style.top = offset + 'px';
    menu.style.top = offset + 'px';
  }

  function updateMenuPosition() {
    menu.style.right = menuOpen ? '0' : '-320px';
  }

  function setAndApply(key, value) {
    settings[key] = value;
    saveSettings(settings);
    applySettings(settings);
  }

  function renderPresetButtons(key, presets, current) {
    const container = document.createElement('div');
    container.style.cssText = 'display: flex; flex-wrap: wrap; gap: 6px;';
    presets.forEach(([val, label]) => {
      const b = document.createElement('button');
      b.title = label;
      if (key === 'bgColor' || key === 'textColor') {
        b.style.cssText = 'width: 32px; height: 32px; border-radius: 50%; border: 2px solid ' + (val === current ? '#333' : '#ddd') + '; background: ' + val + '; cursor: pointer; flex-shrink: 0;';
      } else {
        b.textContent = label;
        b.style.cssText = 'padding: 4px 10px; border: 1px solid ' + (val === current ? '#333' : '#ddd') + '; border-radius: 6px; background: ' + (val === current ? '#e8e8e8' : '#fff') + '; cursor: pointer; font-size: 12px;';
      }
      b.onclick = function() { setAndApply(key, val); renderContent(); };
      container.appendChild(b);
    });
    return container;
  }

  function renderContent() {
    menu.innerHTML = '';

    // header
    const header = document.createElement('div');
    header.style.cssText = 'margin-bottom: 16px;';
    const title = document.createElement('h3');
    title.textContent = 'Reader-Einstellungen';
    title.style.cssText = 'margin: 0; font-size: 16px;';
    header.appendChild(title);
    menu.appendChild(header);

    // font size
    addSettingSection(menu, 'Schriftgröße: ' + settings.fontSize + 'px', function() {
      return createButtonRow(fontSizes, settings.fontSize, function(s) { setAndApply('fontSize', s); renderContent(); }, '', 'px');
    });

    // line height
    addSettingSection(menu, 'Zeilenabstand: ' + settings.lineHeight, function() {
      return createButtonRow(lineHeights, settings.lineHeight, function(l) { setAndApply('lineHeight', l); renderContent(); });
    });

    // font family
    addSettingSection(menu, 'Schriftart', function() {
      return renderPresetButtons('fontFamily', fontFamilies, settings.fontFamily);
    });

    // bg color
    addSettingSection(menu, 'Hintergrundfarbe', function() {
      return renderPresetButtons('bgColor', bgColors, settings.bgColor);
    });

    // text color
    addSettingSection(menu, 'Schriftfarbe', function() {
      return renderPresetButtons('textColor', textColors, settings.textColor);
    });

    // margin
    addSettingSection(menu, 'Seitenrand: ' + settings.margin + 'px', function() {
      return createButtonRow(margins, settings.margin, function(v) { setAndApply('margin', v); renderContent(); }, '', 'px');
    });

    // alignment
    addSettingSection(menu, 'Ausrichtung', function() {
      return renderPresetButtons('align', [['left', 'Links'], ['center', 'Zentriert'], ['right', 'Rechts'], ['justify', 'Blocksatz']], settings.align);
    });

    // hyphenation
    const hyphenSection = document.createElement('div');
    const hyphenLabel = document.createElement('label');
    hyphenLabel.style.cssText = 'font-weight: 600; display: block; margin-bottom: 6px;';
    hyphenLabel.textContent = 'Silbentrennung';
    const hyphenToggle = document.createElement('button');
    hyphenToggle.textContent = settings.hyphenate ? '✓ Ein' : '◻ Aus';
    hyphenToggle.style.cssText = 'padding: 8px 16px; border: 1px solid ' + (settings.hyphenate ? '#333' : '#ddd') + '; border-radius: 8px; background: ' + (settings.hyphenate ? '#e8e8e8' : '#fff') + '; cursor: pointer; font-size: 13px;';
    hyphenToggle.onclick = function() {
      setAndApply('hyphenate', !settings.hyphenate);
      renderContent();
    };
    hyphenSection.appendChild(hyphenLabel);
    hyphenSection.appendChild(hyphenToggle);
    menu.appendChild(hyphenSection);

    // reset button
    const resetBtn = document.createElement('button');
    resetBtn.textContent = '↺ Zurücksetzen';
    resetBtn.style.cssText = 'padding: 8px; border: 1px solid #ddd; border-radius: 8px; background: #f5f5f5; cursor: pointer; font-size: 13px; margin-top: 8px; width: 100%;';
    resetBtn.onclick = function() {
      settings = { ...defaults };
      saveSettings(settings);
      applySettings(settings);
      renderContent();
    };
    menu.appendChild(resetBtn);
  }

  function addSettingSection(parent, labelText, contentFn) {
    const section = document.createElement('div');
    const lbl = document.createElement('label');
    lbl.style.cssText = 'font-weight: 600; display: block; margin-bottom: 6px;';
    lbl.textContent = labelText;
    section.appendChild(lbl);
    section.appendChild(contentFn());
    parent.appendChild(section);
  }

  function createButtonRow(values, current, onclick, prefix, suffix) {
    const container = document.createElement('div');
    container.style.cssText = 'display: flex; gap: 4px; flex-wrap: wrap;';
    values.forEach(function(v) {
      const b = document.createElement('button');
      b.textContent = (prefix || '') + v + (suffix || '');
      b.style.cssText = 'padding: 4px 10px; border: 1px solid ' + (v === current ? '#333' : '#ddd') + '; border-radius: 6px; background: ' + (v === current ? '#e8e8e8' : '#fff') + '; cursor: pointer; font-size: 11px;';
      b.onclick = function() { onclick(v); };
      container.appendChild(b);
    });
    return container;
  }

  document.addEventListener('click', function(e) {
    if (!menuOpen) return;
    if (e.target === btn || btn.contains(e.target)) return;
    if (e.target === menu || menu.contains(e.target)) return;
    menuOpen = false;
    updateMenuPosition();
  }, true);

  btn.onclick = function(e) {
    e.stopPropagation();
    menuOpen = !menuOpen;
    updateMenuPosition();
  };

  renderContent();

  let lastScrollY = window.scrollY;
  let ticking = false;
  const threshold = 50;
  window.addEventListener('scroll', function() {
    if (!ticking) {
      window.requestAnimationFrame(function() {
        const currentScrollY = window.scrollY;
        const diff = currentScrollY - lastScrollY;
        if (Math.abs(diff) > 10) {
          const wasVisible = uiVisible;
          if (currentScrollY < threshold) uiVisible = true;
          else if (diff > 0) uiVisible = false;
          else if (diff < -5) uiVisible = true;
          if (wasVisible !== uiVisible) updatePositions();
          lastScrollY = currentScrollY;
        }
        ticking = false;
      });
      ticking = true;
    }
  }, { passive: true });

  document.body.appendChild(btn);
  document.body.appendChild(menu);
})();
