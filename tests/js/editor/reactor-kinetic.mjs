import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../../../site/reactor-kinetic.js', import.meta.url), 'utf8');
const context = {esc: s => String(s), field: (key, label, unit, value) => `[${key}=${value}]`, selectField: (key, label, values, value) => `[${key}:${value}]`, streamField: () => '[outlet]'};
vm.createContext(context);
vm.runInContext(code + '\nglobalThis.SimKinetic=SimKinetic;', context);
const K = context.SimKinetic;
const plain = value => JSON.parse(JSON.stringify(value));
const compounds = ['Water', 'Ethanol', 'Acetic acid', 'Ethyl acetate'];
const ready = (type = 'CSTR') => {
  const node = {type, name: 'R-1', ...plain(K.defaults(compounds, type))};
  node.base_compound = 'Ethyl acetate';
  Object.assign(node.stoichiometry, {'Ethyl acetate': -1, Water: -1, Ethanol: 1, 'Acetic acid': 1});
  node.orders['Ethyl acetate'] = 1;
  return node;
};

test('reconoce CSTR y PFR y entrega valores iniciales distintos', () => {
  assert.ok(K.isKinetic({type: 'CSTR'}) && K.isKinetic({type: 'PFR'}) && !K.isKinetic({type: 'ConversionReactor'}));
  assert.equal(plain(K.defaults(compounds, 'CSTR')).volume_m3, 1);
  assert.deepEqual(plain(K.defaults(compounds, 'PFR')), {...plain(K.defaults(compounds, 'PFR')), length_m: 5, diameter_m: 0.5, tubes: 1});
  assert.equal(plain(K.defaults(compounds)).thermal_mode, 'isothermal');
});

test('un reactor completo no tiene observaciones y los datos faltantes se detectan', () => {
  assert.deepEqual(plain(K.issues(ready('CSTR'), compounds)), []);
  assert.deepEqual(plain(K.issues(ready('PFR'), compounds)), []);
  const bad = (change, type = 'CSTR') => K.issues({...ready(type), ...change}, compounds).length > 0;
  assert.ok(bad({A: 0}) && bad({Ea_kJ_mol: -1}) && bad({volume_m3: 0}) && bad({phase: 'Vapor'}) && bad({base_compound: 'Ethanol'}));
  assert.ok(bad({orders: {Water: 0, 'Ethyl acetate': 0, Ethanol: 0, 'Acetic acid': 0}}) && bad({orders: {Water: 9}}));
  assert.ok(bad({length_m: 0}, 'PFR') && bad({diameter_m: 0}, 'PFR') && bad({tubes: 1.5}, 'PFR') && bad({thermal_mode: 'temperature', outlet_C: undefined}));
});

test('un diagrama antiguo se completa con valores por defecto sin perder lo dibujado', () => {
  const node = {type: 'PFR', name: 'PFR-1'};
  K.ensure(node, compounds);
  assert.equal(node.length_m, 5); assert.equal(Object.keys(node.orders).length, 4); assert.equal(node.base_compound, 'Water');
});

test('la ficha pide orden de cada compuesto, A, Ea y la geometría', () => {
  const html = K.inspector(ready('PFR'), {compounds});
  for (const key of ['order:Water', 'order:Ethyl acetate', 'A=', 'Ea_kJ_mol=', 'length_m=', 'diameter_m=', 'tubes=', 'thermal_mode:']) assert.ok(html.includes(key), key);
  assert.ok(!K.inspector(ready('CSTR'), {compounds}).includes('length_m'));
});

test('la tarjeta de resultados informa conversión, tiempo de residencia y calor', () => {
  const node = {...ready('CSTR'), id: 'r'};
  const result = {equipment: {r: {kinetic: {conversion: 0.4952, base_compound: 'Ethyl acetate', residence_time_s: 981.1, volume_m3: 1, heat_kW: 10.337, outlet_C: 50}}}};
  const html = K.resultsHtml({nodes: [node]}, result);
  assert.match(html, /Conversión de Ethyl acetate/); assert.match(html, /49,52/); assert.match(html, /981,1/); assert.match(html, /kτ\/\(1\+kτ\)/);
  assert.equal(K.resultsHtml({nodes: [node]}, {equipment: {}}), '');
});
