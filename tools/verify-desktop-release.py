"""Verify the Desktop artifacts before making them available for R2 upload."""

import argparse
import hashlib
import re
import shutil
import tarfile
import tomllib
from pathlib import Path
from zipfile import BadZipFile, ZipFile


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def check_source_archive(path, version):
    with ZipFile(path) as archive:
        commit = archive.comment.decode("ascii").strip()
        if not re.fullmatch(r"[0-9a-f]{40}", commit):
            raise ValueError(f"No se pudo identificar el commit en {path.name}.")
        manifest = tomllib.loads(archive.read("desktop/src-tauri/Cargo.toml").decode())
        if manifest["package"]["version"] != version:
            raise ValueError(f"La versión del código fuente difiere en {path.name}.")
        if "desktop/src-tauri/Cargo.lock" not in archive.namelist():
            raise ValueError(f"Falta Cargo.lock en {path.name}.")
    return commit


def verify(artifacts, output, version):
    if not re.fullmatch(r"\d+\.\d+\.\d+-alpha\.\d+", version):
        raise ValueError("Ingresá una versión Desktop como 0.61.0-alpha.4.")
    debian_version = version.replace("-alpha.", "~alpha.")
    windows = artifacts / "windows"
    debian = artifacts / "debian"
    offline = artifacts / "offline"
    installer = windows / f"SimProX Desktop_{version}_x64-setup.exe"
    package = debian / f"simprox_{debian_version}_amd64.deb"
    kit = offline / f"simprox_{debian_version}-debian12-amd64-offline.tar.gz"
    binaries = [installer, package, kit]
    sources = [windows / f"simprox_{version}_win-x64-fuentes-simprox.zip",
               debian / f"simprox_{debian_version}_amd64-fuentes-simprox.zip"]
    sums = [path.with_name(path.name + ".sha256") for path in binaries]
    files = [*sources, *binaries, *sums]
    for path in files:
        if path.is_symlink() or not path.is_file() or not path.stat().st_size:
            raise ValueError(f"Falta un archivo regular y no vacío: {path}.")

    digests = {path: sha256(path) for path in files}
    for path, checksum in zip(binaries, sums, strict=True):
        match = re.fullmatch(
            r"([0-9a-fA-F]{64}) [ *]" + re.escape(path.name),
            checksum.read_text(encoding="ascii").strip(),
        )
        if not match or match[1].lower() != digests[path]:
            raise ValueError(f"El SHA-256 publicado no coincide para {path.name}.")

    commits = {check_source_archive(path, version) for path in sources}
    if len(commits) != 1:
        raise ValueError("Windows y Debian se compilaron desde commits distintos.")

    with tarfile.open(kit, mode="r:gz") as archive:
        for path in (package, sources[1]):
            member = archive.getmember(path.name)
            if not member.isfile():
                raise ValueError(f"El kit no contiene un archivo regular para {path.name}.")
            with archive.extractfile(member) as stream:
                if hashlib.file_digest(stream, "sha256").hexdigest() != digests[path]:
                    raise ValueError(f"El archivo {path.name} del kit difiere del artefacto Debian.")

    output.mkdir()
    for path in files:
        shutil.copyfile(path, output / path.name)
    (output / "r2-sha256.txt").write_text(
        "".join(f"{digests[path]}  {path.name}\n" for path in files), encoding="ascii",
    )
    print(f"Desktop {version}, commit {commits.pop()}. Archivos verificados:")
    print("\n".join(path.name for path in files))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifacts", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("version")
    args = parser.parse_args()
    try:
        verify(args.artifacts, args.output, args.version)
    except (BadZipFile, KeyError, OSError, ValueError, tarfile.TarError) as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    main()
