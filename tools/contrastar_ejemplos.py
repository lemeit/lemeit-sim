"""Contrastar los ejemplos estacionarios 06 a 16, y las columnas y reactores cinéticos 21 a 23, con DWSIM de escritorio (Automation3).

Para cada caso: SimProX calcula con el motor MCP, se exporta el proceso resultante a DWXML,
DWSIM de escritorio lo abre y lo recalcula con su API, y se comparan corrientes y balances
con las mismas variables y tolerancias de los casos 01 a 05 (tools/validate_examples.py).

No reemplaza una validación independiente del modelo físico: el DWXML sale del propio caso de
SimProX, igual que en los casos 01 a 05. Los ejemplos 21 a 23 (columnas y cinética) se piden de forma explícita
(--casos 21,22,23): se compara el último DWXML, ya con las especificaciones inyectadas, en corrientes y potencia
térmica y, en las columnas, también sus variables propias (ver comparar_internos). Los ejemplos 17 a 20 (recirculación y tanque
dinámico) requieren otro tratamiento y no se procesan aquí.

Uso (Windows, PowerShell 7 sobre .NET 10, DWSIM 10.2.15 instalado y carpeta de salida nueva):
    python tools/contrastar_ejemplos.py --engine-root .local/runtime --output .local/validation/contraste-06-16
    python tools/contrastar_ejemplos.py --engine-root .local/runtime --output .local/validation/solo-11 --casos 11
"""
import argparse, json, math, os, shutil, subprocess, sys, xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'tools'))
from server import IsolatedEngine, simulate  # noqa: E402
from validate_examples import TOL, read_desktop  # noqa: E402

DIRECTOS = {
    '06': 'MulticomponentBalance', '07': 'ConversionReactor', '08': 'EquilibriumReactor',
    '09': 'ThermalNetwork', '10': 'AmmoniaBypass', '11': 'FlashDrum', '12': 'PumpValve',
    '13': 'HeatExchangerWater', '14': 'CompressorNitrogen', '15': 'TankWater', '16': 'ExpanderNitrogen',
}
APARTE = {'21': 'ShortcutColumn', '22': 'RigorousColumn', '23': 'KineticReactors'}
CASOS = {**DIRECTOS, **APARTE}
HEAT_TOL_KW = 1e-4


class CapturaXml:
    """Envuelve el motor y guarda el DWXML del proceso justo antes de cerrarlo.

    Columnas y reactores cinéticos se cierran y se recargan con las especificaciones inyectadas: queda el último.
    """
    def __init__(self, engine):
        self.engine, self.xml, self.truncated = engine, None, False

    def __getattr__(self, name):
        return getattr(self.engine, name)

    def call(self, tool, **arguments):
        if tool == 'dwsim_flowsheet_close':
            try: exported = self.engine.call('dwsim_flowsheet_get_xml', flowsheet_id=arguments['flowsheet_id'])
            except Exception:  # proceso ya cerrado o muerto por tiempo: se conserva el último DWXML capturado
                exported = None
            if exported is not None:
                self.truncated = bool(exported.get('truncated'))
                self.xml = None if self.truncated else exported['xml']
        return self.engine.call(tool, **arguments)


CERO = ('density', 'enthalpy', 'entropy', 'massflow', 'massfraction', 'molarflow', 'molarfraction', 'volumetric_flow')
REACTIVOS = ('ConversionReactor', 'EquilibriumReactor', 'CSTR', 'PFR')


def borrar_salidas(xml_text, graph):
    """Deja las corrientes de producto sin calcular (como los DWXML de los casos 01 a 05).

    Sin este paso, el archivo exportado ya trae los resultados del motor y una recalculación que no
    hiciera nada daría diferencia cero. Las alimentaciones y las especificaciones de los equipos no se tocan;
    en los reactores también se borra DeltaQ, que es un resultado.
    """
    root = ET.fromstring(xml_text)
    tags = {g.findtext('Name'): g.findtext('Tag') for g in root.findall('./GraphicObjects/GraphicObject')}
    by_id = {n['id']: n for n in graph['nodes']}
    productos = {by_id[e['to']]['name'] for e in graph['edges'] if e['to'] in by_id and by_id[e['to']]['type'] == 'MaterialStream'}
    reactores = {n['name'] for n in graph['nodes'] if n['type'] in REACTIVOS}
    borradas = 0
    for obj in root.findall('./SimulationObjects/SimulationObject'):
        tag = tags.get(obj.findtext('Name'))
        if tag in reactores and obj.find('DeltaQ') is not None: obj.find('DeltaQ').text = '0'
        if tag not in productos or 'MaterialStream' not in obj.findtext('Type', ''): continue
        for phase in obj.findall('./Phases/Phase'):
            for props in phase.findall('Properties'):
                for child in props:
                    if child.tag in CERO: child.text = '0'
                    elif child.tag == 'temperature': child.text = '298.15'
                    elif child.tag == 'pressure': child.text = '101325'
            for compound in phase.iter('Compound'):
                for fraction in ('MassFraction', 'MoleFraction'):
                    if compound.find(fraction) is not None: compound.find(fraction).text = '0'
        if obj.find('Calculated') is not None: obj.find('Calculated').text = 'false'
        borradas += 1
    if borradas != len(productos): raise RuntimeError(f'No se encontraron todas las corrientes de producto en el DWXML ({borradas} de {len(productos)}).')
    return ET.tostring(root, encoding='unicode', xml_declaration=False), borradas


SHORTCUT = ('m_N', 'm_Nmin', 'm_Rmin', 'm_Qc', 'm_Qb')
REL_PROPIA = 1e-6


def comparar_internos(xml_motor, ruta_escritorio):
    """Variables propias de las columnas: el DWXML del motor (con resultados) frente al recalculado por DWSIM de escritorio.

    Shortcut: etapas, etapas mínimas, reflujo mínimo y cargas (m_N, m_Nmin, m_Rmin, m_Qc, m_Qb).
    Rigurosa: temperatura y presión de cada etapa. La rigurosa parte de las estimaciones guardadas en el archivo,
    por lo que un perfil idéntico no prueba por sí solo que haya reconvergido: lo prueban las corrientes de producto borradas.
    """
    a, b = ET.fromstring(xml_motor), ET.parse(ruta_escritorio).getroot()
    nombres = {g.findtext('Name'): g.findtext('Tag') for g in b.findall('./GraphicObjects/GraphicObject')}
    objetos_b = {o.findtext('Name'): o for o in b.findall('./SimulationObjects/SimulationObject')}
    informe, fallas = {}, []
    for oa in a.findall('./SimulationObjects/SimulationObject'):
        tipo, ob = oa.findtext('Type', ''), objetos_b.get(oa.findtext('Name'))
        nombre = nombres.get(oa.findtext('Name'), oa.findtext('Name'))
        if ob is None or not tipo.endswith(('ShortcutColumn', 'DistillationColumn')): continue
        diferencias = {}
        if tipo.endswith('ShortcutColumn'):
            for clave in SHORTCUT:
                va, vb = float(oa.findtext(clave)), float(ob.findtext(clave))
                diferencias[clave] = abs(va - vb)
                if not math.isfinite(diferencias[clave]) or diferencias[clave] > REL_PROPIA * max(1.0, abs(va)):
                    fallas.append(f'{nombre}: {clave} difiere en {diferencias[clave]:.3g} (motor {va:.10g}, escritorio {vb:.10g})')
        else:
            etapas_a, etapas_b = oa.findall('./Stages/Stage'), ob.findall('./Stages/Stage')
            if len(etapas_a) != len(etapas_b): fallas.append(f'{nombre}: distinto número de etapas ({len(etapas_a)} y {len(etapas_b)})'); continue
            diferencias = {'temperatura_etapa_K': 0.0, 'presion_etapa_Pa': 0.0}
            for ea, eb in zip(etapas_a, etapas_b):
                for clave, destino, tol in (('T', 'temperatura_etapa_K', TOL['temperature_K']), ('P', 'presion_etapa_Pa', TOL['pressure_Pa'])):
                    d = abs(float(ea.findtext(clave)) - float(eb.findtext(clave)))
                    diferencias[destino] = max(diferencias[destino], d)
                    if not math.isfinite(d) or d > tol: fallas.append(f"{nombre}: {ea.findtext('Name')} {clave} difiere en {d:.3g}")
        informe[nombre] = {'tipo': tipo.rsplit('.', 1)[-1], 'diferencias': diferencias}
    return informe, fallas


def read_units(path):
    """Calor DeltaQ de los equipos que lo informan (reactores), por nombre visible."""
    root = ET.parse(path).getroot()
    tags = {g.findtext('Name'): g.findtext('Tag') for g in root.findall('./GraphicObjects/GraphicObject')}
    units = {}
    for obj in root.findall('./SimulationObjects/SimulationObject'):
        if obj.find('DeltaQ') is not None and obj.findtext('Name') in tags:
            units[tags[obj.findtext('Name')]] = float(obj.findtext('DeltaQ'))
    return units


def comparar(graph, engine, desktop, desktop_units):
    """Devuelve diferencias máximas y la lista de incumplimientos; no se detiene en el primero."""
    maxima = {key: 0.0 for key in TOL}
    maxima['heat_kW'] = 0.0
    fallas = []
    for node in graph['nodes']:
        if node['type'] != 'MaterialStream': continue
        a, b = engine['streams'][node['id']], desktop.get(node['name'])
        if b is None:
            fallas.append(f"{node['name']}: no está en el archivo de DWSIM de escritorio"); continue
        for key in ('temperature_K', 'pressure_Pa', 'mass_flow_kg_s', 'enthalpy_kJ_kg', 'density_kg_m3'):
            value = a[key] if key in a else a['phases'][0][key]
            difference = abs(value - b[key]); maxima[key] = max(maxima[key], difference)
            if not math.isfinite(difference) or difference > TOL[key]:
                fallas.append(f"{node['name']}: {key} difiere en {difference:.3g} (tolerancia {TOL[key]})")
        vapor = next((p['fraction'] for p in a['phases'] if p.get('name') == 'Vapor'), 0)
        difference = abs(vapor - b['vapor_fraction']); maxima['vapor_fraction'] = max(maxima['vapor_fraction'], difference)
        if not math.isfinite(difference) or difference > TOL['vapor_fraction']:
            fallas.append(f"{node['name']}: fracción de vapor difiere en {difference:.3g}")
        for compound in graph['compounds']:
            difference = abs(a['phases'][0]['compounds'][compound]['mass_fraction'] - b['composition'][compound])
            maxima['mass_fraction'] = max(maxima['mass_fraction'], difference)
            if not math.isfinite(difference) or difference > TOL['mass_fraction']:
                fallas.append(f"{node['name']}: fracción másica de {compound} difiere en {difference:.3g}")
    by_id = {n['id']: n for n in graph['nodes']}
    unidades = {}
    for balance in engine['balances']:
        node = by_id[balance['id']]
        ins = [desktop[by_id[e['from']]['name']] for e in graph['edges'] if e['to'] == node['id'] and e['from'] in by_id and by_id[e['from']]['type'] == 'MaterialStream']
        outs = [desktop[by_id[e['to']]['name']] for e in graph['edges'] if e['from'] == node['id'] and e['to'] in by_id and by_id[e['to']]['type'] == 'MaterialStream']
        if balance['reactive']:
            reference = desktop_units.get(node['name'])
            fuente = 'DeltaQ del reactor'
            if reference is None:
                fallas.append(f"{node['name']}: DWSIM de escritorio no informó DeltaQ"); continue
        else:
            reference = sum(s['mass_flow_kg_s'] * s['enthalpy_kJ_kg'] for s in outs) - sum(s['mass_flow_kg_s'] * s['enthalpy_kJ_kg'] for s in ins)
            fuente = 'balance de entalpía de las corrientes'
        difference = abs(reference - balance['heat_to_fluid_kW']); maxima['heat_kW'] = max(maxima['heat_kW'], difference)
        if not math.isfinite(difference) or difference > HEAT_TOL_KW:
            fallas.append(f"{node['name']}: potencia térmica difiere en {difference:.3g} kW ({fuente})")
        unidades[node['name']] = {'tipo': node['type'], 'simprox_kW': balance['heat_to_fluid_kW'], 'escritorio_kW': reference, 'fuente': fuente}
    return {'max_abs_difference': maxima, 'unidades': unidades, 'incumplimientos': fallas, 'cumple': not fallas}


def elegir(texto):
    if not texto: return list(DIRECTOS)
    elegidos = []
    for token in texto.split(','):
        token = token.strip().zfill(2)
        if token not in CASOS: raise SystemExit(f'Caso {token} no procesable aquí. Disponibles: ' + ', '.join(CASOS))
        elegidos.append(token)
    return elegidos


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--engine-root', required=True)
    p.add_argument('--desktop-root', default=str(Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/DWSIM'))
    p.add_argument('--output', required=True, help='Carpeta nueva; se rechaza si ya contiene referencias.')
    p.add_argument('--casos', default='', help='Números separados por coma (por ejemplo 06,11 o 21,22,23). Por defecto 06 a 16.')
    args = p.parse_args()
    if not shutil.which('pwsh'):
        raise SystemExit('Falta PowerShell 7 (pwsh) en el PATH. Instalarlo con: winget install --id Microsoft.PowerShell, y abrir una terminal nueva.')
    output = Path(args.output).resolve()
    if output.exists() and any(output.iterdir()): raise SystemExit('La carpeta de salida ya existe y no está vacía; usar una nueva para no sobrescribir referencias.')
    output.mkdir(parents=True, exist_ok=True)
    report = {
        'simulator': 'SimProx', 'version': json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version'],
        'engine': 'DWSIM MCP 10.2.15', 'reference': 'DWSIM Open Source instalado 10.2.15.0 · Automation3',
        'method': 'Procesos aislados por caso. DWXML exportado del caso de SimProX, con las corrientes de producto borradas antes de resolver, y recalculado por API de la instalación local. No son mediciones experimentales ni validación independiente del modelo físico.',
        'utc': datetime.now(timezone.utc).isoformat(), 'tolerances_absolute': {**TOL, 'heat_kW': HEAT_TOL_KW}, 'cases': {},
    }
    for numero in elegir(args.casos):
        key = CASOS[numero]
        graph = json.loads((ROOT / f'site/examples/{key}.json').read_text(encoding='utf-8'))
        try:
            with IsolatedEngine(args.engine_root) as engine:
                capture = CapturaXml(engine)
                resultado = simulate(capture, graph)
            if capture.truncated or not capture.xml: raise RuntimeError('El motor no entregó el DWXML completo del proceso.')
            (output / f'{numero}-{key}-con-resultados.dwxml').write_text(capture.xml, encoding='utf-8')
            limpio, borradas = borrar_salidas(capture.xml, graph)
            source = output / f'{numero}-{key}.dwxml'; source.write_text("<?xml version='1.0' encoding='utf-8'?>\n" + limpio, encoding='utf-8')
            dest = output / f'{numero}-{key}-referencia.dwxml'
            run = subprocess.run(['pwsh', '-NoProfile', '-File', str(ROOT / 'tools/run-desktop-reference.ps1'), '-InputFile', str(source), '-OutputFile', str(dest), '-DesktopHome', args.desktop_root], capture_output=True, text=True)
            if run.returncode: raise RuntimeError((run.stdout + run.stderr).strip()[:600])
            comparacion = comparar(graph, resultado, read_desktop(dest), read_units(dest))
            internos, fallas = comparar_internos(capture.xml, dest)
            if internos:
                comparacion['variables_propias'] = internos
                comparacion['incumplimientos'] += fallas
                comparacion['cumple'] = not comparacion['incumplimientos']
            report['cases'][numero] = {'archivo': key, 'titulo': graph['title'], 'modelo': graph['model'], 'corrientes_de_producto_borradas': borradas, **comparacion}
            print(f"{numero} {key}: {'OK' if comparacion['cumple'] else 'DIFERENCIAS'}", flush=True)
            for texto in comparacion['incumplimientos']: print('   -', texto, flush=True)
        except Exception as error:  # el caso se informa y se sigue con el resto
            report['cases'][numero] = {'archivo': key, 'titulo': graph.get('title', key), 'cumple': False, 'error': str(error)[:600]}
            print(f'{numero} {key}: ERROR · {str(error)[:200]}', flush=True)
    (output / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    sys.exit(0 if all(c['cumple'] for c in report['cases'].values()) else 1)


if __name__ == '__main__':
    main()
