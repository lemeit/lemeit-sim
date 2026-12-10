# Contraste de los ejemplos 06 a 23 con DWSIM de escritorio

Estado: plan y herramientas preparadas. **Todavía no hay resultados**; hasta que se ejecuten, la guía mantiene la aclaración actual («Alcance de la comparación»): solo los casos 01 a 05 se contrastaron con DWSIM de escritorio (Automation3).

## Qué se compara y qué no

Se aplica el mismo método de los casos 01 a 05 ([ejemplos validados](ejemplos-validados.md)): el DWXML se exporta del caso de SimProX y DWSIM de escritorio lo abre y lo recalcula con su API. Se comparan las mismas variables y tolerancias:

| Variable | Tolerancia absoluta |
| --- | --- |
| Temperatura | 1e-4 K |
| Presión | 0,1 Pa |
| Caudal másico | 1e-8 kg/s |
| Entalpía específica | 1e-4 kJ/kg |
| Densidad | 1e-3 kg/m³ |
| Fracción másica | 1e-8 kg/kg |
| Fracción de vapor | 1e-7 mol/mol |
| Potencia térmica de cada equipo | 1e-4 kW |

Antes de entregarlo a DWSIM de escritorio, la herramienta **borra las corrientes de producto** del DWXML (caudales, entalpía, densidad y fracciones en cero; temperatura y presión por defecto) y, en los reactores, el DeltaQ, como en los archivos de los casos 01 a 05. Así DWSIM de escritorio tiene que calcularlas: un archivo que ya trae los resultados daría diferencia cero aunque no recalculara nada. Se guardan ambos DWXML (`NN-Archivo-con-resultados.dwxml` y `NN-Archivo.dwxml`).

Esto **no** es una validación independiente del modelo físico ni una medición experimental: confirma que el mismo proceso, abierto y recalculado en DWSIM de escritorio, da lo mismo que el motor que usa SimProX.

## Clasificación (paso 1)

| N.º | Archivo | Equipos | Tratamiento |
| --- | --- | --- | --- |
| 06 | MulticomponentBalance | 2 mezcladores, 1 divisor | Directo |
| 07 | ConversionReactor | reactor de conversión | Directo; calor del reactor por DeltaQ |
| 08 | EquilibriumReactor | reactor de equilibrio | Directo; calor del reactor por DeltaQ |
| 09 | ThermalNetwork | 2 mezcladores, divisor, calentador, enfriador | Directo |
| 10 | AmmoniaBypass | divisor, calentador, reactor de equilibrio, enfriador, mezclador | Directo; calor del reactor por DeltaQ |
| 11 | FlashDrum | calentador, separador | Directo (equilibrio líquido-vapor, NRTL) |
| 12 | PumpValve | bomba, válvula | Directo |
| 13 | HeatExchangerWater | intercambiador | Directo |
| 14 | CompressorNitrogen | compresor | Directo |
| 15 | TankWater | tanque | Directo |
| 16 | ExpanderNitrogen | expansor | Directo |
| 17–19 | RecycleWater, Recycle7030, Recycle5050 | mezclador y divisor con corriente de reciclo | Aparte: SimProX itera el lazo por fuera del motor. Se contrasta una pasada con la corriente de reciclo convergida como alimentación y, si hace falta, un bloque de reciclo en DWSIM de escritorio |
| 20 | TankFillingDynamic | 2 válvulas, tanque | Aparte: es dinámico; Automation3 estacionario no es comparable. Requiere la integración dinámica de DWSIM |
| 21 | ShortcutColumn | columna shortcut | Aparte: convergencia y resultados propios de columna |
| 22 | RigorousColumn | columna rigurosa | Aparte: el proceso se modifica y se recarga (`column.py`) antes de calcular |
| 23 | KineticReactors | CSTR y PFR cinéticos | Aparte: la cinética se carga por parche sobre el DWXML exportado |

## Ejecución (paso 2): casos 06 a 16

Requiere Windows con DWSIM Open Source 10.2.15.0, PowerShell 7 sobre .NET 10, Python 3.11 y el motor local de SimProX (`.local/runtime`). Usar siempre una carpeta de salida nueva:

```powershell
git pull
python tools/contrastar_ejemplos.py --engine-root .local/runtime --output .local/validation/contraste-06-16
```

Para un solo caso: `--casos 11`. La herramienta guarda por cada caso el DWXML exportado (`NN-Archivo.dwxml`), el recalculado por DWSIM de escritorio (`NN-Archivo-referencia.dwxml`) y un `report.json` con las diferencias máximas, la potencia de cada equipo y los incumplimientos. Un caso con error o diferencia no detiene a los demás. El código de salida es 0 solo si todos cumplen.

## Pasos siguientes

3. Comparar los resultados con las tolerancias de la tabla (lo hace la herramienta) y revisar a mano cualquier diferencia antes de ajustar tolerancias: no se relajan para que un caso «pase».
4. Documentar caso por caso en [ejemplos validados](ejemplos-validados.md) y en la [auditoría](auditoria-ejemplos.md), y corregir la aclaración de la guía para que diga exactamente qué se contrastó.
5. Diseñar el tratamiento de 17 a 23 según la tabla, empezando por 21 a 23 (equipos sin dinámica).
