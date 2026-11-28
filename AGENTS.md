# Instrucciones para SimProx

- Antes de cerrar cada entrega, actualizar y revisar la versión y sus cambios en Ayuda → Acerca de, README.md y docs/CHANGELOG.md; mantener site/CHANGELOG.md sincronizado.
- Incrementar la versión según el alcance. Distinguir versión local/en desarrollo de la publicada.
- Ejecutar el build, que comprueba consistencia de versión, y abrir Acerca de en el navegador después de recargar para verificar la versión realmente visible. No alcanza con revisar el archivo.
- Trabajar en ramas por tarea y preparar PR. El usuario autorizó publicar siempre las entregas de este proyecto: tras completar las pruebas, fusionar el PR y verificar la publicación en sim.lemeit.ar sin pedir confirmación adicional. No publicar si fallan las verificaciones.
- .local/runtime contiene motor, claves y registros privados: nunca agregarlos a Git ni imprimir secretos.

- Marca exacta: SimProx. Mantener el repositorio lemeit-sim, sim.lemeit.ar y los identificadores de datos compatibles. El paquete Debian se llama simprox.
