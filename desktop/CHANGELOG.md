# Historial de SimProX Desktop

El historial de Desktop es independiente del [historial del portal](../docs/CHANGELOG.md). Las entradas alpha son hitos de desarrollo, no distribuciones publicadas.

## 0.61.0-alpha.6 — Pendiente de compilar

- Incorpora el editor 0.79.3 y el gateway 0.79.3 (cambian `server.py` y `evaporator.py`; los paquetes de Windows y Debian los llevan). Evaporador con cuatro modos de especificación y avisos, dilución en el mezclador, fluidos de agua de mar, azúcar y salmuera, ejemplos 24 a 29, bombas con corriente de energía y Qc/Qr en su lugar.
- Modo Simple rediseñado: nuevo proyecto guiado por fluido, equipos básicos, fichas mínimas, menús cortos y Explorar proceso con tres pestañas. Avanzado con «Ficha del proyecto…» única.
- Mensajes de error y advertencia en español, sin suponer causas y con los datos indicados; «Ver detalle» abre el Diagnóstico. Corrientes sin caudal sin propiedades sin sentido. El aviso de tiempo agotado sugiere reducir etapas o reflujo.
- Todas las descargas y exportaciones muestran un aviso con el nombre del archivo y la carpeta Descargas.
- Instalador de Windows: asocia la extensión `.sim` con SimProX (doble clic para abrir un proyecto) y suma en la última pantalla el enlace «Ver las novedades de esta versión», que abre `NOVEDADES.txt` incluido en el instalador. Pendiente de probar en una instalación limpia, con y sin la aplicación ya abierta.
- Una sola copia abierta: un doble clic en un `.sim` con SimProX Desktop ya abierto no lanza otra instancia; trae la ventana al frente y abre el proyecto (pregunta antes si hay cambios sin guardar).
- Instalador de Windows: al terminar deja la carpeta de instalación sin compresión NTFS (`compact /u`), para que el acceso directo no muestre las dos flechas azules cuando la carpeta de programas del usuario está comprimida.
- Debian: el paquete y el kit sin conexión ya registran `.sim` por tipo MIME; se compilan con la misma revisión y se prueban sin red.
- Instalador de Windows: suma la pantalla «Acuerdo de licencia». Arriba muestra una nota breve en español (aviso de copyright de SimProX y resumen no oficial de la GPL) y debajo el texto original en inglés de la GPL 3, sin cambios, que es el que rige. El archivo `copyright` del paquete Debian empieza con la misma nota (`desktop/LICENCIA-NOTA.txt`).
- El acceso de demo es solo de Online y no forma parte de Desktop.
- Ayuda y Acerca de incluyen la Portada de SimProX (sim.lemeit.ar) en Simple y Avanzado; se abre en el navegador del sistema.
- El ícono de SimProX Desktop lleva la insignia «Desktop» en azul pizarra (#3d5a80), el mismo color del superíndice «Desktop» de la portada, de la bienvenida, de la barra de título y del logotipo (no verde, que es Online, ni óxido, que parecía una alerta). La insignia va en todos los tamaños, también en la barra de tareas, como en Online. Windows usa `desktop/assets/icon-desktop.ico` y Debian instala los PNG de 48 a 512 px; Desktop deja de usar los íconos del sitio.

## 0.61.0-alpha.5 — 2026-12-09

- Incorpora el editor 0.65.3: los puertos del CSTR tocan el recipiente, con la alimentación por la tapa y el producto por la pared baja; los globos de resultado de equipos salen del borde del símbolo y apuntan al equipo; la salida de vapor del condensador parcial parte del codo del tubo de cabeza; el inspector de Vista Simple usa una escala armónica.
- El botón de copiar deja la barra de título del Diagnóstico y de los estados de motores: pasa a la zona de acciones.
- El cuadro de cierre con cambios sin guardar toma el estilo de los demás diálogos de Desktop y alinea sus acciones.
- El gateway admite una carpeta de intercambio con el motor (`--exchange-dir`) para Debian con servicios aislados.
- El lanzador de Debian incorpora un modo de compatibilidad gráfica opcional para los equipos donde WebKitGTK deja puntos blancos en diálogos y menús (issue #238). Está desactivado por defecto.

## 0.61.0-alpha.4 — 2026-12-08

- Incorpora el editor 0.65.2 y el gateway compatible con 0.65.0: Ajuste y Especificación, columnas shortcut y rigurosa, reactores cinéticos CSTR y PFR y ejemplos 21 a 23. La biblioteca de equipos se adapta al ancho del panel.
- Actualiza la guía de ejercicios, con 23 casos en el índice y navegación fija. La historia de versiones queda en el portal.
- El editor arranca con el tema y la vista aplicados. Las cargas de las columnas y la conversión de los reactores aparecen en globos con línea guía. La salida de vapor del condensador parcial se dibuja en la cabeza.
- El tirador de tamaño queda debajo del contenido y de los botones de los diálogos.
- Gráficas y los diálogos de Desktop comparten las cabeceras y cierres de Online.
- Los paquetes generan avisos y referencias de compilación. El kit Debian incorpora el índice de paquetes fuente de sus dependencias.

- El logotipo usa los colores de la portada (Σ y «Pro» en óxido, «im» y X en tinta).
- Equipos y corrientes vuelve a abrir la biblioteca en Simple y el botón de cierre de Explorar proceso es más compacto.

- Cabeceras y cierres coherentes en los diálogos y en Gráficas; Biblioteca local, Configuración y Acerca de se ajustan al contenido, sin control de redimensionado. Créditos y licencias usan el mismo marco, con desplazamiento solo en el texto.

- La bienvenida se ajusta al tamaño de la ventana. El editor usa la maximización del sistema y Acerca de muestra la plataforma.

## 0.54.30-alpha.3 — 2026-12-01

- Resultados dinámicos del Ejemplo 20 en el inspector de Vista Completa.

## 0.54.30-alpha.2 — 2026-12-01

- Superíndice Desktop en la bienvenida y el encabezado del editor.

## 0.54.30-alpha.1 — 2026-12-01

- Firma de Proyectos Lemeit con la tipografía del editor en portada y bienvenidas.

## 0.54.29-alpha.1 — 2026-12-01

- Lanzador e ícono de SimProX Desktop asociados al identificador GTK en GNOME.

## 0.54.27-alpha.1 — 2026-12-01

- Paquete Debian con motor DWSIM MCP integrado por stdio y kit de instalación sin red.

## 0.54.24-alpha.1 — 2026-12-01

- Óxido más oscuro en las variantes de marca sobre fondo oscuro y la bienvenida.

## 0.54.23-alpha.1 — 2026-12-01

- Portada pública con el cuadro de bienvenida y el logo animado de SimProX.

## 0.54.22-alpha.1 — 2026-12-01

- Favicon con la X blanca ajustada al hueco de la Σ color ladrillo.

## 0.54.21-alpha.1 — 2026-12-01

- Animación continua de la Σ y la X. La portada pública usa una sola firma.

## 0.54.20-alpha.1 — 2026-11-30

- Firma y monograma transparentes, compartidos con SimProX Online.

## 0.54.19-alpha.1 — 2026-11-30

- Los paneles flotantes se mantienen debajo del menú y las herramientas al abrir, mover, redimensionar o recuperar su posición.

## 0.54.18-alpha.1 — 2026-11-30

- Vista Simple oculta los controles de distribución y de ventana separada de los paneles.

## 0.54.17-alpha.1 — 2026-11-30

- Bajada de SimProX alineada con el nombre en la bienvenida y en el editor.

## 0.54.16-alpha.1 — 2026-11-30

- Explorar proceso muestra el resumen y las variables calculadas. Las operaciones adiabáticas distinguen el residuo de entalpía del calor externo.

## 0.54.15-alpha.1 — 2026-11-30

- Bienvenida compartida con seis bocetos animados alrededor del PFD y el logotipo Σ/Pro en óxido.

## 0.54.14-alpha.1 — 2026-11-30

- Confirmaciones compactas con superficies y botones de la paleta Lemeit.

## 0.54.13-alpha.1 — 2026-11-30

- La bienvenida, la barra y Acerca de usan el monograma Σ/X y la marca SimProX en óxido.

## 0.54.12-alpha.1 — 2026-11-30

- Acerca de presenta SimProX como un proyecto en desarrollo.
- El editor siempre inicia en Vista Simple.
- La bienvenida ocupa toda la ventana inicial sin marco. Los controles del editor respetan la apariencia activa.
- Menús más legibles y un selector de vista más compacto en la cabecera de Vista Completa.

## 0.54.11-alpha.1 — 2026-11-30

- La bienvenida local comparte el logo animado de la paleta Lemeit con el portal.

## 0.54.10-alpha.1 — 2026-11-30

- Los botones principales del editor compartido conservan el contraste en los cuadros de diálogo.

## 0.54.9-alpha.1 — 2026-11-30

- Ventana de inicio compacta y botón de vista simplificado.

## 0.54.8-alpha.1 — 2026-11-30

- Ancho ajustable en el panel Explorar proceso de Vista Simple.

## 0.54.7-alpha.1 — 2026-11-30

- Los controles de Vista Simple quedan alineados debajo de la barra de título en Desktop.

## 0.54.6-alpha.1 — 2026-11-30

- Alineación del tema oscuro con Design Lemeit.

## 0.54.5-alpha.1 — 2026-11-30

- Barra compacta, ejemplos ordenados y edición de gráficas en Vista Simple.

## 0.54.4-alpha.1 — 2026-11-30

- Barra unificada y tipografía Design Lemeit en Vista Simple.

## 0.54.3-alpha.1 — 2026-11-29

- Gráficas flotantes y paleta visual en el editor compartido.

## 0.54.2-alpha.1 — 2026-11-29

- Apariencias Lemeit claro y oscuro y estilos adicionales en Vista Completa.

## 0.54.1-alpha.1 — 2026-11-29

- Icono nativo en colores Lemeit. El flujo de empaquetado Debian se ejecuta manualmente.

## 0.54.0-alpha.1 — 2026-11-29

- Selector de Vista Simple y Vista Completa compartido con Online.

## 0.53.12-alpha.1 — 2026-11-28

- La bienvenida comparte el logotipo y el diagrama de flujo abierto animado con Online.
- Ver → Apariencia reúne los cuatro temas. El sol y la luna alternan entre Claro y Oscuro originales.

## 0.53.11-alpha.1 — 2026-11-28

- Selector de apariencia con Papel cálido y Petróleo.
- Bienvenida Desktop con monograma animado y PFD de flujo abierto en verde petróleo. El pulso ilumina cada equipo al pasar.

## 0.53.10-alpha.1 — 2026-11-28

- Bienvenida compacta con boceto animado sin rótulos y logo de Acerca de más legible.

## 0.53.9-alpha.1 — 2026-11-28

- Bienvenida con un recorrido luminoso por el diagrama y etapas de carga sin desplegables. Monograma Σ× en el icono de la aplicación.

## 0.53.8-alpha.1 — 2026-11-28

- Bienvenida animada con el estado real del arranque y entrada automática al editor.

## 0.53.7-alpha.1 — 2026-11-28

- Nueva marca SimProx y paquete Debian simprox, que reemplaza el paquete piloto sim-desktop.

## 0.53.5-alpha.4 — 2026-11-28

- Bienvenida de ΣIM Desktop con las etapas del servicio local, el motor DWSIM y el catálogo termodinámico. Permite reintentar y abrir el editor al completar el arranque.

## 0.53.5-alpha.3 — 2026-11-28

- Apertura nativa de proyectos .sim y .json. El paquete Debian registra .sim para abrirlo desde el explorador con ΣIM cerrado.
- Menú Archivo con Abrir, Guardar y Exportar PDF. El aviso muestra la ruta del PDF una vez guardado.

## 0.53.4-alpha.2 — 2026-11-28

- Compilación de un paquete piloto Debian 12 amd64 para el motor MCP existente y preparación de índices APT firmados.

## 0.53.4-alpha.1 — 2026-11-28

- Orden fijo de herramientas en Online y Desktop, con Calcular antes de Diagrama y ajuste automático al ancho.

## 0.53.3-alpha.1 · 28/11/2026

- Guardar copia abre el selector del sistema y confirma la ubicación del archivo .sim al terminar.
- La ayuda local explica la copia portable, la biblioteca y la recuperación del borrador.


## alpha.2 — en desarrollo · 26–27/11/2026

- Debian: el usuario comprobó los doce puntos de validación funcional (PFD, conexiones, barras y persistencia, temas, F1, Wiki, ejemplos 01/20 y cierre); también recuperó un proyecto de biblioteca. Observó una ventana de resultados al inicio que no se reprodujo después de reiniciar y el color rojo tras dinámica. Se modifica la apertura de resultados flotantes sin proyecto y el estado visual del PFD dinámico. Correcciones pendientes de nueva prueba.
- Primera exportación .sim (JSON de proyecto v1), importación .sim/.json y diseño de distribución en DISTRIBUTION.md. Diálogos nativos, asociaciones, paquetes y firmas pendientes.

- Base 0.51.13. Confirma el cierre del proyecto o de la ventana cuando hay cambios sin guardar, incluida la última corrida.

- Base 0.51.12. Evita que las consultas de catálogo y capacidades de Windows compitan con el cálculo local.

- Integra los tiradores discretos y el ajuste de ancho de grupos acoplados y flotantes de la base 0.51.11.

- Integra la interfaz compartida 0.51.10 y adapta los textos de la biblioteca local para Desktop. Se verificaron Acerca de, la biblioteca y F1 en una sesión aislada que solo permitió conexiones al gateway local del puerto 5920.

- Ayuda Desktop: manual breve local (F1), atajos, catálogo integrado, acceso a ejemplos y guía de resoluciones existente. Wiki, DWSIM, GitHub y lemeit mediante Opener Tauri con permisos limitados a enlaces HTTPS del proyecto. Pie Información renombrado Licencias. En Windows, F1 mostró el manual incluido y Opener abrió la wiki en Chrome mientras el editor siguió en su ventana. La verificación en Debian sigue pendiente.

- Primera compilación y apertura de la ventana principal en Windows confirmadas por captura, con catálogo HTTP 200. Rust 1.100, MSVC 14.29 y Windows SDK 10.0.26100.0. Cálculos Windows Desktop pendientes de validación específica.
- Corrige contraste de iconos y foco en cabeceras oscuras bajo tema claro; conserva la familia tipográfica existente.
- Genera iconos PNG e ICO nativos a partir de la geometría y colores del favicon oficial (Σ roja estilizada sobre fondo oscuro), sin dependencias externas.
- Diagnóstico distingue conexión local disponible y plataforma; conserva estados internos de conectividad.
- Añade desktop/run-desktop.ps1 para localizar MSVC x64 y SDK, configurar Python y runtime DWSIM y lanzar Cargo sin modificar el entorno permanente.
- Estas últimas mejoras requieren recompilación y comprobación visual y funcional; no constituyen una release.

- Unifica tipografía de menús y desplegables de la barra Desktop a 12 px y ajusta altura y foco del selector de régimen; comprobación visual pendiente.

- Corrige contraste de menús activos, foco visual de búsqueda y desbordamiento horizontal de herramientas. Ajuste automático de filas sin barra de desplazamiento.
- Corrige selectores del acoplamiento CAD (data-sim-cad-mode) para distinguir ventanas flotantes oscuras de paneles acoplados neutros; unifica proporciones y hover de los controles de cierre. Cambios pendientes de comprobación visual.

- Barra de título propia visible y comprobada mediante captura en Debian; controles individuales aún pendientes de prueba documentada.
- Unificación visual de diálogos internos y paneles flotantes con cabecera oscura compacta, cierre plano y contraste consistente. Paneles acoplados con fondo neutro. Se conservan eventos y comportamiento modal existentes; revisión visual pendiente.

- Barra de título propia de 30 px con logotipo, nombre del proyecto y controles Tauri de minimizar, maximizar/restaurar, cerrar, arrastrar y redimensionar. Conserva decoraciones del sistema si la API no está disponible o rechaza la activación.
- Permisos de ventana limitados a la ventana principal y al origen local 127.0.0.1:5920; sin permisos de archivos ni ejecución de comandos. Menús claros/oscuros separados del título y toolbar horizontal desplazable.
- Implementación pendiente de compilación y prueba real de controles, redimensionamiento, navegación y cierre en Debian. No constituye aún una release.

- Capa visual exclusiva, iconos Nuevo/Abrir/Guardar, menú Archivo local, retirada de controles cloud, ajuste de densidad, fondo claro y ficha Acerca de.
- Primera revisión visual comprobada mediante capturas; refinamiento d1d283a pendiente de comprobación específica.
- Selección local Debian y corrección inicial de identificación; verificar diagnósticos y ausencia de conmutación.
- Guardar sigue conectado a la exportación JSON existente. Diálogos nativos y control de cambios pendientes.
- Sin cambio aún en la versión Cargo; no hay instalador publicado.

## 0.1.0-alpha.1 — 26/11/2026

- Estructura Tauri 2, icono RGBA de respaldo, gateway Python local iniciado desde Rust, modo --desktop y carga del frontend compartido.
- Desactivadas consultas cloud de identidad y proyectos y registro PWA en Desktop.
- Compilación y ejecución comprobadas en Debian 12 x86_64.
- Ejemplo 01 correcto (captura: 1,22 s, residuo másico 0 kg/s); dos recirculaciones simples correctas; rechazo HTTP 422 de topología no soportada; integración dinámica Ejemplo 20 completada en 6,832 s.
- DWSIM MCP aún compartido con el servicio Online. Validación numérica completa del tanque Desktop, cierre de procesos, pruebas offline y empaquetado pendientes.
- Explorador dinámico pendiente común a ambas modalidades, postergado.

## Publicación futura

Cada release incluirá versión del ejecutable y base científica, plataformas comprobadas, cambios, limitaciones, instaladores, SHA-256 y enlaces de documentación. No se atribuirá a Desktop una prueba de Online sin indicarlo.
