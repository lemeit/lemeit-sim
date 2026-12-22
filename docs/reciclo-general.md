# Reciclo general

Desde Online 0.82.0 SimProX resuelve lazos de reciclo con cualquier equipo de materia dentro del lazo, mezclas de varios componentes y más de una corriente de reciclo. El reciclo simple de agua pura (mezclador + divisor, ejemplos 17 a 19) conserva su resolución anterior.

## Método

1. **Corte del lazo.** `recycle.find_tear_edges` recorre el grafo desde las alimentaciones y corta, en cada lazo, una conexión *corriente → equipo*. Si el lazo vuelve desde un equipo, se corta la conexión que sale de la corriente a la que llega.
2. **Corriente virtual.** Cada corriente de corte se reemplaza, para el cálculo, por una alimentación virtual con caudales por componente, temperatura y presión estimados. El motor DWSIM resuelve el grafo abierto.
3. **Iteración.** Las incógnitas son los caudales másicos por componente, T y P de cada corriente de corte. Se compara lo que calculó el motor con lo supuesto y se actualiza la estimación con el método de Anderson (profundidad 4), que converge en pocas pasadas en lazos casi lineales.
4. **Convergencia.** Residuo relativo de caudales ≤ 1e-6, T ≤ 0,01 K y P ≤ 0,01 kPa. Máximo 15 iteraciones y 110 s.
5. **Resultado.** El resultado público conserva la topología original; la alimentación virtual no se publica. `result.recycle` informa el modo (`general_material`), las iteraciones, las corrientes de corte y los residuos.

## Límites

- Sin reactores dentro del proceso (etapa posterior).
- No se combina con bloques de ajuste (`Adjust`, `Spec`).
- La estimación inicial es la suma de las alimentaciones en base másica; si no hay ninguna, un caudal pequeño. Una corriente de corte puede traer `recycle_guess` (`mass_flow`, `composition`, `temperature_C`, `pressure_kPa`) para empezar más cerca.
- Si la corriente de corte lleva fase sólida, el cálculo no está validado.

## Pruebas

`tests/python/simulation/test_reciclo_general.py`: detección de cortes, convergencia contra la solución analítica con un motor simulado y el caso 34 (Felder 4.5-1) contra los balances del libro.

Gateway: la capacidad se informa como `general_material_recycle` en `/api/status`, junto con `simple_material_recycle`.
