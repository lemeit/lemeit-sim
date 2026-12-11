#!/bin/bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
cd "$root"
source /etc/os-release
if [[ "$ID" != debian || "$VERSION_ID" != 12 || "$(dpkg --print-architecture)" != amd64 ]]; then
    echo 'Construí este paquete en Debian 12 amd64.' >&2
    exit 1
fi

manifest=desktop/src-tauri/Cargo.toml
version=$(sed -n 's/^version = "\([^"]*\)"/\1/p' "$manifest")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+-alpha\.[0-9]+$ ]]
version=${version/-alpha./~alpha.}
target=$(mktemp -d)
trap 'rm -rf -- "$target"' EXIT
engine_version=10.2.15
engine_url="https://github.com/DanWBR/dwsim10/releases/download/v$engine_version/dwsim-mcp_${engine_version}_amd64.deb"
engine_sha256=4cf39e00e479a24f6af1352618eb8aab63b1825c9d10b06d033c6028fc114c3f
if [[ -n "${SIMPROX_DWSIM_DEB:-}" ]]; then
    cp -- "$SIMPROX_DWSIM_DEB" "$target/dwsim.deb"
else
    curl --fail --location --retry 3 --max-time 240 "$engine_url" -o "$target/dwsim.deb"
fi
printf '%s  %s\n' "$engine_sha256" "$target/dwsim.deb" | sha256sum --check -
dpkg-deb --extract "$target/dwsim.deb" "$target/engine"

stage=$target/stage
out=${1:-desktop/dist}
mkdir -p "$out"
name="simprox_${version}_amd64.deb"
if [[ ! -f desktop/src-tauri/Cargo.lock ]]; then
    cargo generate-lockfile --manifest-path "$manifest"
fi
python3 desktop/scripts/packaging-licenses.py desktop "$stage/usr/share/doc/simprox" "$out/${name%.deb}-fuentes-simprox.zip"
cargo build --manifest-path "$manifest" --locked --release --target-dir "$target/build"

install -d "$stage/DEBIAN" "$stage/usr/share/simprox" "$stage/usr/share/doc/simprox"
install -Dm755 "$target/build/release/simprox" "$stage/usr/lib/simprox/simprox"
install -Dm755 desktop/debian/simprox "$stage/usr/bin/simprox"
install -Dm644 desktop/debian/ar.lemeit.sim.desktop "$stage/usr/share/applications/ar.lemeit.sim.desktop.desktop"
install -Dm644 desktop/debian/ar.lemeit.sim.desktop.xml "$stage/usr/share/mime/packages/ar.lemeit.sim.desktop.xml"
install -Dm644 site/assets/favicon.svg "$stage/usr/share/icons/hicolor/scalable/apps/ar.lemeit.sim.desktop.svg"
install -Dm644 site/assets/icon-512.png "$stage/usr/share/icons/hicolor/512x512/apps/ar.lemeit.sim.desktop.png"
install -m644 server.py dynamic_tank_mcp.py recycle.py adjust.py column.py reactor.py evaporator.py package.json "$stage/usr/share/simprox/"
install -Dm644 desktop/dwsim-child.py "$stage/usr/share/simprox/desktop/dwsim-child.py"
cp -a "$target/engine/opt/dwsim-mcp" "$stage/usr/lib/simprox/dwsim"
test -x "$stage/usr/lib/simprox/dwsim/dwsim-mcp"
install -m644 site/licenses/DWSIM-GPL-3.txt "$stage/usr/share/doc/simprox/"
printf 'DWSIM MCP %s\nBinario: %s\nSHA-256: %s\nCódigo fuente: https://github.com/DanWBR/dwsim10/tree/v%s\n' \
    "$engine_version" "$engine_url" "$engine_sha256" "$engine_version" > "$stage/usr/share/doc/simprox/DWSIM-MCP"
cp -R site "$stage/usr/share/simprox/"
install -m644 desktop/README.md desktop/DISTRIBUTION.md desktop/AVISOS.md "$stage/usr/share/doc/simprox/"
{
    printf 'SimProX Desktop — Copyright Luciano Lamaita y colaboradores.\n'
    printf 'GPL-3.0-or-later. Consultá AVISOS.md y FUENTES.txt para los componentes incluidos.\n\n'
    cat LICENSE
} > "$stage/usr/share/doc/simprox/copyright"
python3 desktop/scripts/packaging-licenses.py dotnet \
    "$stage/usr/lib/simprox/dwsim/dwsim-mcp.deps.json" "$stage/usr/share/doc/simprox/dotnet"
cat > "$stage/DEBIAN/control" <<CONTROL
Package: simprox
Conflicts: sim-desktop
Replaces: sim-desktop
Version: $version
Section: science
Priority: optional
Architecture: amd64
Maintainer: Lemeit <contacto@lemeit.ar>
Depends: python3 (>= 3.11), libwebkit2gtk-4.1-0, libgtk-3-0, libglib2.0-0, libc6, libgcc-s1, libfontconfig1, shared-mime-info
Homepage: https://github.com/lemeit/lemeit-sim
Description: Simulador educativo de procesos (Desktop con motor incluido)
 Incluye el editor, el gateway local y el motor DWSIM MCP 10.2.15.
CONTROL
dpkg-deb --root-owner-group --build "$stage" "$out/$name"
(cd "$out" && sha256sum "$name" > "$name.sha256")
