# Mensajes de error y advertencia

SimProX muestra todos sus mensajes en español. El motor DWSIM 10.2.15 y su servidor MCP responden en inglés; el navegador y el gateway agregan sus propios errores. El catálogo central `site/engine-messages.js` (`SimMessages`) los homogeneiza.

## Dónde aparecen

| Lugar | Qué muestra |
| --- | --- |
| Aviso superior | Texto traducido y la sugerencia de qué revisar, en los dos modos. Si el cálculo falló por algo que no se explica solo (motor, conexión, convergencia), el aviso trae el enlace «Ver detalle», que abre Diagnóstico sin cambiar de modo. Los errores de carga de datos («ingresá un número entre…», «conectá…») no lo llevan. |
| Balances | Bloque «El cálculo no se completó» con el mismo texto y el original del motor desplegable. |
| Panel del equipo (inspector) | «Error del último cálculo» en el equipo nombrado por el mensaje. |
| Diagrama | «!» rojo sobre el símbolo del equipo que falló (el «!» naranja queda para las advertencias de máquinas). |
| Diagnóstico del proyecto (Ayuda en los dos modos; también Herramientas en Avanzado) | Texto traducido, posibles causas y siempre el mensaje original de DWSIM. |

Las advertencias de resultado de bombas, compresores y expansores (`site/machine-warnings.js`) se mantienen: cuando el equipo ya tiene una advertencia específica, no se repite el error genérico.

## Cómo funciona

- Ningún mensaje pide pasar a modo Avanzado: todo lo que un mensaje nombra (Diagnóstico) se abre también en Simple.
- Los rangos numéricos se muestran con coma decimal. La temperatura mínima admitida es -273,14 °C (apenas por encima del cero absoluto); el mensaje lo explica como «por encima del cero absoluto (-273,15 °C)».
- `SimMessages.selfExplanatory(texto)` reconoce los errores de validación que ya dicen qué corregir.

- `SimMessages.translate(texto, {names})` devuelve el texto en español, las sugerencias, el original, los identificadores reconocidos y los equipos nombrados.
- `ENGINE` reúne los mensajes del motor: cada entrada tiene `id`, la expresión que reconoce el texto en inglés (`en`), el texto en español (`es`) y una sugerencia opcional (`hint`). Las temperaturas en K se pasan a °C.
- `TRANSPORT` reemplaza errores completos del navegador, la red y el gateway (sin conexión, tiempo agotado, respuesta no JSON, almacenamiento lleno, errores internos de Python).
- Si queda texto en inglés sin reconocer, el mensaje dice «DWSIM informó un problema que SimProX todavía no traduce» y agrega el original como «mensaje del motor». Nunca se oculta información.

## Agregar un mensaje

1. Provocá el error con el motor real y copiá el texto exacto que devuelve `/api/simulate`.
2. Sumá una entrada en `ENGINE` con un `id` nuevo y estable, la expresión en inglés y el texto en voseo, con una sugerencia didáctica.
3. Agregá el caso a `tests/js/simulation/engine-messages.mjs`.

Los textos de DWSIM se pueden listar desde las DLL del paquete `dwsim-mcp` (`strings -el DWSIM.UnitOperations.dll`); los textos traducibles del propio DWSIM están en los recursos de `DWSIM.FlowsheetBase.dll`.

## Otro idioma

Los `id` son estables: una versión en inglés u otro idioma solo necesita otra tabla de textos con los mismos identificadores. Por ahora SimProX es solo en español.
