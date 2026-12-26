"""Puerta local, acotada, entre el editor pedagógico y DWSIM MCP. Python 3.11+."""
import argparse
from column import ColumnError, column_values, is_rigorous, is_shortcut, read_rigorous, read_summary, reload_with_patches, rigorous_patch, validate_rigorous, validate_shortcut
from reactor import KINETIC_TYPES, ReactorError, apply_patches, is_kinetic, reaction_patch, read_kinetic, reactor_patch, validate_kinetic
from crystallizer import CrystallizerError, crystal_state, is_crystallizer, reference_name as crystal_reference_name, properties as crystallizer_properties, summary as crystallizer_summary, validate_crystallizer
from separator import SeparatorError, find_object_id as find_separator_id, apply_patches as apply_separator_patches, is_separator, separator_patch, summary as separator_summary, validate_separator
from adjust import AdjustError, is_adjust, solve_adjusts, split_adjusts, validate_adjusts
from evaporator import EvaporatorError, heater_properties as evaporator_heater, internal_names as evaporator_parts, is_evaporator, needs_passes as evaporator_needs_passes, solve_concentration as solve_evaporators, summary as evaporator_summary, tighten_flash, validate_dilution, validate_evaporator, valve_properties as evaporator_valve
from dynamic_tank_mcp import capabilities as dynamic_capabilities, run_tank as run_real_tank, DynamicInputError
import copy
import hmac
import unicodedata
import json
import math
import os
import re
import select
import socket
import subprocess
import sys
import threading
import time
from collections import deque
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from recycle import simple_recycle_shape, solve_simple_recycle, solve_general_recycle, find_tear_edges, RecycleError

ROOT = Path(__file__).resolve().parent
GATEWAY_STARTED_AT = time.time()
GATEWAY_VERSION = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version']
DESKTOP_CAPABILITIES_LOCK = threading.Lock()
LOCK = threading.Lock()  # El motor tiene estado global: serializar una simulación completa.
REACTORS = {'ConversionReactor', 'EquilibriumReactor'}
REACTIVE = REACTORS | set(KINETIC_TYPES)
KINDS = {'MaterialStream', 'EnergyStream', 'Mixer', 'Splitter', 'Heater', 'Cooler', 'Separator', 'Pump', 'Compressor', 'Expander', 'Tank', 'Valve', 'HeatExchanger', 'ShortcutColumn', 'RigorousColumn', 'Evaporator', 'ComponentSeparator', 'Crystallizer'} | REACTIVE
MODELS = ['Steam Tables (IAPWS-IF97)', "Raoult's Law", 'NRTL', 'Peng-Robinson (PR)', 'Soave-Redlich-Kwong (SRK)', 'UNIQUAC', 'UNIFAC', 'Modified UNIFAC (Dortmund)', 'Modified UNIFAC (NIST)', 'Wilson', 'Peng-Robinson 1978 (PR78)', 'Peng-Robinson / Lee-Kesler (PR/LK)', 'Lee-Kesler-Plöcker', 'Chao-Seader', 'Grayson-Streed', 'CoolProp', 'Seawater IAPWS-08', 'PC-SAFT (with Association Support) (.NET Code)']


class InputError(ValueError):
    pass


class Engine:
    def __init__(self, engine_root):
        self.root = Path(engine_root)
        self.catalog = None

    def rpc(self, method, params=None):
        token = (self.root / 'local-token.txt').read_text(encoding='utf-8-sig').strip()
        request = urllib.request.Request('http://localhost:5901/mcp',
            data=json.dumps({'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params or {}}).encode(),
            headers={'Content-Type': 'application/json', 'X-MCP-Token': token})
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                payload = json.load(response)
        except urllib.error.HTTPError as exc:
            raise RuntimeError('DWSIM rechazó la conexión. Revisá la credencial local del motor.') from exc
        except (OSError, TimeoutError) as exc:
            raise RuntimeError('No se pudo conectar con DWSIM. Iniciá start-server.ps1 y volvé a intentar.') from exc
        if 'error' in payload:
            raise RuntimeError(payload['error'].get('message', 'Error del motor'))
        return payload['result']

    def call(self, tool, **arguments):
        result = self.rpc('tools/call', {'name': tool, 'arguments': arguments})
        if result.get('isError'):
            message = ' '.join(x.get('text', '') for x in result.get('content', []))
            raise InputError(message or 'DWSIM no pudo completar la operación.')
        for block in result.get('content', []):
            if block.get('type') == 'text':
                return json.loads(block['text'])
        raise RuntimeError('Respuesta inesperada del motor.')

    def get_catalog(self):
        if self.catalog is None:
            compounds = self.call('dwsim_thermo_list_compounds')
            fid = self.call('dwsim_flowsheet_create', name='Catálogo del editor')['flowsheet_id']
            try:
                packages = self.call('dwsim_thermo_list_property_packages', flowsheet_id=fid)['property_packages']
            finally:
                self.call('dwsim_flowsheet_close', flowsheet_id=fid)
            names = [c for c in compounds['compounds'] if c.strip()]
            self.catalog = {'compounds': names, 'models': [p for p in MODELS if p in packages],
                            'engine': 'DWSIM 10.2.15', 'compound_count': len(names)}
        return self.catalog


class RemoteMcpEngine(Engine):
    """Conecta al servicio MCP HTTP de Debian sin iniciar otro proceso."""
    def __init__(self, token_file, url='http://127.0.0.1:5901/mcp'):
        super().__init__(Path(token_file).parent)
        self.token_file = Path(token_file)
        self.url = url
        self.token = self.token_file.read_text(encoding='utf-8').strip()
        if not self.token:
            raise RuntimeError('El token local del motor está vacío.')

    def rpc(self, method, params=None):
        data = json.dumps({'jsonrpc': '2.0', 'id': 1,
                           'method': method, 'params': params or {}}).encode()
        request = urllib.request.Request(
            self.url, data=data,
            headers={'Content-Type': 'application/json', 'X-MCP-Token': self.token})
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                payload = json.load(response)
        except urllib.error.HTTPError as exc:
            raise RuntimeError(f'DWSIM MCP HTTP rechazó la consulta ({exc.code}).') from exc
        except (OSError, TimeoutError) as exc:
            raise RuntimeError('DWSIM MCP local no responde.') from exc
        if 'error' in payload:
            raise InputError(payload['error'].get('message', 'Error de DWSIM MCP'))
        return payload['result']


def local_engine_executable(root):
    root = Path(root)
    return root / 'dwsim-mcp' if sys.platform == 'linux' else root / 'server' / 'dwsim-mcp.exe'


TIMEOUT_HINT = ' Si el proceso tiene una columna rigurosa, probá con menos etapas o con menos reflujo.'
JOB_LIMIT_S = 45  # límite total de un trabajo del motor; las herramientas de validación pueden subirlo para medir


class IsolatedEngine(Engine):
    """Un proceso de DWSIM por trabajo, sin puerto HTTP y con límite total real."""
    def __enter__(self):
        executable = local_engine_executable(self.root)
        if not executable.is_file(): raise RuntimeError('Falta el ejecutable local del motor DWSIM.')
        command = [str(executable), '--stdio']
        if sys.platform == 'linux':
            launcher = ROOT / 'desktop' / 'dwsim-child.py'
            command = [sys.executable, '-B', str(launcher), str(os.getpid()), *command]
        self.process = subprocess.Popen(command, cwd=executable.parent,
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        self.timer = threading.Timer(JOB_LIMIT_S, self.process.kill)
        self.timer.daemon = True
        self.timer.start()
        return self

    def rpc(self, method, params=None):
        body = {'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params or {}}
        try:
            self.process.stdin.write((json.dumps(body) + '\n').encode('utf-8'))
            self.process.stdin.flush()
            line = self.process.stdout.readline()
        except (OSError, ValueError) as exc:
            raise RuntimeError(f'El trabajo terminó o alcanzó su tiempo máximo de {JOB_LIMIT_S} segundos.' + TIMEOUT_HINT) from exc
        if not line: raise RuntimeError(f'DWSIM terminó el trabajo o alcanzó el límite de {JOB_LIMIT_S} segundos.' + TIMEOUT_HINT)
        try: text = line.decode('utf-8')
        except UnicodeDecodeError:
            import ctypes
            text = line.decode('cp' + str(ctypes.windll.kernel32.GetOEMCP()))
        payload = json.loads(text)
        if 'error' in payload: raise InputError(payload['error'].get('message', 'Error del motor'))
        return payload['result']

    def __exit__(self, *_):
        self.timer.cancel()
        if self.process.poll() is None: self.process.kill()
        self.process.wait(timeout=5)
        # Tras matar el proceso, cerrar el pipe puede fallar en Windows ([Errno 22]); no debe tapar el error real del trabajo.
        for pipe in (self.process.stdin, self.process.stdout):
            try: pipe.close()
            except OSError: pass


class CalcLimiter:
    """Tope global de cálculos admitidos por minuto y por hora (piloto público)."""
    def __init__(self, per_minute, per_hour):
        self.per_minute, self.per_hour = per_minute, per_hour
        self._times = deque()
        self._lock = threading.Lock()

    def admit(self, now=None):
        """Devuelve un comprobante si hay cupo, o None si se alcanzó algún tope."""
        now = time.monotonic() if now is None else now
        with self._lock:
            while self._times and now - self._times[0] >= 3600: self._times.popleft()
            if len(self._times) >= self.per_hour: return None
            recent = 0
            for stamp in reversed(self._times):
                if now - stamp >= 60: break
                recent += 1
            if recent >= self.per_minute: return None
            self._times.append(now)
            return now

    def refund(self, token):
        """Devuelve el cupo de un pedido que no llegó a calcularse."""
        with self._lock:
            try: self._times.remove(token)
            except ValueError: pass


class CalcQueue:
    """Cola FIFO acotada delante del motor, que resuelve un solo cálculo por vez.

    Reemplaza el rechazo inmediato («Motor ocupado») por una espera corta y justa.
    El Worker corta a los 55 s, así que la espera máxima debe dejar margen al cálculo.
    """
    POLL_S = 0.25

    def __init__(self, lock, max_waiting=16, max_wait_s=35.0):
        self.lock, self.max_waiting, self.max_wait_s = lock, max_waiting, max_wait_s
        self._cond = threading.Condition()
        self._waiting = deque()
        self.avg_calc_s = None  # promedio móvil de lo que tarda un cálculo
        self._started = None

    @property
    def waiting(self):
        return len(self._waiting)

    def _took_turn(self):
        self._started = time.monotonic()
        return 'ok'

    def enter(self, cancelled=lambda: False):
        """'ok' (tiene el motor; llamar a leave), 'full', 'timeout' o 'cancelled'."""
        ticket = object()
        deadline = time.monotonic() + self.max_wait_s
        with self._cond:
            if not self._waiting and self.lock.acquire(blocking=False): return self._took_turn()
            if len(self._waiting) >= self.max_waiting: return 'full'
            # Si por la duración reciente no llegaría a tiempo, avisar ya en vez de hacerlo esperar en vano.
            if self.avg_calc_s and (len(self._waiting) + 1) * self.avg_calc_s > self.max_wait_s: return 'full'
            self._waiting.append(ticket)
            try:
                while True:
                    if self._waiting[0] is ticket and self.lock.acquire(blocking=False): return self._took_turn()
                    if cancelled(): return 'cancelled'
                    remaining = deadline - time.monotonic()
                    if remaining <= 0: return 'timeout'
                    self._cond.wait(min(self.POLL_S, remaining))
            finally:
                self._waiting.remove(ticket)
                self._cond.notify_all()

    def leave(self):
        if self._started is not None:
            took = time.monotonic() - self._started
            self.avg_calc_s = took if self.avg_calc_s is None else 0.7 * self.avg_calc_s + 0.3 * took
            self._started = None
        self.lock.release()
        with self._cond: self._cond.notify_all()


class BoundedServer(ThreadingHTTPServer):
    daemon_threads = True
    def __init__(self, *args, max_connections=64, queue_size=16, queue_wait_s=35.0,
                 max_per_minute=30, max_per_hour=600, **kwargs):
        # Cada cálculo en espera ocupa una conexión: el tope debe superar el largo de la cola.
        self.slots = threading.BoundedSemaphore(max_connections)
        self.queue = CalcQueue(LOCK, queue_size, queue_wait_s)
        self.limiter = CalcLimiter(max_per_minute, max_per_hour)
        super().__init__(*args, **kwargs)

    def process_request(self, request, client_address):
        if not self.slots.acquire(blocking=False):
            request.close()
            return
        try: super().process_request(request, client_address)
        except BaseException:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try: super().process_request_thread(request, client_address)
        finally: self.slots.release()


def number(value, label, low, high):
    if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value) or not low <= value <= high:
        raise InputError(f'{label}: ingresá un número entre {low:g} y {high:g}.')
    return value


def ports(kind):
    if kind == 'MaterialStream':
        return {'in': ('material', 1), 'out': ('material', 1)}
    if kind == 'EnergyStream':
        return {'in': ('energy', 1), 'out': ('energy', 1)}
    result = {'in': ('material', 3 if kind == 'Mixer' else 2 if kind == 'HeatExchanger' else 1), 'out': ('material', 3 if kind == 'RigorousColumn' else 2 if kind in ('Splitter', 'Separator', 'Crystallizer', 'HeatExchanger', 'ShortcutColumn', 'Evaporator', 'ComponentSeparator') or kind in REACTORS else 1)}
    # Bomba (desde 0.66): la corriente de energía es opcional y se ofrece en modo avanzado, como en DWSIM.
    if kind in ('Heater', 'Compressor', 'Pump'): result['energy-in'] = ('energy', 1)
    if kind in ('Cooler', 'Expander'): result['energy-out'] = ('energy', 1)
    return result


# Modos avanzados (0.59). Los proyectos sin estos campos conservan el comportamiento anterior.
HEATER_MODES = ('temperature', 'duty', 'delta_t', 'vapor_fraction')
VALVE_MODES = ('outlet_pressure', 'delta_p', 'kv')
SPLITTER_MODES = ('ratio', 'mass_flow', 'molar_flow')
PUMP_MODES = ('outlet_pressure', 'delta_p', 'power')
COMPRESSOR_MODES = ('outlet_pressure', 'delta_p', 'pressure_ratio', 'power')
EXPANDER_MODES = ('outlet_pressure', 'delta_p', 'power')
MACHINE_MODES = {'Pump': PUMP_MODES, 'Compressor': COMPRESSOR_MODES, 'Expander': EXPANDER_MODES}
REACTOR_MODES = ('temperature', 'adiabatic', 'isothermal')
HX_MODES = ('duty', 'hot_out', 'cold_out', 'ua')
# Agua de mar (0.76.0): IAPWS-08 vale hasta 0,12 kg/kg de sal. Más allá DWSIM no avisa siempre: a veces calcula
# temperaturas de ebullición sin sentido (95 °C a 101 kPa con 15 % de sal), por eso se rechaza el resultado.
SEAWATER = 'Seawater IAPWS-08'
SEAWATER_MAX_SALT = 0.12
SEAWATER_LIMIT_TEXT = 'el modelo de agua de mar (IAPWS-08) vale hasta 12 % de sal en la salmuera.'
MIXER_PRESSURE = {'average': 'Average', 'maximum': 'Maximum', 'minimum': 'Minimum'}


def validate_graph(graph, catalog):
    if not isinstance(graph, dict): raise InputError('El archivo debe contener un proceso.')
    # Los bloques lógicos «Ajuste» (0.62) no son equipos: se validan aparte contra el proceso físico.
    graph, adjust_blocks = split_adjusts(graph)
    if adjust_blocks:
        by_id = validate_graph(graph, catalog)
        names = {n.get('name') for n in graph['nodes']}
        for block in adjust_blocks:
            name = block.get('name')
            if not isinstance(block.get('id'), str) or block['id'] in by_id or not isinstance(name, str) or not name.strip() or len(name) > 45 or name in names or any(ord(c) < 32 for c in name):
                raise InputError('Cada bloque de ajuste necesita un identificador y un nombre únicos de hasta 45 caracteres.')
            names.add(name)
        try: validate_adjusts(graph, adjust_blocks)
        except AdjustError as error: raise InputError(str(error)) from error
        return by_id
    nodes, edges = graph.get('nodes'), graph.get('edges')
    if not isinstance(nodes, list) or not 2 <= len(nodes) <= 30: raise InputError('Usá entre 2 y 30 objetos.')
    if not isinstance(edges, list) or len(edges) > 60: raise InputError('Lista de conexiones inválida.')
    compounds = graph.get('compounds', [])
    if not isinstance(compounds, list) or not 1 <= len(compounds) <= 8 or any(not isinstance(c, str) for c in compounds):
        raise InputError('Seleccioná entre 1 y 8 compuestos del catálogo.')
    if len(set(compounds)) != len(compounds) or any(c not in catalog['compounds'] for c in compounds):
        raise InputError('Los compuestos deben pertenecer al catálogo de DWSIM y no repetirse.')
    if graph.get('model') not in catalog['models']: raise InputError('Seleccioná un modelo disponible.')
    if graph['model'] == 'Steam Tables (IAPWS-IF97)' and compounds != ['Water']:
        raise InputError('IAPWS-IF97 es para agua pura. Para mezclas seleccioná otro modelo apropiado.')
    by_id, names = {}, set()
    for node in nodes:
        if not isinstance(node, dict): raise InputError('Objeto inválido.')
        ident, kind, name = node.get('id'), node.get('type'), node.get('name')
        if not isinstance(ident, str) or not re.fullmatch(r'[a-zA-Z][a-zA-Z0-9_-]{0,39}', ident) or ident in by_id:
            raise InputError('Identificador de objeto inválido o repetido.')
        if kind not in KINDS: raise InputError('Equipo no admitido en esta versión.')
        if not isinstance(name, str) or not name.strip() or len(name) > 45 or name in names or any(ord(c) < 32 for c in name):
            raise InputError('Cada objeto necesita un nombre único de hasta 45 caracteres.')
        by_id[ident] = node
        names.add(name)
    occupied, adjacency = set(), {i: [] for i in by_id}
    for edge in edges:
        if not isinstance(edge, dict): raise InputError('Conexión inválida.')
        a, b = by_id.get(edge.get('from')), by_id.get(edge.get('to'))
        if not a or not b or a is b: raise InputError('Conexión sin origen o destino válido.')
        if a['type'].endswith('Stream') == b['type'].endswith('Stream'):
            raise InputError('Conectá una corriente con un equipo, o un equipo con una corriente.')
        fp, tp = edge.get('fromPort', 'out'), edge.get('toPort', 'in')
        ap, bp = ports(a['type']).get(fp), ports(b['type']).get(tp)
        if not ap or not bp or not fp.endswith('out') or not tp.endswith('in') or ap[0] != bp[0]:
            raise InputError('Los puertos deben tener igual tipo y dirección salida → entrada.')
        for node, port, index, spec in [(a, fp, edge.get('fromIndex', 0), ap), (b, tp, edge.get('toIndex', 0), bp)]:
            if type(index) is not int or not 0 <= index < spec[1]: raise InputError('Número de puerto inválido.')
            key = (node['id'], port, index)
            if key in occupied: raise InputError('Un puerto tiene más de una conexión.')
            occupied.add(key)
        adjacency[a['id']].append(b['id'])
    active, done = set(), set()
    recycle_shape = simple_recycle_shape(graph)
    if recycle_shape and by_id[recycle_shape['splitter']].get('split_mode', 'ratio') != 'ratio':
        raise InputError('En una recirculación el divisor debe usar una fracción (razón), no un caudal fijo.')
    def visit(ident):
        if ident in active:
            return
        if ident in done: return
        active.add(ident)
        for nxt in adjacency[ident]: visit(nxt)
        active.remove(ident)
        done.add(ident)
    for ident in by_id: visit(ident)
    for node in nodes:
        incoming = [e for e in edges if e['to'] == node['id']]
        outgoing = [e for e in edges if e['from'] == node['id']]
        kind, name = node['type'], node['name']
        if kind.endswith('Stream'):
            if not incoming and not outgoing: raise InputError(f'{name}: conectá la corriente o eliminala.')
            if kind == 'EnergyStream' and len(incoming) + len(outgoing) != 1:
                raise InputError(f'{name}: conectá la corriente de energía a un solo equipo.')
            if kind == 'MaterialStream' and not incoming:
                spec = node.get('flash_spec', 'TP')
                if spec not in ('TP', 'PH', 'PS', 'PV', 'TV'): raise InputError(f'{name}: especificación flash inválida.')
                if spec in ('TP', 'TV'): number(node.get('temperature_C'), name + ': temperatura (°C)', -273.14, 3000)
                if spec != 'TV': number(node.get('pressure_kPa'), name + ': presión (kPa)', .001, 1000000)
                if spec == 'PH': number(node.get('enthalpy_kJ_kg'), name + ': entalpía (kJ/kg)', -1000000, 1000000)
                if spec == 'PS' and graph['model'] == 'Steam Tables (IAPWS-IF97)': raise InputError(f'{name}: presión–entropía no está habilitada con IAPWS-IF97 por una discrepancia verificada en el motor. Usá TP o PH.')
                if spec == 'PS': number(node.get('entropy_kJ_kgK'), name + ': entropía (kJ/(kg·K))', -10000, 10000)
                if spec in ('PV', 'TV'): number(node.get('vapor_fraction'), name + ': fracción molar de vapor', 0, 1)
                basis = node.get('flow_basis', 'mass')
                if basis not in ('mass', 'molar'): raise InputError(f'{name}: base de caudal inválida.')
                number(node.get('mass_flow' if basis == 'mass' else 'molar_flow'), name + ': caudal', .000001, 1000000)
                if node.get('composition_basis', 'mass') not in ('mass', 'molar'): raise InputError(f'{name}: base de composición inválida.')
                fractions = node.get('composition', {})
                if not isinstance(fractions, dict) or set(fractions) != set(compounds): raise InputError(f'{name}: completá la composición.')
                for value in fractions.values(): number(value, name + ': fracción', 0, 1)
                if abs(sum(fractions.values()) - 1) > .000001: raise InputError(f'{name}: las fracciones deben sumar 1.')
        else:
            ins = [e for e in incoming if e.get('toPort', 'in') == 'in']
            outs = [e for e in outgoing if e.get('fromPort', 'out') == 'out']
            if not ins or not outs: raise InputError(f'{name}: faltan corrientes de materia de entrada o salida.')
            if kind == 'HeatExchanger':
                if len(ins) != 2 or len(outs) != 2 or {e.get('toIndex', 0) for e in ins} != {0, 1} or {e.get('fromIndex', 0) for e in outs} != {0, 1}:
                    raise InputError(f'{name}: conectá dos alimentaciones (caliente y fría) y dos productos (caliente y frío) en puertos distintos.')
                # Primer modo pedagógico: intercambiar una potencia conocida sin especificar
                # temperaturas de salida, evitando sobreespecificación térmica.
                mode = node.get('calc_mode', 'duty')
                if mode not in HX_MODES: raise InputError(f'{name}: modo de cálculo inválido.')
                if mode == 'duty': number(node.get('heat_duty_kW'), name + ': calor intercambiado (kW)', 0.000001, 1000000)
                elif mode == 'hot_out': number(node.get('hot_out_C'), name + ': temperatura de salida caliente (°C)', -273.14, 3000)
                elif mode == 'cold_out': number(node.get('cold_out_C'), name + ': temperatura de salida fría (°C)', -273.14, 3000)
                else:
                    number(node.get('area_m2'), name + ': área (m²)', 0.000001, 1000000)
                    number(node.get('u_W_m2K'), name + ': coeficiente global U (W/m²K)', 0.000001, 1000000)
                if node.get('flow_dir', 'counter') not in ('counter', 'co'): raise InputError(f'{name}: sentido del flujo inválido.')
                for key, label in (('hot_dp_kPa', 'lado caliente'), ('cold_dp_kPa', 'lado frío')):
                    if node.get(key) is not None: number(node[key], f'{name}: caída de presión del {label} (kPa)', 0, 1000000)
            if kind == 'ShortcutColumn':
                if len(ins) != 1 or len(outs) != 2:
                    raise InputError(f'{name}: conectá una alimentación, el destilado (salida 1) y el fondo (salida 2).')
                try: validate_shortcut(node, compounds)
                except ColumnError as error: raise InputError(str(error)) from error
            if kind == 'RigorousColumn':
                partial = node.get('condenser_type') == 'partial'
                used = sorted(e.get('fromIndex', 0) for e in outs)
                if len(ins) != 1 or used != ([0, 1, 2] if partial else [0, 1]):
                    raise InputError(f'{name}: conectá una alimentación, el destilado (salida 1) y el fondo (salida 2)' + (' y el vapor de cabeza (salida 3, condensador parcial).' if partial else '.'))
                try: validate_rigorous(node)
                except ColumnError as error: raise InputError(str(error)) from error
            if kind == 'Mixer' and node.get('pressure_mode') is not None and node['pressure_mode'] not in MIXER_PRESSURE:
                raise InputError(f'{name}: presión de salida del mezclador inválida.')
            if kind == 'Mixer' and node.get('dilute_with') is not None:
                if not isinstance(node['dilute_with'], str): raise InputError(f'{name}: agua de dilución inválida.')
                try: validate_dilution(node, graph, compounds)
                except EvaporatorError as error: raise InputError(str(error)) from error
            if kind == 'Separator' and (len(ins) != 1 or len(outs) != 2):
                raise InputError(f'{name}: conectá una entrada, salida de vapor (1) y salida de líquido (2).')
            if kind == 'ComponentSeparator':
                if len(ins) != 1 or len(outs) != 2:
                    raise InputError(f'{name}: conectá una alimentación, la salida 1 y la salida 2.')
                try: validate_separator(node, name, compounds)
                except SeparatorError as error: raise InputError(str(error)) from error
            if kind == 'Crystallizer':
                if len(ins) != 1 or len(outs) != 2:
                    raise InputError(f'{name}: conectá una alimentación, la salida de cristales (1) y la de aguas madres (2).')
                try: validate_crystallizer(node, name, compounds)
                except CrystallizerError as error: raise InputError(str(error)) from error
            if kind == 'Evaporator':
                if len(ins) != 1 or len(outs) != 2:
                    raise InputError(f'{name}: conectá una alimentación, la salida de vapor (1) y la de concentrado (2).')
                if graph['model'] == SEAWATER and node.get('calc_mode', 'concentration') == 'concentration' and isinstance(node.get('concentrate_pct'), (int, float)) and node['concentrate_pct'] > SEAWATER_MAX_SALT * 100:
                    raise InputError(f'{name}: {SEAWATER_LIMIT_TEXT} Pedí una concentración final de hasta 12 %.')
                try: validate_evaporator(node, compounds)
                except EvaporatorError as error: raise InputError(str(error)) from error
            if kind == 'Splitter':
                if len(outs) != 2: raise InputError(f'{name}: conectá las dos salidas del divisor.')
                mode = node.get('split_mode', 'ratio')
                if mode not in SPLITTER_MODES: raise InputError(f'{name}: modo del divisor inválido.')
                if mode == 'ratio': number(node.get('split'), name + ': fracción de salida 1', .000001, .999999)
                elif mode == 'mass_flow': number(node.get('outlet1_mass_kg_s'), name + ': caudal másico de la salida 1 (kg/s)', .000001, 1000000)
                else: number(node.get('outlet1_mol_s'), name + ': caudal molar de la salida 1 (mol/s)', .000001, 1000000)
            if kind == 'Tank':
                if len(ins) != 1 or len(outs) != 1:
                    raise InputError(f'{name}: conectá una entrada y una salida de materia.')
                number(node.get('volume_m3'), name + ': volumen útil (m³)', 0.000001, 1000000)
                number(node.get('pressure_drop_kPa'), name + ': pérdida de presión (kPa)', 0, 1000000)
            if kind in ('Pump', 'Compressor', 'Expander', 'Valve'):
                if len(ins) != 1 or len(outs) != 1:
                    raise InputError(f'{name}: conectá una entrada y una salida de materia.')
                valve_mode = node.get('calc_mode', 'outlet_pressure')
                if valve_mode not in (VALVE_MODES if kind == 'Valve' else MACHINE_MODES[kind]): raise InputError(f'{name}: modo de cálculo inválido.')
                if valve_mode == 'outlet_pressure': number(node.get('outlet_pressure_kPa'), name + ': presión absoluta de salida (kPa)', 0.001, 1000000)
                elif valve_mode == 'delta_p': number(node.get('delta_p_kPa'), name + ': diferencia de presión (kPa)', 0.000001, 1000000)
                elif valve_mode == 'pressure_ratio': number(node.get('pressure_ratio'), name + ': relación de presiones', 1.000001, 1000)
                elif valve_mode == 'power': number(node.get('power_kW'), name + ': potencia (kW)', 0.000001, 10000000)
                else:
                    number(node.get('kv'), name + ': coeficiente Kv', 0.0001, 1000000)
                    number(node.get('opening_pct'), name + ': apertura (%)', 0.1, 100)
                if kind in ('Pump', 'Compressor', 'Expander'):
                    number(node.get('efficiency_pct'), name + ': eficiencia (%)', 0.01, 100)
                if kind == 'Compressor' and node.get('process_path', 'adiabatic') not in ('adiabatic', 'polytropic'):
                    raise InputError(f'{name}: camino de compresión inválido.')
                # La dirección de cambio de presión se comprueba en el resultado físico del motor,
                # ya que las corrientes intermedias no especifican su presión en el JSON.
            if kind in ('Heater', 'Cooler'):
                mode = node.get('calc_mode', 'temperature')
                if mode not in HEATER_MODES: raise InputError(f'{name}: modo de cálculo inválido.')
                if mode == 'temperature': number(node.get('outlet_C'), name + ': temperatura objetivo (°C)', -273.14, 3000)
                elif mode == 'duty': number(node.get('duty_kW'), name + ': calor (kW)', 0.000001, 1000000)
                elif mode == 'delta_t': number(node.get('delta_t_K'), name + ': variación de temperatura (K)', 0.000001, 3000)
                else: number(node.get('outlet_vf'), name + ': fracción de vapor de salida', 0, 1)
                if node.get('pressure_drop_kPa') is not None: number(node['pressure_drop_kPa'], name + ': caída de presión (kPa)', 0, 1000000)
            if kind in REACTIVE:
                if kind in KINETIC_TYPES:
                    if len(ins) != 1 or len(outs) != 1: raise InputError(f'{name}: conectá una alimentación y una salida de materia.')
                elif len(outs) != 2: raise InputError(f'{name}: conectá las salidas de vapor (1) y líquido (2).')
                stoich = node.get('stoichiometry')
                if not isinstance(stoich, dict) or set(stoich) - set(compounds): raise InputError(f'{name}: estequiometría inválida.')
                for value in stoich.values(): number(value, 'Coeficiente estequiométrico', -100, 100)
                if not any(v < 0 for v in stoich.values()) or not any(v > 0 for v in stoich.values()):
                    raise InputError(f'{name}: usá coeficientes negativos para reactivos y positivos para productos.')
                if stoich.get(node.get('base_compound'), 0) >= 0: raise InputError(f'{name}: el compuesto base debe ser un reactivo.')
                if node.get('phase') not in ('Vapor', 'Liquid', 'Mixture'): raise InputError('Seleccioná una fase de reacción.')
                if kind in KINETIC_TYPES:
                    try: validate_kinetic(node, name, compounds)
                    except ReactorError as error: raise InputError(str(error)) from error
                rmode = node.get('thermal_mode', 'temperature')
                if rmode not in REACTOR_MODES: raise InputError(f'{name}: modo térmico del reactor inválido.')
                if rmode == 'adiabatic' and kind == 'EquilibriumReactor': raise InputError(f'{name}: el reactor de equilibrio no admite modo adiabático en esta versión; usá temperatura de salida o isotérmico.')
                if rmode == 'temperature': number(node.get('outlet_C'), name + ': temperatura de reacción (°C)', -273.14, 3000)
                if node.get('pressure_drop_kPa') is not None: number(node['pressure_drop_kPa'], name + ': caída de presión (kPa)', 0, 1000000)
                if kind == 'ConversionReactor': number(node.get('conversion'), name + ': conversión (%)', 0, 100)
    return by_id


ENGINE_CODEPAGE = 'cp850'
DASHES = dict.fromkeys(map(ord, '\u2010\u2011\u2012\u2013\u2014\u2212'), '-')


def engine_safe(text):
    """El motor de Windows guarda los nombres con la página de códigos de la consola (cp850): lo que no existe ahí pasa a «?» y después no se encuentra el objeto. Se reemplaza por su equivalente simple (ṁ → m, – → -)."""
    out = []
    for ch in str(text).translate(DASHES):
        try: ch.encode(ENGINE_CODEPAGE)
        except UnicodeEncodeError:
            ch = unicodedata.normalize('NFKD', ch).encode('ascii', 'ignore').decode() or '_'
        out.append(ch)
    return ''.join(out)


def engine_safe_graph(graph):
    safe = copy.deepcopy(graph)
    for node in safe['nodes']:
        if 'name' in node: node['name'] = engine_safe(node['name'])
    return safe


def simulate(engine, graph):
    catalog = engine.get_catalog()
    by_id = validate_graph(graph, catalog)
    if any(is_adjust(n) for n in graph['nodes']):
        try: return solve_adjusts(graph, lambda opened: simulate(engine, opened))
        except AdjustError as error: raise InputError(str(error)) from error
    recycle_shape = simple_recycle_shape(graph)
    if recycle_shape:
        try:
            return solve_simple_recycle(graph, recycle_shape, lambda opened: simulate(engine, opened))
        except RecycleError as error:
            raise InputError(str(error)) from error
    if find_tear_edges(graph):
        try:
            return solve_general_recycle(graph, lambda opened: simulate(engine, opened))
        except RecycleError as error:
            raise InputError(str(error)) from error
    if evaporator_needs_passes(graph):
        try: return solve_evaporators(graph, lambda opened: simulate(engine, opened))
        except EvaporatorError as error: raise InputError(str(error)) from error
    graph = engine_safe_graph(graph)
    by_id = {n['id']: n for n in graph['nodes']}
    started = time.monotonic()
    fid = engine.call('dwsim_flowsheet_create', name='Proceso pedagógico')['flowsheet_id']
    def call(tool, **kw): return engine.call(tool, flowsheet_id=fid, **kw)
    try:
        call('dwsim_thermo_add_compounds', names=graph['compounds'])
        call('dwsim_thermo_set_property_package', name=graph['model'])
        molecular_weights = {}
        if any(n.get('composition_basis') == 'molar' for n in graph['nodes']):
            exported = call('dwsim_flowsheet_get_xml')
            if exported.get('truncated'): raise InputError('No se pudieron leer las masas molares completas del motor.')
            for compound in ET.fromstring(exported['xml']).findall('./Compounds/Compound'):
                molecular_weights[compound.findtext('Name')] = float(compound.findtext('Molar_Weight', '0'))
            if any(not math.isfinite(molecular_weights.get(c, 0)) or molecular_weights.get(c, 0) <= 0 for c in graph['compounds']):
                raise InputError('DWSIM no informó una masa molar válida para todos los compuestos.')
        for node in graph['nodes']:
            if node['type'] in REACTIVE:
                kw = {'name': node['id'] + '-reaction', 'stoichiometry': {c:v for c,v in node['stoichiometry'].items() if v},
                      'base_compound': node['base_compound'], 'phase': node['phase'], 'reaction_set': node['id'] + '-set'}
                if node['type'] in KINETIC_TYPES: call('dwsim_reaction_add_conversion', conversion='50', **kw)
                elif node['type'] == 'ConversionReactor':
                    call('dwsim_reaction_add_conversion', conversion=str(node['conversion']), **kw)
                else: call('dwsim_reaction_add_equilibrium', basis='fugacity', **kw)
        for node in graph['nodes']:
            kind = node['type']
            if kind == 'MaterialStream':
                kw = {'name': node['name']}
                spec = node.get('flash_spec', 'TP')
                if not any(e['to'] == node['id'] for e in graph['edges']):
                    spec = node.get('flash_spec', 'TP')
                    if spec in ('TP', 'TV'): kw['temperature_K'] = node['temperature_C'] + 273.15
                    if spec != 'TV': kw['pressure_Pa'] = node['pressure_kPa'] * 1000
                    if spec in ('PV', 'TV'): kw['vapor_fraction'] = node['vapor_fraction']
                    if node.get('flow_basis', 'mass') == 'mass': kw['mass_flow_kg_s'] = node['mass_flow']
                    else: kw['molar_flow_mol_s'] = node['molar_flow']
                    fractions = node['composition']
                    if node.get('composition_basis', 'mass') == 'molar':
                        total = sum(v * molecular_weights[c] for c, v in fractions.items())
                        fractions = {c: v * molecular_weights[c] / total for c, v in fractions.items()}
                    kw['composition'] = fractions
                call('dwsim_stream_add_material', **kw)
                if not any(e['to'] == node['id'] for e in graph['edges']) and spec in ('PH', 'PS'):
                    prop, key, mode = ('PROP_MS_7', 'enthalpy_kJ_kg', 'Pressure_and_Enthalpy') if spec == 'PH' else ('PROP_MS_8', 'entropy_kJ_kgK', 'Pressure_and_Entropy')
                    call('dwsim_unitop_set', name=node['name'], properties={'SpecType': mode, prop: node[key]})
            elif kind == 'EnergyStream': call('dwsim_stream_add_energy', name=node['name'])
            elif kind == 'Crystallizer':
                call('dwsim_unitop_add', type=kind, name=node['name'])
                # Solvente puro a la temperatura de operación: base para la entalpía de los cristales (crystallizer.crystal_state).
                call('dwsim_stream_add_material', name=crystal_reference_name(node), temperature_K=node['temperature_C'] + 273.15, pressure_Pa=101325,
                     mass_flow_kg_s=1, composition={c: (1.0 if c == node.get('solvent', 'Water') else 0.0) for c in graph['compounds']})
            elif kind == 'Evaporator':
                # Válvula → calentador → recipiente flash; el recipiente lleva el nombre del evaporador (evaporator.py).
                parts = evaporator_parts(node)
                call('dwsim_unitop_add', type='Valve', name=parts['valve'])
                call('dwsim_unitop_add', type='Heater', name=parts['heater'])
                call('dwsim_unitop_add', type='Vessel', name=node['name'])
                call('dwsim_stream_add_material', name=parts['expanded'])
                call('dwsim_stream_add_material', name=parts['heated'])
                call('dwsim_stream_add_energy', name=parts['heat'])
                call('dwsim_unitop_connect', unitop=parts['valve'], product_stream=parts['expanded'])
                call('dwsim_unitop_connect', unitop=parts['heater'], feed_stream=parts['expanded'], product_stream=parts['heated'], energy_feed=parts['heat'])
                call('dwsim_unitop_connect', unitop=node['name'], feed_stream=parts['heated'])
            else: call('dwsim_unitop_add', type='Vessel' if kind == 'Separator' else 'DistillationColumn' if kind == 'RigorousColumn' else kind, name=node['name'])
        for edge in graph['edges']:
            a, b = by_id[edge['from']], by_id[edge['to']]
            if a['type'].endswith('Stream'):
                key = 'energy_feed' if a['type'] == 'EnergyStream' else 'feed_stream'
                target = evaporator_parts(b)['valve'] if is_evaporator(b) else b['name']
                call('dwsim_unitop_connect', unitop=target, **{key: a['name'],
                    'energy_feed_port' if key == 'energy_feed' else 'feed_port': edge.get('toIndex', 0)})
            else:
                key = 'energy_product' if b['type'] == 'EnergyStream' else 'product_stream'
                call('dwsim_unitop_connect', unitop=a['name'], **{key: b['name'],
                    'energy_product_port' if key == 'energy_product' else 'product_port': edge.get('fromIndex', 0)})
        for node in graph['nodes']:
            props = None
            if node['type'] in ('Heater', 'Cooler'):
                heater, mode = node['type'] == 'Heater', node.get('calc_mode', 'temperature')
                if mode == 'duty': props = {'CalcMode': 'HeatAdded' if heater else 'HeatRemoved', 'DeltaQ': node['duty_kW']}
                elif mode == 'delta_t': props = {'CalcMode': 'TemperatureChange', 'DeltaT': node['delta_t_K'] if heater else -node['delta_t_K']}
                elif mode == 'vapor_fraction': props = {'CalcMode': 'OutletVaporFraction', 'OutletVaporFraction': node['outlet_vf']}
                else: props = {'CalcMode': 'OutletTemperature', 'OutletTemperature': node['outlet_C'] + 273.15}
                # DeltaP del conector está en Pa (verificado con tools/probe_servicios_059.py).
                if node.get('pressure_drop_kPa') and node['type'] not in KINETIC_TYPES: props['DeltaP'] = node['pressure_drop_kPa'] * 1000
            if node['type'] == 'Splitter':
                mode = node.get('split_mode', 'ratio')
                if mode == 'mass_flow': props = {'OperationMode': 'StreamMassFlowSpec', 'StreamFlowSpec': node['outlet1_mass_kg_s']}
                elif mode == 'molar_flow': props = {'OperationMode': 'StreamMoleFlowSpec', 'StreamFlowSpec': node['outlet1_mol_s']}
                else: props = {'OperationMode': 'SplitRatios', 'SR1': node['split']}
            if node['type'] == 'Mixer' and node.get('pressure_mode'): props = {'PressureCalculation': MIXER_PRESSURE[node['pressure_mode']]}
            if node['type'] == 'Pump':
                mode = node.get('calc_mode', 'outlet_pressure')
                if mode == 'delta_p': props = {'CalcMode': 'Delta_P', 'DeltaP': node['delta_p_kPa'] * 1000, 'Efficiency': node['efficiency_pct']}
                elif mode == 'power': props = {'CalcMode': 'Power', 'DeltaQ': node['power_kW'], 'Efficiency': node['efficiency_pct']}
                # MCP 10.2.15 interpreta PROP_PU_5 en bar, no en Pa: 500 kPa -> 5 bar.
                else: props = {'CalcMode': 'OutletPressure', 'PROP_PU_1': node['efficiency_pct'], 'PROP_PU_5': node['outlet_pressure_kPa'] / 100}
            if node['type'] == 'Tank':
                # Propiedades CLR verificadas en MCP Windows: Volume m³ y DeltaP Pa.
                props = {'Volume': node['volume_m3'], 'DeltaP': node['pressure_drop_kPa'] * 1000, 'IgnorePhase': False}
            if node['type'] in ('Compressor', 'Expander'):
                # Propiedades CLR verificadas en MCP Windows 10.2.15: POut en Pa.
                mode = node.get('calc_mode', 'outlet_pressure')
                polytropic = node['type'] == 'Compressor' and node.get('process_path') == 'polytropic'
                props = {'ProcessPath': 'Polytropic' if polytropic else 'Adiabatic'}
                props['PolytropicEfficiency' if polytropic else 'AdiabaticEfficiency'] = node['efficiency_pct']
                power_mode = 'PowerRequired' if node['type'] == 'Compressor' else 'PowerGenerated'
                if mode == 'delta_p': props.update({'CalcMode': 'Delta_P', 'DeltaP': node['delta_p_kPa'] * 1000})
                elif mode == 'pressure_ratio': props.update({'CalcMode': 'PressureRatio', 'PressureRatio': node['pressure_ratio']})
                elif mode == 'power': props.update({'CalcMode': power_mode, 'DeltaQ': node['power_kW']})
                else: props.update({'CalcMode': 'OutletPressure', 'POut': node['outlet_pressure_kPa'] * 1000})
            if node['type'] == 'HeatExchanger':
                # Hipótesis MCP a verificar en Debian: CalcBothTemp (modo 2)
                # y HeatDuty en kW (propiedad nativa del equipo DWSIM).
                mode = node.get('calc_mode', 'duty')
                # El modo nombra la temperatura que se ESPECIFICA; DWSIM calcula la del otro lado.
                if mode == 'hot_out': props = {'CalculationMode': 'CalcTempColdOut', 'HotSideOutletTemperature': node['hot_out_C'] + 273.15}
                elif mode == 'cold_out': props = {'CalculationMode': 'CalcTempHotOut', 'ColdSideOutletTemperature': node['cold_out_C'] + 273.15}
                elif mode == 'ua': props = {'CalculationMode': 'CalcBothTemp_UA', 'Area': node['area_m2'], 'OverallCoefficient': node['u_W_m2K']}
                else: props = {'CalculationMode': 'CalcBothTemp', 'HeatDuty': node['heat_duty_kW']}
                if mode == 'ua': props['FlowDir'] = 'CoCurrent' if node.get('flow_dir') == 'co' else 'CounterCurrent'
                # Caídas de presión por lado en Pa (verificado con tools/probe_maquinas_060.py).
                if node.get('hot_dp_kPa'): props['HotSidePressureDrop'] = node['hot_dp_kPa'] * 1000
                if node.get('cold_dp_kPa'): props['ColdSidePressureDrop'] = node['cold_dp_kPa'] * 1000
            if node['type'] == 'Valve':
                mode = node.get('calc_mode', 'outlet_pressure')
                if mode == 'delta_p': props = {'CalcMode': 'DeltaP', 'DeltaP': node['delta_p_kPa'] * 1000}
                elif mode == 'kv': props = {'CalcMode': 'Kv_Liquid', 'Kv': node['kv'], 'OpeningPct': node['opening_pct']}
                # PROP_VA_2 está en bar en el adaptador MCP (verificado con tools/probe_servicios_059.py).
                else: props = {'CalcMode': 'OutletPressure', 'PROP_VA_2': node['outlet_pressure_kPa'] / 100}
            if node['type'] in REACTIVE:
                rmode = node.get('thermal_mode', 'temperature')
                props = {'ReactionSetID': node['id'] + '-set'}
                if rmode == 'adiabatic': props['ReactorOperationMode'] = 'Adiabatic'
                elif rmode == 'isothermal': props['ReactorOperationMode'] = 'Isothermic'
                else: props.update({'ReactorOperationMode': 'OutletTemperature', 'OutletTemperature': node['outlet_C'] + 273.15})
                if node.get('pressure_drop_kPa'): props['DeltaP'] = node['pressure_drop_kPa'] * 1000
            if is_crystallizer(node): props = crystallizer_properties(node)
            if is_evaporator(node):
                parts = evaporator_parts(node)
                call('dwsim_unitop_set', name=parts['valve'], properties=evaporator_valve(node))
                call('dwsim_unitop_set', name=parts['heater'], properties=evaporator_heater(node))
            if props: call('dwsim_unitop_set', name=node['name'], properties=props)
        columns = [n for n in graph['nodes'] if is_shortcut(n) or is_rigorous(n)]
        kinetics = [n for n in graph['nodes'] if is_kinetic(n)]
        if columns or kinetics:
            # Los reactores cinéticos también exigen una corriente de energía: se crea interna.
            for node in kinetics:
                call('dwsim_stream_add_energy', name=f"{node['name']} · energía")
                call('dwsim_unitop_connect', unitop=node['name'], energy_feed=f"{node['name']} · energía")
            # La columna exige corrientes de energía conectadas: se crean internas (condensador y reboiler).
            for node in columns:
                call('dwsim_stream_add_energy', name=f"{node['name']} · condensador")
                call('dwsim_stream_add_energy', name=f"{node['name']} · reboiler")
                call('dwsim_unitop_connect', unitop=node['name'], energy_product=f"{node['name']} · condensador")
                call('dwsim_unitop_connect', unitop=node['name'], energy_feed=f"{node['name']} · reboiler")
            ids = {o['name']: o['id'] for o in call('dwsim_flowsheet_list_objects')['objects']}
            def stream_name(node, edge_key, index=None):
                edge = next(e for e in graph['edges'] if e[edge_key] == node['id'] and (index is None or e.get('fromIndex', 0) == index))
                return by_id[edge['to' if edge_key == 'from' else 'from']]['name']
            patches = {}
            for n in columns:
                if is_shortcut(n): patches[ids[n['name']]] = column_values(n)
                else:
                    patches[ids[n['name']]] = rigorous_patch(n, {
                        'feed': ids[stream_name(n, 'to')], 'distillate': ids[stream_name(n, 'from', 0)], 'bottoms': ids[stream_name(n, 'from', 1)],
                        'vapor': ids[stream_name(n, 'from', 2)] if n.get('condenser_type') == 'partial' else None,
                        'condenser': ids[f"{n['name']} · condensador"], 'reboiler': ids[f"{n['name']} · reboiler"]})
            def load(path):
                try: return engine.call('dwsim_flowsheet_load', filepath=path)['flowsheet_id']
                except InputError as error: raise InputError('El motor no pudo cargar la columna: ' + str(error)) from error
            def close_current(): engine.call('dwsim_flowsheet_close', flowsheet_id=fid)
            for n in kinetics:
                patches[ids[n['name']]] = reactor_patch(n)
                patches['reaction:' + n['id'] + '-reaction'] = reaction_patch(n)
            try: fid = reload_with_patches(call, close_current, load, patches, apply_patches, EXCHANGE_DIR)
            except (ColumnError, ReactorError) as error: raise InputError(str(error)) from error
        if any(is_evaporator(n) for n in graph['nodes']):
            # Soluciones con sólidos disueltos: el flash necesita una tolerancia más fina para cerrar los balances (evaporator.py).
            def load_tight(path):
                try: return engine.call('dwsim_flowsheet_load', filepath=path)['flowsheet_id']
                except InputError as error: raise InputError('El motor no pudo cargar el evaporador: ' + str(error)) from error
            try: fid = reload_with_patches(call, lambda: engine.call('dwsim_flowsheet_close', flowsheet_id=fid), load_tight, {}, tighten_flash, EXCHANGE_DIR)
            except (ColumnError, EvaporatorError) as error: raise InputError(str(error)) from error
        if any(is_separator(n) for n in graph['nodes']):
            # Las fracciones por compuesto no se pueden fijar con dwsim_unitop_set: se completan en el XML y se recarga (separator.py).
            objects_sep = call('dwsim_flowsheet_list_objects')['objects']
            separators = [n for n in graph['nodes'] if is_separator(n)]
            try: sep_patches = {find_separator_id(objects_sep, n['name'], len(separators)): separator_patch(n, graph['compounds']) for n in separators}
            except SeparatorError as error: raise InputError(str(error)) from error
            def load_separator(path):
                try: return engine.call('dwsim_flowsheet_load', filepath=path)['flowsheet_id']
                except InputError as error: raise InputError('El motor no pudo cargar el separador de componentes: ' + str(error)) from error
            try: fid = reload_with_patches(call, lambda: engine.call('dwsim_flowsheet_close', flowsheet_id=fid), load_separator, sep_patches, apply_separator_patches, EXCHANGE_DIR)
            except (ColumnError, SeparatorError) as error: raise InputError(str(error)) from error
        solved = call('dwsim_solve_run', timeout_s=30)
        if not solved.get('ok'):
            text = '; '.join(str(e) for e in solved.get('errors', []))
            reflux = re.search(r'(\S+): Defined Reflux Ratio \(([\d.eE+-]+)\) lower than calculated minimum \(([\d.eE+-]+)\)', text)
            if reflux:
                raise InputError(f'{reflux.group(1)}: la relación de reflujo ({float(reflux.group(2)):g}) debe superar la mínima, Rmín = {float(reflux.group(3)):.4g}.')
            stuck = re.search(r'(\S+): Could not converge to a valid solution', text)
            if kinetics and any(k['name'] in text for k in kinetics):
                raise InputError('El reactor cinético no convergió. Revisá el volumen, los órdenes de reacción, A y Ea: una reacción muy rápida o con órdenes negativos puede no tener solución.')
            if stuck:
                raise InputError(f'{stuck.group(1)}: la columna no convergió. Revisá las especificaciones: por ejemplo, un caudal de fondo o de destilado mayor que la alimentación, un reflujo muy bajo o muy pocas etapas.')
            raise InputError('DWSIM no resolvió el proceso: ' + text)
        streams, equipment = {}, {}
        for node in graph['nodes']:
            if node['type'] == 'MaterialStream': streams[node['id']] = call('dwsim_stream_get_results', name=node['name'])
            elif not node['type'].endswith('Stream'): equipment[node['id']] = call('dwsim_unitop_get_results', name=node['name'])
        for node in graph['nodes']:
            if not is_crystallizer(node): continue
            out = {e.get('fromIndex', 0): streams[e['to']] for e in graph['edges'] if e['from'] == node['id'] and e['to'] in streams}
            if 0 not in out or 1 not in out: continue
            try: reference = call('dwsim_stream_get_results', name=crystal_reference_name(node))
            except InputError: reference = None
            state = crystal_state(node, out[1], reference)
            if state:
                for phase in out[0].get('phases', []):
                    phase.update(state)
        for node in columns:
            unit = equipment[node['id']]
            if not unit.get('calculated') or unit.get('error'):
                raise InputError(node['name'] + ': la columna no terminó de calcularse. ' + str(unit.get('error') or ''))
            if is_rigorous(node):
                try: unit['rigorous'] = read_rigorous(unit, node['stages'])
                except ColumnError as error: raise InputError(node['name'] + ': ' + str(error)) from error
                continue
            try: unit['shortcut'] = read_summary(unit)
            except ColumnError as error: raise InputError(node['name'] + ': ' + str(error)) from error
            summary = unit['shortcut']
            if min(summary['min_reflux'], summary['min_stages'], summary['stages'], summary['feed_stage']) <= 0:
                raise InputError(f"{node['name']}: el resultado no es físico. Revisá los componentes clave: el clave ligero debe ser el más volátil y el pesado el menos volátil de los dos.")
            if node['reflux_ratio'] <= unit['shortcut']['min_reflux']:
                raise InputError(f"{node['name']}: la relación de reflujo ({node['reflux_ratio']:g}) debe superar la mínima, Rmín = {unit['shortcut']['min_reflux']:.4g}.")
        for node in kinetics:
            unit = equipment[node['id']]
            if not unit.get('calculated') or unit.get('error'):
                raise InputError(node['name'] + ': el reactor no terminó de calcularse. ' + str(unit.get('error') or ''))
            feed = streams[next(e['from'] for e in graph['edges'] if e['to'] == node['id'])]
            product = streams[next(e['to'] for e in graph['edges'] if e['from'] == node['id'])]
            try: unit['kinetic'] = read_kinetic(unit, node, feed, product)
            except ReactorError as error: raise InputError(node['name'] + ': ' + str(error)) from error
        for node in graph['nodes']:
            if not is_crystallizer(node): continue
            unit = equipment[node['id']]
            if not unit.get('calculated') or unit.get('error'):
                raise InputError(node['name'] + ': el cristalizador no terminó de calcularse. ' + str(unit.get('error') or ''))
            def cr_out(index): return streams[next(e['to'] for e in graph['edges'] if e['from'] == node['id'] and e.get('fromIndex', 0) == index)]
            try: unit['crystallization'] = crystallizer_summary(node, streams[next(e['from'] for e in graph['edges'] if e['to'] == node['id'])], cr_out(0), cr_out(1))
            except CrystallizerError as error: raise InputError(str(error)) from error
        for node in graph['nodes']:
            if not is_separator(node): continue
            unit = equipment[node['id']]
            if not unit.get('calculated') or unit.get('error'):
                raise InputError(node['name'] + ': el separador de componentes no terminó de calcularse. ' + str(unit.get('error') or ''))
            def outlet(index): return streams[next(e['to'] for e in graph['edges'] if e['from'] == node['id'] and e.get('fromIndex', 0) == index)]
            try: unit['separation'] = separator_summary(node, streams[next(e['from'] for e in graph['edges'] if e['to'] == node['id'])], outlet(0), outlet(1), graph['compounds'])
            except SeparatorError as error: raise InputError(str(error)) from error
        if graph['model'] == SEAWATER:
            for node in graph['nodes']:
                if node['type'] != 'MaterialStream': continue
                liquid = next((p for p in streams[node['id']]['phases'] if p.get('name') == 'OverallLiquid' and p.get('fraction', 0) > 1e-9), None)
                salt = liquid['compounds'].get('Salt', {}).get('mass_fraction', 0) if liquid else 0
                if salt > SEAWATER_MAX_SALT + 1e-6:
                    raise InputError(f"{node['name']}: la salmuera llega a {salt * 100:.3g} % de sal y {SEAWATER_LIMIT_TEXT} Evaporá menos agua; para salmueras más concentradas usá agua y cloruro de sodio con NRTL.")
        for node in graph['nodes']:
            if not is_evaporator(node): continue
            outlet = {e.get('fromIndex', 0): streams[e['to']] for e in graph['edges'] if e['from'] == node['id']}
            feed = streams[next(e['from'] for e in graph['edges'] if e['to'] == node['id'])]
            unit = equipment[node['id']]
            if not unit.get('calculated') or unit.get('error'):
                raise InputError(node['name'] + ': el evaporador no terminó de calcularse. ' + str(unit.get('error') or ''))
            try: unit['evaporator'] = evaporator_summary(node, feed, outlet[0], outlet[1])
            except EvaporatorError as error: raise InputError(str(error)) from error
        for node in graph['nodes']:
            if node['type'] != 'Tank': continue
            feed = streams[next(e['from'] for e in graph['edges'] if e['to'] == node['id'] and by_id[e['from']]['type'] == 'MaterialStream')]
            product = streams[next(e['to'] for e in graph['edges'] if e['from'] == node['id'] and by_id[e['to']]['type'] == 'MaterialStream')]
            vapor = next((p.get('fraction') for p in feed['phases'] if p.get('name') == 'Vapor'), None)
            if not isinstance(vapor, (int, float)) or not math.isfinite(vapor) or vapor > 1e-6:
                raise InputError(node['name'] + ': el tanque requiere alimentación líquida sin vapor.')
            expected_p = feed['pressure_Pa'] - node['pressure_drop_kPa'] * 1000
            if expected_p <= 0:
                raise InputError(node['name'] + ': la pérdida de presión debe ser menor que la presión absoluta de entrada.')
            if not math.isclose(product['pressure_Pa'], expected_p, rel_tol=1e-5, abs_tol=1):
                raise InputError(node['name'] + ': el motor no conservó la pérdida de presión especificada.')
            unit = equipment[node['id']]
            if not unit.get('calculated') or unit.get('error'):
                raise InputError(node['name'] + ': el tanque no terminó de calcularse correctamente.')
            residence = unit.get('properties', {}).get('Residence Time', {})
            try: tau = float(residence['value'])
            except (KeyError, TypeError, ValueError): raise InputError(node['name'] + ': el motor no devolvió un tiempo de residencia válido.')
            if residence.get('units') != 's' or not math.isfinite(tau) or tau <= 0:
                raise InputError(node['name'] + ': el tiempo de residencia del motor no está expresado en segundos válidos.')
            expected_tau = node['volume_m3'] * feed['phases'][0]['density_kg_m3'] / feed['mass_flow_kg_s']
            if not math.isclose(tau, expected_tau, rel_tol=1e-5, abs_tol=1e-5):
                raise InputError(node['name'] + ': el tiempo de residencia no coincide con volumen y caudal.')
            unit['residence_time_s'] = tau
        for node in graph['nodes']:
            if node['type'] not in ('Compressor', 'Expander'): continue
            expanding = node['type'] == 'Expander'
            feed = streams[next(e['from'] for e in graph['edges'] if e['to'] == node['id'] and by_id[e['from']]['type'] == 'MaterialStream')]
            product = streams[next(e['to'] for e in graph['edges'] if e['from'] == node['id'] and by_id[e['to']]['type'] == 'MaterialStream')]
            vapor = next((p.get('fraction') for p in feed['phases'] if p.get('name') == 'Vapor'), None)
            if not isinstance(vapor, (int, float)) or not math.isfinite(vapor) or vapor < 1 - 1e-6:
                raise InputError(node['name'] + ': esta adaptación requiere alimentación completamente vapor; no admite líquido ni mezcla bifásica.')
            if expanding and not product['pressure_Pa'] < feed['pressure_Pa']:
                raise InputError(node['name'] + ': la presión de descarga del expansor debe ser menor que la de entrada.')
            if not expanding and not product['pressure_Pa'] > feed['pressure_Pa']:
                raise InputError(node['name'] + ': la presión de descarga debe superar la de entrada. Para expandir, usá el expansor.')
            if node.get('calc_mode', 'outlet_pressure') == 'outlet_pressure' and not math.isclose(product['pressure_Pa'], node['outlet_pressure_kPa'] * 1000, rel_tol=1e-5, abs_tol=1):
                raise InputError(node['name'] + ': el motor no conservó la presión de descarga especificada.')
            if not equipment[node['id']].get('calculated') or equipment[node['id']].get('error'):
                raise InputError(node['name'] + ': la máquina no terminó de calcularse correctamente.')
            if expanding:
                power = equipment[node['id']].get('properties', {}).get('Power Generated', {})
                try: generated = float(power['value'])
                except (KeyError, TypeError, ValueError): raise InputError(node['name'] + ': el motor no devolvió la potencia producida.')
                fluid_drop = feed['mass_flow_kg_s'] * feed['phases'][0]['enthalpy_kJ_kg'] - product['mass_flow_kg_s'] * product['phases'][0]['enthalpy_kJ_kg']
                if power.get('units') != 'kW' or not math.isfinite(generated) or generated <= 0 or not math.isclose(generated, fluid_drop, rel_tol=1e-5, abs_tol=1e-5):
                    raise InputError(node['name'] + ': la potencia producida no coincide con el descenso de entalpía del gas.')
                equipment[node['id']]['shaft_power_generated_kW'] = generated
        # Algunos paquetes pueden informar éxito sin respetar la especificación solicitada.
        for node in graph['nodes']:
            if node['type'] != 'MaterialStream' or any(e['to'] == node['id'] for e in graph['edges']): continue
            spec = node.get('flash_spec', 'TP')
            if spec in ('PH', 'PS'):
                key = 'enthalpy_kJ_kg' if spec == 'PH' else 'entropy_kJ_kgK'
                actual = streams[node['id']]['phases'][0][key]
                if not math.isclose(actual, node[key], rel_tol=1e-4, abs_tol=1e-4):
                    raise InputError(f"{node['name']}: el motor no conservó la especificación {spec}. Revisá el modelo y el estado solicitado.")
        def h(ident): return streams[ident]['phases'][0]['enthalpy_kJ_kg']
        reactor_heat = {}
        if any(n['type'] in REACTIVE for n in graph['nodes']):
            exported = call('dwsim_flowsheet_get_xml')
            if exported.get('truncated'): raise InputError('El proceso químico supera el tamaño de lectura del motor.')
            xml = ET.fromstring(exported['xml'])
            objects = call('dwsim_flowsheet_list_objects')['objects']
            for obj in objects:
                for element in xml.iter():
                    if element.findtext('Name') == obj['id'] and element.find('DeltaQ') is not None:
                        reactor_heat[obj['name']] = float(element.findtext('DeltaQ'))
        # Los balances se reconstruyen con propiedades del motor; h está en kJ/kg.
        checks = []
        for node in graph['nodes']:
            if node['type'].endswith('Stream'): continue
            ins = [e['from'] for e in graph['edges'] if e['to'] == node['id'] and e['from'] in streams]
            outs = [e['to'] for e in graph['edges'] if e['from'] == node['id'] and e['to'] in streams]
            mass_in = sum(streams[i]['mass_flow_kg_s'] for i in ins)
            mass_out = sum(streams[i]['mass_flow_kg_s'] for i in outs)
            heat = sum(streams[i]['mass_flow_kg_s'] * h(i) for i in outs) - sum(streams[i]['mass_flow_kg_s'] * h(i) for i in ins)
            if node['type'] in REACTIVE:
                if node['name'] not in reactor_heat: raise RuntimeError('No se pudo leer la potencia térmica del reactor en el motor.')
                heat = reactor_heat[node['name']]
            components = {}
            for compound in graph['compounds']:
                def component_flow(ident):
                    return streams[ident]['mass_flow_kg_s'] * streams[ident]['phases'][0]['compounds'][compound]['mass_fraction']
                cin, cout = sum(component_flow(i) for i in ins), sum(component_flow(i) for i in outs)
                components[compound] = {'in_kg_s': cin, 'out_kg_s': cout, 'residual_kg_s': cin - cout}
            checks.append({'id': node['id'], 'name': node['name'], 'mass_in': mass_in, 'mass_out': mass_out,
                           'mass_residual': mass_in - mass_out, 'heat_to_fluid_kW': heat, 'components': components,
                           'reactive':node['type'] in REACTIVE, 'energy_kind':'shaft' if node['type'] in ('Pump', 'Compressor', 'Expander') else 'heat'})
        return {'streams': streams, 'equipment': equipment, 'balances': checks,
                'elapsed_s': round(time.monotonic() - started, 2), 'engine': catalog['engine'], 'model': graph['model']}
    finally:
        engine.call('dwsim_flowsheet_close', flowsheet_id=fid)


def gateway_status():
    """Diagnóstico público limitado; nunca expone rutas locales, credenciales o procesos."""
    return {
        'gateway_version': GATEWAY_VERSION,
        'started_at': __import__('datetime').datetime.fromtimestamp(
            GATEWAY_STARTED_AT, tz=__import__('datetime').timezone.utc
        ).isoformat().replace('+00:00', 'Z'),
        'uptime_s': max(0, int(time.time() - GATEWAY_STARTED_AT)),
        'state': 'busy' if LOCK.locked() else 'ready',
        'supported_equipment': sorted(KINDS),
        'supported_features': ['simple_material_recycle', 'general_material_recycle', 'adjust_block', 'pump_energy_stream'],
    }


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8'}
    def setup(self):
        self.request.settimeout(15)
        super().setup()

    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cache-Control', 'no-store, no-transform')
        self.send_header('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
        super().end_headers()

    def json_response(self, code, data):
        body = json.dumps(data, ensure_ascii=False, allow_nan=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def valid_host(self):
        host = self.headers.get('Host')
        public_hosts = getattr(self.server, 'public_hosts', ())
        if host == 'sim-engine.internal' or host in public_hosts:
            key = self.headers.get('X-Origin-Key', '')
            return bool(self.server.origin_key and hmac.compare_digest(key, self.server.origin_key))
        return host in (f'localhost:{self.server.server_port}', f'127.0.0.1:{self.server.server_port}')

    def do_GET(self):
        if not self.valid_host(): return self.json_response(403, {'error': 'Acceso local únicamente.'})
        if self.path == '/desktop-mode.js' and getattr(self.server, 'desktop_mode', False):
            body = ('globalThis.SimDesktop = true;\nglobalThis.SimDesktopEngine = ' + json.dumps('debian' if sys.platform == 'linux' or self.server.shared_mcp else 'windows') + ';\nglobalThis.SimDesktopPlatform = ' + json.dumps(sys.platform) + ';\n').encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/javascript')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if self.path == '/api/status': return self.json_response(200, gateway_status())
        if self.path == '/api/catalog':
            # El catálogo se precarga al iniciar (Desktop y gateways públicos): servirlo
            # desde memoria evita un 409 «Motor ocupado» mientras otro alumno calcula.
            if self.server.engine.catalog is not None:
                return self.json_response(200, self.server.engine.catalog)
            if not LOCK.acquire(blocking=False): return self.json_response(409, {'error': 'Motor ocupado. Volvé a intentar en unos segundos.'})
            try: self.json_response(200, self.server.engine.get_catalog())
            except Exception as exc: self.json_response(503, {'error': str(exc)})
            finally: LOCK.release()
        elif self.path == '/api/dynamics/capabilities':
            # Desktop con motor integrado usa un proceso de DWSIM por consulta.
            lock = DESKTOP_CAPABILITIES_LOCK if self.server.desktop_mode and not self.server.shared_mcp else LOCK
            if not lock.acquire(blocking=False):
                return self.json_response(409, {'error': 'Motor ocupado.'})
            try:
                if self.server.shared_mcp:
                    self.json_response(200, dynamic_capabilities(self.server.engine))
                else:
                    with IsolatedEngine(self.server.engine.root) as worker:
                        self.json_response(200, dynamic_capabilities(worker))
            except Exception as exc:
                self.json_response(503, {'error': str(exc)})
            finally:
                lock.release()
        elif self.path.startswith('/api/'): self.json_response(404, {'error': 'Operación no disponible.'})
        else: super().do_GET()

    def do_POST(self):
        origin = self.headers.get('Origin')
        allowed = (None, f'http://{self.headers.get("Host")}', self.server.public_origin)
        if not self.valid_host() or origin not in allowed or self.headers.get('Sec-Fetch-Site') == 'cross-site':
            return self.json_response(403, {'error': 'Origen no autorizado.'})
        dynamic = self.path == '/api/dynamics/tank'
        if not dynamic and self.path != '/api/simulate': return self.json_response(404, {'error': 'Operación no disponible.'})
        if self.headers.get('Content-Type', '').split(';')[0] != 'application/json':
            return self.json_response(415, {'error': 'Se requiere JSON.'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 100000: raise InputError('Proceso vacío o demasiado grande.')
            graph = json.loads(self.rfile.read(length))
        except (ValueError, TypeError) as exc: return self.json_response(400, {'error': str(exc)})
        # Un proceso inválido se rechaza antes de pedir turno: no gasta cuota ni ocupa la cola.
        catalog = None if dynamic else getattr(self.server.engine, 'catalog', None)
        if catalog is not None:
            try: validate_graph(graph, catalog)
            except InputError as exc: return self.json_response(422, {'error': str(exc)})
            except Exception as exc: return self.json_response(503, {'error': str(exc)})
        token = self.server.limiter.admit() if self.server.public_origin else True
        if token is None:
            return self.json_response(429, {'error': 'El piloto alcanzó su límite de cálculos. Esperá unos minutos y volvé a intentar.'})
        outcome = self.server.queue.enter(self.client_disconnected)
        if outcome != 'ok':
            if self.server.public_origin: self.server.limiter.refund(token)
            if outcome == 'cancelled':
                self.close_connection = True
                return
            if outcome == 'full':
                return self.json_response(429, {'error': f'Hay {self.server.queue.waiting} cálculos en espera. Volvé a calcular en unos segundos.'})
            return self.json_response(429, {'error': 'Tu cálculo esperó demasiado en la cola del motor. Volvé a calcular en unos segundos.'})
        try:
            if not dynamic:
                if catalog is None:
                    catalog = self.server.engine.get_catalog()
                    validate_graph(graph, catalog)
            if dynamic:
                if self.server.shared_mcp:
                    data = run_real_tank(self.server.engine, graph)
                else:
                    with IsolatedEngine(self.server.engine.root) as worker:
                        data = run_real_tank(worker, graph)
            elif self.server.shared_mcp:
                data = simulate(self.server.engine, graph)
            else:
                with IsolatedEngine(self.server.engine.root) as worker:
                    worker.catalog = catalog
                    data = simulate(worker, graph)
            self.json_response(200, data)
        except (InputError, DynamicInputError) as exc: self.json_response(422, {'error': str(exc)})
        except Exception as exc: self.json_response(503, {'error': str(exc)})
        finally: self.server.queue.leave()

    def client_disconnected(self):
        """True si el navegador (o el túnel) cerró la conexión mientras esperaba su turno."""
        try:
            readable, _, _ = select.select([self.connection], [], [], 0)
            return bool(readable) and self.connection.recv(1, socket.MSG_PEEK) == b''
        except (OSError, ValueError):
            return True


EXCHANGE_DIR = None  # carpeta compartida con el motor (--exchange-dir); None usa el directorio temporal del sistema


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--engine-root', help='Carpeta del motor Windows con local-token.txt')
    parser.add_argument('--mcp-token-file', help='Token privado para el servicio MCP HTTP de Debian')
    parser.add_argument('--mcp-url', default='http://127.0.0.1:5901/mcp', help='URL del MCP HTTP local de Debian')
    parser.add_argument('--port', type=int, default=5910)
    parser.add_argument('--exchange-dir', default=None, help='Carpeta donde el gateway deja archivos para que los cargue el motor, si este no ve su /tmp (Debian con PrivateTmp)')
    parser.add_argument('--public-origin', default=None, help='Origen HTTPS autorizado, por ejemplo https://sim.lemeit.ar')
    parser.add_argument('--origin-key-file', default=None, help='Archivo privado para autenticar al Worker de Cloudflare')
    parser.add_argument('--desktop', action='store_true', help='Modo local de desarrollo sin servicios cloud')
    parser.add_argument('--max-per-minute', type=int, default=30, help='Tope global de cálculos por minuto (solo con --public-origin)')
    parser.add_argument('--max-per-hour', type=int, default=600, help='Tope global de cálculos por hora (solo con --public-origin)')
    parser.add_argument('--bind', default='127.0.0.1', help='Dirección de escucha; solo para el motor en la nube (por ejemplo 0.0.0.0 en un contenedor)')
    parser.add_argument('--public-host', default=None, help='Nombres de host públicos del motor en la nube, separados por comas (por ejemplo los de *.run.app); exige clave de origen')
    parser.add_argument('--queue-size', type=int, default=16, help='Cálculos que pueden esperar su turno')
    parser.add_argument('--queue-wait', type=float, default=35.0, help='Segundos máximos de espera en cola (el Worker corta a los 55 s)')
    args = parser.parse_args()
    if not (1 <= args.max_per_minute <= 600 and 1 <= args.max_per_hour <= 20000): parser.error('Topes de cálculo fuera de rango.')
    if not (0 <= args.queue_size <= 48): parser.error('--queue-size debe estar entre 0 y 48.')
    if not (1 <= args.queue_wait <= 45): parser.error('--queue-wait debe estar entre 1 y 45 s para quedar bajo el límite de 55 s del Worker.')
    if args.desktop and (args.public_origin or args.origin_key_file):
        parser.error('Desktop no admite publicación ni clave de origen.')
    if bool(args.engine_root) == bool(args.mcp_token_file):
        parser.error('Indicá --engine-root (Windows) o --mcp-token-file (Debian), pero no ambos.')
    if args.desktop and args.engine_root and not local_engine_executable(args.engine_root).is_file():
        parser.error('Falta el motor DWSIM local.')
    if args.mcp_token_file and args.mcp_url != 'http://127.0.0.1:5901/mcp':
        parser.error('En esta etapa Debian solo admite MCP en 127.0.0.1:5901.')
    if args.public_origin and not re.fullmatch(r'https://[a-z0-9.-]+', args.public_origin):
        parser.error('--public-origin debe ser un origen HTTPS sin ruta ni puerto.')
    if args.bind != '127.0.0.1' and not (args.public_origin and args.origin_key_file and args.public_host and not args.desktop):
        parser.error('--bind distinto de 127.0.0.1 exige --public-origin, --origin-key-file y --public-host (y no admite --desktop).')
    public_hosts = tuple(h for h in (args.public_host or '').split(',') if h)
    if args.public_host and not (args.bind != '127.0.0.1' and public_hosts and all(re.fullmatch(r'[a-z0-9]([a-z0-9.-]*[a-z0-9])?', h) for h in public_hosts)):
        parser.error('--public-host exige --bind y nombres de host válidos separados por comas.')
    if args.exchange_dir:
        if not (Path(args.exchange_dir).is_absolute() and Path(args.exchange_dir).is_dir() and os.access(args.exchange_dir, os.W_OK)):
            parser.error('--exchange-dir debe ser una carpeta absoluta existente con permiso de escritura.')
        EXCHANGE_DIR = args.exchange_dir
    server = BoundedServer((args.bind, args.port), partial(Handler, directory=str(ROOT / 'site')),
                           queue_size=args.queue_size, queue_wait_s=args.queue_wait,
                           max_per_minute=args.max_per_minute, max_per_hour=args.max_per_hour)
    server.desktop_mode = args.desktop
    server.public_hosts = public_hosts
    server.shared_mcp = bool(args.mcp_token_file)
    if args.desktop: print('SimProx Desktop: engine', flush=True)
    server.engine = RemoteMcpEngine(args.mcp_token_file, args.mcp_url) if server.shared_mcp else Engine(args.engine_root)
    server.public_origin = args.public_origin
    server.origin_key = Path(args.origin_key_file).read_text(encoding='utf-8').strip() if args.origin_key_file else None
    if args.public_origin and not server.origin_key: parser.error('La publicación requiere --origin-key-file.')
    if server.shared_mcp:
        if args.desktop:
            server.engine.rpc('tools/list')
            print('SimProx Desktop: catalog', flush=True)
        server.engine.get_catalog()
    else:
        with IsolatedEngine(args.engine_root) as bootstrap:
            if args.desktop: print('SimProx Desktop: catalog', flush=True)
            server.engine.catalog = bootstrap.get_catalog()
    print(f'Simulador local: http://{args.bind}:{server.server_port}', flush=True)
    server.serve_forever()
