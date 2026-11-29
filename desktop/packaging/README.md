# Runtime privado de SimProX Desktop

Desktop puede iniciar DWSIM MCP como proceso hijo por `--stdio` en Debian y Windows. Cada trabajo tiene su propia instancia de DWSIM y un límite de 45 segundos. El MCP privado no escucha en un puerto y la única comunicación usa las tuberías del proceso hijo. No requiere un token HTTP. El gateway web sigue en `127.0.0.1:5920`.

Para probarlo, extraer una distribución oficial compatible en una carpeta `engine/server/`, conservando todas sus bibliotecas y datos junto al ejecutable. En Linux se espera `dwsim-mcp` y en Windows, `dwsim-mcp.exe`. Configurar `SIM_DESKTOP_ENGINE_ROOT` con la ruta a `engine` e iniciar Desktop. Si el motor se instaló junto a los recursos de SimProX en `engine/server/`, Desktop lo detecta automáticamente. En Debian el piloto conserva la opción de usar el MCP HTTP existente con su archivo de token.

## Prueba de empaquetado del gateway

Ejecutar los dos comandos con Python 3.11 en Debian 12 amd64 y con el intérprete x64 seleccionado para Windows. En una compilación de distribución, fijar también la versión exacta del intérprete, del compilador Rust y del entorno de compilación, registrar las sumas de los insumos y conservar el lock de Cargo.

```sh
python -m pip install -r desktop/packaging/requirements.txt
python -m PyInstaller --noconfirm desktop/packaging/gateway.spec
```

El directorio `dist/simprox-gateway/` contiene el ejecutable, Python y los recursos del editor. Probar `simprox-gateway --help` y, con un motor disponible, `simprox-gateway --desktop --engine-root RUTA --port 0`. Usar el directorio completo. La prueba conserva stdout para las etapas del arranque. Tauri todavía invoca el Python del sistema en el piloto.

- **Debian 12 amd64.** El `.deb` actual instala Python mediante APT. Evaluar el gateway congelado para una instalación sin red y comprobar dependencias ELF en Debian 12 limpio. PyInstaller enlaza con la glibc del sistema.
- **Windows x64.** Compilar el gateway y la aplicación con el toolchain MSVC en Windows. Confirmar un binario MCP x64 redistribuible de la versión fijada y definir el provisionamiento de WebView2 para una instalación offline.
- **AppImage.** Construir desde Debian 12 como alternativa portable tras validar el `.deb` autónomo. Incluye el coste de WebKitGTK y las dependencias nativas del motor y sigue ligado a una versión mínima de glibc.

## Insumos para autorizar una distribución autónoma

Registrar para cada plataforma URL inmutable, versión, SHA-256, licencias y avisos de DWSIM MCP, .NET y sus componentes, Python, PyInstaller, recursos web y cualquier WebView redistribuido. Acompañar los binarios GPL con acceso a su fuente correspondiente y las instrucciones de compilación. Incluir únicamente el runtime oficial revisado y sus dependencias. Los archivos de token locales se generan o configuran en la máquina de destino.

La entrega autónoma también requiere reemplazar el puerto fijo del gateway, autenticar sus peticiones con una credencial propia del arranque y restringir navegación e IPC al editor de esa instancia. La validación final debe instalar sin red en ambos sistemas, ejecutar los ejemplos 01 y 20, abrir y guardar un `.sim`, comprobar coexistencia con un gateway y un MCP ya activos y verificar la salida de los procesos hijos al cerrar.

- DWSIM MCP y distribuciones oficiales: https://dwsim.org/download/
- PyInstaller y compatibilidad de plataformas: https://www.pyinstaller.org/en/stable/usage.html
- AppImage y compatibilidad en Tauri: https://v2.tauri.app/distribute/appimage/
- GPLv3, sección 6: https://www.gnu.org/licenses/gpl-3.0.html#section6
