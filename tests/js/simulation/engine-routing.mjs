import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({});
vm.runInContext(readFileSync(new URL('../../../site/engine-routing.js',import.meta.url),'utf8'),context);
const routing=context.SimEngineRouting;
const states={state:'ready',supported_equipment:['MaterialStream','EnergyStream','Mixer','Splitter','Heater','Cooler','Pump','Tank','Compressor','Expander','ConversionReactor','EquilibriumReactor'],supported_features:['simple_material_recycle']};
const example={nodes:[{id:'f',type:'MaterialStream'},{id:'m',type:'Mixer'},{id:'s',type:'MaterialStream'},{id:'d',type:'Splitter'},{id:'r',type:'MaterialStream'}],
edges:[{from:'f',to:'m'},{from:'m',to:'s'},{from:'s',to:'d'},{from:'d',to:'r'},{from:'r',to:'m'}]};
test('auto conserva destino efectivo o prueba alternativo; fijación no conmuta',()=>{
 // La nube es solo el último recurso: primero los motores de las PC, siempre.
 assert.deepEqual([...routing.order('auto','windows')],['windows','debian','cloud']);
 assert.deepEqual([...routing.order('auto','debian')],['debian','windows','cloud']);
 assert.deepEqual([...routing.order('auto','cloud')],['windows','debian','cloud']);
 assert.deepEqual([...routing.order('windows','debian')],['windows']);
 assert.deepEqual([...routing.order('cloud','windows')],['cloud']);
});
test('los motores antiguos no reciben reciclado y un gateway con la capacidad sí',()=>{
 assert.equal(routing.supports(states,example),true);
 assert.equal(routing.supports({...states,supported_features:[]},example),false);
 assert.equal(routing.supports({...states,state:'offline'},example),false);
 assert.equal(routing.supports({...states,supported_equipment:states.supported_equipment.filter(x=>x!=='Splitter')},example),false);
 assert.equal(routing.supports({...states,supported_features:[]},{nodes:[{id:'h',type:'Heater'}],edges:[]}),true);
});
test('modo fijo actualiza el motor señalado antes de verificar disponibilidad',()=>{
 const app=readFileSync(new URL('../../../site/app.js',import.meta.url),'utf8');
 const start=app.indexOf('async function selectCalculationEngine(mode)');
 const finish=app.indexOf('async function readCatalogResponse(',start);
 const selection=app.slice(start,finish);
 assert.ok(selection.indexOf("if(mode!=='auto')selectedEngine=mode;")>=0);
 assert.ok(selection.indexOf("if(mode!=='auto')selectedEngine=mode;")<selection.indexOf('paintConnection();'));
});
test('las causas de incompatibilidad identifican la capacidad faltante',()=>{
 const check=routing.check({...states,supported_features:[]},example);
 assert.equal(check.compatible,false);
 assert.match(check.reason,/simple_material_recycle/);
 assert.deepEqual([...check.missingFeatures],['simple_material_recycle']);
 const missing=routing.check({...states,supported_equipment:states.supported_equipment.filter(t=>t!=='Splitter')},example);
 assert.deepEqual([...missing.missing],['Splitter']);
});
test('la interfaz permite modo automático a alumnos y control administrativo al rol correcto',()=>{
 const html=readFileSync(new URL('../../../site/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../../../site/app.js',import.meta.url),'utf8');
 const session=readFileSync(new URL('../../../site/session-banner.js',import.meta.url),'utf8');
 assert.match(html,/value="auto">Automático/);
 assert.match(html,/id="engine-current"/);
 assert.ok(html.indexOf('engine-routing.js')<html.indexOf('app.js'));
 assert.match(app,/engineMode='auto'/);
 assert.match(app,/dataset.sessionRole!=='admin'/);
 assert.match(app,/checkEngine\(\{silent:true,exclude:\[calculationEngine\]\}\)/);
 assert.match(session,/sim-session-role/);
});
test('la bomba con corriente de energía solo va a gateways que la admiten',()=>{
 const pump={nodes:[{id:'f',type:'MaterialStream'},{id:'p',type:'Pump'},{id:'s',type:'MaterialStream'},{id:'w',type:'EnergyStream'}],edges:[{from:'f',to:'p'},{from:'p',to:'s'},{from:'w',to:'p',toPort:'energy-in'}]};
 assert.equal(routing.requirements(pump).pumpEnergy,true);
 assert.equal(routing.supports(states,pump),false);
 assert.match(routing.check(states,pump).reason,/pump_energy_stream/);
 assert.equal(routing.supports({...states,supported_features:['pump_energy_stream']},pump),true);
 assert.equal(routing.supports(states,{...pump,nodes:pump.nodes.slice(0,3),edges:pump.edges.slice(0,2)}),true);
});
