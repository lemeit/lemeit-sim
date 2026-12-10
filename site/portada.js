for (const button of document.querySelectorAll('[data-copy-command]')) {
  const code = document.getElementById(button.dataset.copyCommand);
  const status = button.parentElement.querySelector('[role="status"]');

  button.addEventListener('click', async () => {
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(code.textContent);
      status.textContent = 'Copiado';
    } catch {
      status.textContent = 'Seleccioná el texto para copiarlo manualmente.';
    }
  });
}

// Guía en video: capítulos con capturas reales de SimProX Online.
(() => {
  const guia = document.getElementById('guia');
  const video = document.getElementById('guia-video');
  if (!guia || !video) return;
  const base = guia.dataset.guiaBase;
  const botones = [...guia.querySelectorAll('[data-capitulo]')];
  const actual = document.getElementById('guia-actual');
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const ahorro = navigator.connection?.saveData === true;
  let indice = 0;
  let automatico = !quieto.matches && !ahorro;

  function elegir(i, reproducir) {
    indice = i;
    const nombre = botones[i].dataset.capitulo;
    botones.forEach((boton, j) => boton.setAttribute('aria-pressed', String(j === i)));
    actual.textContent = `Capítulo ${i + 1} de ${botones.length} · ${botones[i].textContent}`;
    video.poster = base + nombre + '.jpg';
    const [webm, mp4] = video.querySelectorAll('source');
    webm.src = base + nombre + '.webm';
    mp4.src = base + nombre + '.mp4';
    video.load();
    if (reproducir) video.play().catch(() => {});
  }

  botones.forEach((boton, i) => boton.addEventListener('click', () => { automatico = true; elegir(i, true); }));
  video.addEventListener('ended', () => { if (automatico && indice < botones.length - 1) elegir(indice + 1, true); });
  video.addEventListener('pause', () => { if (!video.ended) automatico = false; });
  video.addEventListener('play', () => { automatico = true; });

  // Sin movimiento reducido ni ahorro de datos, empieza sola y en silencio al verse.
  if (automatico && 'IntersectionObserver' in window) {
    const observador = new IntersectionObserver(entradas => {
      if (entradas.some(e => e.isIntersecting)) {
        observador.disconnect();
        video.preload = 'auto';
        video.play().catch(() => {});
      }
    }, { threshold: 0.5 });
    observador.observe(video);
  }
})();
