# Guía en video de la portada

La portada (`site/portada.html`) muestra, debajo de «Ingresar a SimProX Online», capítulos cortos
grabados sobre la interfaz real con resultados reales de DWSIM. Un selector Simple / Avanzado, como
el del programa, cambia la lista: siete capítulos de Simple (`s1-…` a `s7-…`, elegido de entrada) y
seis de Avanzado (`a1-…` a `a6-…`). Cada capítulo muestra una sola tarea.

- **Resultados**: `tools/demo/capturar-motor.mjs <URL de la vista local>` abre cada ejemplo
  con el motor real (por ejemplo `start-local.ps1`, puerto 5910), pulsa Calcular y guarda
  las respuestas sin modificarlas en `tools/demo/respuestas-motor/`.
- **Grabación**: `node tools/demo/grabar-guia.mjs [capítulo…]` sirve `site/`, reproduce esas
  respuestas y graba con Playwright (cursor y subtítulos visibles). Requiere `ffmpeg`.
  Escribe `media/guia/v3/<capítulo>.webm`, `.mp4` (H.264, para Safari) y `.jpg` (cartel).
- **Publicación**: los videos no entran en el Worker. Al fusionar en `main`, el flujo
  «Publicar guía en video en R2» los sube a `packages.lemeit.ar/guia/v3/` y nunca reemplaza
  un archivo existente. Para regrabar después de publicar, usar una carpeta nueva (`v4`…) y actualizar
  `data-guia-base` y las URL de `site/portada.html`.
- El reproductor no empieza solo con movimiento reducido ni con ahorro de datos.
- **Resultados reales en dos pasadas**: `GUARDAR_SOLICITUDES=1 node tools/demo/grabar-guia.mjs` guarda cada cálculo
  de la grabación en `tools/demo/solicitudes/<id>.json`. En la PC con el motor (puerto 5910),
  `node tools/demo/calcular-solicitud.mjs` calcula todas, guarda las respuestas sin cambios en `tools/demo/respuestas-motor/`
  y actualiza `catalogo-y-estado.json` con el catálogo y el estado del motor. Después se graba de nuevo sin variables.
  `MOTOR_PROVISORIO=1` solo sirve para la primera pasada si el estado guardado es de un motor viejo; nunca para la versión final.
