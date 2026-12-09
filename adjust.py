"""Bloques lógicos «Ajuste» (0.62) y «Especificación» (0.62.1).

Ajuste: varía una variable de entrada hasta que otra alcance un valor objetivo.
Especificación: obliga a una variable dependiente a cumplir y = a·x + b, con x leída de otra variable.

DWSIM tiene un bloque Adjust, pero el conector MCP 10.2.15 no permite indicar qué variable
manipula ni cuál controla. SimProX resuelve el ajuste con un lazo de secante acotado que
vuelve a calcular el proceso completo con el motor real en cada iteración. El bloque no es
un equipo físico: no tiene puertos ni conexiones y no llega al motor.
"""
import copy
import math
import time

ADJUST_MAX_ITERATIONS = 30
ADJUST_MAX_BLOCKS = 4
ADJUST_TIME_LIMIT_S = 45


class AdjustError(ValueError):
    pass


# Campo del proceso (en las unidades del editor) -> cómo se llama y cuándo lo lee el motor.
def _heater_fields(node):
    mode = node.get('calc_mode', 'temperature')
    return {'temperature': ['outlet_C'], 'duty': ['duty_kW'], 'delta_t': ['delta_t_K']}.get(mode, [])


def _splitter_fields(node):
    mode = node.get('split_mode', 'ratio')
    return {'ratio': ['split'], 'mass_flow': ['outlet1_mass_kg_s'], 'molar_flow': ['outlet1_mol_s']}.get(mode, [])


def _valve_fields(node):
    mode = node.get('calc_mode', 'outlet_pressure')
    return {'outlet_pressure': ['outlet_pressure_kPa'], 'delta_p': ['delta_p_kPa'], 'kv': ['kv', 'opening_pct']}.get(mode, [])


def _machine_fields(node):
    mode = node.get('calc_mode', 'outlet_pressure')
    fields = {'outlet_pressure': ['outlet_pressure_kPa'], 'delta_p': ['delta_p_kPa'],
              'pressure_ratio': ['pressure_ratio'], 'power': ['power_kW']}.get(mode, [])
    return fields + ['efficiency_pct']


def _exchanger_fields(node):
    mode = node.get('calc_mode', 'duty')
    return {'duty': ['heat_duty_kW'], 'hot_out': ['hot_out_C'], 'cold_out': ['cold_out_C'],
            'ua': ['area_m2', 'u_W_m2K']}.get(mode, [])


def _reactor_fields(node):
    fields = ['conversion'] if node.get('type') == 'ConversionReactor' else []
    return fields + (['outlet_C'] if node.get('thermal_mode', 'temperature') == 'temperature' else [])


def manipulable_fields(node, is_feed):
    """Campos que el motor lee hoy en este objeto y que un ajuste puede variar."""
    kind = node.get('type')
    if kind == 'MaterialStream':
        if not is_feed: return []
        spec = node.get('flash_spec', 'TP')
        fields = []
        if spec in ('TP', 'TV'): fields.append('temperature_C')
        if spec != 'TV': fields.append('pressure_kPa')
        fields.append('mass_flow' if node.get('flow_basis', 'mass') == 'mass' else 'molar_flow')
        return fields
    if kind in ('Heater', 'Cooler'): return _heater_fields(node)
    if kind == 'Splitter': return _splitter_fields(node)
    if kind == 'Valve': return _valve_fields(node)
    if kind in ('Pump', 'Compressor', 'Expander'): return _machine_fields(node)
    if kind == 'HeatExchanger': return _exchanger_fields(node)
    if kind in ('ConversionReactor', 'EquilibriumReactor'): return _reactor_fields(node)
    return []


FIELD_LABELS = {
    'temperature_C': ('Temperatura', '°C'), 'pressure_kPa': ('Presión', 'kPa'), 'mass_flow': ('Caudal másico', 'kg/s'),
    'molar_flow': ('Caudal molar', 'mol/s'), 'outlet_C': ('Temperatura de salida', '°C'), 'duty_kW': ('Calor', 'kW'),
    'delta_t_K': ('Variación de temperatura', 'K'), 'split': ('Fracción a la salida 1', ''),
    'outlet1_mass_kg_s': ('Caudal másico de la salida 1', 'kg/s'), 'outlet1_mol_s': ('Caudal molar de la salida 1', 'mol/s'),
    'outlet_pressure_kPa': ('Presión de salida', 'kPa'), 'delta_p_kPa': ('Caída o aumento de presión', 'kPa'),
    'kv': ('Coeficiente Kv', ''), 'opening_pct': ('Apertura', '%'), 'pressure_ratio': ('Relación de presiones', ''),
    'power_kW': ('Potencia', 'kW'), 'efficiency_pct': ('Eficiencia', '%'), 'heat_duty_kW': ('Calor intercambiado', 'kW'),
    'hot_out_C': ('Salida caliente', '°C'), 'cold_out_C': ('Salida fría', '°C'), 'area_m2': ('Área', 'm²'),
    'u_W_m2K': ('Coeficiente global U', 'W/m²K'), 'conversion': ('Conversión', '%'),
}

CONTROLLED_STREAM = {
    'temperature_C': ('Temperatura', '°C'), 'pressure_kPa': ('Presión', 'kPa'), 'mass_flow_kg_s': ('Caudal másico', 'kg/s'),
    'molar_flow_mol_s': ('Caudal molar', 'mol/s'), 'vapor_fraction': ('Fracción de vapor', ''),
}
CONTROLLED_EQUIPMENT = {'energy_to_fluid_kW': ('Energía neta al fluido', 'kW')}


LOGIC_TYPES = ('Adjust', 'Spec')


def is_adjust(node):
    return isinstance(node, dict) and node.get('type') in LOGIC_TYPES


def split_adjusts(graph):
    """Devuelve (proceso sin bloques de ajuste, lista de bloques). No modifica el original."""
    nodes = graph.get('nodes') if isinstance(graph, dict) else None
    if not isinstance(nodes, list) or not any(is_adjust(n) for n in nodes): return graph, []
    plain = dict(graph)
    plain['nodes'] = [n for n in nodes if not is_adjust(n)]
    return plain, [n for n in nodes if is_adjust(n)]


def _finite(value, label, low=-math.inf, high=math.inf):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not low <= value <= high:
        raise AdjustError(f'{label}: ingresá un número válido.')
    return float(value)


def validate_adjusts(plain, adjusts):
    """Comprueba que cada bloque apunte a objetos y variables que existen y que el motor lee."""
    if len(adjusts) > ADJUST_MAX_BLOCKS:
        raise AdjustError(f'Usá como máximo {ADJUST_MAX_BLOCKS} ajustes por proceso.')
    by_id = {n['id']: n for n in plain['nodes'] if isinstance(n, dict) and 'id' in n}
    fed = {e.get('to') for e in plain.get('edges', []) if isinstance(e, dict)}
    seen_manipulated = set()
    compounds = plain.get('compounds', [])
    for block in adjusts:
        spec = block.get('type') == 'Spec'
        name = block.get('name') or ('Especificación' if spec else 'Ajuste')
        manipulated = by_id.get(block.get('manipulated_node'))
        controlled = by_id.get(block.get('controlled_node'))
        if not manipulated: raise AdjustError(f'{name}: elegí el objeto cuya variable se ajusta.')
        if not controlled: raise AdjustError(f'{name}: elegí el objeto cuya variable se controla.')
        field = block.get('manipulated_field')
        allowed = manipulable_fields(manipulated, manipulated['id'] not in fed)
        if field not in allowed:
            hint = ', '.join(FIELD_LABELS[f][0] for f in allowed) or 'ninguna en este objeto'
            raise AdjustError(f'{name}: {manipulated["name"]} no usa «{FIELD_LABELS.get(field, (field,))[0]}» con sus especificaciones actuales. Variables que puede ajustar: {hint}.')
        key = (manipulated['id'], field)
        if key in seen_manipulated: raise AdjustError(f'{name}: otro ajuste ya varía la misma variable.')
        seen_manipulated.add(key)
        quantity = block.get('controlled_quantity')
        if controlled['type'] == 'MaterialStream':
            valid = quantity in CONTROLLED_STREAM or (isinstance(quantity, str) and quantity.startswith('mass_fraction:') and quantity.split(':', 1)[1] in compounds)
        elif controlled['type'] == 'EnergyStream': valid = False
        else: valid = quantity in CONTROLLED_EQUIPMENT
        if not valid: raise AdjustError(f'{name}: la variable controlada no corresponde a {controlled["name"]}.')
        if manipulated is controlled and field and quantity == field: raise AdjustError(f'{name}: la variable ajustada no puede ser la controlada.')
        if spec:
            _finite(block.get('slope'), f'{name}: pendiente a')
            _finite(block.get('intercept'), f'{name}: ordenada b')
        else:
            _finite(block.get('target'), f'{name}: valor objetivo')
        low = _finite(block.get('min'), f'{name}: mínimo')
        high = _finite(block.get('max'), f'{name}: máximo')
        if not low < high: raise AdjustError(f'{name}: el mínimo debe ser menor que el máximo.')
        tolerance = _finite(block.get('tolerance', 1e-3), f'{name}: tolerancia', 1e-9, 1e6)
        if tolerance <= 0: raise AdjustError(f'{name}: la tolerancia debe ser positiva.')
        iterations = block.get('max_iterations', 20)
        if type(iterations) is not int or not 3 <= iterations <= ADJUST_MAX_ITERATIONS:
            raise AdjustError(f'{name}: las iteraciones deben estar entre 3 y {ADJUST_MAX_ITERATIONS}.')
        del low, high, tolerance


def read_controlled(result, node, quantity):
    """Lee la variable controlada del resultado habitual de simulate()."""
    if node['type'] == 'MaterialStream':
        stream = result['streams'][node['id']]
        if quantity == 'temperature_C': value = stream['temperature_K'] - 273.15
        elif quantity == 'pressure_kPa': value = stream['pressure_Pa'] / 1000
        elif quantity == 'mass_flow_kg_s': value = stream['mass_flow_kg_s']
        elif quantity == 'molar_flow_mol_s': value = stream['molar_flow_mol_s']
        elif quantity == 'vapor_fraction':
            value = next((p.get('fraction', 0) for p in stream['phases'] if p.get('name') == 'Vapor'), 0.0)
        else: value = stream['phases'][0]['compounds'][quantity.split(':', 1)[1]]['mass_fraction']
    else:
        check = next((c for c in result['balances'] if c['id'] == node['id']), None)
        if check is None: raise AdjustError('El motor no informó la energía de ' + node['name'] + '.')
        value = check['heat_to_fluid_kW']
    if not isinstance(value, (int, float)) or not math.isfinite(value):
        raise AdjustError('El motor devolvió un valor no finito para la variable controlada.')
    return float(value)


def _solve_block(block, graph, node, controlled, solve_open, deadline):
    field = block['manipulated_field']
    spec = block.get('type') == 'Spec'
    target = 0.0 if spec else float(block['target'])
    slope, intercept = (float(block['slope']), float(block['intercept'])) if spec else (0.0, 0.0)
    low, high = float(block['min']), float(block['max'])
    tolerance = float(block.get('tolerance', 1e-3))
    max_iterations = int(block.get('max_iterations', 20))
    history = []
    last_result = {}

    def evaluate(x):
        if time.monotonic() > deadline: raise AdjustError(f'{block["name"]}: el ajuste superó el tiempo disponible.')
        trial = copy.deepcopy(graph)
        next(n for n in trial['nodes'] if n['id'] == node['id'])[field] = x
        result = solve_open(trial)
        last_result.clear(); last_result.update(result)
        y = read_controlled(result, controlled, block['controlled_quantity'])
        error = x - (slope * y + intercept) if spec else y - target
        history.append({'iteration': len(history) + 1, 'value': x, 'controlled': y, 'error': error})
        return error

    current = node.get(field)
    start = _finite(current, f'{block["name"]}: el valor inicial de {FIELD_LABELS[field][0]}', -math.inf, math.inf)
    x0 = min(max(start, low), high)
    f0 = evaluate(x0)
    x1, f1 = x0, f0
    if abs(f0) > tolerance:
        step = 0.05 * (abs(x0) or (high - low) * 0.1)
        x1 = x0 + step if x0 + step <= high else x0 - step
        x1 = min(max(x1, low), high)
        f1 = evaluate(x1)
        for _ in range(max_iterations - 2):
            if abs(f1) <= tolerance: break
            if f1 == f0:
                raise AdjustError(f'{block["name"]}: la variable controlada no responde a {FIELD_LABELS[field][0]} en el entorno de {x1:.6g}.')
            x2 = min(max(x1 - f1 * (x1 - x0) / (f1 - f0), low), high)
            if x2 == x1:
                raise AdjustError(f'{block["name"]}: el objetivo no se alcanza dentro de los límites ({low:g} a {high:g}).')
            x0, f0, x1 = x1, f1, x2
            f1 = evaluate(x1)
    if abs(f1) > tolerance:
        raise AdjustError(f'{block["name"]}: no convergió en {max_iterations} iteraciones (error final {f1:.4g}).')
    label, unit = FIELD_LABELS[field]
    final_y = history[-1]['controlled']
    report = {'id': block['id'], 'name': block['name'], 'kind': 'spec' if spec else 'adjust', 'converged': True, 'iterations': len(history), 'tolerance': tolerance,
              'manipulated': {'node': node['id'], 'name': node['name'], 'field': field, 'label': label, 'unit': unit, 'start': start, 'value': x1},
              'controlled': {'node': controlled['id'], 'name': controlled['name'], 'quantity': block['controlled_quantity'],
                             'target': slope * final_y + intercept if spec else target, 'value': final_y if spec else target + f1},
              'history': history}
    if spec: report['relation'] = {'slope': slope, 'intercept': intercept}
    return report, dict(last_result)


def solve_adjusts(graph, solve_open):
    """Resuelve los ajustes del proceso. solve_open(proceso_sin_bloques) usa el motor real."""
    plain, blocks = split_adjusts(graph)
    validate_adjusts(plain, blocks)
    deadline = time.monotonic() + ADJUST_TIME_LIMIT_S
    working = copy.deepcopy(plain)
    reports, result = {}, None
    for _ in range(3):
        stable = True
        for block in blocks:
            by_id = {n['id']: n for n in working['nodes']}
            node, controlled = by_id[block['manipulated_node']], by_id[block['controlled_node']]
            before = node.get(block['manipulated_field'])
            report, result = _solve_block(block, working, node, controlled, solve_open, deadline)
            node[block['manipulated_field']] = report['manipulated']['value']
            if report['iterations'] > 1 or before != report['manipulated']['value']: stable = False
            previous = reports.get(block['id'])
            if previous: report['iterations'] += previous['iterations']; report['history'] = previous['history'] + report['history']; report['manipulated']['start'] = previous['manipulated']['start']
            reports[block['id']] = report
        if stable or len(blocks) == 1: break
    ordered = [reports[b['id']] for b in blocks]
    result['adjusts'] = ordered
    result['elapsed_s'] = round(float(result.get('elapsed_s', 0)), 2)
    return result
