"""Casos difíciles de columnas y reactores cinéticos: ¿dónde converge SimProX y dónde DWSIM de escritorio?

Cada variante se arma modificando un ejemplo (21, 22 o 23); las D1 a D4 cambian además la mezcla (azeótropo, ebullición casi igual, ternaria). Se calcula con el motor de SimProX y, si el caso
llegó a calcularse (con o sin convergencia), el mismo proceso se entrega a DWSIM de escritorio (Automation3):
    - con el archivo tal cual lo arma SimProX, y
    - en las columnas rigurosas que no convergen, también con más iteraciones (MaxIterations 1000), que es el ajuste
      más simple que haría una persona en la interfaz de escritorio.
Se informa de qué lado converge cada variante. Es informativo: no hay tolerancias que aprobar.

Cómo leer el resultado:
    SimProX falla y escritorio (mismo archivo) converge  -> diferencia del ejecutor (por ejemplo, el límite de tiempo).
    SimProX y escritorio fallan, escritorio ajustado converge -> brecha por la configuración del solucionador.
    Fallan todos -> el caso es inviable o difícil de por sí.
Importante: el ejecutor de escritorio no cambia el método de resolución; los métodos alternativos de DWSIM quedan fuera.

Uso (Windows, PowerShell 7, DWSIM 10.2.15; carpeta de salida nueva):
    python tools/casos_dificiles.py --engine-root .local/runtime --output .local/validation/casos-dificiles
"""
import argparse, copy, json, os, re, shutil, subprocess, sys, time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'tools'))
import contrastar_ejemplos as ce  # noqa: E402
from server import IsolatedEngine, InputError, simulate  # noqa: E402


def nodo(graph, *tipos):
    return [n for n in graph['nodes'] if n['type'] in tipos]


def poner(graph, tipos, **valores):
    for n in nodo(graph, *tipos): n.update(valores)


def alimentacion(graph, **composicion):
    nodo(graph, 'MaterialStream')[0]['composition'] = composicion


def cinetica(graph, **valores):
    poner(graph, ('CSTR', 'PFR'), **valores)


def orden_negativo(graph):
    for n in nodo(graph, 'CSTR', 'PFR'): n['orders']['Ethyl acetate'] = -1


def muy_grande(graph):
    poner(graph, ('CSTR',), volume_m3=1e5)
    poner(graph, ('PFR',), length_m=1e4)


def mezcla(graph, compuestos, modelo, composicion):
    """Cambia la mezcla y el modelo del ejemplo; la composición de la alimentación es molar."""
    graph['compounds'], graph['model'] = list(compuestos), modelo
    corriente = nodo(graph, 'MaterialStream')[0]
    corriente['composition'], corriente['composition_basis'] = dict(composicion), 'molar'


def azeotropo_shortcut(graph):
    mezcla(graph, ['Ethanol', 'Water'], 'NRTL', {'Ethanol': 0.2, 'Water': 0.8})
    poner(graph, ('ShortcutColumn',), light_key='Ethanol', heavy_key='Water', lk_in_bottoms=0.01, hk_in_distillate=0.01, reflux_ratio=3)


def azeotropo_riguroso(graph):
    mezcla(graph, ['Ethanol', 'Water'], 'NRTL', {'Ethanol': 0.2, 'Water': 0.8})
    poner(graph, ('RigorousColumn',), stages=30, feed_stage=15, condenser_value=3, reboiler_value=33.5)


def ebullicion_cercana(graph):
    mezcla(graph, ['Benzene', 'Cyclohexane'], 'Peng-Robinson (PR)', {'Benzene': 0.5, 'Cyclohexane': 0.5})
    poner(graph, ('RigorousColumn',), stages=40, feed_stage=20, condenser_value=10, reboiler_value=6.16)


def ternaria(graph):
    mezcla(graph, ['Methanol', 'Ethanol', 'Water'], 'NRTL', {'Methanol': 0.3, 'Ethanol': 0.3, 'Water': 0.4})
    poner(graph, ('RigorousColumn',), stages=30, feed_stage=15, condenser_value=4, reboiler_value=20)


VARIANTES = [
    ('S1', 'ShortcutColumn', 'Reflujo apenas sobre el mínimo (1,2 con Rmín ≈ 1,15)', lambda g: poner(g, ('ShortcutColumn',), reflux_ratio=1.2)),
    ('S2', 'ShortcutColumn', 'Alta pureza (1e-4 en ambas claves)', lambda g: poner(g, ('ShortcutColumn',), lk_in_bottoms=1e-4, hk_in_distillate=1e-4)),
    ('S3', 'ShortcutColumn', 'Pureza extrema (1e-7) con reflujo 3', lambda g: poner(g, ('ShortcutColumn',), lk_in_bottoms=1e-7, hk_in_distillate=1e-7, reflux_ratio=3)),
    ('S4', 'ShortcutColumn', 'Reflujo bajo el mínimo (1,0)', lambda g: poner(g, ('ShortcutColumn',), reflux_ratio=1.0)),
    ('R1', 'RigorousColumn', 'Pocas etapas (6, alimentación en la 3)', lambda g: poner(g, ('RigorousColumn',), stages=6, feed_stage=3)),
    ('R2', 'RigorousColumn', 'Muchas etapas (80, alimentación en la 40)', lambda g: poner(g, ('RigorousColumn',), stages=80, feed_stage=40)),
    ('R3', 'RigorousColumn', 'Reflujo bajo (1,2) con 20 etapas', lambda g: poner(g, ('RigorousColumn',), condenser_value=1.2)),
    ('R4', 'RigorousColumn', 'Reflujo alto (10)', lambda g: poner(g, ('RigorousColumn',), condenser_value=10)),
    ('R5', 'RigorousColumn', 'Fondo de 10 mol/s con alimentación de 11,7 mol/s (destilado muy chico)', lambda g: poner(g, ('RigorousColumn',), reboiler_value=10)),
    ('R6', 'RigorousColumn', 'Alimentación 99 % benceno y fondo de 0,2 mol/s', lambda g: (alimentacion(g, Benzene=0.99, Toluene=0.01), poner(g, ('RigorousColumn',), reboiler_value=0.2))),
    ('D1', 'ShortcutColumn', 'Etanol–agua (azeótropo) con la shortcut: pureza inalcanzable en la práctica', azeotropo_shortcut),
    ('D2', 'RigorousColumn', 'Etanol–agua (azeótropo), NRTL, 30 etapas, destilado cerca del límite azeotrópico', azeotropo_riguroso),
    ('D3', 'RigorousColumn', 'Benceno–ciclohexano (ebullición casi igual), PR, 40 etapas, reflujo 10', ebullicion_cercana),
    ('D3a', 'RigorousColumn', 'D3 con 20 etapas y reflujo 3 (aísla etapas y reflujo)', lambda g: (ebullicion_cercana(g), poner(g, ('RigorousColumn',), stages=20, feed_stage=10, condenser_value=3))),
    ('D3b', 'RigorousColumn', 'D3 con reflujo 3 y 40 etapas (aísla el reflujo)', lambda g: (ebullicion_cercana(g), poner(g, ('RigorousColumn',), condenser_value=3))),
    ('D3c', 'RigorousColumn', 'Benceno–tolueno con PR, 40 etapas y reflujo 10 (aísla la mezcla)', lambda g: (g.update(model='Peng-Robinson (PR)'), poner(g, ('RigorousColumn',), stages=40, feed_stage=20, condenser_value=10))),
    ('D4', 'RigorousColumn', 'Ternaria metanol–etanol–agua, NRTL, 30 etapas', ternaria),
    ('K1', 'KineticReactors', 'Reacción muy rápida (A = 1e3)', lambda g: cinetica(g, A=1e3)),
    ('K2', 'KineticReactors', 'Reacción muy lenta (A = 1e-9)', lambda g: cinetica(g, A=1e-9)),
    ('K3', 'KineticReactors', 'Adiabático con Ea = 80 kJ/mol y A = 1e6', lambda g: cinetica(g, thermal_mode='adiabatic', Ea_kJ_mol=80, A=1e6)),
    ('K4', 'KineticReactors', 'Orden de reacción negativo (−1 en el acetato)', orden_negativo),
    ('K5', 'KineticReactors', 'Reactores enormes (CSTR de 1e5 m³, PFR de 10 km)', muy_grande),
]

CALCULO = ('convergi', 'resolvi', 'terminó de calcul', 'Rmín', 'no es físico', 'tiempo máximo', 'límite de 45', 'La columna', 'reactor cinético')


def clasificar(error):
    texto = str(error)
    if 'tiempo máximo' in texto or 'límite de 45' in texto: return 'tiempo_agotado'
    if isinstance(error, InputError) and any(k in texto for k in CALCULO): return 'sin_convergencia'
    return 'rechazado'


def ajustar_iteraciones(xml_text):
    return re.sub(r'<MaxIterations>\d+</MaxIterations>', '<MaxIterations>1000</MaxIterations>', xml_text), 'MaxIterations' in xml_text


def escritorio(ruta_entrada, ruta_salida, desktop_root):
    inicio = time.time()
    run = subprocess.run(['pwsh', '-NoProfile', '-File', str(ROOT / 'tools/run-desktop-reference.ps1'), '-InputFile', str(ruta_entrada),
                          '-OutputFile', str(ruta_salida), '-DesktopHome', desktop_root], capture_output=True, text=True)
    mensaje = (run.stdout + run.stderr).strip()
    return {'converge': run.returncode == 0 and Path(ruta_salida).exists(), 'segundos': round(time.time() - inicio, 1),
            'mensaje': '' if run.returncode == 0 else mensaje[:400]}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--engine-root', required=True)
    p.add_argument('--desktop-root', default=str(Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/DWSIM'))
    p.add_argument('--output', required=True)
    p.add_argument('--limite', type=int, default=0, help='Segundos máximos por trabajo del motor (por defecto el de SimProX, 45). Sirve para medir cuánto tarda un caso lento.')
    p.add_argument('--variantes', default='', help='Identificadores separados por coma (por ejemplo R1,K4). Por defecto todas.')
    args = p.parse_args()
    if args.limite:
        import server
        server.JOB_LIMIT_S = args.limite
    if not shutil.which('pwsh'):
        raise SystemExit('Falta PowerShell 7 (pwsh) en el PATH. Instalarlo con: winget install --id Microsoft.PowerShell, y abrir una terminal nueva.')
    output = Path(args.output).resolve()
    if output.exists() and any(output.iterdir()): raise SystemExit('La carpeta de salida ya existe y no está vacía; usar una nueva.')
    output.mkdir(parents=True, exist_ok=True)
    pedidas = {v.strip().upper() for v in args.variantes.split(',') if v.strip()}
    desconocidas = pedidas - {v[0] for v in VARIANTES}
    if desconocidas: raise SystemExit('Variantes desconocidas: ' + ', '.join(sorted(desconocidas)))
    informe = {'simulator': 'SimProx', 'version': json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version'],
               'utc': datetime.now(timezone.utc).isoformat(), 'reference': 'DWSIM Open Source instalado 10.2.15.0 · Automation3',
               'nota': 'Casos de prueba de convergencia, no validación física. El ejecutor de escritorio resuelve con el método que trae el archivo.', 'variantes': {}}
    for ident, base, descripcion, mutar in VARIANTES:
        if pedidas and ident not in pedidas: continue
        graph = json.loads((ROOT / f'site/examples/{base}.json').read_text(encoding='utf-8')); graph = copy.deepcopy(graph); mutar(graph)
        fila = {'base': base, 'descripcion': descripcion}
        inicio, captura, resultado = time.time(), None, None
        try:
            with IsolatedEngine(args.engine_root) as engine:
                captura = ce.CapturaXml(engine)
                resultado = simulate(captura, graph)
            fila['simprox'] = {'estado': 'ok', 'segundos': round(time.time() - inicio, 1)}
        except Exception as error:
            fila['simprox'] = {'estado': clasificar(error), 'segundos': round(time.time() - inicio, 1), 'mensaje': str(error)[:300]}
        if fila['simprox']['estado'] == 'tiempo_agotado':
            fila['escritorio_omitido'] = 'SimProX no terminó: el DWXML capturado puede estar incompleto y no sirve como referencia'
        elif fila['simprox']['estado'] in ('ok', 'sin_convergencia') and captura and captura.xml and not captura.truncated:
            try:
                limpio, _ = ce.borrar_salidas(captura.xml, graph)
                entrada = output / f'{ident}.dwxml'; entrada.write_text("<?xml version='1.0' encoding='utf-8'?>\n" + limpio, encoding='utf-8')
                fila['escritorio'] = escritorio(entrada, output / f'{ident}-escritorio.dwxml', args.desktop_root)
                if fila['simprox']['estado'] == 'ok' and fila['escritorio']['converge']:
                    comparacion = ce.comparar(graph, resultado, ce.read_desktop(output / f'{ident}-escritorio.dwxml'), ce.read_units(output / f'{ident}-escritorio.dwxml'))
                    fila['coinciden'] = comparacion['cumple']
                    if not comparacion['cumple']: fila['diferencias'] = comparacion['incumplimientos'][:5]
                if fila['simprox']['estado'] != 'ok' and not fila['escritorio']['converge'] and base == 'RigorousColumn':
                    mas, hay = ajustar_iteraciones(limpio)
                    if hay:
                        entrada2 = output / f'{ident}-mas-iteraciones.dwxml'; entrada2.write_text("<?xml version='1.0' encoding='utf-8'?>\n" + mas, encoding='utf-8')
                        fila['escritorio_ajustado'] = escritorio(entrada2, output / f'{ident}-escritorio-ajustado.dwxml', args.desktop_root)
            except Exception as error:
                fila['escritorio'] = {'converge': False, 'mensaje': 'No se pudo preparar el archivo para escritorio: ' + str(error)[:300]}
        if fila['simprox']['estado'] in ('ok', 'sin_convergencia') and 'escritorio' not in fila:
            fila['escritorio_omitido'] = 'DWXML truncado por el motor' if captura and captura.truncated else 'el motor no entregó el DWXML'
        informe['variantes'][ident] = fila
        escritorio_txt = ('— (' + fila['escritorio_omitido'] + ')' if 'escritorio_omitido' in fila else '—') if 'escritorio' not in fila else ('converge' if fila['escritorio']['converge'] else 'no converge')
        ajustado = '' if 'escritorio_ajustado' not in fila else (' · ajustado: ' + ('converge' if fila['escritorio_ajustado']['converge'] else 'no converge'))
        print(f"{ident} {descripcion[:58]:58} | SimProX: {fila['simprox']['estado']:16} | escritorio: {escritorio_txt}{ajustado}", flush=True)
    (output / 'report.json').write_text(json.dumps(informe, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
