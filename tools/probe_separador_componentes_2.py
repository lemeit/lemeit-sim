"""Sonda 2 del «Separador de componentes» de DWSIM 10.2.15: ¿se pueden cargar las fracciones por componente parchando el XML?

La sonda 1 mostró que el tipo ComponentSeparator existe pero que dwsim_unitop_set no expone las especificaciones por compuesto
(en el XML aparecen como <SeparationSpecs />). Esta sonda arma un separador con los números del problema del hexanol (Felder),
prueba varias formas de escribir las especificaciones en el XML, recarga el flowsheet, lo resuelve y lee las dos salidas.
No modifica el repositorio: escribe un informe JSON.

Alimentación (base 100 kg/h de solución de ácido acético al 18 % más 14,33 kg/h de hexanol): extracto (salida 1) =
97,7 % del ácido y todo el hexanol; el agua sale entera por la salida 2. Se espera extracto = 14,33 + 17,59 = 31,92 kg/h.

Uso (Windows, PowerShell, desde la carpeta del repositorio):
    python tools/probe_separador_componentes_2.py --engine-root .local/runtime --output .local/validation/separador2.json
"""
import argparse, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

COMPUESTOS = ['Water', 'Acetic acid', '1-hexanol']
KG_H = {'Water': 82.0, 'Acetic acid': 18.0, '1-hexanol': 14.33}
# fracción de la alimentación de cada compuesto que va a la salida 1 (extracto), en %
A_SALIDA_1 = {'Water': 0.0, 'Acetic acid': 97.7, '1-hexanol': 100.0}


def bloque(forma):
    """Escribe <SeparationSpecs> con una de las formas candidatas."""
    elemento, spec = forma['elemento'], forma['spec']
    filas = ''
    for nombre, porcentaje in A_SALIDA_1.items():
        filas += (f'<{elemento}><ComponentID>{nombre}</ComponentID><SepSpec>{spec}</SepSpec>'
                  f'<SpecValue>{porcentaje}</SpecValue><SpecUnit>%</SpecUnit></{elemento}>')
    return f'<SeparationSpecs>{filas}</SeparationSpecs>'


FORMAS = [
    {'nombre': 'SeparationSpec + SepSpec numérico (2 = % del caudal másico de entrada)', 'elemento': 'SeparationSpec', 'spec': 2},
    {'nombre': 'ComponentSeparationSpec + SepSpec numérico', 'elemento': 'ComponentSeparationSpec', 'spec': 2},
    {'nombre': 'SeparationSpec + SepSpec con nombre', 'elemento': 'SeparationSpec', 'spec': 'PercentInletMassFlow'},
    {'nombre': 'Item + SepSpec numérico', 'elemento': 'Item', 'spec': 2},
]


def armar(engine):
    fid = engine.call('dwsim_flowsheet_create', name='Sonda separador 2')['flowsheet_id']
    c = lambda tool, **kw: engine.call(tool, flowsheet_id=fid, **kw)
    c('dwsim_thermo_add_compounds', names=COMPUESTOS)
    c('dwsim_thermo_set_property_package', name='NRTL')
    total = sum(KG_H.values())
    c('dwsim_stream_add_material', name='F1', temperature_C=25, pressure_kPa=101.325, mass_flow=total / 3600,
      composition={k: v / total for k, v in KG_H.items()})
    c('dwsim_unitop_add', type='ComponentSeparator', name='SEP')
    c('dwsim_unitop_connect', unitop='SEP', feed_stream='F1', feed_port=0)
    for puerto, nombre in ((0, 'S1'), (1, 'S2')):
        c('dwsim_stream_add_material', name=nombre)
        c('dwsim_unitop_connect', unitop='SEP', product_stream=nombre, product_port=puerto)
    return fid, c


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--engine-root', required=True)
    p.add_argument('--output', required=True)
    args = p.parse_args()
    from server import IsolatedEngine
    from column import reload_with_patches
    informe = {'formas': {}}
    with IsolatedEngine(args.engine_root) as engine:
        for forma in FORMAS:
            r = informe['formas'][forma['nombre']] = {}
            fid = None
            try:
                fid, c = armar(engine)
                holder = {'fid': fid}
                nuevo = reload_with_patches(
                    c, lambda: engine.call('dwsim_flowsheet_close', flowsheet_id=holder['fid']),
                    lambda path: engine.call('dwsim_flowsheet_load', filepath=path)['flowsheet_id'], {},
                    lambda xml, _: xml.replace('<SeparationSpecs />', bloque(forma), 1))
                fid = nuevo
                c = lambda tool, **kw: engine.call(tool, flowsheet_id=nuevo, **kw)
                exportado = c('dwsim_flowsheet_get_xml')
                m = re.search(r'<SeparationSpecs>.*?</SeparationSpecs>|<SeparationSpecs />', exportado.get('xml', ''), re.S)
                r['xml_tras_recargar'] = m.group(0)[:2500] if m else None
                r['solve'] = c('dwsim_solve_run', timeout_s=30)
                r['S1'] = c('dwsim_stream_get_results', name='S1')
                r['S2'] = c('dwsim_stream_get_results', name='S2')
                r['SEP'] = c('dwsim_unitop_get_results', name='SEP')
            except Exception as error:
                r['error'] = str(error)
            finally:
                if fid:
                    try: engine.call('dwsim_flowsheet_close', flowsheet_id=fid)
                    except Exception: pass
            print(f"\n== {forma['nombre']}\n   error: {r.get('error')}\n   resuelto: {(r.get('solve') or {}).get('ok')}"
                  f"\n   specs tras recargar: {(r.get('xml_tras_recargar') or '')[:300]}", flush=True)
            for nombre in ('S1', 'S2'):
                if r.get(nombre):
                    txt = json.dumps(r[nombre], ensure_ascii=False)
                    mm = re.findall(r'"mass_flow[^"]*":\s*(?:\{[^}]*\}|[-0-9.eE]+)', txt)
                    print(f'   {nombre}: {mm[:3] or txt[:300]}', flush=True)
    salida = Path(args.output)
    salida.parent.mkdir(parents=True, exist_ok=True)
    salida.write_text(json.dumps(informe, ensure_ascii=False, indent=1), encoding='utf-8')
    print('\nGuardado en', salida)


if __name__ == '__main__':
    main()
