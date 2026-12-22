# Soluciones con sal y azúcar, evaporador y cristalizador

Estado en SimProX Online 0.78.1, con el motor DWSIM 10.2.15 (dwsim-mcp, probado el 11/12/2026). Las cifras salen de `tools/probe_evaporador.py` y de sondas con el motor real.

## Qué modelo usar

| Solución | Fluido tipo en Simple | Modelo y compuestos | Qué da bien | Límites |
| --- | --- | --- | --- | --- |
| Agua de mar | Agua de mar | Seawater IAPWS-08 · Water y **Salt** (sal marina) | Elevación del punto de ebullición real (+0,5 K al 3,5 %; +1,1 K al 7 %) | Vale hasta 12 % de sal. Más allá DWSIM falla («Seawater vapor pressure did not converge») o da temperaturas sin sentido; SimProX rechaza esas salmueras. Con «Sodium Chloride» en lugar de «Salt» no funciona. |
| Azúcar | Agua y azúcar | NRTL · Water y Sucrose | Soluto no volátil en solución ideal: +1,4 K al 50 %, cerca del valor medido | No limita la solubilidad del azúcar (puede concentrar a 90 %). |
| Cloruro de sodio | Salmuera de NaCl | NRTL · Water y Sodium Chloride | Sal no volátil; balances correctos | Sin disociación: la elevación del punto de ebullición es más o menos la mitad de la real (+2,7 K al 25 % frente a unos 6–7 K). La sal no precipita. |

Descartados por ahora:

- **Ideal Solution (Aqueous Electrolytes)**: precipita NaCl cerca de su solubilidad real, pero con KNO3, KCl, NH4Cl, Na2SO4, CuSO4, sacarosa y Na2CO3 da solubilidades muy erradas (sacarosa y carbonato casi insolubles, CuSO4 invertido).
- **Reaktoro (Aqueous Electrolytes)**: no está en esta compilación de DWSIM.

## Evaporador (0.76.0)

DWSIM no trae un evaporador. El gateway (`evaporator.py`) lo arma con objetos nativos: válvula a la presión de operación → calentador → recipiente flash, que lleva el nombre del evaporador (puerto 1 vapor, puerto 2 concentrado). El calor se calcula; no hace falta conectar una corriente de energía.

- **Concentración final** (Simple y Avanzado): se despeja la fracción molar vaporizada con el balance de sólidos, suponiendo vapor de agua pura, y se calcula en pasadas hasta que no cambia (una más que la cantidad de evaporadores en serie). Al final se comprueba la concentración (±0,05 puntos).
- **Agua evaporada** (Simple y Avanzado, desde 0.77.0): la fracción vaporizada sale directo del caudal pedido; mismas pasadas y, al final, se comprueba que el vapor coincida (0,75 kg/s de jugo al 15 % dejan 0,25 kg/s al 60 %, como el ejemplo 29).
- **Calor entregado** o **temperatura de operación** (Avanzado).
- La tolerancia del flash PH/PT del flowsheet se lleva de 10⁻⁴ a 10⁻⁸ (recarga del XML, como en columnas y reactores cinéticos). Con la de fábrica, la sacarosa dejaba residuos de masa de 10⁻⁵ kg/s y el calor difería 0,2 %; con 10⁻⁸ cierran en 10⁻¹¹.
- La válvula interna de DWSIM sube la presión sin avisar si la alimentación llega por debajo de la de operación; SimProX lo detecta y pide bajar la presión o agregar una bomba.
- La elevación del punto de ebullición se informa contra el agua pura a la misma presión (IAPWS-IF97, región 4).
- Con temperatura o calor fijados, la solución puede no llegar a hervir (por ejemplo, 50 °C a 20 kPa, donde el agua pura hierve a 60,06 °C): no sale vapor y DWSIM igual le asigna a la corriente de vapor la temperatura y la presión del recipiente, más una entalpía y una densidad de una fase inexistente. Desde 0.78.1 el editor lo avisa, muestra la temperatura de ebullición del agua en la ficha y deja en «—» las propiedades de las corrientes sin caudal.
- Varios efectos se arman encadenando evaporadores; el aprovechamiento del vapor de un efecto para calentar el siguiente todavía no se representa.

## Dilución en el mezclador (0.77.0)

Un mezclador puede fijar la concentración de sólidos de su salida. En su ficha se elige el **agua de dilución** (una alimentación conectada a ese mezclador, por lo general agua pura) y la **concentración de salida**. El gateway despeja el caudal másico de esa alimentación del balance de sólidos, ṁ = (S − x·M)/(x − x_agua), con S y M los sólidos y la masa de las otras entradas, y lo calcula en las mismas pasadas que el evaporador (así funciona también aguas abajo de un evaporador). El caudal escrito en la corriente de agua es solo el de partida. La concentración pedida tiene que quedar entre la del agua y la de las otras entradas juntas.

Con el motor real: jarabe al 60 % diluido al 20 % pide 2 kg/s de agua por kg/s de jarabe; salmuera de NaCl al 25 % diluida al 10 %, 1,5 kg/s; evaporar jugo al 60 % y diluir al 40 %, 0,125 kg/s.

## Sólidos disueltos en las corrientes (0.77.0)

Con agua y un soluto no volátil (Salt, Sodium Chloride, Sucrose y otras sales y azúcares comunes), o en proyectos con evaporador o dilución, cada corriente muestra «Sólidos disueltos, %»: la fracción másica de todo lo que no es agua en la mezcla global. En una mezcla de agua y etanol no se muestra, porque el resto no son sólidos.

## Cristalizador (0.81.0)

DWSIM 10.2.15 trae la operación **Crystallizer** y dwsim-mcp la expone (`dwsim_unitop_add type=Crystallizer`). Probado con el motor real:

- Propiedades por nombre del XML: `Mode` como número (0 enfriamiento, 1 evaporativo, 2 antisolvente), `SoluteCompound`, `SolventCompound`, `OperatingT_K`, `Sol_A`, `Sol_B`, `Sol_C` (Csat en g/g de solvente = A + B(T − 298,15) + C(T − 298,15)²), `EvaporationFraction`.
- Puertos: entrada 0 alimentación, entrada 1 antisolvente (opcional); salida 0 cristales, 1 aguas madres, 2 vapor. Sin puerto de energía; informa el calor.
- Es un balance de masa con la curva de solubilidad que se le da: KNO3 al 40 % enfriado de 60 a 20 °C dio 0,2104 kg/s de cristales (52,6 %), igual que la cuenta a mano. Es coherente con NRTL; con el paquete de electrolitos las aguas madres se recalculan y quedan inconsistentes. El modo antisolvente ignora la temperatura de operación: conviene dejarlo afuera.

### Verificación del cristalizador de SimProX (0.81.0)

Con DWSIM 10.2.15 en Windows, 100 kg/h de KNO3 al 48,19 % a 100 °C enfriados a 30 °C con una curva de solubilidad cargada por puntos (0 a 100 °C) dieron 24,44 kg/h de cristales (sólido puro a 30 °C) y aguas madres de 45,84 g cada 100 g de agua, igual que la solubilidad a esa temperatura; los balances por componente cierran con residuo cero. La temperatura de saturación de la alimentación con el ajuste de segundo grado es 53,46 °C (por interpolación entre puntos, 53,1 °C). La energía que informa DWSIM para este equipo no incluye el calor de cristalización y se muestra como referencial.
