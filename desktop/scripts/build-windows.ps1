param([switch]$BuildInstaller)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$root = Resolve-Path (Join-Path $PSScriptRoot '../..')
$build = Join-Path $root '.build'
$runtime = Join-Path $build 'windows-runtime'
$engineSource = Join-Path $build 'dwsim10'
$pythonZip = Join-Path $build 'python-3.13.11-embed-amd64.zip'
$pythonUrl = 'https://www.python.org/ftp/python/3.13.11/python-3.13.11-embed-amd64.zip'
$pythonHash = '1ec066fb61ba5e8c73e29e048cd07c26850f74585e3a116005135b31b8004890'
$engineVersion = '10.2.15'
$engineCommit = 'fb800c41f1cfbcc9abdb3751fb8474fb81a451d5'

New-Item -ItemType Directory -Force $build | Out-Null
if (Test-Path $runtime) { Remove-Item -LiteralPath $runtime -Recurse -Force }
New-Item -ItemType Directory -Path $runtime | Out-Null
if (!(Test-Path $pythonZip)) { Invoke-WebRequest $pythonUrl -OutFile $pythonZip }
if ((Get-FileHash -LiteralPath $pythonZip -Algorithm SHA256).Hash -ne $pythonHash) {
    throw 'El ZIP de Python no coincide con el SHA-256 esperado.'
}
Expand-Archive -LiteralPath $pythonZip -DestinationPath (Join-Path $runtime 'python')
# Python embebido usa solo las rutas de este archivo. Agregamos los módulos del gateway.
Add-Content -LiteralPath (Join-Path $runtime 'python/python313._pth') -Value '..' -Encoding ascii

if (!(Test-Path $engineSource)) {
    git clone --depth 1 --branch "v$engineVersion" https://github.com/DanWBR/dwsim10.git $engineSource
}
if ((git -C $engineSource rev-parse HEAD) -ne $engineCommit) {
    throw 'La revisión del código de DWSIM no coincide con la esperada.'
}
git -C $engineSource submodule update --init --recursive --depth 1
$engine = Join-Path $runtime 'dwsim/server'
dotnet publish (Join-Path $engineSource 'tools/DWSIM.MCPServer/DWSIM.MCPServer.csproj') -c Release -r win-x64 --self-contained true "-p:Version=$engineVersion" -p:CoolPropRid=win-x64 -o $engine
if (!(Test-Path (Join-Path $engine 'dwsim-mcp.exe'))) { throw 'Falta el binario DWSIM MCP.' }
Copy-Item (Join-Path $engineSource 'LICENSE') (Join-Path $runtime 'dwsim/LICENSE.txt')
Copy-Item (Join-Path $root 'LICENSE') $runtime
Copy-Item (Join-Path $root 'desktop/DISTRIBUTION.md'), (Join-Path $root 'desktop/AVISOS.md') $runtime
Copy-Item (Join-Path $root 'server.py'), (Join-Path $root 'recycle.py'), (Join-Path $root 'adjust.py'), (Join-Path $root 'column.py'), (Join-Path $root 'reactor.py'), (Join-Path $root 'evaporator.py'), (Join-Path $root 'separator.py'), (Join-Path $root 'crystallizer.py'), (Join-Path $root 'dynamic_tank_mcp.py'), (Join-Path $root 'package.json') $runtime
Copy-Item (Join-Path $root 'site') $runtime -Recurse

$python = Join-Path $runtime 'python/python.exe'
& $python (Join-Path $PSScriptRoot 'packaging-licenses.py') dotnet (Join-Path $engine 'dwsim-mcp.deps.json') (Join-Path $runtime 'dotnet')
& $python (Join-Path $PSScriptRoot 'check-windows-runtime.py') $runtime
if (!$BuildInstaller) { return }

$tauri = Join-Path $root 'desktop/src-tauri'
New-Item -ItemType Directory -Force (Join-Path $tauri 'icons') | Out-Null
Copy-Item (Join-Path $root 'desktop/assets/icon-desktop.ico') (Join-Path $tauri 'icons/icon.ico') -Force
$manifest = Join-Path $tauri 'Cargo.toml'
$cargoLock = Join-Path $tauri 'Cargo.lock'
if (!(Test-Path $cargoLock)) {
    cargo generate-lockfile --manifest-path $manifest
}
$version = (Select-String -Path $manifest -Pattern '^version = "([^"]+)"').Matches[0].Groups[1].Value
$sourceZip = Join-Path $root "desktop/dist/simprox_${version}_win-x64-fuentes-simprox.zip"
# Licencia de la pantalla «Acuerdo de licencia»: nota en español y, debajo, la GPL en inglés sin cambios.
# Tauri la convierte a UTF-8 con BOM; acá se unen los dos textos con saltos de línea de Windows.
$installerLicense = Join-Path $build 'LICENCIA-instalador.txt'
$licenseLines = @(Get-Content -LiteralPath (Join-Path $root 'desktop/LICENCIA-NOTA.txt') -Encoding utf8) + @(Get-Content -LiteralPath (Join-Path $root 'LICENSE') -Encoding utf8)
[System.IO.File]::WriteAllText($installerLicense, (($licenseLines -join "`r`n") + "`r`n"), (New-Object System.Text.UTF8Encoding $false))
& $python (Join-Path $PSScriptRoot 'packaging-licenses.py') desktop $runtime $sourceZip

Push-Location (Join-Path $root 'desktop')
try {
    npm exec --yes --package=@tauri-apps/cli@2.13.0 -- tauri build --target x86_64-pc-windows-msvc --config src-tauri/installer-windows.json -- --locked
} finally {
    Pop-Location
}

$bundle = Join-Path $tauri 'target/x86_64-pc-windows-msvc/release/bundle/nsis'
$name = "SimProX Desktop_${version}_x64-setup.exe"
$installer = Join-Path $root "desktop/dist/$name"
New-Item -ItemType Directory -Force (Split-Path $installer) | Out-Null
Copy-Item -LiteralPath (Join-Path $bundle $name) -Destination $installer -Force
$hash = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath "$installer.sha256" -Encoding ascii -Value "$hash  $name"
