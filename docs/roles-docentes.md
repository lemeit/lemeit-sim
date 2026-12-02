# Roles, materias y equipos de SimProX Online

## Ingreso único

La portada ofrece un solo formulario de usuario y clave. El servidor determina el rol a partir de la credencial. El acceso actual de clase sigue funcionando y el alias personal identifica al alumno dentro de esa clase. El código del equipo se usa después de entrar a la clase e identificarse.

| Rol | Permisos previstos |
| --- | --- |
| Alumno | Simular, guardar proyectos personales y trabajar en los equipos de los que es miembro. |
| Docente | Simular, organizar sus materias y gestionar accesos y equipos de las clases que tiene asignadas. Puede consultar las entregas de esas clases. |
| Administrador general | Habilitar y desactivar cuentas docentes, asignar clases, gestionar todas las clases y operar la configuración general del portal. |

## Ejemplo de uso

1. El administrador general habilita una cuenta docente individual.
2. El docente organiza la materia **Laboratorio de Industrias** y la clase **5.º A · 2026**. Para crear una clase nueva, la operación asigna automáticamente esa clase al docente que la crea.
3. El docente crea **Grupo 3** dentro de la clase y distribuye su código. Puede rotarlo o retirar integrantes.
4. El alumno entra con el acceso de la clase, se identifica con su alias y se une al equipo con el código. En el editor ve **Personales** y **Del equipo** como espacios de proyectos.
5. Cada edición compartida conserva la identidad de quien guardó. Si otra persona ya guardó una revisión más reciente, el servidor devuelve un conflicto y el editor permite recuperar la versión vigente o guardar una copia.

## Entregas

| Etapa | Alcance y criterio de cierre |
| --- | --- |
| 1 · Estructura | Migración aditiva de materias, docentes, asignaciones, equipos e integrantes. Las clases, sesiones y proyectos anteriores se conservan. Una restricción de datos impide inscribir alumnos de otra clase. |
| 2 · Cuentas docentes | Alta, asignación y revocación desde Administración. Inicio de sesión individual en el formulario común y permisos por clase en el servidor. El acceso administrativo previo sigue operativo. |
| 3 · Equipos | Gestión de equipos desde las clases asignadas. Alta de integrantes con código generado, revocable y validado junto con la clase y la identidad personal. |
| 4 · Proyectos compartidos | Biblioteca de equipo, autor del guardado y control de revisiones. Los proyectos personales mantienen su propietario y su ámbito actual. |
| 5 · Piloto | Validar con dos docentes, dos clases, equipos distintos y alumnos identificados. Probar ingreso, revocación, aislamiento y conflictos de guardado antes de habilitar el flujo en el portal. |

En las etapas operativas, el servidor obtiene la identidad de la sesión y verifica la asignación o la membresía cada vez que se consulta o modifica un recurso. Hay que probar también las solicitudes directas a la API, las sesiones revocadas, los códigos incorrectos y la concurrencia.

## Estado actual

Las migraciones agregan tablas para las cuentas individuales y sus sesiones. El acceso por código de clase, las sesiones existentes y los proyectos personales se conservan. Desde **Administración → Cuentas de alumno y docente**, el administrador general puede crear un usuario individual y copiar la clave generada, que solo aparece al crear la cuenta. Para un piloto, creá primero una clase llamada «Prueba de roles» y asignala a un alumno y un docente de prueba. Los alumnos con cuenta individual ingresan directamente al editor. Los docentes llegan a **Mis clases** y pueden abrir el simulador desde allí.

El administrador general puede asignar y quitar clases, y desactivar una cuenta para finalizar su acceso. Los docentes gestionan las clases que tienen asignadas. Los proyectos individuales se consultan desde la biblioteca de esas clases y conservan el propietario original. Quedan pendientes el código de equipo y los proyectos compartidos.

El [roadmap de actividades](roadmap-actividades.md) describe el trabajo por grupos de una o más personas, las consignas, las entregas y las devoluciones.
