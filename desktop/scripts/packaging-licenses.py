"""Record the actual inputs used to package Desktop and the Debian offline kit."""

import argparse
import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import quote
from urllib.request import urlopen
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[2]
REPO = "https://github.com/lemeit/lemeit-sim"
DWSIM = "https://github.com/DanWBR/dwsim11"
DWSIM_COMMIT = "fb800c41f1cfbcc9abdb3751fb8474fb81a451d5"
LOCKFILE = Path("desktop/src-tauri/Cargo.lock")


def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args], text=True).strip()


def desktop_sources(args):
    commit = git("rev-parse", "HEAD")
    tracked_changes = git("status", "--porcelain", "--untracked-files=no")
    generated = {LOCKFILE.as_posix(), "desktop/src-tauri/icons/icon.ico"}
    package_inputs = ("site", "desktop/src-tauri", "desktop/bootstrap")
    untracked = set(git("ls-files", "--others", "--exclude-standard", "--", *package_inputs).splitlines())
    modified = tracked_changes or untracked.difference(generated)
    args.notices.mkdir(parents=True, exist_ok=True)
    lockfile = ROOT / LOCKFILE
    if not lockfile.is_file():
        raise SystemExit(f"Falta {LOCKFILE} de la compilación.")
    (args.notices / "Cargo.lock").write_bytes(lockfile.read_bytes())
    if modified and args.archive.exists():
        raise SystemExit(f"El archivo {args.archive} ya existe y no corresponde al árbol de trabajo modificado.")
    archive = "Sin archivo de fuentes: hay cambios sin confirmar en el código."
    if not modified:
        args.archive.parent.mkdir(parents=True, exist_ok=True)
        git("archive", "--format=zip", f"--output={args.archive.resolve()}", commit)
        with ZipFile(args.archive, "a") as source:
            if LOCKFILE.as_posix() not in source.namelist():
                source.write(lockfile, LOCKFILE.as_posix())
        archive = args.archive.name

    lines = [
        "SimProX Desktop · Fuentes de la compilación",
        f"Commit base de SimProX: {commit}",
        f"Repositorio de SimProX: {REPO}/tree/{commit}",
        f"Archivo de fuentes de SimProX: {archive}",
        "Cargo.lock conserva las versiones de Rust resueltas en esta compilación.",
        "",
        f"DWSIM MCP 10.2.15: {DWSIM}/tree/{DWSIM_COMMIT}",
        f"Submódulos de DWSIM: {DWSIM}/blob/{DWSIM_COMMIT}/.gitmodules",
        "El archivo ZIP de SimProX no incluye las fuentes del motor ni las dependencias.",
        "Consultá AVISOS.md para las licencias, los términos de Microsoft y la revisión pendiente.",
    ]
    (args.notices / "FUENTES.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")


def dotnet_notices(args):
    manifest = json.loads(args.dependencies.read_text(encoding="utf-8-sig"))
    packs = [
        match.groups()
        for package in manifest["libraries"]
        if (match := re.fullmatch(
            r"runtimepack\.(Microsoft\.NETCore\.App\.Runtime\.(?:linux|win)-x64)/(\d+\.\d+\.\d+)",
            package,
        ))
    ]
    if len(packs) != 1:
        raise SystemExit(f"No se pudo identificar el runtime .NET en {args.dependencies}.")
    package, version = packs[0]
    identifier = package.lower()
    files = ("LICENSE.TXT", "THIRD-PARTY-NOTICES.TXT")
    cache = Path(os.environ.get("NUGET_PACKAGES") or Path.home() / ".nuget/packages")
    cached_package = cache / identifier / version
    args.notices.mkdir(parents=True, exist_ok=True)
    if all((cached_package / name).is_file() for name in files):
        for name in files:
            shutil.copyfile(cached_package / name, args.notices / name)
    else:
        url = f"https://api.nuget.org/v3-flatcontainer/{identifier}/{version}/{identifier}.{version}.nupkg"
        with TemporaryDirectory() as cache_dir:
            archive = Path(cache_dir) / "runtime.nupkg"
            with urlopen(url, timeout=60) as response, archive.open("wb") as output:
                shutil.copyfileobj(response, output)
            with ZipFile(archive) as runtime:
                for name in files:
                    (args.notices / name).write_bytes(runtime.read(name))
    (args.notices / "RUNTIME.txt").write_text(
        f"{package} {version}\nhttps://www.nuget.org/packages/{package}/{version}\n",
        encoding="utf-8",
    )


def debian_sources(args):
    rows = []
    for package in sorted(args.dependencies.glob("*.deb")):
        fields = subprocess.check_output(
            ["dpkg-deb", "-f", str(package), "Package", "Architecture", "Version", "Source"],
            text=True,
        )
        control = dict(line.split(": ", 1) for line in fields.splitlines())
        name = control["Package"]
        version = control["Version"]
        source = control.get("Source", name)
        match = re.fullmatch(r"([a-z0-9.+-]+)(?: \(([^()]+)\))?", source)
        if not match:
            raise SystemExit(f"Campo Source inválido en {package.name}: {source}")
        source_name, source_version = match.groups()
        source_version = source_version or version
        url = f"https://snapshot.debian.org/package/{source_name}/{quote(source_version, safe='')}/"
        rows.append([package.name, name, control["Architecture"], version, source_name, source_version, url])

    if not rows:
        raise SystemExit(f"No hay paquetes Debian en {args.dependencies}.")
    header = ["archivo", "paquete", "arquitectura", "version", "fuente", "version_fuente", "snapshot"]
    lines = ["\t".join(row) for row in [header, *rows]]
    args.manifest.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True)
    desktop = commands.add_parser("desktop")
    desktop.add_argument("notices", type=Path)
    desktop.add_argument("archive", type=Path)
    desktop.set_defaults(generate=desktop_sources)
    dotnet = commands.add_parser("dotnet")
    dotnet.add_argument("dependencies", type=Path)
    dotnet.add_argument("notices", type=Path)
    dotnet.set_defaults(generate=dotnet_notices)
    debian = commands.add_parser("debian")
    debian.add_argument("dependencies", type=Path)
    debian.add_argument("manifest", type=Path)
    debian.set_defaults(generate=debian_sources)
    args = parser.parse_args()
    args.generate(args)


if __name__ == "__main__":
    main()
