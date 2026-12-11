'use strict';
(() => {
  const selector = document.getElementById('workspace-view');
  const add = document.getElementById('simple-add');
  const body = document.body;
  const equipment = document.querySelector('.equipment-panel');
  let equipmentWasHidden = equipment.hidden;
  const toolbar = document.querySelector('.command-bar');
  const toolbarHome = document.createComment('command-bar');
  toolbar.before(toolbarHome);
  const headerActions = document.querySelector('.header-actions');
  const query = new URLSearchParams(location.search);
  const announceView = () => document.dispatchEvent(new Event('simprox-view'));
  function apply(view) {
    if (view === 'simple') equipmentWasHidden = equipment.hidden;
    else if (body.dataset.workspaceView === 'simple') {
      equipment.hidden = equipmentWasHidden;
      body.classList.remove('simple-palette');
      add.setAttribute('aria-pressed','false');
    }
    body.dataset.workspaceView = view;
    const complete = view === 'complete';
    selector.setAttribute('aria-checked', String(complete));
    selector.setAttribute('aria-label', complete ? 'Modo avanzado activado' : 'Modo simple activado');
    selector.title = complete ? 'Pasar a modo simple (Alt + Mayús + V)' : 'Pasar a modo avanzado (Alt + Mayús + V)';
    if (view === 'simple') headerActions.before(toolbar);
    else toolbarHome.after(toolbar);
    document.querySelectorAll('.app-menu[open]').forEach(menu => { menu.open = false; });
    announceView();
  }
  selector.hidden = query.has('diagram') || query.has('results');
  apply(selector.hidden ? 'complete' : 'simple');
  const toggle = () => apply(body.dataset.workspaceView === 'simple' ? 'complete' : 'simple');
  if (!selector.hidden) {
    selector.addEventListener('click', toggle);
    document.addEventListener('keydown', event => {
      if (event.repeat || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey ||
          event.code !== 'KeyV' || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      toggle();
    });
  }
  const balances = document.getElementById('simple-balances');
  function showBalances(open) {
    body.classList.toggle('simple-balances', open);
    if (open && document.getElementById('results-panel').hidden) document.getElementById('view-results').click();
    balances.setAttribute('aria-pressed', String(open));
    announceView();
  }
  balances.addEventListener('click', () => showBalances(!body.classList.contains('simple-balances')));
  // Herramientas → Balances: en Simple usa el mismo panel que antes abría la barra;
  // en Avanzado muestra u oculta el panel de balances como Ver → Paneles.
  const toolsBalances = document.getElementById('tools-balances');
  const syncToolsBalances = () => {
    const simple = body.dataset.workspaceView === 'simple';
    toolsBalances.disabled = simple && balances.disabled;
    const open = simple ? body.classList.contains('simple-balances') : !document.getElementById('results-panel').hidden;
    toolsBalances.setAttribute('aria-pressed', String(open));
  };
  toolsBalances.addEventListener('click', () => {
    if (body.dataset.workspaceView === 'simple') { if (!balances.disabled) balances.click(); }
    else document.getElementById('view-results').click();
    document.querySelectorAll('.app-menu[open]').forEach(menu => { menu.open = false; });
    syncToolsBalances();
  });
  new MutationObserver(syncToolsBalances).observe(balances, { attributes: true, attributeFilter: ['disabled', 'aria-pressed'] });
  new MutationObserver(syncToolsBalances).observe(document.getElementById('results-panel'), { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('simprox-view', syncToolsBalances);
  syncToolsBalances();
  document.getElementById('results-close').addEventListener('click', () => {
    if (body.dataset.workspaceView === 'simple') showBalances(false);
  });
  add.addEventListener('click', () => {
    const open = body.classList.toggle('simple-palette');
    if (open) equipment.hidden = false;
    add.setAttribute('aria-pressed', String(open));
    announceView();
  });
})();
