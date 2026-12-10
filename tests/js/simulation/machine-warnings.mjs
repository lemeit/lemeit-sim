import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({});
vm.runInContext(readFileSync(new URL('../../../site/machine-warnings.js',import.meta.url),'utf8'),context);
const W=context.SimMachineWarnings;
const graph=type=>({nodes:[{id:'a',type:'MaterialStream',name:'Producto líquido'},{id:'p',type,name:'P-1'},{id:'b',type:'MaterialStream',name:'Descarga'}],edges:[{from:'a',to:'p'},{from:'p',to:'b'}]});
const stream=(flow,vapor)=>({mass_flow_kg_s:flow,phases:[{name:'Mixture',fraction:1},{name:'Vapor',fraction:vapor},{name:'OverallLiquid',fraction:1-vapor}]});
test('bomba sin caudal: advierte en cualquier proceso',()=>{
 const w=W.check(graph('Pump'),{streams:{a:stream(0,1),b:stream(0,1)}});
 assert.equal(w.length,1);assert.equal(w[0].kind,'no_flow');assert.match(w[0].message,/0 kg\/s/);assert.match(w[0].hint,/vapor/);
});
test('bomba con vapor en la entrada: advierte con la fracción de DWSIM',()=>{
 const w=W.check(graph('Pump'),{streams:{a:stream(1,0.25),b:stream(1,0)}});
 assert.equal(w.length,1);assert.equal(w[0].kind,'vapor_feed');assert.equal(w[0].vapor,0.25);assert.match(w[0].message,/0,25/);assert.match(w[0].hint,/[Ee]nfriá o condensá/);
});
test('bomba con líquido y caudal: sin advertencias; sin resultados tampoco',()=>{
 assert.equal(W.check(graph('Pump'),{streams:{a:stream(1,0),b:stream(1,0)}}).length,0);
 assert.equal(W.check(graph('Pump'),{streams:{a:{mass_flow_kg_s:1,phases:[{name:'Mixture',fraction:1}]}}}).length,0);
 assert.equal(W.check(graph('Pump'),null).length,0);
});
test('compresor sin caudal advierte; el vapor no es advertencia para el compresor',()=>{
 assert.equal(W.check(graph('Compressor'),{streams:{a:stream(0,1)}})[0].kind,'no_flow');
 assert.equal(W.check(graph('Compressor'),{streams:{a:stream(1,1)}}).length,0);
});
test('el HTML escapa nombres',()=>{
 const g=graph('Pump');g.nodes[1].name='<b>';
 const html=W.html(W.check(g,{streams:{a:stream(0,0)}}));
 assert.match(html,/role="alert"/);assert.doesNotMatch(html,/<b>/);
});
test('Explorar proceso muestra el aviso (modo Simple oculta el inspector)',()=>{
 const src=readFileSync(new URL('../../../site/process-explorer.js',import.meta.url),'utf8');
 assert.match(src,/SimMachineWarnings\.check\(graph,result\)/);
 assert.match(src,/explorer-machine-warnings/);
});
test('error de DWSIM por bomba con solo vapor: se traduce y se asocia a la bomba',()=>{
 const g=graph('Pump');g.nodes[1].name='Bomba 1';
 const msg='DWSIM no resolvió el proceso: Bomba 1: The inlet stream carries no liquid, so there is nothing for a pump to move. Cool or pressurise the feed until it condenses, or use a compressor if it is a gas.';
 const t=W.translate(msg);
 assert.doesNotMatch(t,/inlet stream/);assert.match(t,/Bomba 1: La entrada no tiene líquido/);
 const w=W.fromError(g,msg);
 assert.equal(w.length,1);assert.equal(w[0].id,'p');assert.equal(w[0].kind,'vapor_feed');assert.equal(w[0].failed,true);
 assert.equal(W.fromError(g,'Otro error').length,0);
});
