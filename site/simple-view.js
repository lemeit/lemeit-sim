'use strict';
(() => {
  const selector = document.getElementById('workspace-view');
  const viewLabel = document.getElementById('workspace-view-label');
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
    const complete = view === 'complete';
    viewLabel.textContent = complete ? 'Completa' : 'Simple';
    selector.setAttribute('aria-pressed', String(complete));
    selector.title = complete ? 'Cambiar a Vista Simple (Alt + Mayús + V)' : 'Cambiar a Vista Completa (Alt + Mayús + V)';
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
  const toggle = () => select(body.dataset.workspaceView === 'simple' ? 'complete' : 'simple');
  selector.hidden = query.has('diagram') || query.has('results');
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
  document.getElementById('results-close').addEventListener('click', () => {
    if (body.dataset.workspaceView === 'simple') showBalances(false);
  });
  add.addEventListener('click', () => {
    const open = body.classList.toggle('simple-palette');
    add.setAttribute('aria-pressed', String(open));
    announceView();
  });
})();
