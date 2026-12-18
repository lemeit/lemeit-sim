# Hoja de ruta de SimProx

> Nota de mantenimiento (04/12/2026): los hitos detallados más abajo incluyen instantáneas históricas y no sustituyen el historial de versiones. La versión vigente de SimProX Online figura en [CHANGELOG](CHANGELOG.md) y en Ayuda → Acerca de; Desktop tiene numeración propia (ver `desktop/CHANGELOG.md`). Ver [CHANGELOG](CHANGELOG.md) y [balances de intercambiadores](interpretacion-intercambiadores.md).

## Prioridades (revisión del 04/12/2026; origen en 0.47.4)

1. Corregir la presentación de calor interno y residuos energéticos en informes y explorador (entregado en 0.47.5).
2. Validar numéricamente los ejemplos 17–19 de recirculación en Windows y Debian, registrando convergencia y balances (hoy solo cuentan con verificación analítica; sin registro de corrida en ambos motores en esta revisión).
3. Completar matriz equipo/modo soportado/validado: dibujable no implica calculable (sin verificar en la revisión del 04/12/2026).
4. Ensayar accesos simultáneos de alumnos con una clase real: el gateway pone en cola los cálculos desde 0.56.11 y hay un simulador de carga (`tools/load_test_gateway.py`), pero falta medir el tiempo real de un cálculo y repetir la prueba. Desde 0.57.0 existe un motor de respaldo en la nube (Google Cloud Run, verificado con cálculos reales); falta medir su arranque en frío con una clase y decidir si se mantiene la escala a cero. La solución de fondo para clases grandes sigue siendo más capacidad de cálculo o el cálculo asíncrono.
5. Auditar wiki, guía de alumnos, manual de administradores y ayudas contextuales frente a la interfaz publicada (acceso, administración y versiones de Desktop sincronizados el 04/12/2026; queda el resto de las guías).

Estado al 17 de noviembre de 2026 · portal 0.21.4. Este editor no es todavía una réplica completa de DWSIM.
El alcance operativo se muestra en el [catálogo de la aplicación](https://sim.lemeit.ar/catalogo.html). Las capacidades se distinguen por su nivel de verificación: publicado y comprobado, implementado pero pendiente de comprobar, o planificado.

## Implementación en revisión · 0.35.0

Primer lazo de recirculación sin reacción: mezclador–divisor con corriente de corte y convergencia acotada (Ejemplo 17). PR #104 en revisión, sin validación todavía en los dos motores DWSIM MCP. Los reactores cinéticos CSTR/PFR y lazos de recirculación con reacción permanecen para otra ronda; no se deben confundir con el ejemplo 10 de bypass.

## Estado integrado · PR #72 / 0.21.4

- Acceso por código de clase sin correo y administración privada; sesiones, vencimientos y desactivación de clases.
- Manual de uso en la wiki y ayuda contextual desde el inspector (0.18.0); trece ejercicios y actividad guiada del intercambiador integrada en el Ejemplo 13 (0.19.1).
- Paneles flotantes y acoplables a los cuatro bordes, redimensionamiento y distribución persistente en el navegador (0.20.0–0.21.1).
- Arrastre de equipos y corrientes desde la biblioteca, eliminación con Supr/Retroceso y correcciones para Firefox (0.21.2–0.21.3).
- Tipografía uniforme de los desplegables del inspector (0.21.4, PR #72).

Estos avances de acceso, documentación e interfaz no amplían por sí mismos los modelos del motor. Continúan pendientes la adaptación de CSTR/PFR cinéticos, perfiles de reacción, recirculaciones, análisis económico y pruebas de carga con una clase. Windows y Debian se eligen manualmente; la disponibilidad depende de cada instalación.

Los apartados por versión que siguen conservan la trazabilidad histórica. Ver el [historial completo](CHANGELOG.md) para el detalle de cada entrega. Esta revisión documental no constituye una nueva ejecución ni validación de los motores.

## Referencias y trazabilidad

Usamos los [tutoriales oficiales de DWSIM](https://dwsim.org/tutorials/en/) como mapa
para priorizar funciones y seleccionar casos de prueba. La documentación de Lemeit Sim
es propia: no se presenta como traducción oficial ni se copia íntegramente un tutorial.
Cada adaptación registrará enlace, versión del motor, parámetros y diferencias de interfaz.
Los resultados de modelos se distinguen de mediciones experimentales.

## Base de cálculo y validaciones históricas

- Corrientes, mezclador, divisor de dos salidas, calentador y enfriador.
- Reactores de conversión y equilibrio: una reacción por reactor, temperatura de
  salida especificada, dos corrientes de producto y comprobación de elementos por DWSIM.
- Selección de modelos de propiedades físicas separada del modelo del reactor.
- Balances de masa total, por especie y energía. En un reactor las especies pueden
  generarse o consumirse: su diferencia no se rotula como error de conservación.
- Para reactores, Q procede de DeltaQ del motor (kW) leído de su estado XML;
  incorpora calor de reacción. No se estima solamente con diferencias de entalpía sensible.
- 0.9.2: diez ejemplos 01–10 contrastados Windows–Debian con verificaciones de masa y conservación elemental en reactores.
- 0.10.0: separador de fases vapor–líquido (`Vessel` en MCP), ejemplo 11 NRTL agua–etanol probado en Debian, con residuos numéricos y tolerancias registrados en [el informe](flash-0.10.0.md).

## Entregado en 0.11.0 — Bomba y válvula

- Los PR #41 y #42 incorporan `Pump` y `Valve`, símbolos, campos de presión y eficiencia, pruebas de contrato y cálculo real en Debian.
- El Ejemplo 12 propone agua a 25 °C, 1 kg/s: bomba de 101,325 a 500 kPa (eficiencia 75 %) y válvula de 500 a 200 kPa.
- Primer ensayo real Debian: error de unidades. Corregida conversión kPa → bar para el adaptador MCP (500 kPa → 5 bar; 200 kPa → 2 bar). Segundo ensayo real: las siete verificaciones de presión, caudal, entalpía y estado calculado devolvieron `OK`.
- Se verificaron presión de bomba y válvula, caudal, entalpía aproximadamente constante de la válvula y cálculo de ambos equipos. El informe detallado de ejecución permanece local en Debian: `/tmp/sim-pump-valve12-debian.json`. La potencia de bomba no fue aportada numéricamente al chat; no se publica un valor no respaldado.
- Catálogo y guía del ejemplo 12 actualizados para la versión 0.11.0. Validación independiente en Windows aún pendiente.

## Mejora editorial de guía · 16/11/2026

- Los 13 ejercicios mantienen un formato de ficha común: objetivo, datos y enunciado, resolución paso a paso, tabla de resultados, actividades, alcance de validación y descargas.
- Se eliminó la tabla inicial exclusiva de 01–05 para integrar sus referencias dentro de las respectivas fichas. Se conservan valores y enlaces de referencia, sin volver a calcular ni atribuir validaciones nuevas.
- El menú Herramientas separa **Estado de motores** (ambos motores, diálogo de consulta) de **Diagnóstico del proyecto** (conexiones y último cálculo). El monitor detallado del motor elegido continúa accesible desde el pie del editor.

## Mejoras continuas de corrientes

- Condiciones, composición y resultados agrupados claramente; conservar entradas canónicas al cambiar unidades.
- Caudales por masa o por moles, fracciones y propiedades por fase.
- Agregar nuevas especificaciones solo tras verificarlas con la API instalada; evitar campos incompatibles o propiedades inventadas.

## Entregado en 0.13.0 — Diagnóstico de versiones del gateway

- Endpoint acotado `GET /api/status` en cada gateway, consultado por Cloudflare solo para el motor elegido (Windows o Debian), con el mismo control de origen que el catálogo.
- Mostrar versión de gateway tomada al iniciar Python, instante de arranque, horas en ejecución, estado ocupado/libre y tipos de equipos que reconoce; sin rutas, tokens, claves ni administración remota.
- Monitor de conexión: distingue catálogo operativo de información de versión. Un gateway anterior sin `/api/status` sigue pudiendo calcular, pero su versión se presenta como **no confirmada** y se recomienda actualizar/reiniciar.
- Pruebas automatizadas del contrato HTTP y datos de estado. La publicación del Worker no reinicia el servicio: ejecutar `sudo systemctl restart lemeit-sim.service` tras actualizar `server.py` en Debian y verificar `GET /api/status`. Hasta comprobar la instalación concreta, la ejecución real en producción está pendiente.
- No incorpora controles de inicio/apagado: requieren autenticación de administrador, autorización explícita y un proceso supervisor seguro.

## Entregado en 0.14.0 — Diagnóstico rápido y validación cruzada (histórico)

- Monitor inicial de solo lectura en `site/admin.html` (hoy reservado al panel administrativo; la consulta se abre en el editor): comprobar Windows y Debian en paralelo mediante `/api/status`, ver estado, versión, último arranque y equipos reconocidos; seguimiento opcional cada 30 segundos con historial limitado a la sesión.
- Guía de recuperación local para Windows (`start-online.ps1` / `stop-online.ps1`) y Debian (`systemctl`), sin acciones remotas ni exposición de credenciales.
- Sonda Windows `tools/validate-hx13-windows.ps1`: ejecuta el Ejemplo 13 a través del gateway HTTP real y compara temperaturas, presión, caudales, calor cedido/recibido, balance energético y estado del equipo con la referencia Debian.
- **Validación Windows realizada el 16/11/2026:** los 19 controles de la sonda devolvieron OK. Las cuatro temperaturas, presiones, caudales y entalpías coinciden con la prueba Debian en las cifras informadas. Agua caliente: 80,000000 → 70,456556 °C; agua fría: 20,000000 → 29,565765 °C; ambas a 300 kPa y 1 kg/s. Q cedido = 40,00000037 kW; Q recibido = 40,00000004 kW; residuo = 0,00000033 kW. Fuente: salida de PowerShell aportada por el usuario, ejecutando `tools/validate-hx13-windows.ps1` contra el gateway Windows real; informe JSON permanece local en `.local/runtime/validacion-hx13-windows.json`. Validación cruzada limitada a este caso, no prueba todos los modos de `HeatExchanger`.
- El monitor de consulta se mantiene sin acciones administrativas; el panel actual de clases requiere rol admin.
- Inicio/apagado desde el navegador requiere supervisor persistente y autenticación robusta; queda fuera del monitor de consulta.

## 0.17.4 — Historial de transiciones del monitor

- En el panel administrativo, cada consulta de Windows y Debian registra un evento solo al cambiar el estado del motor, en vez de registrar cada comprobación redundante.
- Se muestra desde cuándo dura el estado observado, los errores consecutivos sin estado confirmado y las versiones de gateway anteriores al portal. No se interpreta falta de respuesta como confirmación de apagado.
- Historial limitado a 20 eventos en memoria de la pestaña, sin datos de proyectos, claves, credenciales ni persistencia.
- Consulta de solo lectura; arranque/reinicio remotos siguen fuera de alcance hasta contar con supervisor autorizado.

## 0.17.5 — Especificaciones antes del cálculo

- Revisión local de parámetros de bombas, válvulas, intercambiadores, divisores, calentadores/enfriadores y reactores; avisos en español cuando faltan valores, no son finitos o están fuera de rangos del contrato actual.
- Mantiene la validación definitiva en `server.py`; la revisión no realiza un análisis algebraico completo de grados de libertad ni garantiza convergencia o plausibilidad física.
- Vincular el diagnóstico con [la guía original de grados de libertad en la wiki](https://wiki.lemeit.ar/sim/grados-libertad-especificaciones/). No cambia la simulación DWSIM ni abre funciones nuevas.

## Pendiente: supervisión remota de equipos

El acceso por clases y el panel administrativo ya están publicados. Siguen pendientes el inicio, parada o reinicio remotos de procesos y el encendido de computadoras. Requieren un supervisor independiente, autenticación de administrador y comandos permitidos; el propio túnel de una máquina apagada no puede encenderla.

Los estados actuales son disponibilidad/ocupación o estado no confirmado; no se presentan «iniciando» o «reiniciando» sin un supervisor que los confirme. La actividad visible no es un registro privado completo del servidor.

## Entregado en 0.12.0 — Intercambiador de calor

- Contrato del gateway con un equipo `HeatExchanger`, entradas 0 (caliente) y 1 (fría) y salidas 0 (caliente) y 1 (fría); cada corriente conserva identidad y composición.
- Modo didáctico validado: potencia transferida conocida (`heat_duty_kW`), ambas temperaturas de salida calculadas por DWSIM; no se fija simultáneamente una temperatura de salida, U o superficie.
- Ejemplo 13 validado en Debian: agua pura IAPWS-IF97, 1 kg/s a 80 °C (lado caliente) y 1 kg/s a 20 °C (lado frío), ambas alimentaciones a 300 kPa absolutos, 40 kW especificados.
- Pruebas de contrato sin motor y sonda real `tools/probe_heat_exchanger_debian.py` para verificar conexiones, sentido de Q, balances de masa por lado, temperaturas, especificación de potencia y estado de cálculo.
- **Comprobado con ejecución real Debian DWSIM MCP 10.2.15:** `CalculationMode=CalcBothTemp` y `HeatDuty` aceptados. El agua caliente baja de 80 a 70,456556 °C, la fría sube de 20 a 29,565765 °C; 40,00000037 kW cedidos y 40,00000004 kW recibidos, residuo térmico 0,00000033 kW. Los dos caudales permanecen en 1 kg/s y las presiones a 300 kPa. Los 9 controles físicos y 6 pruebas unitarias terminaron correctamente.
- Catálogo actualizado como `Disponible` desde 0.12.0; Ejemplo 13 con resultados documentados. No incluye diseño por U/área; el ensayo Windows se documentó posteriormente en 0.14.0.
- Referencia: [Heat Exchanger Design](https://dwsim.org/tutorials/en/intermediate/02-heat-exchanger-design.html). DWSIM también admite modos por UA, área y rating que quedan fuera de esta primera adaptación.

### Criterios de publicación

1. Motor Debian devuelve las cuatro corrientes y equipo calculado sin error; masas conservadas por cada circuito.
2. El fluido caliente cede calor y el frío lo recibe, sin inversión térmica; desbalance energético dentro de tolerancia documentada.
3. Mostrar resultado real, límites y modos disponibles en el Ejemplo 13; sincronizar `site/catalogo.html`, `docs/roadmap.md`, Acerca de y CHANGELOG.
4. Pruebas automatizadas aprobadas; solo entonces fusionar y desplegar la versión 0.12.0.

## Entregado hasta 0.17.2 — Clases, administración e interfaz

- Ingreso por código de 12 caracteres sin correo ni cuenta individual; sesiones seguras, vencimiento y desactivación, permisos comprobados en servidor antes de contactar motores.
- Panel privado de clases con creación, estado, vencimiento y copia de códigos activos. Desde 0.17.0, copia cifrada además del HMAC; los códigos previos no son recuperables.
- Cuota de cuatro cálculos por minuto y sesión de alumno en esa versión (hoy son 12; ver CHANGELOG); bloqueo temporal de intentos de acceso fallidos. No sustituye pruebas de carga ni identifica personalmente a cada alumno.
- Pie compacto con clase, rol, cuenta regresiva solo para alumnos y salida; administrador sin contador. Diálogos con cierre exterior, Escape y botón; monitor sin tarjetas recortadas.
- Tipografía unificada y resumen breve en Acerca de. Documentación de alumno, administración y operación sincronizada con la wiki.
- Comprobaciones: 107 pruebas en 0.17.0, integración SQLite y recorridos locales de acceso/administración; revisión tipográfica y 18 comprobaciones relevantes en 0.17.1. Sin nuevos cálculos reales de DWSIM en esas entregas.

[Administración de clases](administracion-clases.md) · [Acceso y seguridad](acceso-clases-admin.md) · [Verificaciones](../CHECKS.md).


## Entregado en 0.24.0 — Compresor adiabático

- `Compressor`: una entrada/salida de materia y entrada opcional de energía.
- Modo inicial por presión absoluta de descarga y eficiencia isentrópica; solo gas
  completamente vapor. Sin politropía, curvas, dimensionamiento ni expansión.
- Caso 14: nitrógeno puro, PR, 25 °C, 100 → 300 kPa, 1 kg/s, 75 %.
- Windows real: salida 170,880686 °C, potencia 152,233190 kW, masa 1 kg/s.
  Eficiencias 60, 75 y 90 % verificadas: 24 controles físicos más orden de potencia.
- [Sonda](../tools/probe_compressor_windows.py) e [informe](validation/compressor-0.24.0-windows.json).
- Requiere gateway actualizado. Debian pendiente de ejecutar; el editor lo comprueba
  mediante supported_equipment y no conmuta de motor automáticamente.
- [Guía del compresor](compresor.md), ejemplo integrado y catálogo sincronizados.

## Entregado en 0.25.0 — Tanque líquido estacionario

- `Tank`: una entrada/salida de materia, volumen útil y pérdida de presión.
- Tiempo de residencia nativo del motor, contrastado contra V/Q. Sin niveles,
  llenado/vaciado, geometría de fabricación ni separación de fases.
- Caso 15: agua IAPWS-IF97, 25 °C, 300 → 290 kPa, 1 kg/s y 5 m³:
  residencia 4985,687325 s; salida 25,002215 °C. Tres casos Windows, 24 controles
  físicos y relación de residencia con volumen verificados.
- [Sonda](../tools/probe_tank_windows.py), [informe](validation/tank-0.25.0-windows.json)
  y [alcance](tanque.md). Debian pendiente; requiere gateway actualizado.
- Energía con trazo discontinuo también en biblioteca y vista previa de arrastre.

## Entregado en 0.26.0 — Expansor adiabático

- `Expander`: una entrada/salida de materia y energía de salida opcional.
- Presión absoluta de descarga menor que la entrada, eficiencia isentrópica y
  alimentación completamente vapor; sin politropía, curvas o dimensionamiento.
- Caso 16: nitrógeno PR, 25 °C, 300 → 100 kPa, 1 kg/s y 80 %:
  salida −39,464231 °C y 66,617946 kW producidos. El balance informa
  −66,617946 kW hacia el fluido. Tres eficiencias reales Windows verificadas.
- [Sonda](../tools/probe_expander_windows.py), [informe](validation/expander-0.26.0-windows.json)
  y [alcance](expansor.md). Debian pendiente; requiere gateway actualizado.

## Siguientes equipos de la ampliación

- Filtro: definir suspensión, sólidos y especificaciones admitidas por el motor.
- Columna: delimitar un primer modo de separación y validar puertos, condensador,
  rehervidor y especificaciones antes de mostrarla como disponible.
- No habilitar equipos solo por tener un símbolo; cada entrega conserva su informe,
  ejemplo reproducible, catálogo y estado Windows/Debian.

## Desarrollo posterior

- Grados de libertad, explicación de estados y errores de especificación.
- Comparación de modelos, rangos de validez y disponibilidad de datos binarios.
  Referencia: [Choosing a Thermodynamic Model](https://dwsim.org/tutorials/en/fundamentals/04-choosing-a-thermodynamic-model.html).
- Gibbs y luego CSTR/PFR, con parámetros cinéticos trazables, bases y unidades explícitas.
  Referencia: [Reaction Systems](https://dwsim.org/tutorials/en/intermediate/03-reaction-systems.html).
- Columnas, recirculación y convergencia, antes de procesos industriales completos.
- Costos de materias primas y servicios, inversión, flujos de fondos y sensibilidad.
  Referencia: [Techno-Economic Analysis](https://dwsim.org/tutorials/en/features/tea-techno-economic-analysis.html).
  Documentar procedencia y fecha de precios, moneda y supuestos. Verificar licencia y
  acceso de cada función antes de prometer su disponibilidad gratuita.

## Plantilla para cada guía propia

Objetivo → caso físico → datos y fuentes → modelo y supuestos → configuración en
Lemeit Sim → resultados realmente ejecutados → balances y tolerancias → preguntas
para explorar → límites y errores frecuentes → tutorial de origen y cambios de adaptación.

Una función se marca disponible al completar puertos, formulario, validación,
conversión de unidades, cálculo real, errores y un ejemplo verificado. Dibujar su icono
no equivale a validar el equipo. **Cada PR que cambia una capacidad debe revisar tanto `site/catalogo.html` como este `docs/roadmap.md`**, documentando el estado real, el ejemplo y la evidencia de pruebas.

## Consolidación posterior a 0.51.1

- Agente administrativo local independiente, operaciones permitidas y autenticadas, supervisión del gateway y túnel; no terminal arbitraria desde Internet.
- Validar modo local sin Internet, acceso local y almacenamiento de archivos; no sustituir autenticación de nube por acceso público.
- Reorganizar pruebas por etapas preservando descubrimiento de unittest, rutas de imports, CI y scripts de arranque.
- Extender adaptadores dinámicos a cinética de reacción y reactores discontinuos tras validar sus modelos.

## Próxima etapa de Desktop

1. Verificar el ciclo completo de archivos `.sim` en Debian y Windows, incluida la cancelación, la reapertura y la recuperación de resultados.
2. Preparar una instalación que inicie el gateway y el motor local con sus dependencias.
3. Probar el instalador en equipos limpios y comprobar creación, cálculo, guardado y reapertura sin conexión.
4. Instalador de Windows: agregar en la última pantalla el enlace «Ver las novedades de esta versión», que abra un `NOVEDADES.txt` incluido en el instalador. Funciona sin Internet, pero el texto queda fijo en cada versión. Se evaluó abrir la página de versiones del portal, que siempre muestra el texto actual pero requiere conexión. Preparado para la 0.61.0-alpha.6 (`desktop/NOVEDADES.txt` y `installer-hooks.nsh`); falta probarlo en una instalación limpia.
5. Windows: asociar la extensión `.sim` con SimProX en el instalador (sección de asociaciones de archivo de Tauri, con ícono de documento), para que un doble clic abra el proyecto. En Debian ya funciona por el tipo MIME y el lanzador; la aplicación ya abre el archivo que recibe como primer argumento. Probar en una instalación limpia, incluido el caso con la aplicación ya abierta. Preparado para la 0.61.0-alpha.6 (`fileAssociations` en `installer-windows.json`); falta probarlo en una instalación limpia.
6. Online: guardar el proyecto como `.sim` (mismo documento JSON de versión 1 que hoy se descarga como `.json`) y mantener la apertura de `.sim` y `.json`, para tener un solo formato propio en los dos modos. Pendiente de confirmar el alcance: solo el cambio de extensión y texto, o también el guardado en la nube como opción principal.
7. Windows: versión portable, un ZIP con `simprox.exe` y `simprox-runtime` que se ejecuta desde un pendrive sin instalar. Hay que redirigir el perfil de WebView2 a una carpeta junto al programa, comprobar que WebView2 exista en el equipo de destino y probarlo en un pendrive real. Pierde la asociación `.sim` y la entrada del menú Inicio. Hoy el instalador ya funciona sin conexión (incluye el motor y el instalador de WebView2). Para una versión posterior.
8. Desktop: que la cabecera se vea igual que la de Online (pedido tras probar la alpha.6 en Windows y Debian). Hoy el marco propio de Desktop dibuja el nombre del programa en una barra de título superior (`.desktop-titlebar`, con el proyecto y los botones de ventana) y debajo, en otra línea, los menús Archivo · Ejemplos · Herramientas · Ayuda; en Online el nombre va en la misma línea que el menú. Idea: una sola línea con el nombre, los menús y el selector Simple/Avanzado, que además sirva para arrastrar la ventana y lleve los botones de minimizar, maximizar y cerrar. Pendiente de acordar el diseño antes de implementarlo; entra en la próxima candidata de Desktop junto con la novedad de «Últimas novedades» de Acerca de.
9. Próxima candidata de Desktop (después de alpha.6): incluir los cambios del editor ya publicados en Online que alpha.6 no trae: 0.79.4 («Acerca de» al final de Ayuda en todas las versiones y «Desktop» en azul vivo sobre la barra oscura de Avanzado) y 0.79.5 («Desktop» en azul en Acerca de, que se veía negro). Sumar también la novedad de Desktop en «Últimas novedades» de Acerca de antes de compilar. Revisar en Debian la tipografía (Segoe UI no existe: evaluar incluir una fuente libre equivalente en el paquete) y si el marco propio de ventana queda igual que en Windows.

El alcance y la distribución se detallan en [Desktop](../desktop/README.md) y [Distribución](../desktop/DISTRIBUTION.md).
