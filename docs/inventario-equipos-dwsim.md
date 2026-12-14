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
| Polimerización | Modelo propio de DWSIM (cinética de polimerización, distribución de pesos moleculares) | Retirado de la paleta en 0.68.0; los proyectos que ya lo tienen siguen abriendo. Implementación futura documentada en la wiki (sim/reactor-polimerizacion-futuro) |
| Columna de destilación | Etapas, etapa de alimentación, tipo de condensador, razón de reflujo, caudal de destilado o fondos, eficiencias de plato, perfil de presión, estimaciones iniciales | Es el equipo más rico y el más difícil de converger; conviene hacerlo como proyecto aparte |
| Columna de absorción | Etapas, presiones, alimentaciones de líquido y gas | Depende de las columnas |
| Válvula de seguridad | Presión de apertura, caída de presión de alivio | Requiere modo dinámico para tener sentido didáctico |

## Verificado con el motor real (5 de diciembre de 2026)

El motor DWSIM MCP 10.2.15 se ejecutó en un entorno Linux con el mismo paquete que usa la nube (SHA-256 `4cf39e00…114c3f`). `tools/probe_servicios_059.py` comprueba 16 casos y los 16 pasaron. El script también se puede correr en Windows y Debian:

```
python3 tools/probe_servicios_059.py --token-file RUTA_AL_TOKEN
```

| Equipo | Modo (`CalcMode` / propiedad) | Variable | Unidad en el conector | Verificado |
|---|---|---|---|---|
| Calentador | `OutletTemperature` | `OutletTemperature` | K | 70 °C → 70,00 °C |
| Calentador | `HeatAdded` | `DeltaQ` (también `HeatDuty`) | kW | 100 kW sobre 1 kg/s de agua → +23,93 °C |
| Calentador | `TemperatureChange` | `DeltaT` | K | +20 → 45 °C |
| Calentador | `OutletVaporFraction` | `OutletVaporFraction` | 0–1 | 0,5 → 99,97 °C a 101,3 kPa |
| Enfriador | `HeatRemoved` | `DeltaQ` | kW | 50 kW → −11,95 °C (el enfriador no admite `HeatAdded`) |
| Calentador y enfriador | cualquiera | `DeltaP` | Pa | 10 000 → −10 kPa |
| Válvula | `DeltaP` | `DeltaP` | Pa | 100 000 → 400 kPa desde 500 kPa |
| Válvula | `OutletPressure` | `PROP_VA_2` | **bar** | 2 → 200 kPa |
| Válvula | `Kv_Liquid` (`Kv_Gas`, `Kv_Steam`, `Kv_General`) | `Kv`, `OpeningPct` | — / % | Kv 50 al 100 % → ΔP 0,5 kPa con 1 kg/s |
| Divisor | `SplitRatios` | `SR1` | 0–1 | 0,3 → 0,3 / 0,7 kg/s |
| Divisor | `StreamMassFlowSpec` | `StreamFlowSpec` (salida 1) | kg/s | 0,25 → 0,25 / 0,75 kg/s |
| Divisor | `StreamMoleFlowSpec` | `StreamFlowSpec` (salida 1) | mol/s | 5 mol/s de agua → 0,090 kg/s |
| Divisor | `StreamVolumetricFlowSpec` | `StreamFlowSpec` | m³/s | pendiente de comprobar |
| Mezclador | `PressureCalculation` = `Average`, `Maximum`, `Minimum` | — | — | 300 y 150 kPa → 225, 300 y 150 kPa |

Máquinas e intercambiador (`tools/probe_maquinas_060.py`, 14 de 14):

| Equipo | Modo | Propiedades | Verificado |
|---|---|---|---|
| Bomba | `Delta_P` / `Power` | `DeltaP` (Pa) / `DeltaQ` (kW), `Efficiency` | ΔP 200 kPa → 301,3 kPa; 1 kW → 849 kPa |
| Compresor | `Delta_P`, `PressureRatio`, `PowerRequired` | `DeltaP` (Pa), `PressureRatio`, `DeltaQ` (kW); `ProcessPath` Adiabatic o Polytropic con `AdiabaticEfficiency` o `PolytropicEfficiency` | relación 3 → 303,98 kPa; 50 kW exactos |
| Expansor | `Delta_P`, `PowerGenerated` | igual; `PressureRatio` es salida/entrada y el modo politrópico da resultados incoherentes: no se ofrecen | ΔP 400 kPa → 100 kPa; 50 kW exactos |
| Intercambiador | `CalcTempHotOut`, `CalcTempColdOut`, `CalcBothTemp_UA` | `ColdSideOutletTemperature`/`HotSideOutletTemperature` (K), `Area` (m²), `OverallCoefficient` (W/m²K), `FlowDir`, `HotSidePressureDrop`/`ColdSidePressureDrop` (Pa) | fría 50 °C → caliente 60,1 °C; U·A 1 kW/K → 76,5 / 33,5 °C |

Notas del motor:

- Un nombre de propiedad o de modo inválido devuelve la lista de los válidos: sirve para descubrir parámetros (`dwsim_unitop_set` con un nombre inexistente). Ejemplos para los equipos siguientes: bomba (`CalcMode`, `DeltaP`, `Efficiency`, curvas `CurveHead`…), compresor y expansor (`ProcessPath`, `AdiabaticEfficiency`, `PolytropicEfficiency`, `POut`, `PressureRatio`), intercambiador (`CalculationMode`, `HXType`, `FlowDir`, `HotSidePressureDrop`, `ColdSidePressureDrop`, `Area`, `MITA`, `HeatLoss`), separador (`CalculationMode`, `FlashPressure`, `FlashTemperature`), reactores (`OutletTemperature`, `DeltaP`, `HeatExchangeArea`, coeficientes de transferencia y camisa) y columnas (`NumberOfStages`, `CondenserType`, `DistillateFlowRate`, `Condenser_Specification_Value`, `Global_Stage_Efficiency`, `MaxIterations`).
- El divisor con `Stream2FlowSpec` solo no alcanza para fijar la salida 2: usar la salida 1.

## Parámetros comunes a todo el proyecto (modo avanzado)

- **Paquete de propiedades** y algoritmo de flash (bucles anidados, inside-out, minimización de Gibbs): hoy solo se elige el paquete.
- **Tolerancia y número de iteraciones** para recirculaciones (hoy fijos).
- **Corrientes de materia**: especificación flash TP, PH, PS, PV y TV ya existen; falta caudal volumétrico y especificación por caudales por componente.
- **Unidades por campo**: ya existen.

## Orden de trabajo propuesto

1. **0.59 · Servicios simples** (entregado): mezclador, divisor, calentador, enfriador y válvula. Modos de cálculo y ΔP.
2. **0.60 · Máquinas e intercambio** (entregado): bomba, compresor, expansor e intercambiador.
3. **0.61 · Reacción** (entregado, parcial): reactores con modo térmico (temperatura de salida, isotérmico, adiabático solo en conversión) y ΔP. Pendientes: varias reacciones y el separador flash (`Vessel` con `OverrideT`/`FlashTemperature` y `OverrideP`/`FlashPressure`, verificados, pero que exigen una corriente de energía de entrada: requiere sumar un puerto de energía al separador). El tanque estacionario no tiene más parámetros útiles sin dinámica.
4. **0.62 · Columnas**: destilación y absorción como proyecto propio, con ejemplo validado.

Cada entrega incluye: asignación de propiedades en `server.py` y `validate_graph`, formulario avanzado plegable, sonda MCP en Windows y Debian, pruebas, un ejemplo validado cuando corresponda, documentación y la actualización del historial y de las novedades.

## Cómo se muestra en la interfaz

- Interruptor **Simple | Avanzado** en la cabecera (desde 0.58.1). Ambas opciones siempre visibles; la activa va rellena.
- En modo avanzado, el inspector de cada equipo suma secciones plegables con los parámetros anteriores. En modo simple se ve exactamente lo de hoy.
- Si un proyecto usa un parámetro avanzado y se pasa a modo simple, el cálculo sigue usando ese valor y el inspector muestra una nota «Este equipo usa opciones avanzadas».

## Bloques lógicos (hoja de ruta acordada)

| Bloque | Estado | Versión | Notas |
|---|---|---|---|
| Ajuste (Adjust) | Hecho | 0.62.0 | Bloque del diagrama, solo vista Avanzada. Lazo de secante sobre cálculos completos de la puerta (el conector MCP no puede fijar variables de Ajuste de DWSIM). Hasta 4 bloques, 3–30 iteraciones, 45 s. |
| Especificación (Spec) | Hecho | 0.62.2 | Relación dependiente y = a·x + b con el mismo lazo externo del Ajuste; comparte el máximo de 4 bloques lógicos. |
| Fórmula segura | Planificado | 0.62.x | Reemplaza scripts de Python/Excel: expresiones acotadas, sin ejecutar código. |
| Aceleración de reciclos (materia/energía) | Planificado | posterior | Wegstein/Broyden sobre el lazo existente. |
| Controlador PID | Planificado | posterior | Requiere herramientas dinámicas del MCP. |

Columnas (shortcut y rigurosa, 0.63) y reactores cinéticos CSTR/PFR (0.64) se resolvieron sin ampliar el conector MCP: el gateway exporta el XML del flowsheet, completa los campos que el conector no expone y lo recarga (`column.py`, `reactor.py`).

## Columnas y reactores cinéticos (0.63–0.64)

| Equipo | Estado | Versión | Notas |
|---|---|---|---|
| Evaporador de simple efecto | Hecho | 0.76.0 | DWSIM no lo trae: válvula + calentador + flash nativos, concentración final en pasadas y flash con tolerancia 10⁻⁸ (`evaporator.py`). Casos 28 y 29. Ver [soluciones-salinas.md](soluciones-salinas.md). |
| Columna rigurosa: condensador parcial, eficiencia y subenfriamiento | Hecho | 0.65.0 | Salida 3 de vapor de cabeza con condensador parcial; eficiencia de Murphree y subenfriamiento (`column.py`). |
| Reactores CSTR y PFR cinéticos | Hecho | 0.64.0 | Ley de potencias con Arrhenius; reacción cinética vía XML del flowsheet (`reactor.py`). Caso 23 validado con soluciones analíticas. |
| Columna rigurosa (etapa por etapa) | Hecho | 0.63.1 | Etapas, alimentación y especificaciones vía XML del flowsheet (`column.py`). Caso 22 benceno–tolueno validado. |
| Columna shortcut (FUG) | Hecho | 0.63.0 | Componentes clave vía XML del flowsheet (`column.py`); sin modificar DWSIM ni el conector MCP. Caso 21 benceno–tolueno validado. |
