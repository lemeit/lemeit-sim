# Revisión de los 20 ejemplos de SimProX

Los 20 archivos JSON del menú pasaron `validate_graph` con el catálogo versionado. Se revisaron los balances que corresponde interpretar por equipo y las referencias históricas disponibles. Esta revisión se realizó sin una instancia conectada de DWSIM MCP. Las comprobaciones numéricas de la tabla son referencias para repetir, no resultados de una corrida nueva.

| Ejemplo | Qué comprobar | Evidencia previa |
| --- | --- | --- |
| 01. Mezcla de agua | 2 kg/s, 50,0214 °C. Q̇ = 0; ΔḢ histórico ≈ −3,07 × 10⁻⁸ kW. | [Comparación Automation3](ejemplos-validados.md) |
| 02. Calentador | 1 kg/s de 20 a 60 °C, Q̇ ≈ +167,21 kW. | [Comparación Automation3](ejemplos-validados.md) |
| 03. Enfriador | 1 kg/s de 80 a 30 °C, Q̇ ≈ −209,16 kW. | [Comparación Automation3](ejemplos-validados.md) |
| 04. Divisor | 0,7 y 0,3 kg/s; composición inalterada; Q̇ = 0. | [Comparación Automation3](ejemplos-validados.md) |
| 05. Agua–etanol | 2 kg/s, 51,6719 °C; Q̇ = 0 con mezcla no ideal. | [Comparación Automation3](ejemplos-validados.md) |
| 06. Multicomponente | Cierre por especie en los dos mezcladores y el divisor; la temperatura se resuelve por entalpía. | [Windows y Debian](validacion-debian-0.9.2.md) · [Contraste Automation3](ejemplos-validados.md#casos-06-a-16--contraste-con-dwsim-de-escritorio) |
| 07. Conversión | Masa total y átomos conservados; cambio de especies por reacción. | [Windows y Debian](validacion-debian-0.9.2.md) · [Contraste Automation3](ejemplos-validados.md#casos-06-a-16--contraste-con-dwsim-de-escritorio) |
| 08. Equilibrio químico | Masa y átomos conservados; composición calculada por equilibrio. | [Windows y Debian](validacion-debian-0.9.2.md) · [Contraste Automation3](ejemplos-validados.md#casos-06-a-16--contraste-con-dwsim-de-escritorio) |
| 09. Red térmica | Cierre por componente y suma de los calores aportado y retirado. | [Informe de casos integrados](ejemplos-integrados.md) · [Contraste Automation3](ejemplos-validados.md#casos-06-a-16--contraste-con-dwsim-de-escritorio) |
| 10. Amoníaco con bypass | Cierre de átomos; distinguir el calor del reactor de ΔḢ calculado con las entalpías de corrientes. | [Informe de casos integrados](ejemplos-integrados.md) · [Contraste Automation3](ejemplos-validados.md#casos-06-a-16--contraste-con-dwsim-de-escritorio) |
| 11. Flash | Suma de salidas y balances por componente, con composiciones de vapor y líquido distintas. | [Corrida Debian](flash-0.10.0.md) · [Contraste Automation3](ejemplos-validados.md#casos-06-a-16--contraste-con-dwsim-de-escritorio) |
| 12. Bomba y válvula | La bomba aporta trabajo y eleva P a 500 kPa; la válvula reduce P a 200 kPa conservando h. | [Historial](CHANGELOG.md) · [Contraste Automation3](ejemplos-validados.md#casos-06-a-16--contraste-con-dwsim-de-escritorio) |
| 13. Intercambiador | Cada lado conserva masa; ≈40 kW cambian de lado y el balance neto de ambos lados es ≈0. | [Valores y método](interpretacion-intercambiadores.md) · [Contraste Automation3](ejemplos-validados.md#casos-06-a-16--contraste-con-dwsim-de-escritorio) |
| 14. Compresor | Aumento de presión y trabajo al gas. | [Informe Windows](compresor.md) · [Contraste Automation3](ejemplos-validados.md#casos-06-a-16--contraste-con-dwsim-de-escritorio) |
| 15. Tanque estacionario | Caudales de entrada y salida iguales; tiempo de residencia coherente con inventario y caudal. | [Informe Windows](tanque.md) · [Contraste Automation3](ejemplos-validados.md#casos-06-a-16--contraste-con-dwsim-de-escritorio) |
| 16. Expansor | Descenso de presión y potencia de eje generada. | [Informe Windows](expansor.md) · [Contraste Automation3](ejemplos-validados.md#casos-06-a-16--contraste-con-dwsim-de-escritorio) |
| 17. Recirculación 60/40 | Producto de 1 kg/s y retorno esperado de 0,6667 kg/s. | Cálculo analítico; [prueba histórica del bloque nativo](validacion-recycle-nativo.md) |
| 18. Recirculación 70/30 | Producto de 1 kg/s y retorno esperado de 0,4286 kg/s. | Cálculo analítico |
| 19. Recirculación 50/50 | Producto de 1 kg/s y retorno esperado de 1 kg/s. | Cálculo analítico |
| 20. Tanque dinámico | El inventario aumenta si entra más masa de la que sale; la corrida documentada llega a ≈0,3329 m a 600 s. | [Referencia Windows y Debian](ejemplo-20-tanque-dinamico-dwsim.md) |
| 21. Columna shortcut | Reflujo mínimo, etapas y cargas del condensador y del reboiler, y balances de la columna benceno–tolueno. | [Contraste Automation3](ejemplos-validados.md#casos-21-a-23--columnas-y-reactores-cinéticos-con-dwsim-de-escritorio) |
| 22. Columna rigurosa | Perfil de temperatura por etapa y productos de la columna de 20 etapas. | [Contraste Automation3](ejemplos-validados.md#casos-21-a-23--columnas-y-reactores-cinéticos-con-dwsim-de-escritorio) |
| 23. Reactores cinéticos | CSTR y PFR con cinética de ley de potencias: corrientes de salida y calor de cada reactor. | [Contraste Automation3](ejemplos-validados.md#casos-21-a-23--columnas-y-reactores-cinéticos-con-dwsim-de-escritorio) |

## Cómo leer los valores

La entalpía específica `h` se informa en kJ/kg y su cero depende del estado de referencia del modelo. El flujo de entalpía `ṁh` se informa en kW. En una mezcla estacionaria adiabática, el balance de materia da el caudal y, por componente, la composición. El de energía determina la entalpía de salida y, con el modelo termodinámico, la temperatura. El calor externo especificado es cero. El campo histórico `heat_to_fluid_kW` conserva la diferencia de flujos de entalpía como residuo numérico para mezcladores, divisores y válvulas.

En el explorador, Resumen muestra el resultado al abrir. Variables reúne los valores disponibles del objeto y, para equipos, los caudales, temperaturas y presiones registrados en las corrientes vinculadas. El recorrido lee la corrida existente.

Los casos 06 a 16 y 21 a 23 se contrastaron el 10/12/2026 con DWSIM de escritorio; quedan pendientes 17 a 20 y repetir los casos con la configuración de DWSIM que se vaya a distribuir. El plan y la herramienta para contrastar los ejemplos 06 a 23 con DWSIM de escritorio están en [contraste-ejemplos-06-23.md](contraste-ejemplos-06-23.md).
