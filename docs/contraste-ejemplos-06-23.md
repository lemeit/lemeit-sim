# Contraste de los ejemplos 06 a 23 con DWSIM de escritorio

Estado: los casos **01 a 16 y 21 a 23** están contrastados con DWSIM de escritorio (Automation3); los resultados están en [ejemplos validados](ejemplos-validados.md). Los casos **17 a 20** (recirculación y tanque dinámico) siguen pendientes y requieren el tratamiento aparte de la tabla.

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

## Columnas y reactores cinéticos (21 a 23)

La herramienta también procesa estos casos si se piden de forma explícita:

```powershell
python tools/contrastar_ejemplos.py --engine-root "C:\GitHub\lemeit-sim\.local\runtime" --output .local/validation/contraste-21-23 --casos 21,22,23
```

Se captura el **último** DWXML, ya con las especificaciones de la columna o de la cinética inyectadas y recargadas, se borran las corrientes de producto y el DeltaQ de los reactores cinéticos, y DWSIM de escritorio calcula. Etapa A: se comparan corrientes y potencia térmica por equipo con las tolerancias de la tabla. Etapa B (pendiente de ver los DWXML reales): variables propias de cada equipo, como reflujo mínimo, etapas y etapa de alimentación de la columna shortcut, y el perfil por etapa de la rigurosa.

## Casos difíciles de convergencia

`tools/casos_dificiles.py` arma 19 variantes de los ejemplos 21, 22 y 23 (reflujo cerca del mínimo, alta pureza, pocas o muchas etapas, reacciones muy rápidas o lentas, orden negativo, reactores enormes) y mezclas más duras (azeótropo etanol–agua, benceno–ciclohexano de ebullición casi igual, ternaria metanol–etanol–agua) y las calcula con el motor de SimProX. Si el caso llegó a calcularse, entrega el mismo proceso a DWSIM de escritorio, y en las columnas rigurosas que no convergen lo prueba además con más iteraciones. Sirve para ver dónde converge cada uno; no hay tolerancias que aprobar.

```powershell
python tools/casos_dificiles.py --engine-root "C:\GitHub\lemeit-sim\.local\runtime" --output .local/validation/casos-dificiles
```

Lectura: si SimProX falla y escritorio converge con el mismo archivo, la diferencia es del ejecutor (por ejemplo, el límite de tiempo); si solo converge con más iteraciones, es una brecha de configuración del solucionador; si fallan todos, el caso es inviable o difícil de por sí. Limitación: el ejecutor de escritorio no cambia el método de resolución de la columna.

## Modelos termodinámicos

`tools/probar_modelos.py` prueba cada paquete de propiedades que informa el motor, incluidos los que SimProX no ofrece, con tres mezclas (agua, agua–etanol, metano–etano): calcula con el motor, recalcula en DWSIM de escritorio y compara. `--listar` muestra qué paquetes informa el motor y cuáles ofrece SimProX. Sirve para decidir qué modelos incorporar; que un modelo calcule no significa que sea adecuado para la mezcla.

```powershell
python tools/probar_modelos.py --engine-root "C:\GitHub\lemeit-sim\.local\runtime" --listar
python tools/probar_modelos.py --engine-root "C:\GitHub\lemeit-sim\.local\runtime" --output .local/validation/modelos
```

## Pasos siguientes

3. Hecho para 06 a 16 (10/12/2026): comparación con las tolerancias de la tabla, sin relajarlas.
4. Hecho para 06 a 16: documentado caso por caso y corregida la aclaración de la guía.
5. Hecho para 21 a 23 (10/12/2026), con variables propias de las columnas.
6. Diseñar el tratamiento de 17 a 20 (recirculación y tanque dinámico).

## Casos difíciles, segunda corrida (10/12/2026)

`python tools/casos_dificiles.py --engine-root .local/runtime --output .local/validation/casos-dificiles-2` (19 variantes). Informe completo: [casos-dificiles.json](validation/casos-dificiles.json), generado con SimProX 0.65.3. Los tiempos de SimProX van de 2 a 10 s, salvo D3, que no terminó.

- S1–S3, R1, R3–R6, D1, D2, D4 y K1–K5: SimProX y escritorio convergen y coinciden. S4 (reflujo bajo el mínimo) falla en ambos con mensaje claro.
- D1 (azeótropo etanol–agua con la shortcut) converge en los dos: el método abreviado asume volatilidad relativa constante, así que entrega un número aunque la pureza pedida sea inalcanzable. La coincidencia no prueba que el resultado sea realista.
- R2 (80 etapas): SimProX resuelve, pero el motor devuelve el DWXML truncado y no se pudo comparar con escritorio.
- D3 (benceno–ciclohexano, 40 etapas): SimProX lo marcó «rechazado» a los 45,0 s con `[Errno 22] Invalid argument`. Coincide con el límite de 45 s por trabajo. Al cerrar el proceso muerto, Windows fallaba al cerrar el pipe y ese error tapaba el aviso de tiempo agotado; se corrigió el cierre. Para medir cuánto tarda el caso: `--variantes D3 --limite 300`.

Medición de D3 con `--limite 300`: SimProX tampoco termina en 300 s (el motor queda calculando), así que no es solo el tope de 45 s. La columna de escritorio reportó «stream connections missing», pero eso no es una falla de escritorio: el DWXML capturado de un cálculo que no terminó está incompleto. La herramienta ya no lo compara en ese caso. Para ubicar la causa se agregaron D3a (20 etapas, reflujo 3), D3b (40 etapas, reflujo 3) y D3c (benceno–tolueno con PR, 40 etapas, reflujo 10).
