import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../../../site/'+path,import.meta.url),'utf8');
const context=vm.createContext({});context.globalThis=context;vm.runInContext(read('simple-scope.js'),context);
const {SimSimpleScope:scope}=context;
test('Simple calcula solo los equipos de su biblioteca y en régimen estacionario',()=>{
  assert.ok(scope.requirements({nodes:[{type:'MaterialStream'},{type:'Heater'},{type:'EnergyStream'},{type:'Evaporator'}]}).simple);
  const hx=scope.requirements({nodes:[{type:'HeatExchanger'},{type:'CSTR'},{type:'CSTR'}]},{label:t=>({HeatExchanger:'Intercambiador de calor',CSTR:'Reactor CSTR'})[t]});
  assert.equal(hx.simple,false);assert.deepEqual([...hx.reasons],['Intercambiador de calor, Reactor CSTR']);
  assert.deepEqual([...scope.requirements({nodes:[{type:'Tank'}],simulation:{regime:'dynamic'}}).reasons],['régimen dinámico']);
  const options=scope.requirements({nodes:[{type:'Pump',name:'B-1',calc_mode:'power'}]},{usesAdvanced:n=>n.calc_mode==='power'});
  assert.deepEqual([...options.reasons],['opciones avanzadas en B-1']);
  assert.match(scope.message(options.reasons),/^Este proyecto usa funciones del modo Avanzado \(opciones avanzadas en B-1\)\. En Simple se puede ver y editar, pero para calcularlo pasá a Avanzado\.$/);
});
test('los ejemplos marcados para Avanzado son justo los que Simple no puede calcular',()=>{
  const html=read('index.html');const browser=html.slice(html.indexOf('<dialog id="examples-dialog"'));
  const articles=[...browser.matchAll(/<article class="example-entry"([^>]*)>([^]*?)<\/article>/g)];
  assert.equal(articles.length,29);
  let advanced=0;
  for(const [,attrs,body] of articles){
    const ids=[...body.matchAll(/data-example="([^"]+)"/g)].map(m=>m[1]);assert.ok(ids.length,attrs);
    const needs=ids.some(id=>!scope.requirements(JSON.parse(read(`examples/${id}.json`))).simple);
    assert.equal(/data-mode="avanzado"/.test(attrs),needs,`${attrs} · ${ids.join(', ')}`);advanced+=needs;
  }
  assert.equal(advanced,12);
});
test('Calcular avisa en Simple antes de enviar un proyecto avanzado y ofrece pasar a Avanzado',()=>{
  const js=read('app.js'),html=read('index.html');
  const calc=js.slice(js.indexOf('async function calculateProject(){'));
  assert.ok(calc.indexOf('SimSimpleScope.requirements')<calc.indexOf("return calculateDynamic()"),'el aviso va antes del cálculo dinámico');
  assert.ok(calc.indexOf('SimSimpleScope.requirements')<calc.indexOf('checkEngine()'),'no se consulta el motor');
  assert.match(js,/link\.textContent='Pasar a Avanzado'/);
  assert.match(html,/<script src="simple-scope\.js\?v=[^"]+" defer><\/script><script src="app\.js/);
  const library=js.slice(js.indexOf('const SIMPLE_STREAM_GROUPS'),js.indexOf('const equipmentGroups'));
  for(const [,type] of library.matchAll(/'([A-Z][A-Za-z]+)'(?!,\[)/g))assert.ok(scope.TYPES.includes(type),`${type} está en la biblioteca de Simple y debe poder calcularse ahí`);
  assert.match(js,/SIMPLE_STREAM_GROUPS=\[\['Corrientes',\['MaterialStream','EnergyStream'\]\]\]/);
});
test('el buscador de ejemplos oculta en Simple los casos de Avanzado',()=>{
  const browser=read('examples-browser.js');
  assert.match(browser,/simprox-view/);assert.match(browser,/los demás, en Avanzado/);
  const css=read('simple-view.css');
  assert.match(css,/#examples-quick-menu \[data-mode="avanzado"\]/);
  assert.match(css,/\[data-explorer-view="variables"\]/);assert.match(css,/#process-explorer-play/);
});
