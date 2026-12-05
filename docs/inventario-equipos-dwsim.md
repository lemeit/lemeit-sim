# Inventario de parámetros de DWSIM por equipo

Estado: **propuesta de trabajo** (5 de diciembre de 2026). Sirve para decidir qué se agrega al **modo avanzado** de SimProX sin tocar lo que hoy ve el alumnado en el **modo simple**.

> Los nombres de propiedades de DWSIM salen de la API de DWSIM y de lo ya verificado en `server.py`. Ningún parámetro nuevo se activa sin una **sonda MCP** previa en Windows y Debian (`tools/probe_*.py`), porque el conector tiene unidades y nombres propios (por ejemplo, `PROP_PU_5` se interpreta en bar y no en Pa).

## Criterio de los dos modos

- **Simple** (aula): un modo de cálculo por equipo, las variables mínimas y un texto que explique qué se está especificando. Es lo que existe hoy.
- **Avanzado**: todos los modos de cálculo y parámetros secundarios que DWSIM admite y que tienen sentido didáctico o de ingeniería. Cada campo avanzado queda agrupado en secciones plegables («Modo de cálculo», «Pérdidas», «Eficiencias», «Geometría»…) y nunca cambia el resultado de un proyecto ya guardado: lo que no se toca conserva su valor actual.
- Los proyectos guardan solo lo que el usuario completó; los equipos nuevos no llegan con valores de ejemplo (igual que las corrientes desde 0.57.4).

## Equipos disponibles hoy en SimProX

| Equipo | Hoy en SimProX | DWSIM ofrece además | Propuesta modo avanzado | Riesgo |
|---|---|---|---|---|
| Mezclador | Sin parámetros (1 a 3 entradas) | Presión de salida: mínima, media o máxima de las entradas | Selector de presión de salida | Bajo |
| Divisor | Fracción hacia salida 1 | Modos por razón, por caudal másico o por caudal molar de una salida; hasta 3 salidas | Elegir modo; tercera salida | Bajo |
| Calentador / Enfriador | Temperatura de salida | Calor agregado (kW), variación de temperatura, fracción de vapor de salida, corriente de energía; caída de presión; eficiencia | Modo de cálculo, ΔP, eficiencia | Bajo |
| Intercambiador | Calor intercambiado (kW) | Calcular temperatura de salida fría o caliente, ambas; área y U (UA); MITA; configuración contra o a favor de la corriente; ΔP por lado; pérdida de calor; geometría de casco y tubos | Modo de cálculo, U·A o área, ΔP por lado, sentido del flujo | Medio |
| Bomba | Presión de salida y eficiencia | Modo por ΔP, presión de salida o potencia; curva de bomba; NPSH | Modo por ΔP o potencia | Medio |
| Compresor / Expansor | Presión de salida y eficiencia isentrópica | Camino adiabático o politrópico y eficiencia politrópica; modo por ΔP o potencia; curvas | Adiabático o politrópico; modo por potencia | Medio |
| Válvula | Presión de salida | Modo por ΔP, presión de salida o coeficiente Kv y apertura | Modo Kv y apertura | Medio |
| Separador flash | Adiabático, 1 entrada y 2 salidas | Especificación isotérmica o por presión y calor; sobrescribir T, P o fracción de vapor; caída de presión; separación en más fases | Modo de operación, ΔP, calor | Medio |
| Tanque | Volumen y caída de presión (didáctico) | Geometría, altura, nivel inicial (dinámica) | Geometría y nivel | Medio |
| Reactor de conversión | Temperatura de salida, reactivo base, conversión | Modo adiabático, isotérmico o temperatura de salida; ΔP; varias reacciones | Modo térmico, ΔP, varias reacciones | Medio |
| Reactor de equilibrio | Temperatura de salida | Modo adiabático/isotérmico; ΔP; varias reacciones de equilibrio | Modo térmico, ΔP | Medio |

## Equipos solo dibujables (todavía sin cálculo)

| Equipo | Qué pide DWSIM | Observación |
|---|---|---|
| CSTR | Volumen, cinética (Arrhenius u orden), modo térmico, ΔP | Requiere definir reacciones cinéticas; ver `docs/reactores-cineticos-adaptacion.md` |
| PFR | Longitud, diámetro, volumen, cinética, ΔP, perfil | Idem; resultado con perfiles axiales |
| Polimerización | Modelo propio de DWSIM | Fuera de alcance por ahora |
| Columna de destilación | Etapas, etapa de alimentación, tipo de condensador, razón de reflujo, caudal de destilado o fondos, eficiencias de plato, perfil de presión, estimaciones iniciales | Es el equipo más rico y el más difícil de converger; conviene hacerlo como proyecto aparte |
| Columna de absorción | Etapas, presiones, alimentaciones de líquido y gas | Depende de las columnas |
| Válvula de seguridad | Presión de apertura, caída de presión de alivio | Requiere modo dinámico para tener sentido didáctico |

## Parámetros comunes a todo el proyecto (modo avanzado)

- **Paquete de propiedades** y algoritmo de flash (bucles anidados, inside-out, minimización de Gibbs): hoy solo se elige el paquete.
- **Tolerancia y número de iteraciones** para recirculaciones (hoy fijos).
- **Corrientes de materia**: especificación flash TP, PH, PS, PV y TV ya existen; falta caudal volumétrico y especificación por caudales por componente.
- **Unidades por campo**: ya existen.

## Orden de trabajo propuesto

1. **0.59 · Servicios simples**: mezclador, divisor, calentador, enfriador y válvula. Modos de cálculo y ΔP.
2. **0.60 · Máquinas e intercambio**: bomba, compresor, expansor e intercambiador.
3. **0.61 · Separación y reacción**: flash, tanque y reactores (modo térmico, ΔP, varias reacciones).
4. **0.62 · Columnas**: destilación y absorción como proyecto propio, con ejemplo validado.

Cada entrega incluye: asignación de propiedades en `server.py` y `validate_graph`, formulario avanzado plegable, sonda MCP en Windows y Debian, pruebas, un ejemplo validado cuando corresponda, documentación y la actualización del historial y de las novedades.

## Cómo se muestra en la interfaz

- Interruptor **Simple | Avanzado** en la cabecera (desde 0.58.1). Ambas opciones siempre visibles; la activa va rellena.
- En modo avanzado, el inspector de cada equipo suma secciones plegables con los parámetros anteriores. En modo simple se ve exactamente lo de hoy.
- Si un proyecto usa un parámetro avanzado y se pasa a modo simple, el cálculo sigue usando ese valor y el inspector muestra una nota «Este equipo usa opciones avanzadas».
