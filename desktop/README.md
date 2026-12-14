<img src="assets/sim-logo-desktop.svg" alt="SimProX Desktop · Simulación de procesos" width="400">

[![Windows y Debian](https://img.shields.io/badge/plataformas-Windows%20x64%20%2F%20Debian%2012-F4F3EE?style=flat-square&labelColor=2A211A)](DISTRIBUTION.md)
[![Motor DWSIM 10.2.15](https://img.shields.io/badge/motor-DWSIM%2010.2.15-F4F3EE?style=flat-square&labelColor=2A211A)](https://dwsim.org/)
[![Estado alpha](https://img.shields.io/badge/estado-alpha-9B3D00?style=flat-square&labelColor=2A211A&color=9B3D00)](CHANGELOG.md)
[![Licencia GPL](https://img.shields.io/badge/licencia-GPL--3.0--or--later-9B3D00?style=flat-square&labelColor=2A211A)](../LICENSE)

**SimProX Desktop** es la versión instalable de SimProX: el mismo editor en español, con gateway y motor DWSIM locales, para trabajar sin conexión. El Ing. Luciano Lamaita lo desarrolla con fines pedagógicos y sin finalidad comercial. Sitio y descargas: https://sim.lemeit.ar/#descargas · [Historial de Desktop](CHANGELOG.md) · [Distribución](DISTRIBUTION.md) · [SimProX Online y repositorio](../README.md).

Candidata de pruebas para Windows x64, Debian 12 amd64 y el kit Debian sin conexión: **0.61.0-alpha.6**. Integra el editor de Online 0.78.3 y el gateway 0.78.3, con Ajuste, Especificación, columnas de destilación, reactores cinéticos, evaporador y soluciones, bombas con corriente de energía, mensajes de error en español y los ejemplos 21 a 29. Motor: DWSIM MCP 10.2.15. Licencia GPL-3.0-or-later.

**Debian 12 amd64:** compilación 0.54.30-alpha.3 con motor incluido. El flujo de distribución prepara un paquete Debian y un kit con las dependencias del sistema.

Al iniciar, la bienvenida muestra el estado del servicio local, DWSIM y el catálogo termodinámico. El monograma Σ con X blanca se abre en 2,2 segundos. Un pulso recorre el PFD de flujo abierto e ilumina la bomba, el mezclador, el intercambiador de placas y el filtro y las etapas se actualizan durante el arranque y el editor se abre automáticamente al completar la carga. Si el arranque es rápido, la bienvenida permanece visible durante al menos 4,1 segundos. Si el arranque se detiene, corregí la configuración indicada y elegí **Reintentar**.

## Instalación en Debian 12 amd64

El paquete `simprox_0.54.30~alpha.3_amd64.deb` incluye el editor, el gateway Python y DWSIM MCP 10.2.15. Si el Debian ya tiene las bibliotecas requeridas, se puede instalar el paquete directamente:

```bash
sudo apt-get -o Dir::Etc::sourcelist=/dev/null -o Dir::Etc::sourceparts=- install ./simprox_0.54.30~alpha.3_amd64.deb
```

### Modo de compatibilidad gráfica (opcional)

En algunos equipos la composición acelerada de WebKitGTK deja puntos blancos en movimiento al abrir diálogos y menús. Online se ve bien en esos mismos equipos. Para esos casos el lanzador `/usr/bin/simprox` admite un modo de compatibilidad que desactiva esa composición (`WEBKIT_DISABLE_COMPOSITING_MODE=1`). Viene desactivado: no cambia nada si no se pide.

```bash
# Activarlo para siempre, también al abrir desde el menú de aplicaciones
mkdir -p ~/.config/simprox && touch ~/.config/simprox/compat-graficos

# Probarlo una sola vez desde la terminal
SIMPROX_COMPAT_GRAFICOS=1 simprox

# Volver al modo normal
rm ~/.config/simprox/compat-graficos
```

`SIMPROX_COMPAT_GRAFICOS=0` lo desactiva en una ejecución aunque exista el archivo. Si el usuario ya fijó `WEBKIT_DISABLE_COMPOSITING_MODE`, se respeta ese valor. Equipo donde apareció el síntoma: Debian 12, sesión X11, GPU Intel Core Processor Integrated Graphics Controller (rev 02). Falta compararlo con otros equipos Linux.

Para una instalación sin conexión con dependencias faltantes, copiar el kit `simprox_0.54.30~alpha.3-debian12-amd64-offline.tar.gz` y su SHA-256. El kit está preparado para Debian 12 amd64. Si existen bibliotecas instaladas más recientes, APT verifica su compatibilidad antes de aplicar cambios.

```bash
sha256sum -c simprox_0.54.30~alpha.3-debian12-amd64-offline.tar.gz.sha256
tar -xzf simprox_0.54.30~alpha.3-debian12-amd64-offline.tar.gz
sha256sum -c simprox_0.54.30~alpha.3_amd64.deb.sha256
sudo apt-get -o Dir::Etc::sourcelist=/dev/null -o Dir::Etc::sourceparts=- install ./dependencias/*.deb ./simprox_0.54.30~alpha.3_amd64.deb
```

Abrí **SimProX Desktop** desde el menú de aplicaciones. El paquete reemplaza al anterior `sim-desktop`. Los archivos de proyecto se guardan localmente en formato `.sim`.

## Arquitectura actual

En Debian, Tauri abre el editor desde el gateway local en `127.0.0.1:5920`. El gateway ejecuta DWSIM por entrada y salida estándar para cargar el catálogo y para cada cálculo. El motor integrado vive bajo `/usr/lib/simprox/dwsim` y no necesita un servicio systemd, un puerto MCP ni credenciales. El flujo de desarrollo puede seguir usando el motor existente configurado por token.

El modo Desktop evita las consultas de sesión, biblioteca cloud y registro del service worker. El kit incluye Python y las bibliotecas Debian necesarias como paquetes del sistema.

## Estado funcional y evidencia

| Función | Estado |
| --- | --- |
| Compilación Tauri y ventana nativa Debian | Comprobado por el desarrollador en su equipo |
| Inicio del gateway y carga del editor completo | Comprobado |
| Cálculo estacionario, Ejemplo 01 | Comprobado: 1,22 s en captura, 2 kg/s entrada y salida, residuo 0 kg/s |
| Recirculaciones simples | Dos corridas correctas (1,132 y 1,005 s en respuesta HTTP); topología no admitida rechazada con HTTP 422 |
| Ejemplo 20 dinámico | Integración finalizada en 6,832 s; validación numérica completa de puntos Desktop pendiente |
| Acceso sin clase | Comprobado por uso del editor |
| Menús, iconos y tema Desktop | Primera revisión visible en capturas; segunda revisión (d1d283a) implementada, pendiente de comprobación específica |
| Copia .sim | Selector nativo y confirmación de ruta después de escribir |
| Identificación del motor | Corrección Debian y ausencia de conmutación remota implementadas; diagnóstico inicial aún registraba windows erróneamente |
| Cierre del gateway | Código de limpieza implementado; verificación de procesos pendientes |
| Exploración paso a paso dinámica | Pendiente común Online/Desktop, postergada |
| Instalación autónoma y prueba offline | Verificación en el flujo Debian |

El registro de diagnóstico del 26/11 contiene también un cálculo estacionario con IAPWS-IF97 (1,270 s) y otro con Peng-Robinson (1,678 s). Son tiempos observados, no benchmarks. El adaptador dinámico solo admite el circuito de agua con tanque y dos válvulas. La recirculación solo admite el lazo simple sin reacción.

## Guardar y recuperar proyectos

- **Archivo → Guardar…**, el icono de disquete o **Ctrl + S** abren el selector del sistema. Elegí la carpeta y confirmá el nombre. El aviso muestra la ruta cuando la escritura termina. Cancelar deja el proyecto abierto.
- **Archivo → Abrir…** o **Ctrl + O** admite copias `.sim` y proyectos `.json` de Online. El archivo conserva el diagrama, el formato de Gráficas y la última corrida válida, si está disponible.
- **Biblioteca local…** conserva proyectos dentro de la aplicación. **Recuperar borrador local** permite volver al último borrador. Para llevar el proyecto a otro equipo, guardá una copia `.sim`.

## Ejecutar el prototipo en Debian 12

Requisitos: Git, Python existente, DWSIM MCP local operativo, Rust/Cargo, herramientas de compilación y WebKitGTK 4.1. El usuario final no deberá instalarlos manualmente en la futura distribución.

En el repositorio existente, utilizar un worktree separado:
```bash
cd ~/lemeit-sim
git fetch origin
git worktree add --detach ~/lemeit-sim-desktop origin/main
cd ~/lemeit-sim-desktop
bash desktop/scripts/check-debian.sh
```

Si faltan dependencias Tauri:
```bash
sudo apt update
sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file pkg-config libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```
Instalar Rust desde [rustup.rs](https://rustup.rs/) si no está disponible. No detener los servicios Online.

Para actualizar y ejecutar, con la ventana anterior cerrada:
```bash
cd ~/lemeit-sim-desktop
git fetch origin
git switch --detach origin/main
export SIM_DESKTOP_MCP_TOKEN_FILE="$(systemctl show lemeit-sim.service -p ExecStart --value | sed -n 's/.*--mcp-token-file[ =]\([^ ;}]*\).*/\1/p')"
test -n "$SIM_DESKTOP_MCP_TOKEN_FILE" && test -r "$SIM_DESKTOP_MCP_TOKEN_FILE" && (
  cd desktop/src-tauri
  CARGO_BUILD_JOBS=2 cargo run
)
```
Solo se necesita la ruta del token, nunca publicar su contenido. Si no se encuentra, revisar la configuración del servicio. El puerto 5920 debe estar libre. Evitar simulaciones simultáneas Online/Desktop mientras compartan MCP. No requiere Node.js en este prototipo.

## Probar el runtime instalable en Windows x64

Desde PowerShell 7, en la raíz del repositorio, con Git y el SDK .NET 10:

```powershell
pwsh -NoProfile -File .\desktop\scripts\build-windows.ps1
```

Prepara Python embebido y compila DWSIM MCP 10.2.15 desde el código fuente.
Después comprueba el arranque del servicio local, el catálogo, el editor y el
balance del ejemplo de mezcla. Los archivos de prueba quedan en
`.build/windows-runtime`. El flujo de GitHub Actions ejecuta esta misma prueba.
Para generar el NSIS después de validar, agregá `-BuildInstaller` al comando.
Ese paso también requiere Node.js, Rust MSVC, los C++ Build Tools y el Windows SDK.

## Ejecutar el prototipo en Windows x64

Requiere Python, Rust MSVC x64, Visual Studio C++ Build Tools, Windows SDK y WebView2. Con el worktree Desktop actualizado:

```powershell
cd C:\GitHub\lemeit-sim-desktop
powershell -NoProfile -ExecutionPolicy Bypass -File .\desktop\run-desktop.ps1
```

El script detecta MSVC y SDK instalados y usa por defecto el runtime existente en C:\GitHub\lemeit-sim\.local\runtime; admite parámetros -EngineRoot, -Python, -MsvcRoot y -SdkVersion. No cambia variables permanentes ni detiene Online. Windows usa procesos DWSIM aislados por trabajo. La primera apertura y el catálogo se comprobaron el 27/11; las pruebas de cálculo y el nuevo script aún requieren validación en Windows.

## Primera distribución y actualizaciones

El objetivo es instalar una vez con un instalador de Windows (.exe o .msi) o un paquete .deb y abrir SimProX desde el menú de aplicaciones. El script PowerShell corresponde al prototipo. Git solo se necesita para traer cambios al worktree de desarrollo.

SimProX Online se actualiza en el servidor al desplegar una versión. Desktop lleva su propia versión para funcionar sin Internet. Para que la aplicación avise de nuevas versiones y las instale, falta configurar y probar las actualizaciones firmadas de Tauri. En Debian, las actualizaciones del .deb se pueden distribuir con APT si se publica un repositorio o instalando un paquete nuevo. El actualizador integrado de Tauri para Linux usa AppImage.

## Próximos hitos y criterios para liberar

- Guardado y apertura con diálogos nativos. Desktop ya avisa al cerrar con cambios pendientes y permite guardarlos en la biblioteca local.
- Motor MCP independiente, aislamiento del gateway local, puertos sin conflictos, navegación y permisos restringidos, credenciales propias.
- Empaquetado de Python (evaluar PyInstaller), DWSIM y recursos locales con sus licencias y dependencias. Construcciones reproducibles Windows x64 y Debian amd64; evaluar AppImage.
- Pruebas en sistemas limpios desconectados: estacionario, recirculaciones soportadas, Ejemplo 20 (121 muestras, 600 s, nivel final ≈0,333 m, descarga ≈10 kg/s), gráficas, archivos, exportaciones y cierre de procesos. CI compartido Online sin regresiones.
- Al liberar: GitHub Releases con instaladores, SHA-256, requisitos, licencia, fuentes correspondientes, notas de versión, manual local y enlace de descarga en README principal. No publicar como autónomo antes de pasar las pruebas.

## Documentación

[Formato .sim y distribución](DISTRIBUTION.md) · [Historial Desktop](CHANGELOG.md) · [Hoja de ruta general](../docs/roadmap.md) · [Ejemplo 20](../docs/ejemplo-20-tanque-dinamico-dwsim.md) · [README principal](../README.md).

## Seguridad

No reutilizar credenciales de producción en los paquetes. Restringir origen, host, capacidades IPC y rutas de archivos; no conceder ejecución arbitraria desde JS. Resolver puertos sin matar procesos ajenos; autenticar la instancia propia antes de habilitar cálculo. Evaluar aislamiento de otras aplicaciones locales y navegación externa. No afirmar que el instalador funciona offline hasta probarlo desconectado.

## Interfaz compartida 0.51.10

El PFD y la distribución de grupos de herramientas comparten la implementación de Online. F1 abre el manual incluido. Los enlaces externos permitidos se abren con Tauri Opener. La biblioteca local guarda proyectos en el perfil de SimProX Desktop de este equipo. El menú Archivo permite guardar una copia JSON.

La bienvenida comparte el PFD animado y sus seis bocetos con SimProX Online. La [guía de marca](../docs/brand-sim.md) explica qué logotipo se usa según la superficie.
