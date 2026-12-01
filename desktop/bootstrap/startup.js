'use strict';

const invoke = globalThis.__TAURI__?.core?.invoke;
const stages = Array.from(document.querySelectorAll('[data-phase]'));
const messages = {
  service: 'Preparando el servicio local…',
  engine: 'Verificando el motor DWSIM…',
  catalog: 'Cargando compuestos y modelos termodinámicos…',
  ready: 'Abriendo el editor…'
};
const stageLabels = { pending: 'En espera', active: 'En curso', done: 'Listo', failed: 'Revisar' };
const message = document.getElementById('message');
const progress = document.getElementById('progress');
const versionLabel = document.getElementById('version');
const retry = document.getElementById('retry');
const projects = document.getElementById('lemeit-projects');
projects.addEventListener('click', event => {
  if (!invoke) return;
  event.preventDefault();
  void invoke('plugin:opener|open_url', {url: projects.href}).catch(() => {
    message.textContent = 'No se pudo abrir el navegador. Proyectos Lemeit: ' + projects.href;
  });
});
const minimumSplashMs = 4100;
const pollIntervalMs = 180;
let visibleSince = performance.now();

function render(phase, error, version) {
  const completed = phase === 'ready' ? stages.length : stages.findIndex(stage => stage.dataset.phase === phase);
  for (const [index, stage] of stages.entries()) {
    const state = index < completed ? 'done' : index > completed ? 'pending' : error ? 'failed' : 'active';
    stage.dataset.state = state;
    stage.lastElementChild.textContent = stageLabels[state];
  }
  progress.value = completed;
  versionLabel.textContent = version;
  const text = error || messages[phase];
  if (message.textContent !== text) message.textContent = text;
  document.body.dataset.startup = error ? 'failed' : phase === 'ready' ? 'ready' : 'loading';
  retry.hidden = !error;
}

function showStartupError(text) {
  message.textContent = text;
  document.body.dataset.startup = 'failed';
  retry.hidden = false;
}

async function openEditor() {
  try {
    await invoke('open_editor');
  } catch (error) {
    try {
      const status = await invoke('startup_status');
      if (status[1]) {
        render(...status);
        return;
      }
    } catch {
      showStartupError('Se perdió la comunicación con el servicio local. Volvé a intentar.');
      return;
    }
    showStartupError(String(error));
  }
}

async function poll() {
  try {
    const [phase, error, version] = await invoke('startup_status');
    render(phase, error, version);
    if (error) return;
    if (phase === 'ready') {
      const remaining = Math.max(0, minimumSplashMs - (performance.now() - visibleSince));
      if (remaining > 0) window.setTimeout(openEditor, remaining);
      else void openEditor();
    } else {
      window.setTimeout(poll, pollIntervalMs);
    }
  } catch {
    showStartupError('No se pudo consultar el arranque. Volvé a intentar.');
  }
}

retry.addEventListener('click', async () => {
  retry.disabled = true;
  try {
    await invoke('retry_startup');
    visibleSince = performance.now();
    await poll();
  } catch {
    showStartupError('No se pudo reiniciar la carga. Volvé a intentar.');
  } finally {
    retry.disabled = false;
  }
});

if (invoke) void poll();
