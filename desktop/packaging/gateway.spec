from pathlib import Path

root = Path(SPECPATH).resolve().parents[1]
analysis = Analysis(
    [str(root / 'server.py')],
    pathex=[str(root)],
    datas=[
        (str(root / 'site'), 'site'),
        (str(root / 'package.json'), '.'),
    ],
)
archive = PYZ(analysis.pure)
gateway = EXE(
    archive,
    analysis.scripts,
    [],
    exclude_binaries=True,
    name='simprox-gateway',
    console=True,
    upx=False,
)
distribution = COLLECT(
    gateway,
    analysis.binaries,
    analysis.datas,
    name='simprox-gateway',
    upx=False,
)
