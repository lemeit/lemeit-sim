import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// 0.77.0: evaporador por agua evaporada, sólidos disueltos en las corrientes y dilución en el mezclador.
const code = readFileSync(new URL('../../../site/evaporator.js', import.meta.url), 'utf8');
const context = {esc: s => String(s), field: (key, label, unit, value) => `[${key}=${value}]`, selectField: (key, label, values, value) => `[${key}:${value}|${values.map(v => v[0]).join(',')}]`};
vm.createContext(context);
vm.runInContext(code + '\nglobalThis.SimEvaporator=SimEvaporator;', context);
const E = context.SimEvaporator;
const plain = value => JSON.parse(JSON.stringify(value));
const stream = water => ({phases: [{name: 'Mixture', compounds: {Water: {mass_fraction: water}}}]});

function dilutionGraph() {
  return {compounds: ['Water', 'Sucrose'], nodes: [
    {id: 'syrup', type: 'MaterialStream', name: 'F1 · Jarabe'}, {id: 'water', type: 'MaterialStream', name: 'F2 · Agua'},
    {id: 'mix', type: 'Mixer', name: 'M-1'}, {id: 'out', type: 'MaterialStream', name: 'P1'}],
  edges: [{from: 'syrup', to: 'mix'}, {from: 'water', to: 'mix', toIndex: 1}, {from: 'mix', to: 'out'}]};
}

test('evaporador: Simple ofrece concentración final y agua evaporada; calor y temperatura quedan en Avanzado', () => {
  const node = {type: 'Evaporator', name: 'EV-1', ...plain(E.defaults())};
  const graph = {compounds: ['Water', 'Sucrose']};
  assert.match(E.inspector(node, graph, {advanced: false, advancedNote: () => '[nota]'}), /\[calc_mode:concentration\|concentration,evaporated\]/);
  node.calc_mode = 'evaporated'; E.ensure(node);
  assert.equal(node.evaporated_kg_s, 0.5);
  assert.equal(E.usesAdvanced(node), false);
  assert.match(E.inspector(node, graph, {advanced: false, advancedNote: () => '[nota]'}), /\[evaporated_kg_s=0.5\]/);
  assert.deepEqual(plain(E.issues(node, graph.compounds)), []);
  node.evaporated_kg_s = 0;
  assert.deepEqual(plain(E.issues(node, graph.compounds)), ['especificá el agua evaporada en kg/s.']);
  node.calc_mode = 'duty';
  assert.equal(E.usesAdvanced(node), true);
});

test('sólidos disueltos: solo en soluciones acuosas con soluto no volátil, evaporador o dilución', () => {
  assert.equal(E.solidsPct({compounds: ['Water', 'Sucrose'], nodes: []}, stream(0.85)).toFixed(6), '15.000000');
  assert.equal(E.solidsPct({compounds: ['Water', 'Ethanol'], nodes: []}, stream(0.85)), null);
  assert.equal(E.solidsPct({compounds: ['Water', 'Glycerol'], nodes: [{type: 'Evaporator'}]}, stream(0.9)).toFixed(6), '10.000000');
  assert.equal(E.solidsPct({compounds: ['Water'], nodes: []}, stream(1)), null);
});

test('dilución: elige una alimentación del mezclador, avisa en la corriente de agua y revisa los datos', () => {
  const graph = dilutionGraph(), mixer = graph.nodes[2];
  assert.match(E.dilutionInspector(mixer, graph), /\[dilute_with:\|,syrup,water\]/);
  mixer.dilute_with = 'water';
  assert.match(E.dilutionInspector(mixer, graph), /\[dilute_pct=10\]/);
  assert.deepEqual(plain(E.dilutionIssues(mixer, graph)), []);
  assert.match(E.diluentNote(graph.nodes[1], graph), /lo calcula M-1 para diluir hasta 10 %/);
  assert.equal(E.diluentNote(graph.nodes[0], graph), '');
  mixer.dilute_with = 'out'; mixer.dilute_pct = 0;
  assert.deepEqual(plain(E.dilutionIssues(mixer, graph)), ['el agua de dilución debe ser una alimentación conectada a este mezclador.', 'especificá la concentración de salida de sólidos en % (entre 0,01 y 99,9).']);
  const result = {equipment: {mix: {dilution: {diluent_id: 'water', water_kg_s: 2, outlet_solids_pct: 20}}}};
  mixer.dilute_with = 'water';
  assert.match(E.resultsHtml(graph, result), /data-dilution-results.*Agua de dilución \(F2 · Agua\)/s);
});

test('0.77.1: temperatura de ebullición en la ficha y aviso cuando el evaporador no evapora', () => {
  assert.equal(E.waterBoilingC(20).toFixed(2), '60.06');
  assert.equal(E.waterBoilingC(101.325).toFixed(2), '99.97');
  assert.equal(E.waterBoilingC(0.1), null);
  const node = {id: 'evap', type: 'Evaporator', name: 'EV-1', ...plain(E.defaults()), pressure_kPa: 20, calc_mode: 'temperature', outlet_C: 50};
  assert.match(E.inspector(node, {compounds: ['Water', 'Sucrose']}, {advanced: true, advancedNote: () => ''}), /data-water-boiling>.*60,06 °C/);
  const graph = {nodes: [node]};
  const result = evaporator => ({equipment: {evap: {evaporator}}});
  const [w] = plain(E.warnings(graph, result({temperature_C: 50, pressure_kPa: 20, vapor_kg_s: 0, water_boiling_C: 60.0586})));
  assert.equal(w.kind, 'no_boiling');
  assert.match(w.message, /A 50 °C y 20 kPa .* no hierve: el agua pura hierve a 60,06 °C/);
  assert.match(w.hint, /Subí la temperatura/);
  node.calc_mode = 'duty';
  assert.match(plain(E.warnings(graph, result({temperature_C: 50, pressure_kPa: 20, vapor_kg_s: 0, water_boiling_C: 60}))[0]).hint, /calor entregado/);
  assert.deepEqual(plain(E.warnings(graph, result({temperature_C: 61.7, pressure_kPa: 20, vapor_kg_s: 0.75, water_boiling_C: 60}))), []);
});
