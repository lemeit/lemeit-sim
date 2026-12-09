"""Reactores cinéticos (CSTR y PFR) de SimProX Online.

El conector MCP de DWSIM solo crea reacciones de conversión y de equilibrio. Igual que las columnas (column.py),
la reacción cinética se completa en el XML del flowsheet exportado y se vuelve a cargar: no se modifica DWSIM ni el conector.
Ley de potencias con Arrhenius: r = A·exp(−Ea/RT)·Π Cᵢ^nᵢ, con C en mol/m³ y r en mol/(m³·s).
"""
import math
import xml.etree.ElementTree as ET

KINETIC_TYPES = ('CSTR', 'PFR')
KINETIC_PHASES = ('Liquid', 'Mixture')
CONC_UNIT = 'mol/m3'
RATE_UNIT = 'mol/[m3.s]'
MAX_ORDER = 5.0


class ReactorError(ValueError):
    pass


def is_kinetic(node):
    return isinstance(node, dict) and node.get('type') in KINETIC_TYPES


def _number(value, label, low, high):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not low <= value <= high:
        raise ReactorError(f'{label}: ingresá un valor entre {low:g} y {high:g}.')
    return float(value)


def validate_kinetic(node, name, compounds):
    """Valida los datos cinéticos y geométricos de un reactor CSTR o PFR."""
    orders = node.get('orders')
    if not isinstance(orders, dict) or set(orders) - set(compounds):
        raise ReactorError(f'{name}: los órdenes de reacción son inválidos.')
    for compound, order in orders.items(): _number(order, f'{name}: orden de {compound}', -MAX_ORDER, MAX_ORDER)
    stoich = node.get('stoichiometry') or {}
    if not any(orders.get(c) for c, v in stoich.items() if v < 0): raise ReactorError(f'{name}: algún reactivo debe tener orden de reacción distinto de cero.')
    _number(node.get('A'), f'{name}: factor preexponencial A', 1e-30, 1e30)
    _number(node.get('Ea_kJ_mol'), f'{name}: energía de activación (kJ/mol)', 0, 1000)
    if node.get('phase') not in KINETIC_PHASES: raise ReactorError(f'{name}: el reactor cinético admite reacción en fase líquida o mezcla.')
    if node['type'] == 'CSTR':
        _number(node.get('volume_m3'), f'{name}: volumen (m³)', 1e-6, 1e6)
    else:
        _number(node.get('length_m'), f'{name}: longitud (m)', 1e-3, 1e5)
        _number(node.get('diameter_m'), f'{name}: diámetro (m)', 1e-3, 100)
        tubes = node.get('tubes', 1)
        if isinstance(tubes, bool) or not isinstance(tubes, int) or not 1 <= tubes <= 10000: raise ReactorError(f'{name}: la cantidad de tubos debe ser un entero entre 1 y 10000.')


def volume_m3(node):
    if node['type'] == 'CSTR': return float(node['volume_m3'])
    return math.pi / 4 * float(node['diameter_m']) ** 2 * float(node['length_m']) * int(node.get('tubes', 1))


def reaction_patch(node):
    """Función que convierte la reacción de conversión provisoria en una reacción cinética de ley de potencias."""
    def apply(element):
        values = {'ReactionType': 'Kinetic', 'ReactionBasis': 'MolarConc', 'ConcUnit': CONC_UNIT, 'VelUnit': RATE_UNIT,
                  'ReactionKinetics': 'Expression', 'ReactionKinFwdType': 'Arrhenius', 'ReactionKinRevType': 'Arrhenius',
                  'A_Forward': repr(float(node['A'])), 'E_Forward': repr(float(node['Ea_kJ_mol']) * 1000), 'E_Forward_Unit': 'J/mol',
                  'A_Reverse': '0', 'E_Reverse': '0', 'Tmin': '0', 'Tmax': '5000'}
        for key, value in values.items():
            child = element.find(key)
            if child is None: raise ReactorError(f'El motor no exportó el campo {key} de la reacción.')
            child.text = value
        for compound in element.findall('./Compounds/Compound'):
            compound.set('DirectOrder', repr(float(node['orders'].get(compound.get('Name'), 0))))
            compound.set('ReverseOrder', '0')
    return apply


def reactor_patch(node):
    """Función que completa el volumen o la geometría del reactor exportado."""
    def apply(element):
        values = {'Volume': repr(volume_m3(node))}
        if node['type'] == 'PFR':
            values.update({'ReactorSizingType': 'Length', 'Length': repr(float(node['length_m'])), 'Diameter': repr(float(node['diameter_m'])), 'NumberOfTubes': str(int(node.get('tubes', 1)))})
        for key, value in values.items():
            child = element.find(key)
            if child is None: raise ReactorError(f'El motor no exportó el campo {key} del reactor.')
            child.text = value
    return apply


def apply_patches(xml_text, patches):
    """patches: {id_de_objeto: dict|callable} y {'reaction:ID': callable}. Devuelve el XML modificado."""
    root = ET.fromstring(xml_text)
    pending = dict(patches)
    targets = [(e, e.findtext('Name')) for e in root.iter('SimulationObject')] + [(e, 'reaction:' + (e.findtext('ID') or '')) for e in root.iterfind('./Reactions/Reaction')]
    for element, key in targets:
        if key not in pending: continue
        patch = pending.pop(key)
        if callable(patch): patch(element); continue
        for field, value in patch.items():
            child = element.find(field)
            if child is None: raise ReactorError(f'El motor no exportó el campo {field}.')
            child.text = value
    if pending: raise ReactorError('No se encontró en el proceso exportado un objeto que había que completar.')
    return ET.tostring(root, encoding='unicode')


def _property(unit, key, label, positive=False):
    try: value = float(unit['properties'][key]['value'])
    except (KeyError, TypeError, ValueError): raise ReactorError(f'El motor no informó {label}.')
    if not math.isfinite(value) or (positive and value <= 0): raise ReactorError(f'El motor devolvió un valor no válido para {label}.')
    return value


def read_kinetic(unit, node, feed, product):
    """Resumen del reactor: conversión del reactivo base, tiempo de residencia, volumen, calor y temperatura de salida."""
    base = node['base_compound']
    def moles(stream): return stream['molar_flow_mol_s'] * stream['phases'][0]['compounds'][base]['mole_fraction']
    fed = moles(feed)
    if fed <= 0: raise ReactorError(f'la alimentación no contiene {base}.')
    return {'conversion': 1 - moles(product) / fed, 'base_compound': base,
            'residence_time_s': _property(unit, 'Residence time', 'el tiempo de residencia', True), 'volume_m3': _property(unit, 'Volume', 'el volumen', True),
            'heat_kW': _property(unit, 'Heat load', 'el calor intercambiado'), 'outlet_C': _property(unit, 'Outlet Temperature', 'la temperatura de salida')}
