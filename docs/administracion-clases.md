# Administrar cursos, docentes y accesos

Guía del portal 0.56.11 · revisión 04/12/2026.

## Ingreso

La portada ([acceso](https://sim.lemeit.ar/acceso.html)) ofrece un solo formulario de **usuario y clave**. El servidor determina el rol según la credencial: administración general, docente, alumno con cuenta individual o acceso de clase. El administrador usa el usuario `admin` (configurable con `SIM_ADMIN_USERNAME`) y la contraseña privada del portal. Si ya hay una sesión abierta, el ingreso lo avisa y permite **Cambiar de usuario**. Desde el pie del editor, **Administración** abre el panel sin salir del proyecto; los docentes ven **Mis clases** en su lugar.

## Cursos

El panel tiene dos secciones: **Cursos** y **Docentes**.

1. En **Crear curso** escribir el *nombre visible* (por ejemplo «Termodinámica · Grupo A»), el *usuario de acceso* (corto y editable) y la vigencia: 2, 4, 8 o 24 horas, o 7 días.
2. Pulsar **Crear código**. La vigencia empieza al crearlo. Compartir con el curso el usuario de acceso y el código; **Copiar código** y **Ocultar** controlan su visibilidad.
3. **Cursos registrados** lista nombre, usuario, docentes, clave, estado y vencimiento. Desde ahí se puede editar el acceso (cambiar el usuario obliga a avisar al curso), renovar el código o desactivarlo. Renovar un código no borra los proyectos del curso. Desactivar invalida las sesiones vinculadas y pide confirmación.

## Alumnos y grupos de trabajo

Al abrir un curso se gestionan su padrón y sus grupos:

- **Agregar alumno:** nombre o alias y usuario individual; **Generar acceso** crea la clave, que se muestra una sola vez (copiarla antes de ocultar el aviso). Un alumno con cuenta individual ingresa directamente al editor.
- **Grupos:** nombre y, con **Editar integrantes**, los alumnos del grupo. Un grupo tiene uno o más integrantes; para trabajo individual se asigna un alumno por grupo. Pertenecer a un grupo no cambia la credencial personal.
- Los alumnos que entran con el acceso de curso se identifican luego con alias y clave personal para guardar y recuperar sus proyectos en la nube.

## Docentes

En **Docentes**, el administrador general crea la cuenta (nombre o alias, usuario y curso inicial), copia la clave —que aparece una sola vez— y puede **asignar** o **quitar** cursos o desactivar la cuenta. El docente gestiona solo los cursos que tiene asignados desde **Mis clases**: padrón, grupos y consulta de proyectos individuales, que conservan a su propietario.

## Tiempo de acceso y salida

El pie del editor muestra rol, curso y, solo para alumnos, el tiempo restante. La sesión de alumno dura como máximo cuatro horas y nunca supera el vencimiento del curso; las demás sesiones duran hasta ocho horas. Al finalizar el acceso, el editor avisa sin cerrar el proyecto: guardar antes de volver a ingresar. **Salir** cierra la sesión.

## Motores y servicios

**Herramientas → Estado de motores** es de solo lectura y solo la ve la administración (el resto de los roles, incluida la demo, recibe solo un aviso de disponibilidad al tocar el indicador del motor). Desde 0.79.0 reúne el antiguo Monitor de conexión: arriba, el motor en uso con su consola de conexión y cálculos; abajo, todos los motores. El indicador de la barra inferior abre esta misma ventana. El panel de administración incluye **Estado de motores y recuperación** con comprobaciones de Windows y Debian, compatibilidad de operaciones y comandos para copiar. Desde 0.57.0 suma la tarjeta **Motor de nube (respaldo)**, que se consulta solo con **Comprobar nube** para no despertar la instancia, y el botón **Copiar estado**, que copia el estado en texto plano (con versión y fecha, sin claves) para compartirlo. El monitor de conexión del pie tiene **Copiar estado** y **Copiar registro**. No hay encendido, detención ni reinicio remotos desde el portal. Una computadora apagada no responde por su túnel. Consultar estados no ejecuta una simulación ni garantiza el siguiente cálculo.

**Motor de nube.** En modo automático el editor prueba Windows, luego Debian y, solo si ninguno responde, la nube; en cuanto una PC vuelve, se abandona. El pie lo indica como «Nube (respaldo)» y un cálculo resuelto por el respaldo queda registrado y se avisa al administrador. El administrador puede fijarlo con **Fijar respaldo · Nube**. Detalles y puesta en marcha: [motor de respaldo](motor-nube-respaldo.md).

Los cálculos simultáneos de una clase esperan turno en el gateway: hasta 16 en espera y 35 s. Si no hay lugar, el alumno recibe un aviso de límite y puede reintentar.

[Volver al índice](README.md) · [Configuración técnica y seguridad](acceso-clases-admin.md) · [Roles y equipos](roles-docentes.md).
