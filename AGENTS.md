# Instrucciones para SimProX

- Antes de cerrar cada entrega, actualizar y revisar la versión y sus cambios en Ayuda → Acerca de, README.md y docs/CHANGELOG.md; mantener site/CHANGELOG.md sincronizado.
- Incrementar la versión según el alcance. Distinguir versión local/en desarrollo de la publicada.
- Ejecutar el build, que comprueba consistencia de versión, y abrir Acerca de en el navegador después de recargar para verificar la versión realmente visible. No alcanza con revisar el archivo.
- Trabajar en ramas por tarea y preparar PR. El usuario autorizó publicar siempre las entregas de este proyecto: tras completar las pruebas, fusionar el PR y verificar la publicación en sim.lemeit.ar sin pedir confirmación adicional. No publicar si fallan las verificaciones.
- .local/runtime contiene motor, claves y registros privados: nunca agregarlos a Git ni imprimir secretos.

- Al publicar una versión, ejecutar `npm run versiones` (regenera `site/versiones.json` desde los historiales; los hitos y ramas se curan en `tools/versiones-hitos.json`). La prueba `versiones.mjs` falla si queda desactualizado.
- Cada cambio relevante para quienes usan SimProX se informa también en «Novedades del proyecto» de `site/portada.html` (con fecha, en lenguaje claro y sin detalles de infraestructura) y en «Últimas novedades» de Acerca de (`site/index.html`), que muestra **solo las 5 más recientes** (al sumar una, se quita la quinta; el resto está en la Historia de versiones y en el CHANGELOG; la portada también muestra solo 5). Cambiar la portada incrementa la revisión del portal (solo en `docs/CHANGELOG.md`, `site/CHANGELOG.md` y el pie de `site/portada.html`). **Prohibido** escribir «Portal · revisión N» o «Portal revisión N» en `README.md`, `desktop/README.md` o cualquier otro README; si aparece, se elimina..
- `data-gateway-min-version` (site/index.html y site/admin.html) es la versión mínima del gateway compatible con el portal: actualizarla solo cuando cambie `server.py` o el protocolo del gateway. Si cambia, avisar que hay que actualizar los gateways de Windows y Debian y reconstruir la imagen de la nube (`docs/motor-nube-respaldo.md`).
- Marca exacta: SimProX. Mantener el repositorio lemeit-sim, sim.lemeit.ar y los identificadores de datos compatibles. El paquete Debian se llama simprox.
