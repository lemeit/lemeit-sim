'use strict';
// La interfaz se muestra cuando el tema y el modo (simple o avanzado) ya están aplicados:
// evita el parpadeo del diagrama en oscuro y con la barra del modo avanzado al recargar.
document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(() => requestAnimationFrame(() => {
  document.documentElement.dataset.ready = '1';
})));
