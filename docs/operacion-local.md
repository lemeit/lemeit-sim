# Operación y recuperación de SimProx · Windows y Debian

Configuración adicional: [selección de motores](seleccion-manual-motores.md). Los scripts PowerShell administran Windows.

En el portal, ingresá como administrador y abrí **Operación y recuperación**. Podés copiar cada bloque de comandos y descargar el HTML para consultarlo cuando no tengas conexión. Ejecutá los comandos en el equipo del motor correspondiente.

## Ubicación del motor

Runtime predeterminado: `C:\GitHub\lemeit-sim\.local\runtime`. Contiene
`server/dwsim-mcp.exe`, dependencias, credenciales y registros. Está excluido de Git.
Puede elegirse otra carpeta con `-EngineRoot`; el código y los binarios no tienen
que estar en repositorios distintos.

## Arranque y apagado

```powershell
cd C:\GitHub\lemeit-sim
powershell -ExecutionPolicy Bypass -File .\start-online.ps1 -EngineRoot "C:\GitHub\lemeit-sim\.local\runtime"
# Comprobar qué se detendría, sin apagar:
powershell -ExecutionPolicy Bypass -File .\stop-online.ps1 -EngineRoot "C:\GitHub\lemeit-sim\.local\runtime" -WhatIf
# Apagar:
powershell -ExecutionPolicy Bypass -File .\stop-online.ps1 -EngineRoot "C:\GitHub\lemeit-sim\.local\runtime"
```

El arranque reutiliza gateway y túnel del mismo runtime para evitar duplicados.
No hace falta abrir DWSIM de escritorio.

## Inicio automático opcional · 0.7.1

Ejecutar `.\enable-autostart.ps1` una vez desde el repositorio. Instala el acceso
`Lemeit-SIM-Windows.lnk` en Inicio del usuario actual. Al iniciar sesión espera
15 segundos e inicia o reutiliza gateway y túnel sin abrir ventanas; comprueba
el catálogo local y reintenta hasta cuatro veces si el gateway no responde.
Usa PowerShell incluido en Windows y la ruta de Python detectada al instalar.
No configura un servicio antes del inicio de sesión ni requiere guardar contraseñas.
La política de ejecución existente permanece intacta.

El lanzador se copia a `.local/runtime/start-at-login.ps1` para conservarlo al
cambiar de rama. Sigue necesitando `server.py` y `start-online.ps1` en el repositorio.
Los intentos quedan en `.local/runtime/startup.log`. La comprobación local no
confirma la conexión pública: revisar también el monitor del portal.

Para desactivar: `.\disable-autostart.ps1`. Esto elimina únicamente ese acceso
directo; para detener lo que ya está corriendo, ejecutar `.\stop-online.ps1`.
Si se mueve el repositorio o cambia Python, repetir `enable-autostart.ps1`.
No afecta Debian ni la vista de desarrollo 5910.

| Servicio | Puerto | Cómo se administra |
| --- | --- | --- |
| Gateway online y túnel Windows | 5911 | `start-online.ps1` / `stop-online.ps1` |
| Vista local de desarrollo | 5910 | `start-local.ps1` / Ctrl+C en su consola |
| MCP HTTP opcional | 5901 | Scripts del paquete MCP, independiente del gateway Windows |

El gateway Windows inicia un proceso DWSIM aislado por cálculo. No necesita MCP
HTTP 5901. `verify-server.py` comprueba ese MCP opcional; no arranca el gateway.
Por eso `stop-server.ps1` no apaga el servicio online de SimProx.

El apagado online detecta gateways del mismo runtime y su túnel aunque se hayan
iniciado desde otra copia del código. No detiene vistas locales independientes,
el MCP opcional ni el motor Debian.

## Estado y registros

En el portal seleccionar Windows y abrir Estado de motores (Herramientas o el indicador de la barra inferior). HTTP 200 del
catálogo significa API accesible; una corrida tiene su propio evento de cálculo.
Los registros privados del gateway y del túnel quedan en `.local/runtime`.
No publicar registros sin revisar ni compartir archivos de claves.

La interfaz publicada permanece accesible aunque la PC esté apagada. Para calcular
se necesita gateway y túnel activos. El despliegue web no actualiza automáticamente
el backend de la PC: después de actualizar `server.py`, reiniciar su servicio.

## Recuperación rápida

Windows, desde el repositorio:

```powershell
Invoke-RestMethod http://127.0.0.1:5911/api/status
Invoke-RestMethod http://127.0.0.1:5911/api/dynamics/capabilities
Get-Content .\.local\runtime\public-gateway.stderr.log -Tail 50
Get-Content .\.local\runtime\tunnel.stderr.log -Tail 50
```

Para actualizar: detener el servicio cuando no esté calculando; comprobar git status -sb, ejecutar git fetch origin y git pull --ff-only origin main solo con árbol limpio, python -m unittest tests.python.gateway.test_dynamic_tank_mcp -v y volver a iniciar. No borrar .local/runtime. Si hay conflicto, detener la actualización.

Modo local Windows: ejecutar powershell -ExecutionPolicy Bypass -File .\start-local.ps1 -EngineRoot "C:\GitHub\lemeit-sim\.local\runtime" -Port 5910 y abrir http://127.0.0.1:5910. El servidor local existe; el funcionamiento offline completo de sesión, editor y proyectos debe verificarse. Detener con Ctrl+C.

## Debian

```bash
sudo systemctl status lemeit-sim.service
systemctl show lemeit-sim.service -p WorkingDirectory
curl -sS http://127.0.0.1:5910/api/status
curl -sS http://127.0.0.1:5910/api/dynamics/capabilities
sudo journalctl -u lemeit-sim.service -n 50 --no-pager
ss -ltnp | grep -E ':5901|:5910'
pgrep -x cloudflared
```

Para iniciar, detener o reiniciar: sudo systemctl start/stop/restart lemeit-sim.service (elegir una acción). sudo systemctl enable lemeit-sim.service activa arranque automático. Identificar primero la unidad o método real del túnel y MCP; no asumir sus nombres. Para actualizar: entrar en WorkingDirectory, verificar árbol limpio, detener gateway sin trabajos activos, git fetch origin, git pull --ff-only origin main, python3 -m unittest tests.python.gateway.test_dynamic_tank_mcp -v y reiniciar. Prueba local del MCP: python3 tools/probe_dynamic_tank.py --run (requiere token local configurado; no mostrarlo).

Motor ocupado: no iniciar otro cálculo simultáneo. supported:true acredita herramientas disponibles, no una corrida correcta. Verificar Ejemplo 20 y consultar [referencia numérica](graficas-cientificas.md). Sin Internet no hay portal público ni nube; conservar esta guía localmente.

### Carpeta de intercambio con el motor (columnas y reactores cinéticos)

Para columnas rigurosas, columnas shortcut y reactores cinéticos, el gateway modifica el proceso y le pide al motor que lo cargue desde un archivo. En Debian el gateway (`lemeit-sim.service`, usuario `ll`) y el motor (`dwsim-mcp.service`, usuario `dwsim-mcp`) tienen `PrivateTmp=yes` y el motor además `ProtectHome=yes`: no comparten `/tmp`, `/var/tmp` ni `/home`. Sin una carpeta común, el cálculo falla con HTTP 422 y `Could not find a part of the path '/tmp/simprox-col-…/columna.dwxml'`.

Configuración única (los archivos de configuración se escriben con `tee` para no depender de un editor):

```bash
sudo install -d -o ll -g ll -m 755 /var/lib/simprox-exchange
sudo mkdir -p /etc/systemd/system/lemeit-sim.service.d
sudo tee /etc/systemd/system/lemeit-sim.service.d/10-exchange.conf >/dev/null <<'EOF'
[Service]
ExecStart=
ExecStart=/usr/bin/python3 /home/ll/lemeit-sim/server.py --mcp-token-file /home/ll/.config/lemeit-sim/mcp-token --origin-key-file /home/ll/.config/lemeit-sim/origin-key --public-origin https://sim.lemeit.ar --port 5910 --exchange-dir /var/lib/simprox-exchange
EOF
sudo tee /etc/systemd/system/lemeit-sim.service.d/20-exchange-rw.conf >/dev/null <<'EOF'
[Service]
ReadWritePaths=/var/lib/simprox-exchange
EOF
sudo systemctl daemon-reload
sudo systemctl restart lemeit-sim.service
systemctl show lemeit-sim.service -p ExecStart --no-pager | grep -o "exchange-dir [^ ;]*"
```

Notas:

- La línea `ExecStart` repite la del servicio instalado más `--exchange-dir`; si tu servicio usa otras rutas, copiá las tuyas (`systemctl show lemeit-sim.service -p ExecStart`).
- **`ReadWritePaths` es obligatorio** cuando el servicio tiene `ProtectSystem=strict` (el caso de esta instalación). Sin él, `/var/lib/...` es de solo lectura para el gateway, el arranque falla con «`--exchange-dir` debe ser una carpeta absoluta existente con permiso de escritura» y el motor queda caído (el portal muestra HTTP 502).
- Para volver atrás: borrar los dos archivos `.conf` de `lemeit-sim.service.d/`, `sudo systemctl daemon-reload` y reiniciar.
- Los archivos se crean dentro de esa carpeta (carpeta 755, archivo 644, para que los lea el usuario `dwsim-mcp`) y se borran al terminar.

**Validación (09/12/2026):** con el gateway Debian 0.65.3 y esta configuración, los ejemplos 22 (columna rigurosa) y 23 (reactores CSTR y PFR cinéticos) completaron el cálculo desde Online con el motor fijado en Debian (HTTP 200). Antes de la configuración fallaban con HTTP 422 y `DirectoryNotFoundException`. El registro confirma la finalización; no se comparó la serie numérica con Windows.

## Incidente de referencia: motor conectado, dinámica no disponible

El 26/11/2026 se reprodujo un fallo de dinámica con portal 0.51.6 y gateway Debian 0.47.5: estado y catálogo HTTP 200, pero /api/dynamics/capabilities devolvía «Operación no disponible». El servicio y túnel estaban activos. Tras actualizar el repositorio del servicio (/home/ll/lemeit-sim) y reiniciar el gateway, el usuario confirmó que Ejemplo 20 calculó y mostró Gráficas en Debian. No se aportó nueva versión exacta del gateway ni nueva serie numérica; se conserva la referencia anterior. No fue necesario atribuir el fallo a DWSIM o Cloudflare.

Comprobar `systemctl show lemeit-sim.service -p WorkingDirectory`, estado del gateway y `/api/dynamics/capabilities`. Actualizar la copia efectiva del servicio con árbol limpio, ejecutar las pruebas indicadas arriba y reiniciar solo el gateway cuando no haya cálculos activos. Confirmar `supported: true` y repetir Ejemplo 20. No reinstalar el MCP ni el túnel como primer paso.

## Cola y topes del gateway

Los cálculos simultáneos esperan turno (un motor calcula de a uno). Parámetros de `server.py`:
`--queue-size` (16 en espera), `--queue-wait` (35 s, máximo 45), `--max-per-minute` (30) y
`--max-per-hour` (600; solo con `--public-origin`). Un pedido que no entra devuelve 429 con el motivo.
Para estimar capacidad sin DWSIM: `python tools/load_test_gateway.py --alumnos 28 --calc-s 3`
(medir antes el tiempo real de un cálculo y pasarlo con `--calc-s`).
