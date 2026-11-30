'use strict';
(() => {
  const selector = document.getElementById('workspace-view');
  const add = document.getElementById('simple-add');
  const body = document.body;
  const query = new URLSearchParams(location.search);
  let saved;
  try { saved = localStorage.getItem('simprox-workspace-view'); } catch {}
  const announceView = () => document.dispatchEvent(new Event('simprox-view'));
  function apply(view) {
    body.dataset.workspaceView = view;
    selector.value = view;
    document.querySelectorAll('.app-menu[open]').forEach(menu => { menu.open = false; });
    announceView();
  }
  apply(query.has('diagram') || query.has('results') ? 'complete' : saved === 'complete' ? 'complete' : 'simple');
  selector.addEventListener('change', () => {
    apply(selector.value);
    try { localStorage.setItem('simprox-workspace-view', selector.value); } catch {}
  });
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
