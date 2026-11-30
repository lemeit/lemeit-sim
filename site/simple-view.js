'use strict';
(() => {
  const selector = document.getElementById('workspace-view');
  const add = document.getElementById('simple-add');
  const body = document.body;
  const toolbar = document.querySelector('.command-bar');
  const toolbarHome = document.createComment('command-bar');
  toolbar.before(toolbarHome);
  const headerActions = document.querySelector('.header-actions');
  const query = new URLSearchParams(location.search);
  let saved;
  try { saved = localStorage.getItem('simprox-workspace-view'); } catch {}
  const announceView = () => document.dispatchEvent(new Event('simprox-view'));
  function apply(view) {
    body.dataset.workspaceView = view;
    selector.value = view;
    if (view === 'simple') headerActions.before(toolbar);
    else toolbarHome.after(toolbar);
    document.querySelectorAll('.app-menu[open]').forEach(menu => { menu.open = false; });
    announceView();
  }
  apply(query.has('diagram') || query.has('results') ? 'complete' : saved === 'complete' ? 'complete' : 'simple');
  function select(view) {
    apply(view);
    try { localStorage.setItem('simprox-workspace-view', view); } catch {}
  }
  selector.addEventListener('change', () => select(selector.value));
  if (!query.has('diagram') && !query.has('results')) {
    selector.title = 'Cambiar vista (Alt + Mayús + V)';
    document.addEventListener('keydown', event => {
      if (event.repeat || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey ||
          event.code !== 'KeyV' || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      select(selector.value === 'simple' ? 'complete' : 'simple');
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
  document.getElementById('results-close').addEventListener('click', () => {
    if (body.dataset.workspaceView === 'simple') showBalances(false);
  });
  add.addEventListener('click', () => {
    const open = body.classList.toggle('simple-palette');
    add.setAttribute('aria-pressed', String(open));
    announceView();
  });
})();
