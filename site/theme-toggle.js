'use strict';

window.SimproxTheme = {
  init() {
    const root = document.documentElement;
    const control = document.getElementById('theme-toggle');
    const selector = document.getElementById('appearance-select')
      || (control instanceof HTMLSelectElement ? control : null);
    const shortcut = control instanceof HTMLButtonElement ? control : null;
    const baseThemes = new Map([
      ['light', 'light'],
      ['dark', 'dark'],
      ['paper', 'light'],
      ['petrol', 'dark']
    ]);
    let skin = 'light';
    try {
      const saved = localStorage.getItem('simprox-theme') || localStorage.getItem('lemeit-theme');
      if (baseThemes.has(saved)) skin = saved;
    } catch {}

    root.classList.add('simprox-root');
    function paint() {
      const theme = baseThemes.get(skin);
      root.dataset.theme = theme;
      root.dataset.skin = skin;
      if (selector) selector.value = skin;
      if (shortcut) {
        const label = theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
        shortcut.setAttribute('aria-label', label);
        shortcut.title = label + (shortcut.accessKey ? ' (Alt + T)' : '');
      }
      return theme;
    }

    function selectSkin(selected) {
      if (!baseThemes.has(selected)) return;
      skin = selected;
      const theme = paint();
      try { localStorage.setItem('simprox-theme', skin); } catch {}
      document.dispatchEvent(new CustomEvent('simprox-theme-changed', { detail: { theme, skin } }));
    }
    paint();
    selector?.addEventListener('change', () => selectSkin(selector.value));
    shortcut?.addEventListener('click', () => selectSkin(baseThemes.get(skin) === 'dark' ? 'light' : 'dark'));
  }
};
