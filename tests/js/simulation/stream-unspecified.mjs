import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const stream=readFileSync(new URL('../../../site/stream-properties.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../../../site/app.js',import.meta.url),'utf8');
function load(){const c=vm.createContext({});for(const f of ['unit-tools.js','stream-properties.js'])vm.runInContext(readFileSync(new URL('../../../site/'+f,import.meta.url),'utf8'),c);return c.SimproxStreams;}
test('una corriente de entrada nueva se crea sin especificar',()=>{
  assert.match(app,/temperature_C:null,pressure_kPa:null,mass_flow:null/);
  assert.doesNotMatch(app,/type==='MaterialStream'\)Object\.assign\(node,\{temperature_C:25/);
});
test('el cálculo se detiene con aviso si una corriente está sin especificar',()=>{
  assert.match(app,/está sin especificar: falta/);
  assert.ok(app.indexOf('está sin especificar: falta')<app.indexOf('return calculateDynamic()'));
});
test('missing() lista lo que falta definir',()=>{
  const S=load();
  const n={flash_spec:'TP',temperature_C:null,pressure_kPa:101.325,mass_flow:null,composition:{Water:0}};
  assert.deepEqual([...S.missing(n,['Water'])],['temperatura','caudal','composición']);
  assert.deepEqual([...S.missing({...n,temperature_C:25,mass_flow:1,composition:{Water:1}},['Water'])],[]);
});
