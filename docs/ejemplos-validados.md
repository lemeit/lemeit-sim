# Cinco ejemplos validados · SimProx 0.5.0

Los casos 06–08 se ejecutaron posteriormente con el motor Windows en 0.7.0.
Ver [informe y alcance](validacion-windows-0.7.0.md); la comparación separada
con la API de escritorio descrita aquí corresponde a los casos 01–05.

Resultados de modelos, no mediciones experimentales. Se comparó el motor de SimProx
con la API Automation3 de DWSIM Open Source 10.2.15.0 instalado en la PC.
Ambos comparten la familia de modelos DWSIM: esto comprueba la integración, no
constituye una validación experimental independiente de esos modelos.

| Caso | Modelo | Salida 1 · °C | Caudal salida 1 · kg/s | Calor hacia el fluido · kW |
| --- | --- | ---: | ---: | ---: |
| 01 · Mezcla adiabática de agua | Steam Tables (IAPWS-IF97) | 50.021387 | 2.000000 | 0.000000 |
| 02 · Calentamiento de agua | Steam Tables (IAPWS-IF97) | 60.000000 | 1.000000 | 167.209679 |
| 03 · Enfriamiento de agua | Steam Tables (IAPWS-IF97) | 30.000000 | 1.000000 | -209.157884 |
| 04 · División de una corriente | Steam Tables (IAPWS-IF97) | 20.000000 | 0.700000 | 0.000000 |
| 05 · Mezcla agua–etanol con NRTL | NRTL | 51.671926 | 2.000000 | 0.000000 |

## 01 · Mezcla adiabática de agua
Mezclá 1 kg/s de agua a 20 °C con 1 kg/s a 80 °C. Revisá por qué el resultado no es exactamente la media aritmética: se conserva la entalpía, no la temperatura.

- Entrada 1: 1 kg/s, 20 °C, 101.325 kPa absolutos; Water 1 kg/kg
- Entrada 2: 1 kg/s, 80 °C, 101.325 kPa absolutos; Water 1 kg/kg

[SimProx JSON](../site/examples/mix.json) · [DWSIM DWXML](../site/examples/dwsim/mix.dwxml)

## 02 · Calentamiento de agua
Calentá 1 kg/s de agua de 20 a 60 °C y consultá la potencia térmica. Se especifica temperatura de salida; DWSIM calcula el calor.

- Entrada 1: 1 kg/s, 20 °C, 101.325 kPa absolutos; Water 1 kg/kg

[SimProx JSON](../site/examples/HeaterWater.json) · [DWSIM DWXML](../site/examples/dwsim/HeaterWater.dwxml)

## 03 · Enfriamiento de agua
Enfriá 1 kg/s de agua de 80 a 30 °C. El balance usa calor positivo hacia el fluido: aquí la potencia neta será negativa.

- Entrada 1: 1 kg/s, 80 °C, 101.325 kPa absolutos; Water 1 kg/kg

[SimProx JSON](../site/examples/CoolerWater.json) · [DWSIM DWXML](../site/examples/dwsim/CoolerWater.dwxml)

## 04 · División de una corriente
Dividí 1 kg/s de agua: 70 % hacia la salida 1 y 30 % hacia la salida 2. Compará composición, temperatura y caudales.

- Entrada 1: 1 kg/s, 20 °C, 101.325 kPa absolutos; Water 1 kg/kg

[SimProx JSON](../site/examples/SplitterWater.json) · [DWSIM DWXML](../site/examples/dwsim/SplitterWater.dwxml)

## 05 · Mezcla agua–etanol con NRTL
Mezclá 1 kg/s de agua–etanol 80/20 % másico a 20 °C con 1 kg/s 30/70 % másico a 80 °C. Usá NRTL y comprobá el balance por componente; el modelo incluye mezcla no ideal.

- Entrada 1: 1 kg/s, 20 °C, 101.325 kPa absolutos; Water 0.8 kg/kg, Ethanol 0.2 kg/kg
- Entrada 2: 1 kg/s, 80 °C, 101.325 kPa absolutos; Water 0.3 kg/kg, Ethanol 0.7 kg/kg

[SimProx JSON](../site/examples/WaterEthanol.json) · [DWSIM DWXML](../site/examples/dwsim/WaterEthanol.dwxml)

## Qué se comparó

En todas las corrientes: temperatura, presión, caudal másico, entalpía, densidad y
fracciones másicas globales y fracción molar de vapor. También potencia térmica por balance de entalpía.
Diferencia máxima observada: 0 en los números serializados comparados de los cinco casos.
Tolerancias absolutas: 1e-4 K, 0.1 Pa, 1e-8 kg/s, 1e-4 kJ/kg, 1e-3 kg/m³,
1e-8 kg/kg, 1e-7 mol/mol de vapor y 1e-4 kW para calor. No se comprobó todo el catálogo ni todo el rango de operación.

Se conservaron los residuos reales del solver en el [informe JSON](validation/examples-0.5.0.json).
Los valores |Q| menores que 1e-5 kW se presentan como cero en la tabla, no se cambian en el informe.

En la interfaz de escritorio se abrieron y recalcularon mezcla de agua y calentamiento.
Las cinco comparaciones numéricas se ejecutaron mediante la API de las bibliotecas instaladas,
cada una en un proceso separado. Los archivos DWXML se exportaron del caso de SimProx y se
recalcularon: no se construyeron manualmente desde cero en el editor de DWSIM.

## Casos 06 a 16 · contraste con DWSIM de escritorio

Corrida del 10/12/2026 en Windows con SimProX 0.65.3, motor DWSIM MCP 10.2.15 y DWSIM Open Source 10.2.15.0 instalado (API Automation3). Herramienta: `tools/contrastar_ejemplos.py` ([plan y alcance](contraste-ejemplos-06-23.md)). Informe completo: [contraste-06-16.json](validation/contraste-06-16.json).

Método: SimProX calcula cada caso, se exporta el DWXML del proceso, se **borran las corrientes de producto** (y el DeltaQ de los reactores) como en los archivos de los casos 01 a 05, y DWSIM de escritorio los abre y los calcula por su API, cada caso en un proceso aislado. Se comparan, en todas las corrientes, temperatura, presión, caudal másico, entalpía, densidad, composición global y fracción de vapor, y la potencia térmica de cada equipo (por entalpías de las corrientes o, en reactores, por DeltaQ), con las tolerancias de arriba más 1e-4 kW.

| Caso | Corrientes de producto recalculadas | Resultado |
| --- | ---: | --- |
| 06 · Balance multicomponente | 4 | Coincide |
| 07 · Reactor de conversión | 2 | Coincide |
| 08 · Reactor de equilibrio | 2 | Coincide |
| 09 · Red térmica | 6 | Coincide |
| 10 · Amoníaco con bypass | 7 | Coincide |
| 11 · Flash agua–etanol | 3 | Coincide |
| 12 · Bomba y válvula | 2 | Coincide |
| 13 · Intercambiador | 2 | Coincide |
| 14 · Compresor | 1 | Coincide |
| 15 · Tanque estacionario | 1 | Coincide |
| 16 · Expansor | 1 | Coincide |

En los once casos la diferencia máxima de todas las variables fue 0 con dos cifras significativas, igual que en los casos 01 a 05. Es lo esperable: SimProX y DWSIM de escritorio usan los mismos modelos y la misma versión de DWSIM, y el cálculo es determinista. Por eso esto comprueba la integración (que el proceso que arma SimProX se calcule igual al abrirlo en DWSIM de escritorio), no el modelo físico ni su ajuste a mediciones.

Comprobación de que DWSIM de escritorio calculó las salidas: en el compresor (14), la corriente comprimida se entregó con 298,15 K y caudal 0 y volvió con 444,03 K y 1 kg/s; en el flash (11), vapor y líquido volvieron con 0,6382 y 0,3618 kg/s a 360 K.

Primera corrida y corrección: una primera versión de la herramienta no borraba las salidas y también dio diferencia cero, pero ese resultado no demostraba nada porque el archivo ya traía los resultados. Se corrigió y la corrida válida es la que se informa aquí.

Quedan fuera de este contraste los casos 17 a 27: recirculación, tanque dinámico, columnas y reactores cinéticos (ver el plan). Los casos 21 a 23 se contrastaron después con DWSIM de escritorio, y los 24 a 27 con otras referencias (secciones siguientes).

## Casos 21 a 23 · columnas y reactores cinéticos con DWSIM de escritorio

Corrida del 10/12/2026 en Windows con SimProX 0.65.3, el mismo motor y la misma instalación de DWSIM de escritorio que en 06 a 16. Informe completo: [contraste-21-23.json](validation/contraste-21-23.json).

Estos casos se arman en dos pasos: el motor crea el proceso, se exporta, se le inyectan las especificaciones de la columna o de la cinética y se recarga antes de resolver. Se contrasta el **último** DWXML, el ya modificado, con las corrientes de producto borradas (y el DeltaQ de los reactores) antes de entregarlo a DWSIM de escritorio.

| Caso | Corrientes de producto recalculadas | Variables comparadas | Resultado |
| --- | ---: | --- | --- |
| 21 · Columna shortcut | 2 | Corrientes, potencia térmica, número de etapas, etapas mínimas, reflujo mínimo, cargas del condensador y del reboiler | Coincide |
| 22 · Columna rigurosa | 2 | Corrientes, potencia térmica, temperatura y presión de cada una de las 20 etapas | Coincide |
| 23 · Reactores cinéticos | 2 | Corrientes y calor de cada reactor (DeltaQ) | Coincide |

La diferencia máxima fue 0 en todas las variables. Comprobación de que DWSIM de escritorio calculó las salidas: en la shortcut, el destilado se entregó con 298,15 K y caudal 0 y volvió con 353,02 K y 0,4596 kg/s, y el fondo con 383,35 K y 0,5404 kg/s; en los reactores, las salidas entraron con caudal 0 y volvieron con 1 kg/s a 323,15 K.

Alcances y límites:

- La columna rigurosa parte de las estimaciones por etapa guardadas en el archivo, por lo que un perfil idéntico no demuestra por sí solo que haya reconvergido. Lo demuestra que las corrientes de producto entraron en cero y fueron recalculadas.
- Para los reactores cinéticos no se comparan variables internas (conversión, perfil axial del PFR), solo las corrientes y el calor.
- Convergencia en casos exigentes: `tools/casos_dificiles.py`; de las 14 variantes probadas en ambos (la de 80 etapas no pudo probarse en escritorio) no apareció ninguna que converja en escritorio y no en SimProX. No es una validación del modelo físico.

## Casos 24 y 25 · CSTR y PFR contra el balance de diseño

Calculados con el motor DWSIM MCP 10.2.15 de SimProX 0.68.0 (PR #355) y comprobados en el editor real; no se contrastaron con DWSIM de escritorio. Los datos salen de las tareas de los tutoriales «Continuous Stirred Tank Reactor» y «Plug Flow Reactor» de DWSIM (Spoken Tutorial, IIT Bombay, FOSSEE), con los ajustes explicados en la guía.

| Caso | DWSIM 10.2.15 | Balance de diseño |
| --- | --- | --- |
| 24 · CSTR, segundo orden, 4 m³ | τ = 3208,7 s · X = 92,52 % | X/(1 − X)² = Da = 165,7 → 92,52 % |
| 25 · PFR, primer orden, 1 m³ (1,2 m) | τ = 3303,8 s · X = 100 % | 1 − e^(−kτ) ≈ 1 |
| 25 · variante de 0,167 m | τ = 459,8 s · X = 91,6 % | 89,96 % (el motor integra con el cambio real de densidad y de moles) |

## Casos 26 y 27 · CSTR y PFR contra casos publicados con DWSIM

Corrida del 10/12/2026 con SimProX 0.69.0 y el motor DWSIM MCP 10.2.15 en Linux (paquete oficial `dwsim-mcp_10.2.15_amd64.deb`). Herramienta: `tools/probe_ejemplos_26_27.py`. Informe: [ejemplos-26-27.json](validation/ejemplos-26-27.json).

Los dos casos reproducen archivos DWSIM publicados por el proyecto FOSSEE (IIT Bombay); los valores de la fuente se leyeron de esos archivos (resultados guardados por DWSIM al resolver).

| Caso | Fuente | Fuente: τ y conversión | DWSIM 10.2.15: τ y conversión | Fórmula de primer orden |
| --- | --- | --- | --- | --- |
| 26 · CSTR líquido, 2 m³, 55 °C | [Process Simulation Lab, exp. 6](https://dwsim.fossee.in/lab-migration/lab-migration-run/1) (SASTRA), DWSIM 5.7 | 287,7 s · 58,99 % | 278,5 s · 58,20 % | kτ/(1 + kτ) = 58,20 % |
| 27 · PFR vapor, 350 m³, salida a 420 K | [Ethylene Glycol Production](https://dwsim.fossee.in/flowsheeting-project/dwsim-flowsheet-run/255) (FOSSEE 255), DWSIM 5.5 | 107,9 s · 41,99 % | 107,9 s · 41,68 % | 1 − e^(−kτ) = 41,71 % |

En el CSTR, la diferencia viene del caudal volumétrico (densidad del líquido con la ley de Raoult, 3 % distinta entre versiones); con el τ de la fuente, la fórmula da 59,0 %. Los calores también coinciden dentro del 1,4 %: −2714,6 frente a −2752,1 kW y −697,7 frente a −702,7 kW. Residuo de masa menor que 10⁻¹¹ kg/s en ambos.

Casos descartados en la búsqueda: el PFR del Design Lab I (IIT Bombay, exp. 4) informa 52 % con k = 15·e^(−26532/RT) h⁻¹, que da una conversión casi nula en DWSIM 10; la nitración de tolueno (FOSSEE 343) usa ácido sulfúrico agregado a mano, que no está en la base de DWSIM.

## Repetir la comparación

Requiere Python 3.11+, el motor MCP de SimProx, DWSIM Open Source 10.2.15.0 instalado
y PowerShell sobre .NET 10 (probado con PowerShell 7.6). Usar una carpeta de salida nueva:

```powershell
python tools/validate_examples.py --engine-root .local/runtime --output .local/validation/nueva-corrida
```

El script no cambia los proyectos fuente ni los archivos del usuario; guarda referencias
en la carpeta de salida y rechaza sobrescribir una referencia existente. El informe resultante
incluye todas las propiedades comparadas y sus diferencias. No requiere MCP HTTP 5901.

### Fases en agua–etanol

A 80 °C y 101.325 kPa la entrada 30/70 % másico presenta fracción molar de vapor
0.023747420 (aproximadamente 2.375 %). La salida a 51.671926 °C es líquida. El balance
de entalpía incorpora tanto el comportamiento de mezcla no ideal como el cambio
de fase; no debe atribuirse la temperatura final únicamente al calor de mezcla.
La fracción de vapor también se comparó entre ambas rutas de cálculo.
