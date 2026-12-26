<img src="site/assets/sim-logo.svg" alt="SimProX · Simulación de procesos" width="360">

[![SimProX Online 0.82.8](https://img.shields.io/badge/online-0.82.8-9B3D00?style=flat-square&labelColor=2A211A&color=9B3D00)](https://sim.lemeit.ar/online)
[![Motor DWSIM 10.2.15](https://img.shields.io/badge/motor-DWSIM%2010.2.15-F4F3EE?style=flat-square&labelColor=2A211A)](https://dwsim.org/)
[![Windows y Debian](https://img.shields.io/badge/motores-Windows%20%2F%20Debian-F4F3EE?style=flat-square&labelColor=2A211A)](docs/seleccion-manual-motores.md)
[![Licencia GPL](https://img.shields.io/badge/licencia-GPL--3.0--or--later-9B3D00?style=flat-square&labelColor=2A211A)](LICENSE)

[![Documentación de proyectos](https://img.shields.io/badge/docs-wiki.lemeit.ar-F4F3EE?style=flat-square&labelColor=2A211A)](https://wiki.lemeit.ar/sim/)

Simulador de procesos con interfaz web en español y motor DWSIM. El Ing. Luciano Lamaita lo desarrolla con fines pedagógicos y sin finalidad comercial.
SimProX reúne Sim de simulación y Pro de procesos. La X nace de una pregunta: ¿qué pasa si cambio algo en el proceso? La Σ del logotipo se lee como S y recuerda las sumas que hacemos para saber qué entra y qué sale.

El paquete Debian y el comando se llaman `simprox`. El repositorio se llama `lemeit-sim`.
[Portada y descargas](https://sim.lemeit.ar/) · [Code signing policy](https://sim.lemeit.ar/firma.html) · [Privacidad](https://sim.lemeit.ar/privacidad.html) · Identidad SimProX en óxido, crema y tinta cálida.

El instalador de Windows se distribuye actualmente sin firma digital. Su SHA-256 está disponible junto a la descarga.

Es un piloto, no una réplica completa del editor de DWSIM.
[Catálogo de objetos](https://sim.lemeit.ar/catalogo.html) · [Hoja de ruta](docs/roadmap.md).

**SimProX Online** reúne el ingreso de alumnos y administradores en una portada. Los alumnos ingresan el usuario corto y la clave de su clase. Administración usa el usuario `admin` por defecto y la contraseña existente. El usuario se puede configurar con `SIM_ADMIN_USERNAME`. **SimProX Desktop** muestra una ventana compacta con el progreso del arranque local.

El sol y la luna alternan **Lemeit claro** y **Lemeit oscuro**. El tema oscuro usa los colores de Design Lemeit y su superficie secundaria en el diagrama. En **Avanzado → Ver → Apariencia** también están Papel cálido, Petróleo y Rojo y negro original.

## Vistas del editor: Simple y Avanzado

SimProX tiene **dos niveles de uso** sobre el mismo proyecto y el mismo motor DWSIM. El interruptor **Simple | Avanzado** de la cabecera (o **Alt + Mayús + V**) cambia de nivel sin perder el proyecto, el zoom ni la corrida vigente. La guía completa, armada a partir de lo que el código muestra en cada modo, está en [docs/modos-simple-avanzado.md](docs/modos-simple-avanzado.md) y en la [wiki](https://wiki.lemeit.ar/sim/modos-simple-avanzado/).

- **Simple** es el primer nivel, pensado para el aula y para empezar: biblioteca con los equipos básicos agrupados por acción (mezclar y separar, calentar y enfriar, cambiar la presión, destilar con la columna shortcut) y el **evaporador**; menús Archivo, Ejemplos y Ayuda; barra con **＋ Equipos y corrientes**, **Calcular**, **Explorar**, **Balances** y **Gráficas**; un proyecto nuevo empieza eligiendo un fluido tipo (agua, agua y etanol, aire, benceno y tolueno, gas natural liviano, agua de mar, agua y azúcar o salmuera de NaCl) con el modelo termodinámico ya elegido, y «Otro…» abre el catálogo; letra y controles más grandes; Explorar pide predecir antes de mostrar el resultado; Gráficas exporta PNG. Cada equipo se especifica de una sola forma, la habitual. Desde 0.78.0, Simple lista solo los ejemplos que se calculan en Simple y, si un proyecto usa equipos u opciones de Avanzado, Calcular avisa y ofrece **Pasar a Avanzado**; Explorar tiene Resumen, Materia y Energía y la cuadrícula es un interruptor dentro del diagrama. Desde 0.77.0, Simple lista solo los 17 ejemplos que se calculan en Simple y, si un proyecto usa equipos u opciones de Avanzado, Calcular avisa y ofrece **Pasar a Avanzado**; Explorar tiene Resumen, Materia y Energía y la cuadrícula es un interruptor dentro del diagrama.
- **Avanzado** es el editor completo y agrega mucho más: menús Proyecto, Simulación, Diagrama, Ver y Herramientas; régimen **dinámico**; **bloques lógicos** Ajuste y Especificación; **modos de especificación** y caídas de presión en los equipos; **corriente de energía** en bomba, compresor y expansor; opciones de Gráficas (fuentes de datos, importar datos, modelo físico, reproducción, SVG, JPG y CSV); ficha, rótulo y reporte PDF; calculadora de unidades, estado de motores y diagnóstico; paneles acoplables y temas extra.

| Equipo | Simple | Avanzado agrega |
| --- | --- | --- |
| Calentador y enfriador | Temperatura de salida | Calor, variación de temperatura o fracción de vapor de salida; caída de presión |
| Válvula | Presión de salida | Caída de presión o Kv con apertura |
| Divisor | Fracción hacia la salida 1 | Caudal másico o caudal molar de una salida |
| Mezclador | La menor presión de las entradas; dilución hasta una concentración de salida (calcula el agua) | Presión de salida mínima, promedio o máxima |
| Bomba | Presión de salida y eficiencia | Aumento de presión o potencia; corriente de energía opcional (potencia de eje) |
| Compresor | Presión de salida y eficiencia isentrópica | Aumento, relación de presiones o potencia; camino politrópico; corriente de energía |
| Expansor | Presión de salida y eficiencia isentrópica | Caída de presión o potencia generada; corriente de energía |
| Intercambiador | Calor intercambiado | Temperatura de salida caliente o fría, o área y U; sentido del flujo y caída por lado |
| Evaporador | Presión de operación y concentración final de sólidos o agua evaporada | Calor entregado o temperatura de operación |
| Reactores (conversión y equilibrio) | Temperatura de salida | Isotérmico o adiabático (solo conversión) y caída de presión |
| Ajuste y Especificación | — | Bloques lógicos para despejar una variable de diseño o vincular dos variables |

En los dos modos, SimProX advierte cuando una bomba recibe una corriente sin caudal o con vapor (fracción molar de vapor de DWSIM mayor que cero): el aviso aparece en Balances, en el inspector, en Explorar proceso y sobre el símbolo, con la sugerencia de enfriar o condensar antes de bombear. Si la entrada es todo vapor, DWSIM no resuelve el proceso: el error se muestra en español y el mismo aviso aparece sobre la bomba. Compresor y expansor avisan si su entrada no tiene caudal.

Todos los errores y advertencias se muestran en español, con el mismo formato en los dos modos: aviso superior, Balances, panel del equipo y un «!» rojo sobre el símbolo del equipo que falló. Los mensajes que DWSIM devuelve en inglés se traducen desde un catálogo central (`site/engine-messages.js`, ver [docs/mensajes.md](docs/mensajes.md)); si alguno todavía no está traducido, se muestra marcado como «mensaje del motor» y el original queda en Diagnóstico. Si el cálculo falla, el aviso trae el enlace «Ver detalle», que abre Diagnóstico en los dos modos; también está en Herramientas → Diagnóstico del proyecto, en los dos modos.

Los proyectos guardados y la vista Simple no cambian: los modos avanzados son campos opcionales y un equipo que los usa se calcula igual en Simple, con el aviso «Este equipo usa opciones avanzadas». Todos se comprobaron con el motor DWSIM real (`docs/inventario-equipos-dwsim.md`). El separador flash con temperatura o presión especificadas y las columnas quedan pendientes.

## Modalidades de SimProX

| | SimProX Online | SimProX Desktop |
| --- | --- | --- |
| Acceso | [sim.lemeit.ar/online](https://sim.lemeit.ar/online) (el simulador; [sim.lemeit.ar](https://sim.lemeit.ar) es la portada y las descargas) | Aplicación nativa Tauri 2, en desarrollo |
| Cálculo | Gateway y DWSIM MCP | Gateway local y DWSIM MCP local |
| Proyectos | Nube y copias JSON | Copias JSON y biblioteca local |
| Estado | SimProX Online 0.82.8 | Paquete publicado: 0.54.30-alpha.3. Candidata de pruebas: 0.61.0-alpha.6 (Debian y Windows). |

SimProX Online puede usar un motor de respaldo en la nube (opcional, [guía](docs/motor-nube-respaldo.md)): en modo automático entra solo si no responden los motores de Windows y Debian, y el pie lo indica como «Nube (respaldo)».

## Disponible

Corrientes de materia y energía; mezclador, divisor de dos salidas, calentador y
enfriador; separador flash, bomba, válvula e intercambiador de dos corrientes;
reactores de conversión y equilibrio con una reacción por reactor y
salidas de vapor y líquido. Régimen estacionario: lazos de recirculación limitados al caso elemental de agua sin reacción, mezclador y divisor; otras recirculaciones continúan restringidas.
Selección de modelos físicos separada del modelo de reacción química.

El catálogo consulta compuestos reales de DWSIM 10.2.15. Los modelos disponibles
incluyen IAPWS-IF97 (solo agua pura), NRTL, UNIQUAC, UNIFAC, Peng–Robinson, SRK y
otros modelos de la edición abierta. La disponibilidad no garantiza que un modelo
sea adecuado para cualquier compuesto, mezcla o condición.

Los casos de ejemplo son simulaciones de modelos, no mediciones experimentales.
Los balances por especie de un reactor muestran consumo o generación: no se exige
que una especie se conserve cuando participa en una reacción. La potencia del
reactor se lee de DeltaQ del motor e incluye el calor de reacción.

### Corrientes y propiedades · 0.2.0

- Inspector con Condiciones, Composición y Resultados; entradas solo en alimentaciones.
- Especificaciones TP, PH, PS, PV y TV. PS con IAPWS-IF97 está bloqueado por una
  discrepancia verificada del motor; PS se validó con NRTL.
- Sistemas SI/ingeniería/anglosajón y unidades particulares, caudal másico o molar,
  composición másica/molar y formato fracción/porcentaje. Las bases se convierten con masas molares de DWSIM.
  Las masas molares proceden de la base real de DWSIM.
- Resultados globales y por fase: fracción de vapor, entalpía, entropía, densidad y
  composiciones másicas/molares. Caudal volumétrico global derivado de masa/densidad.
- Proyectos anteriores compatibles: TP, kg/s y base másica por defecto.

### Identidad visual

La [galería](https://sim.lemeit.ar/identidad.html) y la [guía de marca](docs/brand-sim.md) registran las variantes y su uso. Online y Desktop comparten la bienvenida con el PFD al centro y seis bocetos animados.

La marca reúne el monograma Σ/X y el nombre SimProX. Usa óxido sobre crema y una variante más clara sobre fondos oscuros.

| Elemento | Archivo o color |
| --- | --- |
| Monograma Σ/X | [favicon.svg](site/assets/favicon.svg) |
| Logotipo con nombre y bajada | [sim-logo.svg](site/assets/sim-logo.svg) |
| Marca de cabecera | [sim-wordmark.svg](site/assets/sim-wordmark.svg) |
| Óxido | `#9B3D00` |
| Crema | `#FAF7F2` |
| Tinta cálida | `#2A211A` |

El SVG es una reconstrucción vectorial de la referencia aprobada. El nombre y la
bajada están convertidos en curvas: no dependen de fuentes instaladas ni contienen
un PNG incrustado. Ver [guía de identidad](docs/brand-sim.md).
Las claves y los identificadores técnicos del tema anterior se conservan para
mantener compatibilidad; la marca visible es SimProX.

### Edición directa de corrientes · 0.3.0

La orientación se resuelve en el lienzo, sin un selector de dirección en Propiedades.

| Acción | Comportamiento |
| --- | --- |
| Arrastrar un extremo libre | La flecha se orienta según la posición de sus extremos. |
| Acercarlo a un puerto compatible libre | El extremo se ajusta al puerto y respeta su orientación. |
| Desconectar un extremo arrastrándolo | La vista previa toma la nueva dirección durante el movimiento. |
| Arrastrar el control intermedio horizontal o verticalmente | Desplaza el codo en el eje elegido, sin cambiar las conexiones. |
| Mover nuevamente un extremo | Reinicia el codo manual anterior para adaptar el recorrido. |
| Abrir un proyecto antiguo | Conserva los extremos; la dirección manual heredada deja de forzar la flecha. |

Se mantienen el recorrido ortogonal, la protección de puertos ocupados y la
compatibilidad materia/energía. Los símbolos de equipos permiten ajustar su tamaño
gráfico; no equivale a dimensionar físicamente un equipo.

### Paneles, resultados y archivos

- Paneles laterales y balances ajustables; diagrama y resultados separables en ventanas
  sincronizadas del mismo navegador. Mantener abierta la ventana principal.
- Balances de materia y energía, exportación CSV y Excel, diagnóstico con mensaje
  original del motor y sugerencias orientativas.
- Ventanas minimalistas, modo claro/oscuro, guardado JSON y recuperación local.
- Mover símbolos o codos y cambiar unidades de presentación conserva los resultados;
  cambiar condiciones físicas o conexiones exige volver a calcular.

### Monitor de conexión y cálculos · desde 0.2.2

Desde 0.79.0 el monitor es la sección «Motor en uso» de **Herramientas → Estado de motores** (solo administración); el indicador del motor en la barra inferior abre esa misma ventana. Su consola separa dos tipos de eventos:

| Evento | Qué informa |
| --- | --- |
| **CONEXIÓN** · `GET /api/catalog` | Disponibilidad del servicio, HTTP, latencia y catálogo. No ejecuta una corrida. |
| **CÁLCULO** · `POST /api/simulate` | Inicio, finalización o error, HTTP cuando hay respuesta y duración de la solicitud completa. |

Una comprobación del catálogo no borra el estado del último cálculo. Una simulación
rechazada por datos inválidos tampoco implica que el servicio esté desconectado.
El último cálculo indica En curso, Completado o Fallido. La duración incluye
comunicación y cálculo; no es una medición exclusiva del solver.

El seguimiento consulta cada 30 segundos mientras la vista está activa. Se conservan
los últimos 40 eventos de esa vista y se pierden al recargar. No muestra CPU,
procesos, terminal ni registros privados de la PC. El diagnóstico ofrece el error
original y sugerencias orientativas, que no prueban su causa.

### Equipos de cálculo por versión (gateway mínimo)

| Versión | Equipos y bloques nuevos | Ejemplo |
| --- | --- | --- |
| 0.62 | Bloques lógicos Ajuste y Especificación | — |
| 0.63.0 | Columna shortcut (Fenske–Underwood–Gilliland) | 21 |
| 0.63.1 | Columna rigurosa etapa por etapa | 22 |
| 0.64.0 | Reactores CSTR y PFR cinéticos (ley de potencias con Arrhenius) | 23 |
| 0.65.0 | Columna rigurosa con condensador parcial, eficiencia de etapa y subenfriamiento; conversión y cargas en el diagrama; perfil de temperatura en Gráficas | 22 |
| 0.66.0 | Corriente de energía en la bomba (modo avanzado), como en compresor y expansor | — |
| 0.67.0 | Advertencias de bomba sin caudal o alimentada con vapor (todos los procesos, ambos modos) | — |
| 0.69.0 | Ejemplos de CSTR y PFR que reproducen casos publicados con DWSIM (FOSSEE, IIT Bombay), con comparación contra la fuente | 26, 27 |
| 0.69.1 | El aviso de bomba también se ve en Explorar proceso; el error de DWSIM por bomba con solo vapor se muestra en español y sobre el equipo | — |
| 0.82.8 | El pie del simulador muestra, para administración, el motor que calculó y la versión de su gateway | No requiere actualizar los gateways |
| 0.82.7 | La energía del cristalizador sale con el signo correcto: los cristales se refieren a la base de las soluciones | Requiere gateway 0.82.7: actualizar Windows y Debian y reconstruir la imagen de la nube |
| 0.82.6 | El ejemplo Felder 4.5-2 usa Evaporador, Cristalizador y Divisor; la torta se lee como cristales más solución retenida, sin Mezclador | No requiere cambiar el gateway; conviene probarlo con ambos motores |
| 0.82.5 | El ejemplo Felder 4.5-2 vuelve a la versión con separadores de componentes: la torta con Mezclador falló en DWSIM (Windows) | No requiere cambiar el gateway |
| 0.82.4 | El ejemplo Felder 4.5-2 usa Evaporador, Cristalizador, Divisor y Mezclador en lugar de separadores de componentes | No requiere cambiar el gateway; conviene probarlo con ambos motores |
| 0.82.3 | La exportación de resultados suma hoja «Resumen», balance global, energía, reciclo y propiedades de corriente | No requiere cambiar el gateway |
| 0.82.2 | Los problemas de Felder se listan aparte y con la numeración del libro, sin número correlativo | No requiere cambiar el gateway |
| 0.82.1 | Caso 35: ejemplo 4.5-2 de Felder (evaporación y cristalización con reciclo) | Requiere gateway 0.82.0 o posterior |
| 0.82.0 | Reciclo general (mezclas, separadores y cualquier equipo de materia en el lazo, sin reactores) y caso 34 (Felder 4.5-1) | Requiere gateway 0.82.0 |
| 0.81.6 | Casos 32 y 33: ejemplos 4.4-1 y 4.4-2 de Felder (balances en procesos de varias unidades) | No requiere cambiar el gateway |
| 0.81.5 | El caso 31 se abre correctamente (nombre de la alimentación demasiado largo) y una prueba revisa los nombres de todos los ejemplos | No requiere cambiar el gateway |
| 0.81.4 | El cristalizador tiene boquillas de conexión en el símbolo y las corrientes se conectan como en los demás equipos | No requiere cambiar el gateway |
| 0.81.3 | Caso 31 (Felder, ejemplo 6.5-2: cristalización de KNO₃) y símbolo del cristalizador con el diseño de DWSIM | No requiere cambiar el gateway |
| 0.81.2 | Resultados del cristalizador reorganizados, rótulos corregidos y hojas «Cristalización» y «Reparto» en el CSV y el Excel | Requiere gateway 0.81.2 |
| 0.81.1 | El botón Calcular de Avanzado es naranja también sin pasar el mouse, como en Simple | No requiere cambiar el gateway |
| 0.81.0 | Equipo nuevo «Cristalizador» (enfriamiento con curva de solubilidad: cristales, aguas madres y temperatura de saturación de la alimentación) | Requiere gateway 0.81.0 |
| 0.80.5 | El caso 30 se abre con las corrientes de salida sin cruzarse | No requiere cambiar el gateway |
| 0.80.4 | El gateway reemplaza los caracteres que el motor de Windows no admite en los nombres (por ejemplo «ṁ» o la raya «–») y el caso 30 corre en Windows | Requiere gateway 0.80.4 |
| 0.80.3 | El separador de componentes funciona con el gateway de Windows: el equipo se busca en la lista del motor con tolerancia a nombres distintos | Requiere gateway 0.80.3 |
| 0.80.2 | El caso 30 pasa a ser el problema 4.7 de Felder y Rousseau (3.ª ed.): extracción líquido–líquido de una etapa, con el enunciado del libro y su resolución por balances de materia | No requiere cambiar el gateway |
| 0.80.1 | El menú Ayuda muestra los mismos enlaces a la wiki en Simple y en Avanzado, con el portal de la wiki | No requiere cambiar el gateway |
| 0.80.0 | Equipo nuevo «Separador de componentes» (balance de materia con porcentaje de cada compuesto por salida) y caso 30, el primer problema de Felder, con su categoría en el menú de ejemplos | Requiere gateway 0.80.0 |
| 0.79.6 | La exportación (CSV, XLSX y «Todo») suma la tabla «Composición»: fracciones másicas y molares de cada componente en la mezcla y en cada fase de cada corriente | — |
| 0.79.5 | En «Acerca de», la palabra «Desktop» del logotipo va en azul, como en el resto de la interfaz de Desktop | — |
| 0.79.4 | «Acerca de» queda al final del menú Ayuda en todas las versiones; en Desktop, «Desktop» en azul más vivo sobre la barra oscura de Avanzado | — |
| 0.79.3 | La portada de SimProX queda en Ayuda y Acerca de en Simple y Avanzado, en Online y Desktop | — |
| 0.79.2 | El menú de la cabecera completa de Online se ve con la letra más grande, igual que en Desktop | — |
| 0.79.1 | Quien entra con el acceso del grupo ve el grupo y «Identificarme» en la barra inferior, en lugar de «Sin identificar» | — |
| 0.79.0 | Estado de motores reúne el Monitor de conexión: motor en uso con su consola arriba y todos los motores abajo; el indicador de la barra abre esa ventana (solo administración) | — |
| 0.78.6 | Texto de la consola de conexión más claro y de 11 px | — |
| 0.78.5 | Logo de la consola de conexión legible sobre el fondo oscuro | — |
| 0.78.4 | La demo dice «sin guardar proyectos» y el respaldo en la nube figura «En reposo» hasta comprobarlo | — |
| 0.78.3 | Errores del motor sin suponer causas, con los datos indicados del equipo que falló | — |
| 0.78.2 | Ventana de la demo más breve; la barra inferior muestra «Demo · Tiempo restante» | — |
| 0.78.1 | Aviso cuando el evaporador no hierve, temperatura de ebullición en su ficha y corrientes sin caudal con «—» en todos los procesos | 29 |
| 0.78.0 | Simple acotado: solo ejemplos que se calculan en Simple y aviso «Pasar a Avanzado» al calcular un proyecto con equipos u opciones de Avanzado; menús más cortos, Explorar con Resumen, Materia y Energía, corriente de energía en la biblioteca, nombre editable visible, cuadrícula como interruptor en el diagrama e ícono propio de Explorar | — |
| 0.77.1 | Ingreso más simple: la demo es un botón secundario sin usuario ni clave a la vista, y su explicación aparece una vez al entrar al editor | — |
| 0.77.0 | Evaporador por agua evaporada; dilución en el mezclador hasta una concentración de salida; sólidos disueltos en las corrientes | — |
| 0.76.2 | Qc apunta al condensador y Qr al hervidor en el diagrama de las columnas | 21, 22 |
| 0.76.1 | La hora de demo se cuenta por conexión: salir y volver a entrar continúa la misma hora, que se renueva al día siguiente | — |
| 0.76.0 | Evaporador de simple efecto (concentración final, calor o temperatura) con elevación del punto de ebullición; fluidos agua de mar, agua y azúcar y salmuera de NaCl | 28, 29 |
| 0.75.0 | Acceso de demo: usuario `demo` y clave `simprox`, visibles en la portada y en el ingreso; una hora para armar procesos, abrir ejemplos y calcular, sin nube, sin clases y con cuota propia | — |
| 0.74.0 | Modo Simple con equipos básicos agrupados por acción y columna shortcut con lo mínimo; fichas sin tamaño del símbolo, corriente con temperatura, presión y caudal, y unidades de clase; botón Cuadrícula en el panel del diagrama | — |
| 0.73.0 | Modo Simple guiado: Nuevo proyecto y Compuestos y modelo ofrecen fluidos tipo (agua, agua y etanol, aire, benceno y tolueno, gas natural liviano) con el modelo termodinámico ya elegido; «Otro…» abre el catálogo completo | — |
| 0.72.0 | Barra de proyecto sin duplicados: «Ficha del proyecto» única en Avanzado; en Simple, nombre del proyecto en la barra, Nuevo proyecto en Archivo y cuadrícula en Herramientas; Explorar proceso con ícono de lupa | — |
| 0.71.0 | Modo Simple: menú Herramientas con Gráficas, Balances y Diagnóstico; Ayuda al final; la barra centra Calcular y Explorar proceso y suma Nuevo proyecto y Compuestos y modelo | — |
| 0.70.1 | El aviso de error trae «Ver detalle», que abre Diagnóstico también en modo Simple; Diagnóstico se suma a Ayuda; rangos con coma decimal y la temperatura mínima explicada con el cero absoluto | — |
| 0.70.0 | Errores y advertencias del simulador en español y con formato homogéneo (catálogo central de mensajes de DWSIM, gateway y navegador, con respaldo «mensaje del motor») | — |
| 0.68.0 | Ejemplos separados de CSTR (segundo orden) y PFR (primer orden) con datos de los tutoriales de DWSIM; el reactor de polimerización sale de la paleta (implementación futura) | 24, 25 |

En el diagrama, las columnas muestran las cargas Qc y Qr y los reactores cinéticos muestran la conversión X en globos con línea guía. En la columna rigurosa con condensador parcial, la salida 3 de vapor nace en el codo del tubo de cabeza y sale hacia la derecha. La línea guía de Qc y Qr apunta al condensador.

Las columnas y los reactores cinéticos completan datos en el XML del flowsheet de DWSIM (`column.py`, `reactor.py`), por lo que el motor debe correr en la misma máquina que el gateway. La documentación didáctica está en la [wiki de SimProX](https://wiki.lemeit.ar/sim/).

El portal usa un único ingreso por usuario y clave. Cada clase tiene un usuario corto editable que se comparte con su clave. El panel de administración permite cambiar el nombre visible sin cambiar ese usuario. Antes de publicar 0.54.11, aplicar `migrations/0005_class_usernames.sql` a la base D1 de acceso.


En Desktop, **Archivo → Guardar…** abre el selector del sistema. La ruta del archivo aparece al terminar. En Online, **Guardar en nube** conserva el proyecto por alumno y **Descargar copia JSON** crea un archivo portable. [Guía Desktop](desktop/README.md) · [Guía de trabajo](docs/workflow.md).

El panel inicial de resultados muestra los balances generales de materia por componente y energía con fracciones, subíndices y términos que se ajustan al ancho disponible.

El [paquete Debian](desktop/README.md#instalación-en-debian-12-amd64) incluye el editor, el gateway y el motor DWSIM MCP. El kit de instalación sin conexión reúne también las dependencias del sistema.

Desktop y Online comparten el editor, el código científico y el formato de proyectos. Desktop añade el marco de ventana y los diálogos de archivo del sistema. Los artefactos del paquete autónomo se preparan y se verifican en el flujo Debian antes de publicarlos.

[Desarrollo de Desktop](desktop/README.md) · [Historial de Desktop](desktop/CHANGELOG.md) · [PR #167](https://github.com/lemeit/lemeit-sim/pull/167).

## Ingreso y administración

- **Ingreso único:** abrir [SimProX](https://sim.lemeit.ar/acceso.html) e ingresar usuario y clave. El servidor determina el rol: alumno (con cuenta individual o con el acceso del curso, más alias y clave personal), docente o administración general (usuario `admin` por defecto).
- **Administración y docentes:** el panel separa **Cursos** y **Docentes**. Permite crear cursos con vigencia, copiar y renovar códigos, dar de alta alumnos, armar grupos de trabajo y asignar cursos a docentes. Los docentes ven **Mis clases**.
- El pie muestra rol, nombre del curso, tiempo restante del alumnado y **Salir**. El administrador no muestra contador. La sesión de alumno dura hasta 4 horas o hasta el vencimiento/desactivación de la clase, lo que ocurra primero; la administrativa dura hasta 8 horas.
- Los códigos creados desde 0.17.0 quedan disponibles para el administrador mientras estén activos. Los anteriores siguen funcionando, pero no pueden recuperarse si no se conservaron.
- **Herramientas → Estado de motores** es un monitor de consulta. **Administración de clases** es un acceso privado protegido en servidor. No hay inicio, parada ni reinicio remoto de motores.
- Para cambiar de rol, cerrar la sesión actual. Elegir una opción en el formulario no concede permisos sin validar su credencial.

[Guía para administrar clases](docs/administracion-clases.md) · [Plan de roles docentes y equipos](docs/roles-docentes.md) · [Acceso y seguridad](docs/acceso-clases-admin.md) · [Índice de documentación](docs/README.md).

## Flujo de trabajo

Después de validar el acceso, la aplicación abre sin proyecto activo y sin cargar una simulación de ejemplo.
Archivo → Nuevo proyecto solicita nombre, componentes y modelo de propiedades;
crea un diagrama vacío. Después se agregan corrientes y equipos desde la biblioteca,
se conectan sus puertos y se especifican sus condiciones en el inspector.
Archivo → Abrir proyecto importa JSON. La copia del último proyecto se recupera
solo por una acción explícita, no al entrar. Los ejercicios están en el menú
Ejemplos; nunca se abren por defecto. Ver [guía de trabajo](docs/workflow.md).

Si el motor no responde, un catálogo de nombres/modelos tomado de DWSIM permite
preparar archivos sin calcular. No contiene propiedades físicas ni resultados.

## Biblioteca de ejemplos · referencias iniciales 01–13

Desde Ejemplos se abre cada caso con sus condiciones y una consigna breve. Son
modelos calculados, no mediciones experimentales. La [guía](docs/ejemplos-validados.md)
permite descargar el JSON de SimProX y el DWXML equivalente para DWSIM.

| Caso | Qué permite estudiar | Referencia calculada |
| --- | --- | --- |
| Mezcla de agua | Conservación de masa y entalpía; 1 kg/s a 20 °C + 1 kg/s a 80 °C | 2 kg/s a 50.021387 °C |
| Calentamiento | Calor requerido para 1 kg/s de 20 a 60 °C | +167.209679 kW |
| Enfriamiento | Calor retirado de 1 kg/s de 80 a 30 °C | −209.157884 kW |
| División | Distribución 70/30 de 1 kg/s | 0.7 y 0.3 kg/s |
| Agua–etanol · NRTL | Balance por componente, mezcla no ideal y fases | 2 kg/s a 51.671926 °C; 55/45 % másico |
| 06 · Balance multicomponente · NRTL | Dos mezcladores, divisor y sistema matricial 2×2 | S1: 2 kg/s; P1: 1,2 kg/s; P2: 1,3 kg/s |
| 07 · Reactor de conversión | Formación de agua con conversión del 50 % | Agua: 0,500007399250 kg/kg; Q: −6836,902074 kW |
| 08 · Reactor de equilibrio | Síntesis de amoníaco | Amoníaco: 0,311687291752 kg/kg; Q: −999,736216 kW |
| 09 · Red térmica ternaria | Mezcla, reparto 65/35, calentamiento, enfriamiento y recombinación | 2 kg/s a 51,158773 °C; Q neto +150,936145 kW |
| 10 · Amoníaco con bypass | Equilibrio químico, acondicionamiento térmico y dilución | NH₃: 0,339948981 kg/s; P1: 69,240653 °C |
| 11 · Separador flash | Equilibrio vapor–líquido agua–etanol con NRTL | Referencia Debian y residuos documentados en [el informe](docs/flash-0.10.0.md) |
| 12 · Bomba y válvula | Presión de descarga, eficiencia y estrangulamiento de agua | 101,325 → 500 → 200 kPa; comprobación Debian |
| 13 · Intercambiador de calor | Dos corrientes de agua sin mezcla | 40 kW; referencia contrastada Windows–Debian en 0.14.0 |


Los casos 01–05 se recalcularon con el motor de SimProX y la API oficial del DWSIM
Open Source 10.2.15.0 instalado. Coincidieron las propiedades comprobadas dentro
de las tolerancias documentadas; el [informe](docs/validation/examples-0.5.0.json)
conserva los valores sin redondear. Mezclado de agua y calentamiento se ejecutaron
también en la interfaz de escritorio. No se afirma validación experimental ni
comparación con un modelo físico independiente: ambas rutas usan DWSIM.

Los casos 06–08 se calcularon con Windows el 12/11/2026, sin comparación separada
con la API de escritorio. El 06 coincide con los balances analíticos; los reactores
se documentan con sus resultados reales. Ver [alcance e informe](docs/validacion-windows-0.7.0.md).

Para repetir la comparación de 01–05, ver [procedimiento y requisitos](docs/ejemplos-validados.md#repetir-la-comparación).

## Ejercicios 18 y 19 · Recirculación

Adaptaciones didácticas del [tutorial oficial de DWSIM](https://dwsim.org/tutorials/en/intermediate/04-recycle-loops.html): lazo Mixer–Splitter con 70/30 y 50/50; balances de masa analíticos y archivos SimProX disponibles en la guía. No incluyen el Heater a 350 K ni el bloque lógico Recycle nativo (todavía en pruebas), y requieren gateway con `simple_material_recycle`. Sin validación física completada en ambos motores.

## Ejemplo 20 · Tanque dinámico con dos válvulas

Simulación temporal real mediante el adaptador DWSIM del circuito de agua a 25 °C. Abrir el Ejemplo 20, seleccionar el régimen dinámico y pulsar Calcular; Gráficas presenta la evolución del nivel.

| Magnitud | Referencia comprobada en Online |
| --- | --- |
| Duración | 600 s |
| Paso temporal | 5 s |
| Muestras | 121 |
| Alimentación | 10 kg/s |
| Nivel final | ≈ 0,333 m |
| Descarga final | ≈ 10 kg/s |

La integración también finalizó correctamente en el prototipo Desktop Debian (6,832 s según diagnóstico del 26/11/2026). El registro confirma la finalización, no contiene las 121 muestras ni permite comprobar nuevamente el cierre numérico. Se trata de una comprobación numérica, no experimental. El adaptador no integra cualquier topología dinámica; el explorador paso a paso dinámico permanece pendiente en ambas modalidades.

[Guía del Ejemplo 20](docs/ejemplo-20-tanque-dinamico-dwsim.md) · [Gráficas científicas](docs/graficas-cientificas.md).

## Herramientas de unidades · 0.9.0

En Herramientas → Configuración se elige el sistema de presentación. Los campos
conservan la posibilidad de seleccionar unidades particulares. La presión del
proceso es siempre absoluta; psi en una corriente significa psia.
Herramientas → Calculadora funciona sin consultar el motor: usa un catálogo
estático exportado de DWSIM para masas molares. Convierte dimensiones SI y
anglosajonas, distingue temperatura de diferencia de temperatura, y permite
fracciones másicas/molares, caudales y presiones parciales. La concentración por
p/(RT) solo se muestra si se solicita una estimación de gas ideal.
CSV/Excel mantienen las unidades canónicas que declaran sus cabeceras.

### Rótulo técnico y reporte PDF

La barra junto a Guardar ofrece iconos de nube para abrir la biblioteca y guardar; muestra el alias del alumno y su clase. «Rótulo…» permite completar alumno, ID, materia, grupo, institución, docente, lámina y revisión; el título y enunciado se toman del proyecto. En Exportar diagrama se puede incluir el rótulo en SVG, PNG o PDF, y agregar una hoja de balances al PDF después de calcular. Editar estos datos no invalida el resultado físico.

### Archivo y presentación de láminas (0.47.4)

Archivo distingue Proyecto, Mis proyectos (nube), Exportar y presentar, y Copias en esta computadora. «Guardar en la nube» conserva el proyecto del alumno; «Descargar copia del proyecto (.json)» genera un respaldo local. «Reporte PDF · diagrama y balances» abre directamente el formulario de lámina, con tamaño A4, A3 u Oficio, márgenes, orientación, vista previa, rótulo opcional compacto en la esquina inferior derecha y tablas opcionales de equipos, corrientes, balances y componentes. Los resultados numéricos requieren un cálculo vigente; la tabla de equipos puede exportarse sin calcular.

### Una sola lámina de reporte (0.47.4)

El reporte PDF distribuye diagrama, tablas seleccionadas y rótulo dentro de una única hoja A4, A3 u Oficio. La orientación automática analiza la proporción del diagrama, o se puede forzar horizontal/vertical. La vista previa muestra el resultado completo. Si demasiadas tablas impedirían una presentación legible, la exportación pide reducir la selección en lugar de generar hojas adicionales o cortar datos.

### Cambiar de alumno (0.47.4)

Desde Archivo → Abrir biblioteca en la nube, «Cambiar alumno…» libera la identidad de alumno sin cerrar el acceso a la clase. Luego se puede iniciar sesión con otro alias o registrar una identidad nueva. Antes de cambiar, guardar el proyecto actual: el cambio cierra el proyecto abierto y elimina el borrador del navegador para evitar mezclar trabajos entre usuarios. Los proyectos ya guardados en D1 se conservan.

### Ajustes de legibilidad en reportes A4 (0.47.4)

Los reportes priorizan el espacio del diagrama y reducen los altos de tablas. Las celdas miden su texto para no invadir márgenes; números prácticamente cero se muestran con ≈ 0 por legibilidad, sin modificar los valores almacenados en los resultados ni exportados en Excel o CSV. Si un reporte es demasiado grande, SimProX ofrece reducir tablas o elegir un papel mayor.

### Ficha integral del proyecto (0.47.4)

La barra de SimProX ofrece «Ficha del proyecto…» (también en el menú Proyecto, junto a «Preparar reporte PDF…»). En la ficha se integran tres pestañas: Actividad (enunciado, consignas, observaciones), Anotaciones del diagrama y Datos del informe (autor, ID, clase, institución y rótulo). Un solo «Guardar cambios» persiste estos metadatos no físicos junto con el proyecto; «Cancelar» descarta los cambios pendientes. «Preparar reporte PDF…» guarda esos datos y abre el mismo generador de reportes que se utiliza en Archivo. No modifica el motor ni la estructura de proyectos cloud.

### Enunciado, consignas y observaciones en el reporte (0.47.4)

Al preparar un Reporte PDF, la opción «Incluir actividad: enunciado, consignas y observaciones» aparece activada por defecto. SimProX toma el contenido guardado en Ficha del proyecto → Actividad e incluye esas tres secciones en la propia lámina si pueden leerse claramente. Si son demasiado extensas, mantiene el diagrama y las tablas en la primera hoja y agrega el texto íntegro en un anexo paginado. La vista previa informa cuándo habrá anexos. No se alteran los resultados físicos ni los datos guardados en la nube.

### Edición de anotaciones sobre el diagrama (0.47.4)

Con un proyecto abierto, elegí «Texto» en la barra y hacé clic en una posición del diagrama para insertar una anotación. Doble clic sobre una nota existente permite modificarla directamente. Ctrl+Enter confirma, Esc cancela, arrastrar mueve, Supr elimina la nota seleccionada. Editar proyecto → Anotaciones sigue permitiendo administrar todos los textos en conjunto. Estos cambios no alteran las condiciones físicas ni invalidan los resultados.

### Estado y cuota de simulaciones (0.47.4)

El botón Calcular presenta una luz de estado: neutra antes del primer cálculo, animada mientras DWSIM resuelve, verde cuando el cálculo terminó bien, roja si hubo error y de advertencia si los resultados quedaron desactualizados. Los resultados vigentes siguen indicándose al pie del diagrama. Para las clases se permiten hasta 12 solicitudes de cálculo por minuto por sesión (antes 4), manteniendo la limitación de seguridad del servidor.

### Explorar resultados paso a paso (0.47.4)

El botón Calcular vuelve a mostrar el símbolo triangular ▶, y una luz separada expresa el estado del cálculo. Una vez que DWSIM devuelve resultados vigentes, «Explorar proceso…» permite recorrer corrientes y equipos conectados mediante Anterior/Siguiente; el editor destaca cada elemento y muestra valores reales de las corrientes y balances. El recorrido es didáctico y no ejecuta unidades individualmente ni genera nuevas solicitudes de cálculo; en procesos con reciclo se informa expresamente que las iteraciones internas del motor no se representan. Ante cambios físicos o recálculo el explorador se cierra.

### Puntos de conexión

Los puertos de los equipos quedan marcados. Los puertos libres se dibujan con un borde más fuerte y los ocupados se atenúan. En el separador flash se rotulan Alimentación, Vapor y Líquido.

### Desplazar el lienzo

Mantené presionada la barra espaciadora y arrastrá con clic para mover la vista con el trackpad. Con mouse también podés arrastrar con la rueda presionada o con Alt y el botón izquierdo. «Ajustar» encuadra el diagrama.

### Ecuaciones y balances en el explorador

Usá «Anterior» y «Siguiente» en la parte superior del explorador para cambiar de etapa. En cada equipo, «Ecuaciones y balances» interpreta el resultado vigente de DWSIM. Muestra entradas, salidas y diferencias por componente, distingue el consumo o generación por reacción y explica las tolerancias de cierre. Los datos faltantes se indican de forma explícita.

### Barra de herramientas y paneles

La barra agrupa Archivo, Proyecto, Diagrama, Simulación y Vista. Las opciones completas están en los menús; Texto se inserta desde Diagrama y los datos del rótulo se editan desde Proyecto. La distribución inicial muestra balances y corrientes a la derecha. Abajo figuran el modelo, la duración del último cálculo disponible y su estado. En Ver podés mostrar, ocultar, separar o restablecer paneles.

El panel de resultados ofrece dos vistas, Balances y Corrientes. Abrí una corriente para consultar sus propiedades. Los controles de posición, flotación, ventana separada y cierre están juntos en el encabezado del panel.

El tanque identifica Equipos y la flecha de materia identifica Corrientes. Los selectores de la barra y la paleta lateral comparten símbolos y categorías. Las flechas de cada grupo abren su menú completo. Herramientas, Ayuda y Ejemplos también se pueden abrir desde la barra.

## Instalar como aplicación · 0.4.0

En Chrome y Edge compatibles, SimProX puede ofrecer instalación desde el icono de la
barra de direcciones o el menú del navegador. Ayuda → Instalar SimProX aparece cuando
el navegador habilita esa opción; si ya está instalada o el navegador no la ofrece,
el botón permanece oculto. La presentación depende del navegador y del dispositivo.

La instalación abre la web en una ventana propia y usa la sigma roja sobre carbón
como icono. Incluye manifest, iconos PNG 192/512, variante maskable, icono Apple,
favicon SVG y respaldos PNG/ICO. No instala DWSIM en el equipo del alumno.

Se necesita conexión para abrir la interfaz y calcular. El service worker solo
conserva una página explicativa sin conexión y su estilo; no guarda API, resultados
ni versiones antiguas de los archivos de la aplicación. El guardado de proyectos
JSON y la recuperación local del navegador siguen disponibles al recuperar conexión.
La instalación definitiva debe comprobarse en un navegador compatible sobre el
sitio HTTPS publicado; el navegador integrado de Codex puede no ofrecerla.

## Selección automática de motores

SimProX elige antes de cada cálculo un gateway disponible y compatible con las operaciones del diagrama. Los administradores pueden fijar Windows o Debian. Nunca se reenvía automáticamente un POST incierto: si se pierde el gateway después del envío, se prepara el alternativo para el próximo intento.

## Dos motores de cálculo · selección automática o fijada

El portal tiene dos destinos configurados. Se eligen en **Motor**, en el footer:

| Motor | Destino del Worker | Integración | Disponibilidad |
| --- | --- | --- | --- |
| Windows · predeterminado | `https://engine-sim.lemeit.ar` | Gateway Python y proceso DWSIM aislado por cálculo | PC, gateway y túnel encendidos |
| Debian · notebook | `https://sim-debian.lemeit.ar` | Gateway Python y DWSIM MCP HTTP local autenticado | Notebook, MCP, gateway y túnel encendidos |

En modo fijado no hay conmutación automática. En modo Automático se comprueba disponibilidad y compatibilidad antes de calcular; no se reenvía una solicitud de cálculo incierta a otro motor. El navegador indica el destino con
`X-SIM-Engine: windows|debian`; las URL y credenciales se resuelven en el Worker.
Windows usa `ENGINE_URL` y el secreto `ORIGIN_KEY`; Debian usa `DEBIAN_ENGINE_URL`
y su propio secreto `DEBIAN_ORIGIN_KEY`. Ninguna clave se entrega al navegador.

La configuración del segundo destino ya está incorporada. Eso no significa que
la notebook esté encendida ni que ambos motores estén disponibles permanentemente.
En la sesión de validación del 12/11/2026 Debian estaba apagada: las pruebas de los
casos 06–08 se realizaron exclusivamente en Windows. El historial 0.6.0 registra
una prueba local previa de mezcla de agua en Debian; no equivale a validar todos
los ejemplos online en ambos motores.

[Configuración y operación de ambos motores](docs/seleccion-manual-motores.md).
La instalación PWA no instala ninguno de estos motores en la PC del alumno.

### Actualizar los motores cuando sube la versión mínima del gateway

Cuando una versión cambia `server.py` (por ejemplo, al sumar columnas o reactores), sube `data-gateway-min-version` y hay que actualizar **los tres motores**. El Estado de motores (Ayuda) muestra la versión de cada gateway y los equipos que reconoce.

| Motor | Cómo se actualiza |
| --- | --- |
| Windows y Debian | Actualizar el código del gateway (`git pull` o paquete nuevo) y reiniciar el servicio, según las secciones de ejecución local más abajo. |
| Nube (Cloud Run) | Reconstruir y volver a desplegar la imagen: el código del gateway va dentro de la imagen y no se actualiza solo. |

**Debian, una sola vez:** las columnas y los reactores cinéticos necesitan una carpeta compartida entre el gateway y el motor (`--exchange-dir`), porque ambos servicios tienen su propio `/tmp`. Sin ella, esos cálculos fallan en Debian con HTTP 422 (`DirectoryNotFoundException`). Los ejemplos 22 y 23 completaron el cálculo en Windows, en la nube y en Debian el 09/12/2026. Pasos en [operación local](docs/operacion-local.md#carpeta-de-intercambio-con-el-motor-columnas-y-reactores-cinéticos).

Cloud Run, desde Cloud Shell (proyecto `simprox`, región `us-central1`, servicio `simprox-motor`):

```bash
gcloud config set project simprox
cd ~/lemeit-sim 2>/dev/null && git pull || { git clone https://github.com/lemeit/lemeit-sim.git ~/lemeit-sim && cd ~/lemeit-sim; }
gcloud builds submit --config deploy/cloud/cloudbuild.yaml --substitutions=_IMAGE=us-central1-docker.pkg.dev/simprox/simprox/motor .
gcloud run deploy simprox-motor --image us-central1-docker.pkg.dev/simprox/simprox/motor --region us-central1
```

El despliegue conserva memoria, límites, secretos y variables ya configurados; no hay que repetirlos. Para comprobarlo, abrir Ayuda → Estado de motores y tocar «Comprobar nube»: debe figurar «Disponible», con la versión del gateway igual o posterior a la mínima y los equipos nuevos en «Equipos reconocidos». Luego calcular un ejemplo con el modo «Fijar respaldo · Nube». La instalación inicial (facturación, Artifact Registry, secreto de origen y variables del Worker) está en [docs/motor-nube-respaldo.md](docs/motor-nube-respaldo.md).

## Ejecución local en Windows

Requisitos: Python 3.11+, Node 22+ (recomendado 24 para desarrollo y despliegue), y una
distribución de DWSIM MCP 10.2.15 para Windows x64. La carpeta del motor contiene
server/dwsim-mcp.exe y sus dependencias. No se incluyen binarios del motor.
No requiere paquetes Python de terceros ni la aplicación de escritorio.
Ubicación predeterminada del motor: `.local/runtime`, dentro del repositorio local.
Incluye DWSIM, configuración privada y registros, excluidos de Git.
Puede usarse otra ubicación mediante `-EngineRoot "C:\ruta\al\motor"`.

```text
lemeit-sim/
├── site/                 Interfaz y logo vectorial
├── deploy/               Worker, build y verificaciones
├── server.py             Intermediario con DWSIM
├── start-local.ps1       Vista local en 5910
├── start-online.ps1      Gateway en 5911 y túnel
├── stop-online.ps1       Detiene gateway y túnel
└── .local/runtime/       Motor, configuración y registros privados; fuera de Git
```

```powershell
.\start-local.ps1
```

Abrir http://localhost:5910. Ctrl+C detiene la aplicación. Cada cálculo inicia su
propio proceso DWSIM por stdio y lo termina al finalizar. No necesita que el MCP
HTTP en 5901 esté iniciado. Los cálculos se serializan y tienen 45 s de límite total.

## Arquitectura de publicación

- Cloudflare Worker sirve la interfaz estática y mantiene disponible el editor.
- El Worker solo admite /api/catalog y /api/simulate, limita cuerpos a 100 kB y
  valida la sesión y el rol antes de reenviar solicitudes; autentica al origen mediante un secreto de servidor que nunca llega al navegador.
- Cada motor tiene un destino y un túnel independientes; el gateway Windows escucha en 127.0.0.1:5911.
- El origen requiere Host interno y secreto para las solicitudes del túnel;
  el motor MCP no se publica. La publicación del túnel requiere autorización explícita.
- El servidor limita conexiones; Windows crea un proceso DWSIM por cálculo y Debian usa MCP HTTP local. Aplica un
  límite global del piloto de 30 cálculos/minuto y 600/hora (configurable) con cola de espera, sin activar planes pagos.
- Si el equipo del motor seleccionado está apagado o sin conexión, el editor sigue accesible; el cálculo
  devuelve una explicación de indisponibilidad. No se prometen disponibilidad 24/7
  ni capacidad para una clase completa hasta realizar pruebas de carga.

Las condiciones se envían al servidor para calcular. No se guardan ejercicios en
la nube: Archivo → Mis proyectos · nube guarda cada proyecto en Cloudflare D1 con
una identidad individual por clase (alias y clave personal). Una vez guardado,
los cambios posteriores se sincronizan automáticamente mientras la sesión está
activa. Desde otro navegador se recuperan con el mismo código de clase y las
credenciales individuales. El administrador puede consultar trabajos por clase.
Guardar/abrir JSON permanece como respaldo, y la biblioteca local del navegador
sigue disponible por separado. Borrar los datos del navegador no elimina los
proyectos de D1. Renovar el código de clase conserva la identidad de la clase,
los alumnos y los proyectos.

## Encender y detener el cálculo online en Windows

Para Debian, consultar su [guía específica](docs/seleccion-manual-motores.md).
Los scripts PowerShell siguientes administran únicamente Windows.

La conexión publicada usa credenciales privadas ya configuradas en la PC del
operador. No están en GitHub ni se descargan al navegador. Desde la carpeta local:

```powershell
.\start-online.ps1
.\stop-online.ps1
```

El arranque automático es opcional y se habilita para el usuario actual:

```powershell
.\enable-autostart.ps1
# Desactivar para futuros inicios de sesión, sin apagar el servicio actual:
.\disable-autostart.ps1
```

Usa un acceso directo en Inicio del usuario y PowerShell de Windows sin ventana.
Se ejecuta **al iniciar sesión**, no antes de entrar a Windows. Espera 15 segundos,
reutiliza servicios existentes y comprueba la API local con reintentos limitados.
El lanzador privado y `startup.log` quedan en `.local/runtime`. No guarda
contraseñas ni cambia la política de ejecución. Si movés el repositorio, volvé a
habilitarlo para actualizar las rutas. `stop-online.ps1` apaga ahora pero no
cancela el inicio del próximo ingreso; para eso usar `disable-autostart.ps1`.
El instalador se ejecuta una vez en cada PC Windows; el despliegue web no lo activa.
 Apagar el servicio no elimina el editor de Cloudflare.
Los archivos origin-key.txt y tunnel-token.txt no deben publicarse ni compartirse.

## Desarrollar y comprobar

```powershell
npm ci
npm run build:verified
python -m unittest tests.python.gateway.test_server.ValidationTests tests.python.gateway.test_stream_properties.StreamValidation -v
npm run deploy:check
```

Para pruebas aisladas reales en PowerShell:

```powershell
$env:DWSIM_HOME = (Resolve-Path .local/runtime).Path
python -m unittest tests.python.gateway.test_stream_properties tests.python.gateway.test_server.IsolatedIntegrationTests -v
```

Las pruebas históricas EngineIntegrationTests requieren además el MCP HTTP 5901;
las pruebas aisladas anteriores no lo necesitan.
.build/ y los archivos de credenciales no se versionan. El Worker publicado se
prepara desde los archivos de site/. Workers Builds ya está conectado al repositorio:
cada actualización de main inicia pruebas, compilación y publicación del Worker.
GitHub Actions comprueba los PR; no realiza un segundo despliegue.
Si el portal conserva una versión anterior, revisar el estado y los registros del
build en Cloudflare. La primera conexión del repositorio no ejecutó un build por
sí sola: ese primer despliegue se inició manualmente y terminó correctamente.

El despliegue web no actualiza server.py en la PC. Si cambia el backend, hay que
actualizar la copia local aprobada y reiniciar el servicio online. La publicación del frontend tampoco actualiza la copia del backend en Debian;
ambas instalaciones se administran por separado.
Ver [guía de despliegue](docs/despliegue-automatico.md).

## Próximos pasos

Pendientes: separador por componente, columnas, recirculaciones generales y convergencia de lazos complejos; adaptación y validación de CSTR/PFR cinéticos, análisis económico y pruebas de carga para una clase. La existencia de una operación en DWSIM no significa que ya esté adaptada al editor.

El acceso por clases, el panel privado, flash, bomba, válvula, compresor adiabático, expansor, tanque e intercambiador ya están implementados. El inicio o reinicio remoto de servicios requiere un supervisor local independiente y sigue pendiente. La disponibilidad depende de las computadoras, gateways y túneles.

Ver [alcance actual y prioridades](docs/roadmap.md) y [catálogo](site/catalogo.html).

## Recuperación rápida

Administración → Operación y recuperación contiene comandos de Windows/Debian y una copia HTML para consulta local. Gateway Windows online 5911; Debian 5910. Consultar `/api/status` y `/api/dynamics/capabilities`. Ver [manual completo](docs/operacion-local.md). No detener durante cálculos ni borrar `.local/runtime`.

Componentes de la interfaz: **Alt + Mayús + V** y el botón Simple/Completa alternan las vistas; **Ejemplos → Por número** muestra el listado completo en orden. En Gráficas, **Editar gráfica** abre títulos, ejes, colores y segunda serie.

En Vista Simple, arrastrá el borde izquierdo de **Explorar proceso** para ajustar el ancho del panel. En celular aparece debajo del diagrama.

En Vista Simple, una barra reúne navegación y acciones con tipografía Design Lemeit y botones con iconos. Gráficas abre en una ventana flotante y Agregar muestra una cuadrícula de símbolos. La dinámica y los diagramas de estados de compresión o expansión abren su gráfica al terminar el cálculo.

La portada toma la versión candidata de Desktop de Cargo.toml. Si packages.lemeit.ar sirve el .deb, el kit sin conexión y sus dos archivos SHA-256, la portada actualiza el rótulo, los enlaces y los comandos sin otro cambio web. Si la publicación está incompleta, conserva el paquete de respaldo.

- [Roadmap de actividades en SimProX Online](docs/roadmap-actividades.md)

## Interfaz · 0.53.5

Archivo, Proyecto, Simulación, Diagrama, Vista y Herramientas tienen el mismo orden en Online y Desktop. Los grupos pasan a otra fila automáticamente cuando hace falta espacio. Los paneles de trabajo se ajustan desde sus cabeceras y el menú Ver.

## Versión publicada · 0.53.3

**Revalidación Debian (26/11):** Ejemplo 20 y Gráficas vuelven a funcionar tras actualizar el gateway desde 0.47.5. Un estado HTTP 200 no garantiza soporte dinámico; consultar `/api/dynamics/capabilities` y [recuperación](docs/operacion-local.md).

- Régimen estacionario o dinámico guardado por proyecto. Ejemplo 20 abre en Dinámico: pulsar Calcular integra DWSIM y abre Gráficas con tiempo y nivel.
- Desde **Ver → Gráficas** podés configurar un subtítulo y ajustar color, representación y grosor por curva. En **Administración → Operación y recuperación** podés copiar comandos o descargar el manual HTML.
- Gráficas flotantes y acoplables, dos curvas con eje derecho automático si las unidades difieren, escalas independientes, paleta fija y leyenda según representación. SVG, PNG, JPG y CSV; referencias del proyecto configurables.
- Ejemplo 20 comprobado en ambos motores: 121 muestras durante 600 s, paso 5 s, nivel final ≈0,333 m y descarga ≈10 kg/s. Consistencia numérica, no validación experimental.
- El adaptador dinámico admite solamente el circuito de agua a 25 °C con tanque y dos válvulas; no integra cualquier PFD. Sin reemplazo silencioso por modelo didáctico.
- Portal y gateway tienen versiones independientes. Consultar Ayuda → Acerca de y el monitor administrativo. La publicación efectiva se verifica por separado.

Como alumno, usá **Guardar en nube** en la barra y retomá el trabajo desde **Mis proyectos en la nube**. Después del primer guardado, los cambios se guardan automáticamente. El proyecto conserva el diagrama, el formato de Gráficas y la última corrida válida. Podés abrir sus resultados directamente y exportar datos, tablas e imágenes para un informe. Desde Administración podés consultar la biblioteca por clase y descargar una copia JSON del proyecto abierto.

[Manual de uso](https://wiki.lemeit.ar/sim/manual-de-uso/) · [Guía de gráficas](docs/graficas-cientificas.md) · [Ejemplo 20](docs/ejemplo-20-tanque-dinamico-dwsim.md) · [Manual de recuperación](docs/operacion-local.md) · [Organización y mantenimiento](docs/mantenimiento.md).

[Revisión de los 20 ejemplos](docs/auditoria-ejemplos.md).

## Versiones

La versión del portal es independiente de **DWSIM 10.2.15**. La versión efectivamente cargada se consulta en **Ayuda → Acerca de**. Los cambios anteriores están en el [historial completo](docs/CHANGELOG.md).

## Licencias

Integración y símbolos DWSIM: GPL-3.0-or-later; ver LICENSE y
[atribuciones](site/licenses/NOTICE.md). Componentes lemeit-design: MIT.
El pie de dos colores y el control de tema se adaptaron del sitio tex.lemeit.ar.
No se incorporan componentes exclusivos de Patreon. Esta integración no es una
edición oficial de DWSIM.

## Documentación y verificación

- [Índice de documentación](docs/README.md): recorridos para alumnos, administración y operación técnica.
- [Guía de trabajo](docs/workflow.md), [administración de clases](docs/administracion-clases.md) y [acceso y seguridad](docs/acceso-clases-admin.md).
- [Operación local](docs/operacion-local.md), [selección Windows/Debian](docs/seleccion-manual-motores.md) y [publicación](docs/despliegue-automatico.md).
- [Historial](docs/CHANGELOG.md), [comprobaciones realizadas](CHECKS.md), [ejemplos validados](docs/ejemplos-validados.md) e informes por versión.
- [Wiki en español](https://wiki.lemeit.ar/sim/) y [English documentation](https://wiki.lemeit.ar/en/sim/).

Las comprobaciones de acceso y de interfaz no equivalen a una nueva validación de DWSIM. Los informes de casos reales conservan fecha, motor y tolerancias; no se afirma validación experimental ni prueba de carga simultánea del alumnado.

## Accesos del proyecto

- [SimProX Online](https://sim.lemeit.ar/online): el simulador; la versión se ve en Ayuda → Acerca de.
- [Portada y descargas](https://sim.lemeit.ar/): presentación, acceso, Desktop y documentos.
- [Ejemplos](https://sim.lemeit.ar/ejemplos.html) y [catálogo](https://sim.lemeit.ar/catalogo.html).
- [Ficha en Profe Lamaita](https://profe.lemeit.ar/projects/sim/).
- [Wiki de proyectos](https://wiki.lemeit.ar/sim/).
- [Portal Lemeit](https://lemeit.ar/#sim).

La aplicación conserva su identidad propia negro/blanco/rojo. La portada y las fichas aplican el diseño del portal que las contiene. SimProX no es Bestiario · Seres Térmicos, cuyo recorrido está en Profe Lamaita y cuya documentación vive en `lemeit/simus`. Las fichas externas son presentaciones del proyecto; el estado operativo y las guías vigentes se mantienen en este repositorio y la wiki.
