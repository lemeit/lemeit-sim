"""Evaporador de simple efecto (0.76.0) y dilución en el mezclador (0.77.0).

DWSIM 10.2.15 no trae un evaporador. El gateway lo arma por dentro con tres objetos nativos:
válvula (lleva la alimentación a la presión de operación) → calentador (aporta el calor) →
recipiente flash (separa vapor y concentrado). El recipiente lleva el nombre del evaporador,
así que sus salidas son las del equipo que dibuja el usuario: puerto 1 vapor, puerto 2 concentrado.

Modos:
- concentration: concentración final del concentrado (% másico de sólidos disueltos, todo lo que no es agua).
  Se resuelve en pasadas: con la alimentación calculada se despeja la fracción molar vaporizada
  suponiendo vapor de agua pura, y se vuelve a calcular. Al final se comprueba la concentración.
- evaporated: agua evaporada (kg/s), desde 0.77.0. Se resuelve con las mismas pasadas.
- duty: calor entregado a la solución (kW).
- temperature: temperatura de operación (°C).

Comprobado con el motor real (tools/probe_evaporador.py): NRTL trata la sal como soluto no volátil
y da la elevación del punto de ebullición de una solución ideal; Seawater IAPWS-08 la da bien
hasta ~11 % de sal. La válvula interna de DWSIM sube la presión sin avisar, por eso se exige
que la alimentación llegue a una presión mayor o igual que la de operación.

Dilución (0.77.0): un mezclador puede fijar la concentración de sólidos de su salida. Una de sus entradas,
una alimentación que elige el usuario (por lo general agua), queda con el caudal libre y se despeja del
balance de sólidos en las mismas pasadas: ṁ_d = (S − x·M) / (x − x_d).
"""
import copy
import math
import re

WATER = 'Water'
WATER_MW = 18.01528  # g/mol
EVAPORATOR_MODES = ('concentration', 'evaporated', 'duty', 'temperature')
PASS_MODES = ('concentration', 'evaporated')
CONCENTRATION_TOLERANCE_PCT = 0.05


class EvaporatorError(ValueError):
    pass


def is_evaporator(node):
    return isinstance(node, dict) and node.get('type') == 'Evaporator'


def internal_names(node):
    name = node['name']
    return {'valve': f'{name} · válvula', 'heater': f'{name} · calentador', 'expanded': f'{name} · a presión de operación',
            'heated': f'{name} · calentada', 'heat': f'{name} · calor'}


def _number(value, label, low, high):
    if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value) or not low <= value <= high:
        raise EvaporatorError(f'{label}: ingresá un número entre {low:g} y {high:g}.')
    return value


def validate_evaporator(node, compounds):
    name = node['name']
    if WATER not in compounds:
        raise EvaporatorError(f'{name}: el evaporador concentra soluciones acuosas; agregá agua (Water) a los compuestos.')
    _number(node.get('pressure_kPa'), name + ': presión de operación (kPa)', 0.7, 20000)
    mode = node.get('calc_mode', 'concentration')
    if mode not in EVAPORATOR_MODES: raise EvaporatorError(f'{name}: modo de cálculo inválido.')
    if mode == 'concentration':
        if len(compounds) < 2:
            raise EvaporatorError(f'{name}: para fijar la concentración final hace falta un soluto además del agua.')
        _number(node.get('concentrate_pct'), name + ': concentración final de sólidos (%)', 0.01, 99.9)
    elif mode == 'evaporated': _number(node.get('evaporated_kg_s'), name + ': agua evaporada (kg/s)', 0.000001, 1000000)
    elif mode == 'duty': _number(node.get('duty_kW'), name + ': calor entregado (kW)', 0.000001, 1000000)
    else: _number(node.get('outlet_C'), name + ': temperatura de operación (°C)', 1, 370)


def heater_properties(node):
    mode = node.get('calc_mode', 'concentration')
    if mode == 'duty': return {'CalcMode': 'HeatAdded', 'DeltaQ': node['duty_kW']}
    if mode == 'temperature': return {'CalcMode': 'OutletTemperature', 'OutletTemperature': node['outlet_C'] + 273.15}
    return {'CalcMode': 'OutletVaporFraction', 'OutletVaporFraction': node.get('_vapor_fraction', 0.0)}


def valve_properties(node):
    # PROP_VA_2 está en bar en el adaptador MCP (verificado con tools/probe_servicios_059.py).
    return {'CalcMode': 'OutletPressure', 'PROP_VA_2': node['pressure_kPa'] / 100}


def solids_fraction(stream):
    """Fracción másica de todo lo que no es agua (sólidos disueltos) en la mezcla global de la corriente."""
    mixture = stream['phases'][0]
    water = mixture['compounds'].get(WATER, {}).get('mass_fraction', 0.0)
    return 1.0 - water


def required_vapor_fraction(feed, target_pct, name):
    mass, moles = feed['mass_flow_kg_s'], feed['molar_flow_mol_s']
    if not (mass > 0 and moles > 0): raise EvaporatorError(f'{name}: la alimentación no tiene caudal.')
    solids = solids_fraction(feed)
    if solids <= 1e-9: raise EvaporatorError(f'{name}: la alimentación no trae sólidos disueltos; no hay nada que concentrar.')
    target = target_pct / 100
    if target <= solids + 1e-9:
        raise EvaporatorError(f'{name}: la concentración final ({target_pct:g} %) debe superar la de la alimentación ({solids * 100:.4g} %).')
    evaporated_kg_s = mass - mass * solids / target
    water_kg_s = mass * (1 - solids)
    if evaporated_kg_s >= water_kg_s: raise EvaporatorError(f'{name}: la concentración pedida exige evaporar más agua de la que entra.')
    vapor_fraction = evaporated_kg_s * 1000 / WATER_MW / moles
    if not 0 < vapor_fraction < 1: raise EvaporatorError(f'{name}: la concentración pedida no es alcanzable con esta alimentación.')
    return vapor_fraction


def evaporated_vapor_fraction(feed, evaporated_kg_s, name):
    mass, moles = feed['mass_flow_kg_s'], feed['molar_flow_mol_s']
    if not (mass > 0 and moles > 0): raise EvaporatorError(f'{name}: la alimentación no tiene caudal.')
    water_kg_s = mass * (1 - solids_fraction(feed))
    if evaporated_kg_s >= water_kg_s - 1e-12:
        raise EvaporatorError(f'{name}: se piden {evaporated_kg_s:.4g} kg/s de agua evaporada, pero la alimentación trae {water_kg_s:.4g} kg/s de agua.')
    return evaporated_kg_s * 1000 / WATER_MW / moles


def _vapor_target(node, feed):
    if node.get('calc_mode', 'concentration') == 'evaporated': return evaporated_vapor_fraction(feed, node['evaporated_kg_s'], node['name'])
    return required_vapor_fraction(feed, node['concentrate_pct'], node['name'])


def is_diluting(node):
    return isinstance(node, dict) and node.get('type') == 'Mixer' and bool(node.get('dilute_with'))


def validate_dilution(node, graph, compounds):
    name = node['name']
    if WATER not in compounds or len(compounds) < 2:
        raise EvaporatorError(f'{name}: la dilución fija la concentración de sólidos disueltos; hacen falta agua (Water) y un soluto.')
    diluent = node['dilute_with']
    feeds = {e['from'] for e in graph['edges'] if e['to'] == node['id']}
    stream = next((n for n in graph['nodes'] if n['id'] == diluent), None)
    if diluent not in feeds or not stream or stream.get('type') != 'MaterialStream' or any(e['to'] == diluent for e in graph['edges']):
        raise EvaporatorError(f'{name}: el agua de dilución debe ser una alimentación conectada a este mezclador.')
    if len(feeds) < 2: raise EvaporatorError(f'{name}: para diluir hace falta otra entrada además del agua de dilución.')
    _number(node.get('dilute_pct'), name + ': concentración de salida de sólidos (%)', 0.01, 99.9)


def dilution_flow(node, graph, streams):
    """Caudal másico del agua de dilución que deja la salida del mezclador en la concentración pedida."""
    name, target = node['name'], node['dilute_pct'] / 100
    others = [streams[e['from']] for e in graph['edges'] if e['to'] == node['id'] and e['from'] != node['dilute_with']]
    mass = sum(s['mass_flow_kg_s'] for s in others)
    solids = sum(s['mass_flow_kg_s'] * solids_fraction(s) for s in others)
    diluent = solids_fraction(streams[node['dilute_with']])
    if not mass > 0: raise EvaporatorError(f'{name}: las otras entradas no tienen caudal.')
    mixed = solids / mass
    if not diluent + 1e-9 < target < mixed - 1e-9:
        raise EvaporatorError(f'{name}: la concentración de salida ({target * 100:g} %) debe quedar entre la del agua de dilución '
                              f'({diluent * 100:.4g} %) y la de las otras entradas juntas ({mixed * 100:.4g} %).')
    return (solids - target * mass) / (target - diluent)


def dilution_summary(node, graph, streams):
    outlet = streams[next(e['to'] for e in graph['edges'] if e['from'] == node['id'])]
    return {'diluent_id': node['dilute_with'], 'water_kg_s': streams[node['dilute_with']]['mass_flow_kg_s'],
            'outlet_solids_pct': solids_fraction(outlet) * 100, 'target_pct': node['dilute_pct']}


def feed_id(graph, node):
    return next(e['from'] for e in graph['edges'] if e['to'] == node['id'])


def _pass_evaporator(node):
    return is_evaporator(node) and node.get('calc_mode', 'concentration') in PASS_MODES


def needs_passes(graph):
    return not graph.get('_evaporator_pass') and any(_pass_evaporator(n) or is_diluting(n) for n in graph['nodes'])


def solve_concentration(graph, run):
    """Calcula en pasadas hasta que no cambian la fracción vaporizada de los evaporadores con concentración o agua
    evaporada fijadas, ni el caudal del agua de dilución de los mezcladores que diluyen.

    Cada equipo depende solo de lo que tiene aguas arriba: tras la pasada k quedan exactos los k primeros
    de una cadena, así que alcanzan len(pendientes) + 1 pasadas.
    """
    opened = copy.deepcopy(graph)
    opened['_evaporator_pass'] = True
    nodes = {n['id']: n for n in opened['nodes']}
    evaporators = [n for n in opened['nodes'] if _pass_evaporator(n)]
    mixers = [n for n in opened['nodes'] if is_diluting(n)]
    for node in evaporators: node['_vapor_fraction'] = 0.0
    for node in mixers:
        diluent = nodes[node['dilute_with']]
        if diluent.get('flow_basis', 'mass') != 'mass':
            # Se arranca con caudal másico; el valor inicial no importa porque se despeja en la primera pasada.
            diluent['flow_basis'] = 'mass'
            diluent['mass_flow'] = 1.0
    for _ in range(len(evaporators) + len(mixers) + 2):
        result = run(opened)
        changed = False
        for node in evaporators:
            vapor_fraction = _vapor_target(node, result['streams'][feed_id(opened, node)])
            if abs(vapor_fraction - node['_vapor_fraction']) > 1e-10:
                node['_vapor_fraction'], changed = vapor_fraction, True
        deferred = None
        for node in mixers:
            # Aguas arriba puede haber un equipo que todavía no llegó a su valor: el error se informa solo si nada cambió.
            try: flow = dilution_flow(node, opened, result['streams'])
            except EvaporatorError as error:
                deferred = deferred or error
                continue
            diluent = nodes[node['dilute_with']]
            if abs(flow - diluent['mass_flow']) > 1e-10 * max(1.0, flow):
                diluent['mass_flow'], changed = flow, True
        if deferred and not changed: raise deferred
        if not changed:
            for node in evaporators:
                summary = result['equipment'][node['id']].get('evaporator', {})
                if node.get('calc_mode', 'concentration') == 'evaporated':
                    reached = summary.get('vapor_kg_s')
                    if reached is None or abs(reached - node['evaporated_kg_s']) > 1e-4 * max(1.0, node['evaporated_kg_s']):
                        raise EvaporatorError(f"{node['name']}: el motor no evaporó el agua pedida ({node['evaporated_kg_s']:g} kg/s); "
                                              'revisá que el agua sea el único compuesto volátil de la solución.')
                    continue
                reached = summary.get('concentrate_solids_pct')
                if reached is None or abs(reached - node['concentrate_pct']) > CONCENTRATION_TOLERANCE_PCT:
                    raise EvaporatorError(f"{node['name']}: el motor no alcanzó la concentración pedida ({node['concentrate_pct']:g} %); "
                                          'revisá que el agua sea el único compuesto volátil de la solución.')
            for node in mixers:
                summary = dilution_summary(node, opened, result['streams'])
                if abs(summary['outlet_solids_pct'] - node['dilute_pct']) > CONCENTRATION_TOLERANCE_PCT:
                    raise EvaporatorError(f"{node['name']}: el motor no alcanzó la concentración de salida pedida ({node['dilute_pct']:g} %).")
                result['equipment'].setdefault(node['id'], {})['dilution'] = summary
            return result
    raise EvaporatorError('Los evaporadores y diluciones en serie no se estabilizaron; revisá las concentraciones pedidas.')


def saturation_temperature_C(pressure_Pa):
    """Temperatura de saturación del agua pura, IAPWS-IF97 región 4 (ecuación inversa), válida 611 Pa – 22,064 MPa."""
    if not 611.213 <= pressure_Pa <= 22.064e6: return None
    n = (0.11670521452767e4, -0.72421316703206e6, -0.17073846940092e2, 0.12020824702470e5, -0.32325550322333e7,
         0.14915108613530e2, -0.48232657361591e4, 0.40511340542057e6, -0.23855557567849, 0.65017534844798e3)
    beta = (pressure_Pa / 1e6) ** 0.25
    e = beta ** 2 + n[2] * beta + n[5]
    f = n[0] * beta ** 2 + n[3] * beta + n[6]
    g = n[1] * beta ** 2 + n[4] * beta + n[7]
    d = 2 * g / (-f - math.sqrt(f ** 2 - 4 * e * g))
    return (n[9] + d - math.sqrt((n[9] + d) ** 2 - 4 * (n[8] + n[9] * d))) / 2 - 273.15


def summary(node, feed, vapor, concentrate):
    """Lectura pedagógica del evaporador a partir de las corrientes que calculó el motor."""
    name = node['name']
    operating_Pa = node['pressure_kPa'] * 1000
    if feed['pressure_Pa'] < operating_Pa - 1:
        raise EvaporatorError(f"{name}: la alimentación llega a {feed['pressure_Pa'] / 1000:.4g} kPa, menos que la presión de operación "
                              f"({node['pressure_kPa']:g} kPa). Bajá la presión de operación o agregá una bomba antes.")
    if not concentrate['mass_flow_kg_s'] > 1e-9:
        raise EvaporatorError(f'{name}: se evaporó toda la solución y no queda concentrado. Reducí el calor o la temperatura.')
    heat = (vapor['mass_flow_kg_s'] * vapor['phases'][0]['enthalpy_kJ_kg'] + concentrate['mass_flow_kg_s'] * concentrate['phases'][0]['enthalpy_kJ_kg']
            - feed['mass_flow_kg_s'] * feed['phases'][0]['enthalpy_kJ_kg'])
    temperature = concentrate['temperature_K'] - 273.15
    boiling_water = saturation_temperature_C(concentrate['pressure_Pa'])
    boiling = vapor['mass_flow_kg_s'] > 1e-9
    return {'pressure_kPa': concentrate['pressure_Pa'] / 1000, 'temperature_C': temperature,
            'vapor_kg_s': vapor['mass_flow_kg_s'], 'concentrate_kg_s': concentrate['mass_flow_kg_s'],
            'feed_solids_pct': solids_fraction(feed) * 100, 'concentrate_solids_pct': solids_fraction(concentrate) * 100,
            'heat_kW': heat, 'water_boiling_C': boiling_water,
            'boiling_point_rise_K': temperature - boiling_water if boiling and boiling_water is not None else None}


FLASH_TOLERANCE = '1E-08'
_FLASH_TOLERANCE = re.compile(r'(<Setting Name="P[HT]Flash_(?:External|Internal)_Loop_Tolerance" Value=")[^"]*(")')


def tighten_flash(xml_text, _patches=None):
    """Lleva las tolerancias del flash PH/PT de 1e-4 (valor de DWSIM) a 1e-8.

    Con sólidos disueltos de masa molar alta (sacarosa) la tolerancia de fábrica deja residuos de masa de ~1e-5 kg/s
    y errores de 0,2 % en el calor; con 1e-8 el balance cierra en ~1e-11 (tools/probe_evaporador.py).
    """
    patched, count = _FLASH_TOLERANCE.subn(r'\g<1>' + FLASH_TOLERANCE + r'\g<2>', xml_text)
    if not count: raise EvaporatorError('El motor no exportó la configuración del equilibrio de fases.')
    return patched
