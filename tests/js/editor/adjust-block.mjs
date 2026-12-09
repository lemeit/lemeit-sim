import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const context=vm.createContext({esc:v=>String(v),field:(k,l,u,v)=>`<f ${k}=${v}>`,selectField:(k,l,o,v)=>`<s ${k}=${v}>${o.map(x=>x[0]).join(',')}</s>`});
vm.runInContext(readFileSync(new URL('../../../site/adjust-block.js',import.meta.url),'utf8')+';globalThis.SimAdjust=SimAdjust;',context);
const A=context.SimAdjust;
const plain=v=>JSON.parse(JSON.stringify(v));
const graph=()=>({compounds:['Water','Ethanol'],edges:[{from:'f',to:'k'},{from:'k',to:'o'}],nodes:[
 {id:'f',type:'MaterialStream',name:'F',temperature_C:20,pressure_kPa:200,mass_flow:1},
 {id:'k',type:'Heater',name:'K',outlet_C:70},{id:'o',type:'MaterialStream',name:'O'}]});
test('variables ajustables dependen de la especificación vigente',()=>{
 const g=graph();
 assert.deepEqual(plain(A.manipulable(g.nodes[0],g)),['temperature_C','pressure_kPa','mass_flow']);
 assert.deepEqual(plain(A.manipulable(g.nodes[2],g)),[]);
 assert.deepEqual(plain(A.manipulable(g.nodes[1],g)),['outlet_C']);
 g.nodes[1].calc_mode='duty';assert.deepEqual(plain(A.manipulable(g.nodes[1],g)),['duty_kW']);
 g.nodes[0].flow_basis='molar';g.nodes[0].flash_spec='PV';
 assert.deepEqual(plain(A.manipulable(g.nodes[0],g)),['pressure_kPa','molar_flow']);
});
test('variables controlables: corrientes con compuestos y equipos con energía',()=>{
 const g=graph();
 assert.ok(A.quantities(g.nodes[2],g).some(q=>q[0]==='mass_fraction:Ethanol'));
 assert.deepEqual(plain(A.quantities(g.nodes[1],g).map(q=>q[0])),['energy_to_fluid_kW']);
 assert.deepEqual(plain(A.quantities({type:'EnergyStream'},g)),[]);
});
test('un ajuste incompleto se informa antes de calcular',()=>{
 const g=graph(),block={id:'a',type:'Adjust',name:'Ajuste 1',...A.defaults()};g.nodes.push(block);
 assert.match(A.missing(g),/qué variable se ajusta/);
 Object.assign(block,{manipulated_node:'f',manipulated_field:'mass_flow'});assert.match(A.missing(g),/qué variable se controla/);
 Object.assign(block,{controlled_node:'o',controlled_quantity:'temperature_C'});assert.match(A.missing(g),/valor objetivo/);
 block.target=80;assert.equal(A.missing(g),'');
 block.min=5;block.max=1;assert.match(A.missing(g),/mínimo/);
});
test('si la especificación cambia, la variable elegida se limpia',()=>{
 const g=graph(),block={id:'a',type:'Adjust',name:'A',...A.defaults(),manipulated_node:'k',manipulated_field:'outlet_C',controlled_node:'o',controlled_quantity:'temperature_C',target:80};g.nodes.push(block);
 g.nodes[1].calc_mode='duty';A.clean(block,g);
 assert.equal(block.manipulated_field,'');assert.equal(block.manipulated_node,'k');
});
test('la tabla de iteraciones muestra valor inicial, final y errores',()=>{
 const html=A.resultsHtml({adjusts:[{name:'Ajuste 1',iterations:2,manipulated:{name:'K',label:'Calor',unit:'kW',start:100,value:251},controlled:{name:'O',quantity:'temperature_C',target:80,value:80},history:[{iteration:1,value:100,controlled:43,error:-37},{iteration:2,value:251,controlled:80,error:0}]}]});
 assert.match(html,/Ajuste 1/);assert.match(html,/2 iteraciones/);assert.match(html,/Temperatura/);assert.equal((html.match(/<tr>/g)||[]).length,3);
 assert.equal(A.resultsHtml({}),'');
});

test('la especificación pide pendiente y ordenada en lugar de objetivo',()=>{
 const g=graph(),block={id:'s',type:'Spec',name:'Espec 1',...A.defaults('Spec'),manipulated_node:'f',manipulated_field:'mass_flow',controlled_node:'o',controlled_quantity:'temperature_C'};g.nodes.push(block);
 assert.equal(A.missing(g),'');
 block.slope=null;assert.match(A.missing(g),/pendiente/);
 block.slope=0.02;block.intercept=undefined;assert.match(A.missing(g),/ordenada/);
 block.intercept=0;assert.equal(A.missing(g),'');
 assert.equal(A.isBlock(block),true);
 assert.deepEqual(plain(A.manipulable(block,g)),[]);
});
test('el resultado de una especificación muestra la relación',()=>{
 const html=A.resultsHtml({adjusts:[{kind:'spec',name:'Espec 1',iterations:3,relation:{slope:0.02,intercept:0},manipulated:{name:'F',label:'Caudal másico',unit:'kg/s',start:1,value:1.07},controlled:{name:'O',quantity:'temperature_C',target:1.07,value:53.7},history:[{iteration:1,value:1,controlled:55,error:-0.1}]}]});
 assert.match(html,/y = 0,02·x \+ 0/);assert.match(html,/Espec 1/);
});
