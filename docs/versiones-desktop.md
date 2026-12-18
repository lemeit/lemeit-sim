# Numeración de versiones de SimProX Desktop

SimProX Desktop lleva su propia numeración (SemVer), independiente de la de Online y del gateway. Hoy es `0.61.0-alpha.N` en Windows y `0.61.0~alpha.N` en el paquete Debian (el mismo número, escrito como exige `dpkg`).

## Qué sube y cuándo

| Cambio | Qué número sube | Ejemplo |
| --- | --- | --- |
| Candidata que se publica en R2 y en la portada (estética, correcciones, editor nuevo) | La etapa: `alpha.N` → `alpha.N+1` (o `beta.N` → `beta.N+1`) | alpha.6 → alpha.7 |
| Capacidad grande nueva (columnas, un modo nuevo, un tipo de equipo, un motor) | El segundo número: `0.61.0` → `0.62.0` (la etapa vuelve a empezar en alpha.1) | 0.61.0 → 0.62.0-alpha.1 |
| Corrección chica en una versión ya estable | El tercer número | 0.62.0 → 0.62.1 |

Las compilaciones de prueba de un PR no cambian el número: dicen la versión vigente hasta que se arma la candidata. El número se sube al preparar la candidata, junto con los changelogs, la portada y la novedad de Acerca de.

## Etapas

- **alpha**: la aplicación se sigue armando. Se prueba en Windows y Debian, y puede cambiar cualquier cosa. Es la etapa actual.
- **beta**: el alcance de la versión está completo. Solo entran correcciones y ajustes estéticos, no funciones nuevas. Pasa de alpha a beta cuando el alcance queda cerrado y las pruebas en Windows y Debian no dejan faltantes.
- **estable** (sin sufijo): una beta que pasó las pruebas en Windows y Debian sin problemas abiertos. Se declara a pedido del responsable del proyecto.

El estado actual es alpha: los cambios de las últimas candidatas fueron estéticos y de ajuste, no de funciones ni de casos nuevos. Cuando el alcance de 0.61 se dé por cerrado, la siguiente candidata pasa a `0.61.0-beta.1`.

Los criterios de beta y estable son una propuesta inicial y se pueden ajustar al usarlos.
