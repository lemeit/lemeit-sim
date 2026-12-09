# Use the aws-cli profile already configured on the publishing computer.
[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+-alpha\.\d+$')][string]$Version,
    [Parameter(Mandatory)][string]$ReleaseDirectory,
    [Parameter(Mandatory)][ValidatePattern('^https://[a-f0-9]{32}\.r2\.cloudflarestorage\.com/?$')][string]$Endpoint,
    [string]$Profile = 'simprox-r2'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$ReleaseDirectory = (Resolve-Path -LiteralPath $ReleaseDirectory).Path
$debianVersion = $Version.Replace('-alpha.', '~alpha.')
$bucket = 'sim-desktop-installers'
$binaries = @(
    "SimProX Desktop_${Version}_x64-setup.exe"
    "simprox_${debianVersion}_amd64.deb"
    "simprox_${debianVersion}-debian12-amd64-offline.tar.gz"
)
$sources = @(
    "simprox_${Version}_win-x64-fuentes-simprox.zip"
    "simprox_${debianVersion}_amd64-fuentes-simprox.zip"
)
$hashes = foreach ($name in $binaries) {
    $file = Join-Path $ReleaseDirectory $name
    $checksum = "$file.sha256"
    $line = (Get-Content -LiteralPath $checksum -Raw).Trim()
    if ($line -notmatch ('^([a-fA-F0-9]{64}) [ *]' + [regex]::Escape($name) + '$')) {
        throw "El archivo de suma no corresponde a $name."
    }
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $Matches[1]) {
        throw "No coincide el SHA-256 de $name."
    }
    "$name.sha256"
}
foreach ($source in $sources) {
    if (!(Test-Path -LiteralPath (Join-Path $ReleaseDirectory $source) -PathType Leaf)) {
        throw "Falta el archivo de fuentes $source."
    }
}

$aws = (Get-Command aws -ErrorAction SilentlyContinue).Source
if (!$aws -and $env:ProgramFiles) {
    $aws = Join-Path $env:ProgramFiles 'Amazon/AWSCLIV2/aws.exe'
}
if (!$aws -or !(Test-Path -LiteralPath $aws -PathType Leaf)) {
    throw 'No se encontró AWS CLI. Instalalo o corregí su ruta antes de publicar.'
}
foreach ($name in ($sources + $binaries + $hashes)) {
    $destination = "s3://$bucket/$name"
    if ($PSCmdlet.ShouldProcess($destination, 'Subir a Cloudflare R2')) {
        & $aws s3 cp (Join-Path $ReleaseDirectory $name) $destination --endpoint-url $Endpoint --profile $Profile --only-show-errors
    }
}
