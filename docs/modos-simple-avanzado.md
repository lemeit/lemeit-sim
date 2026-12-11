# Modo Simple y modo Avanzado

Guía vigente desde SimProX Online 0.66.1, actualizada en 0.73.0. Se armó a partir de lo que el código del editor muestra u oculta en cada modo (`site/simple-view.js`, `site/simple-view.css`, `site/app.js`) y se comprobó en el navegador. La versión para estudiantes está en la [wiki](https://wiki.lemeit.ar/sim/modos-simple-avanzado/).

## En pocas palabras

SimProX tiene **dos niveles de uso** sobre el mismo proyecto y el mismo motor DWSIM:

- **Simple** es el primer nivel. Está pensado para el aula y para empezar: pocos botones, letra y controles más grandes, y un recorrido corto: abrir un ejemplo o un proyecto, armar el diagrama, completar las propiedades, **Calcular**, **Explorar**, ver **Balances** y **Gráficas**. Cada equipo se especifica de una sola forma, la más habitual (por ejemplo, la bomba con la presión de salida).
- **Avanzado** es el editor completo. Suma todos los menús y herramientas, **varias formas de especificar cada equipo** (qué dato se fija y qué dato calcula DWSIM), caídas de presión, conexiones de energía opcionales, bloques lógicos, régimen dinámico, opciones de gráficas y de diagrama, reporte PDF, diagnóstico, apariencia y configuración.

Simple no es una versión recortada del cálculo: el motor es el mismo y los resultados son los mismos. Lo que cambia es **cuánto se muestra y cuánto se puede decidir**.

## Cómo se cambia de modo

- El interruptor **Simple | Avanzado** está en la cabecera, a la derecha. También se cambia con **Alt + Mayús + V**.
- El editor abre en **Simple**. Los enlaces que abren solo el diagrama o solo los resultados en otra ventana usan Avanzado.
- Cambiar de modo **no pierde nada**: conserva el proyecto, el zoom y la última corrida.
- Si un equipo usa una opción avanzada (por ejemplo, un calentador especificado por calor), en Simple se sigue calculando igual y su ficha muestra el aviso «Este equipo usa opciones avanzadas. Pasá a «Avanzado» para verlas o editarlas».
- Una conexión avanzada que ya existe (por ejemplo, la corriente de energía de una bomba) se sigue viendo en Simple.

## Qué se ve en cada modo

| Área | Simple | Avanzado |
| --- | --- | --- |
| Menús | Archivo · Ejemplos · Herramientas (Gráficas, Balances, Diagnóstico, Mostrar cuadrícula) · Ayuda | Archivo · Proyecto · Simulación · Diagrama · Ver · Ejemplos · Herramientas · Ayuda |
| Nuevo proyecto y compuestos | Se elige un **fluido tipo**: Agua (IAPWS-IF97), Agua y etanol (NRTL), Aire, Benceno y tolueno o Gas natural liviano (Peng-Robinson). El modelo viene con el fluido. **Otro…** abre el catálogo de compuestos y el selector de modelo. **Compuestos y modelo** muestra el fluido del proyecto y permite cambiarlo | Catálogo completo de compuestos (hasta 8) y los 18 modelos del motor |
| Barra | Nombre del proyecto (editable), **Compuestos y modelo** (compuestos y modelo termodinámico en una ventana), **＋ Equipos y corrientes**; luego **Calcular** y **Explorar proceso** (lupa). Nuevo proyecto está en Archivo y en la pantalla inicial | Además: nuevo, abrir y guardar en nube; ficha y rótulo; régimen de simulación; agregar equipos o corrientes por separado; insertar texto; exportar diagrama; cuadrícula; zoom; encuadrar; solo diagrama; pantalla completa |
| Biblioteca de equipos | Corrientes, mezcla y división, separación y almacenamiento, presión y transporte, intercambio térmico, reacción (con columnas y reactores cinéticos) | Lo mismo más **Bloques lógicos**: Ajuste y Especificación |
| Fichas de los equipos | Una especificación por equipo, la habitual | Sección **«· avanzado»** con modo de cálculo, caídas de presión y opciones (tabla de abajo) |
| Corriente de energía de la bomba | No se ofrece el conector (salvo que el proyecto ya la tenga) | Conector inferior para ver la potencia de eje, como en compresor y expansor |
| Régimen | Estacionario | Estacionario o **dinámico**, con la integración temporal (paso, duración) |
| Explorar proceso | Primero se pide **predecir** y después se pulsa **Ver resultado** | Lecturas, conexiones y resumen siempre visibles, panel ampliable y línea guía al equipo |
| Balances y corrientes | Panel de balances desde **Herramientas → Balances y corrientes** | Además: abrir balances en otra ventana y acomodar paneles |
| Gráficas | Gráfica lista, **Editar gráfica** para ejes y formato, y exportación PNG | Además: elegir la fuente de datos, navegar series, importar o ingresar datos, comparar con un modelo físico, lectura de puntos, notas, reproducción de la dinámica y exportación SVG, JPG y CSV |
| Diagrama | Diagrama, zoom con rueda o pinza; **Herramientas → Mostrar cuadrícula** | Además: menús **Diagrama** y **Ver**: cuadrícula y ajuste a la cuadrícula, anotaciones de texto, seleccionar todo, solo diagrama, pantalla completa, diagrama en otra ventana |
| Paneles | Ubicación fija, pensada para pantallas chicas y táctiles | Paneles acoplables: mover, flotar, redimensionar y reordenar |
| Proyecto | Nombre del proyecto en la barra | Además: **Ficha del proyecto…** (barra y menú Proyecto; pestañas Actividad, Anotaciones y Rótulo e informe) y **Preparar reporte PDF** |
| Simulación y herramientas | Calcular desde la barra; **Herramientas → Diagnóstico del proyecto** y el enlace **Ver detalle** del aviso de error | **Simulación → Configurar dinámica** y **Editar compuestos**; además, en **Herramientas**: **Configuración**, **Calculadora de unidades y composición**, **Estado de motores** |
| Apariencia | Claro u oscuro (sol y luna) | Además, en **Ver → Apariencia**: Papel cálido, Petróleo y Rojo y negro original |
| Archivo y Ejemplos | Completos | Completos |

## Qué agrega Avanzado en cada equipo

En Simple, cada equipo usa la especificación de la primera columna. En Avanzado, la ficha suma una sección **«Modo de cálculo · avanzado»** (o «Modo térmico», «Modo de operación», «Presión de salida») para elegir qué dato se fija; el resto lo calcula DWSIM.

| Equipo | Simple | Avanzado agrega |
| --- | --- | --- |
| Calentador y enfriador | Temperatura de salida | Calor agregado o retirado, aumento o descenso de temperatura, fracción de vapor de salida; caída de presión |
| Válvula | Presión de salida | Caída de presión; coeficiente Kv y apertura (líquido) |
| Divisor | Fracción hacia la salida 1 | Caudal másico o caudal molar de la salida 1 |
| Mezclador | Presión: la menor de las entradas | Presión mínima, promedio o máxima de las entradas |
| Bomba | Presión de salida y eficiencia | Aumento de presión o potencia requerida; **corriente de energía opcional** (potencia de eje, desde 0.66.0) |
| Compresor | Presión de salida y eficiencia isentrópica | Aumento de presión, relación de presiones o potencia requerida; camino **politrópico**; corriente de energía |
| Expansor | Presión de salida y eficiencia isentrópica | Caída de presión o potencia generada; corriente de energía |
| Intercambiador | Calor intercambiado | Temperatura de salida caliente o fría, o **área y coeficiente global U** con sentido del flujo; caída de presión por lado |
| Reactores de conversión y de equilibrio | Temperatura de salida | Isotérmico; adiabático (solo conversión); caída de presión |
| Ajuste y Especificación | No están en la biblioteca | Despejan una variable de diseño (Ajuste) o fijan y = a·x + b entre dos variables (Especificación) |

Las columnas (shortcut y rigurosa) y los reactores cinéticos (CSTR y PFR) están en los dos modos con sus mismos datos.

## Qué no cambia

- El motor, los resultados y los archivos: un proyecto guardado en un modo se abre igual en el otro.
- Los modos avanzados son campos opcionales: si no se usan, el proyecto es idéntico al de Simple.
- El diagnóstico previo al cálculo avisa en los dos modos si una especificación es incompatible (por ejemplo, una bomba con presión de salida menor que la de entrada).

## Cuándo usar cada uno

- **Simple** para la primera clase, ejercicios guiados, celulares y tabletas, y cuando lo importante es leer el balance.
- **Avanzado** para diseñar (fijar una potencia, un área o una relación de presiones), estudiar grados de libertad, trabajar con dinámica, preparar informes y analizar datos en Gráficas.

## Mantener esta guía

Cuando una función nueva se agrega solo a Avanzado (preferencia del proyecto: Simple se mantiene como está), actualizar esta guía, la tabla de «Vistas del editor» del README, la página de la wiki `wiki-src/docs/sim/modos-simple-avanzado.md` (repositorio `lemeit/lemeit-wiki`) y la sección «Simple y Avanzado» de `site/desktop-help.html`.
