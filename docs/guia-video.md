# Guía en video de la portada

La portada (`site/portada.html`) muestra, debajo de «Ingresar a SimProX Online», ocho
capítulos cortos grabados sobre la interfaz real con resultados reales de DWSIM.

- **Resultados**: `tools/demo/capturar-motor.mjs <URL de la vista local>` abre cada ejemplo
  con el motor real (por ejemplo `start-local.ps1`, puerto 5910), pulsa Calcular y guarda
  las respuestas sin modificarlas en `tools/demo/respuestas-motor/`.
- **Grabación**: `node tools/demo/grabar-guia.mjs [capítulo…]` sirve `site/`, reproduce esas
  respuestas y graba con Playwright (cursor y subtítulos visibles). Requiere `ffmpeg`.
  Escribe `media/guia/v2/<capítulo>.webm`, `.mp4` (H.264, para Safari) y `.jpg` (cartel).
- **Publicación**: los videos no entran en el Worker. Al fusionar en `main`, el flujo
  «Publicar guía en video en R2» los sube a `packages.lemeit.ar/guia/v2/` y nunca reemplaza
  un archivo existente. Para regrabar después de publicar, usar una carpeta nueva (`v3`…) y actualizar
  `data-guia-base` y las URL de `site/portada.html`.
- El reproductor no empieza solo con movimiento reducido ni con ahorro de datos.
- Un proceso armado en pantalla (capítulo «Armar un proceso») no tiene respuesta previa: la grabación guarda la
  solicitud en `tools/demo/solicitudes/`, `tools/demo/calcular-solicitud.mjs` la calcula con el motor real y se vuelve a grabar.
