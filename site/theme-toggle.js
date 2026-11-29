'use strict';

window.SimproxTheme = {
  init() {
    const root = document.documentElement;
    const control = document.getElementById('theme-toggle');
    const isSelector = control instanceof HTMLSelectElement;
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
      if (isSelector) control.value = skin;
      else if (control) {
        const label = theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
        control.setAttribute('aria-label', label);
        control.title = label + ' (Alt + T)';
      }
      return theme;
    }

    paint();
    control?.addEventListener(isSelector ? 'change' : 'click', () => {
      skin = isSelector ? control.value : baseThemes.get(skin) === 'dark' ? 'light' : 'dark';
      const theme = paint();
      try { localStorage.setItem('simprox-theme', skin); } catch {}
      document.dispatchEvent(new CustomEvent('simprox-theme-changed', { detail: { theme, skin } }));
    });
  }
};
