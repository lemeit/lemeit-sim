# Modelos termodinámicos: prueba de los paquetes de DWSIM

Corrida del 10/12/2026 en Windows con SimProX 0.65.3 y DWSIM Open Source 10.2.15.0. Informe completo: [modelos-termodinamicos.json](validation/modelos-termodinamicos.json). Herramienta: `tools/probar_modelos.py`.

El motor informa 30 paquetes de propiedades y SimProX ofrece 18. La prueba calienta una corriente con un calentador, con el motor y con DWSIM de escritorio, para tres mezclas: agua (20 a 60 °C), agua–etanol 50/50 molar (20 a 90 °C, 1 atm) y metano–etano 50/50 molar (−100 a −50 °C, 10 bar). Es una **prueba de humo**: informa si el motor resuelve el caso y si SimProX y escritorio coinciden. **Que un modelo coincida no significa que sea adecuado** para esa mezcla; la columna de vapor sirve para detectar resultados absurdos.

| Modelo | ¿Lo ofrece SimProX? | Agua | Agua–etanol | Metano–etano | Vapor en agua–etanol a 90 °C | Observación |
| --- | --- | --- | --- | --- | ---: | --- |
| Chao-Seader | Sí | coincide | coincide | coincide | 1,00 |  |
| CoolProp | Sí | coincide | coincide | coincide | 0,72 | Ecuaciones de referencia propias; da 0,72 en agua–etanol. |
| Grayson-Streed | Sí | coincide | coincide | coincide | 1,00 |  |
| Lee-Kesler-Plöcker | Sí | coincide | coincide | coincide | 1,00 |  |
| Modified UNIFAC (Dortmund) | Sí | coincide | coincide | coincide | 1,00 |  |
| Modified UNIFAC (NIST) | Sí | coincide | coincide | coincide | 1,00 |  |
| NRTL | Sí | coincide | coincide | coincide | 1,00 |  |
| PC-SAFT (with Association Support) (.NET Code) | Sí | coincide | coincide | coincide | 1,00 |  |
| Peng-Robinson (PR) | Sí | coincide | coincide | coincide | 1,00 |  |
| Peng-Robinson / Lee-Kesler (PR/LK) | Sí | coincide | coincide | coincide | 1,00 |  |
| Peng-Robinson 1978 (PR78) | Sí | coincide | coincide | coincide | 1,00 |  |
| Raoult's Law | Sí | coincide | coincide | coincide | 0,69 | Mezcla ideal: da 0,69 de vapor en agua–etanol, donde los modelos de actividad dan 1,0. |
| Seawater IAPWS-08 | Sí | falla | falla | falla | — | Falla sin un compuesto de sal («Salt compound not found»). Con Water y **Salt** funciona hasta 12 % de sal (0.76.0, fluido «Agua de mar»; ver [soluciones-salinas.md](soluciones-salinas.md)). |
| Soave-Redlich-Kwong (SRK) | Sí | coincide | coincide | coincide | 1,00 |  |
| Steam Tables (IAPWS-IF97) | Sí | coincide | rechazado | rechazado | — | Solo agua pura; SimProX rechaza las mezclas a propósito. |
| UNIFAC | Sí | coincide | coincide | coincide | 1,00 |  |
| UNIQUAC | Sí | coincide | coincide | coincide | 1,00 |  |
| Wilson | Sí | coincide | coincide | coincide | 1,00 | Con metano–etano da 0,50 de vapor; no es adecuado para hidrocarburos livianos. |
| Black Oil | No | falla | falla | falla | — | Falla con compuestos comunes; requiere otro tipo de caracterización. |
| CAPE-OPEN | No | falla | falla | falla | — | Necesita un paquete externo CAPE-OPEN configurado; no aplica. |
| CoolProp (Incompressible Fluids) | No | coincide | coincide | coincide | 0,00 | Fluidos incompresibles: no calcula vapor (fracción 0 en todo). |
| CoolProp (Incompressible Mixtures) | No | falla | falla | falla | — | Falla con estas mezclas; pensado para salmueras y glicoles. |
| GERG-2008 | No | coincide | coincide | coincide | 0,00 | Cubre solo componentes de gas natural; con agua–etanol calcula pero el resultado no es válido (fracción 0). |
| Ideal Solution (Aqueous Electrolytes) | No | coincide | coincide | falla | 0,69 | Se comporta como Raoult con agua–etanol; no se probó con electrolitos. Falla con hidrocarburos livianos. |
| Peng-Robinson 1978 (PR78) Advanced | No | coincide | coincide | coincide | 1,00 | Variante de PR78; en esta prueba se comporta como PR78. |
| Peng-Robinson-Stryjek-Vera 2 (PRSV2-M) | No | coincide | coincide | coincide | 1,00 | Variante de Peng-Robinson; en esta prueba se comporta como PR. |
| Peng-Robinson-Stryjek-Vera 2 (PRSV2-VL) | No | coincide | coincide | coincide | 1,00 | Variante de Peng-Robinson; en esta prueba se comporta como PR. |
| Reaktoro (Aqueous Electrolytes) | No | rechazado | rechazado | rechazado | — | No disponible en esta compilación de DWSIM (edición Patreon). |
| Soave-Redlich-Kwong (SRK) Advanced | No | coincide | coincide | coincide | 1,00 | Variante de SRK; en esta prueba se comporta como SRK. |
| UNIFAC-LL | No | coincide | coincide | coincide | 0,00 | Pensado para equilibrio líquido-líquido; no calcula vapor (fracción 0 con agua–etanol). |

## Lectura

- **17 de los 18 modelos ofrecidos coinciden con escritorio** en todos los casos que admiten (las tablas de vapor, solo con agua pura); la excepción es Seawater, que falla. Pero solo tres (Peng-Robinson, tablas de vapor y NRTL) tienen un ejemplo de la guía que los ejercite.
- **Seawater IAPWS-08 se ofrece hoy y falla** con agua y con las demás mezclas: pide un compuesto de sal. Hay que probarlo con agua y una sal y, si no se puede usar, retirarlo o limitarlo con un aviso, como se hace con IAPWS-IF97.
- **Modelos que calculan pero con resultado no válido:** GERG-2008 y UNIFAC-LL con agua–etanol (fracción de vapor 0), y Wilson con metano–etano. Incorporar GERG-2008 exigiría limitarlo a sus componentes.
- **Variantes de ecuaciones de estado** (PRSV2-M, PRSV2-VL, SRK Advanced, PR78 Advanced): se comportan como sus versiones base en esta prueba. Su ventaja no quedó ejercitada.
- **No aplicables:** Black Oil, CoolProp (Incompressible Mixtures), CAPE-OPEN y Reaktoro (no incluido en esta compilación de DWSIM).

## Propuesta (sin decidir)

1. Probar Seawater IAPWS-08 con agua y una sal; retirarlo o limitarlo si no funciona.
2. Considerar GERG-2008 solo si hay interés en gas natural, con una restricción de componentes.
3. Dejar para más adelante las variantes de ecuaciones de estado, UNIFAC-LL (requiere equilibrio líquido-líquido en el editor) y los modelos de electrolitos.
4. No incorporar Black Oil, CAPE-OPEN, CoolProp para mezclas incompresibles ni Reaktoro.
5. Sumar a la guía un ejemplo por cada modelo que se quiera mantener.
