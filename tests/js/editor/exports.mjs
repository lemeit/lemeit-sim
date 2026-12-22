import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({TextEncoder});vm.runInContext(readFileSync(new URL('../../../site/exports.js',import.meta.url),'utf8'),ctx);const api=vm.runInContext('SimproxFiles',ctx);
test('CSV local e internacional escapan textos y conservan números negativos',()=>{
 const rows=[['Nombre','Caudal'],['=SUM(1;2)',-1.25],['A"B\nC',2],['A,B',Infinity]];
 assert.equal(api.csv(rows),'\ufeffNombre;Caudal\r\n"\'=SUM(1;2)";-1,25\r\n"A""B\nC";2\r\nA,B;\r\n');
 assert.equal(api.csv(rows,'international'),'Nombre,Caudal\r\n\'=SUM(1;2),-1.25\r\n"A""B\nC",2\r\n"A,B",\r\n');
});
test('tablas exportan valores del motor sin redondear y distinguen reacciones',()=>{const sheets=api.tables({title:'Prueba',nodes:[{id:'s',name:'Agua'},{id:'r',name:'Reactor'}]},{model:'IAPWS',engine:'DWSIM',elapsed_s:2,streams:{s:{temperature_K:300,pressure_Pa:101325,mass_flow_kg_s:1.23456789,phases:[{enthalpy_kJ_kg:100}]}},balances:[{id:'r',reactive:true,components:{Water:{in_kg_s:1,out_kg_s:2,residual_kg_s:-1}}}]});assert.equal(sheets.find(x=>x.name==='Corrientes').rows[1][1],1.23456789);assert.equal(sheets.find(x=>x.name==='Corrientes').rows[1][3],101.325);const comp=sheets.find(x=>x.name==='Componentes');assert.equal(comp.rows[1][4],-1);assert.match(comp.rows[1][5],/generación/);});


test('exportación distingue trabajo de eje de calor sin cambiar la potencia numérica',()=>{
 const sheets=api.tables({title:'Compresión',nodes:[{id:'k',name:'K1'}]},{streams:{},balances:[{id:'k',energy_kind:'shaft',heat_to_fluid_kW:152.233190001056}]});
 assert.equal(sheets.find(x=>x.name==='Balances').rows[1][4],152.233190001056);assert.equal(sheets.find(x=>x.name==='Balances').rows[1][6],'Trabajo de eje');
});

test('expansor exporta trabajo negativo hacia el fluido sin convertirlo en calor',()=>{
 const sheets=api.tables({title:'Expansión',nodes:[{id:'x',name:'X1'}]},{streams:{},balances:[{id:'x',energy_kind:'shaft',heat_to_fluid_kW:-66.6179460348}]});
 assert.equal(sheets.find(x=>x.name==='Balances').rows[1][4],-66.6179460348);assert.equal(sheets.find(x=>x.name==='Balances').rows[1][6],'Trabajo de eje');
});

function zipEntries(bytes){
 const entries={};
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const decoder=new TextDecoder();
 for(let offset=0;view.getUint32(offset,true)===0x04034b50;){
  assert.equal(view.getUint16(offset+8,true),0,'Método ZIP almacenado');
  const size=view.getUint32(offset+18,true),nameSize=view.getUint16(offset+26,true);
  const start=offset+30+nameSize+view.getUint16(offset+28,true);
  const name=decoder.decode(bytes.slice(offset+30,offset+30+nameSize));
  entries[name]=decoder.decode(bytes.slice(start,start+size));
  offset=start+size;
 }
 return entries;
}
const loadJson=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const example=loadJson('../../../site/examples/MulticomponentBalance.json');
const result6=loadJson('../../fixtures/example6-results.json');

test('Ejemplo 6 resuelto: ida y vuelta CSV es-AR e internacional y valores de referencia',()=>{
 const streams=api.tables(example,result6).find(x=>x.name==='Corrientes');
 assert.equal(streams.rows.length,9);
 assert.equal(streams.rows[1][6],941.2494715054087);
 assert.equal(streams.rows[1][7],44.919060011504634);
 assert.equal(streams.rows[1][4],0.10764946283363493);
 assert.equal(streams.rows[1][5],0.0003610580675285425);
 assert.ok(Math.abs(streams.rows.at(-1)[2]-25.00003571985945)<1e-12);
 for(const [locale,delimiter] of [['es-AR',';'],['international',',']]){
  const lines=api.csv(streams.rows,locale).trim().split('\r\n');
  assert.equal(lines.length,9);
  for(const [i,line] of lines.slice(1).entries()){
   const [name,...numbers]=line.split(delimiter);
   assert.equal(name,streams.rows[i+1][0]);
   assert.equal(numbers.length,7);
   for(const [j,number] of numbers.entries()){
    assert.match(number,locale==='es-AR'?/^-?\d+(,\d+)?(e[+-]\d+)?$/i:/^-?\d+(\.\d+)?(e[+-]\d+)?$/i);
    assert.equal(Number(number.replace(',','.')),streams.rows[i+1][j+1]);
   }
  }
 }
});

test('Ejemplo 6 resuelto: ida y vuelta XLSX con números, unidades, formatos y anchos',()=>{
 const sheets=api.tables(example,result6);
 sheets.at(-1).rows.push(['Texto de prueba','=1+1']);
 const entries=zipEntries(api.xlsx(sheets));
 assert.match(entries['xl/workbook.xml'],/Resumen.*Corrientes.*Balances.*Componentes.*Balance global.*Propiedades.*Flujos por compuesto.*Datos/);
 assert.match(entries['xl/_rels/workbook.xml.rels'],/Target="styles.xml"/);
 assert.match(entries['[Content_Types].xml'],/PartName="\/xl\/styles.xml"/);
 assert.match(entries['xl/styles.xml'],/formatCode="0\.############"/);
 const streams=entries['xl/worksheets/sheet2.xml'];
 assert.match(streams,/Temperatura \[°C\].*Presión \[kPa\].*Densidad \[kg\/m³\]/);
 assert.match(streams,/<col min="3" max="3" width="24" customWidth="1"\/>/);
 const rows=Array.from(streams.matchAll(/<row r="\d+">(.+?)<\/row>/g),match=>match[1]).slice(1);
 assert.equal(rows.length,8);
 for(const [i,row] of rows.entries()){
  const numeric=Array.from(row.matchAll(/<c t="n" s="\d+"><v>([^<]+)<\/v><\/c>/g),match=>Number(match[1]));
  assert.deepEqual(numeric,Array.from(sheets.find(x=>x.name==='Corrientes').rows[i+1].slice(1)));
 }
 const info=entries['xl/worksheets/sheet'+sheets.length+'.xml'];
 assert.match(info,/<c t="inlineStr"><is><t xml:space="preserve">=1\+1<\/t>/);
});

test('CSV unificado conserva todas las secciones, valores y registros sin mezclar columnas',()=>{
 const sheets=[{name:'Corrientes',rows:[['Corriente','Caudal [kg/s]'],['S1',1.23456789]]},{name:'Balances',rows:[['Equipo','Residuo [kg/s]'],['M1',-0.000001]]},{name:'Componentes',rows:[['Equipo','Componente','Entrada [kg/s]'],['M1','Water',1],['M1','Ethanol',2]]},{name:'Datos',rows:[['Proyecto','Prueba'],['Duración [s]',3.5]]}];
 const rows=api.unified(sheets);assert.ok(rows.every(row=>row.length===5));assert.equal(rows.find(r=>r[0]==='Corrientes'&&r[3]==='Caudal [kg/s]')[4],1.23456789);assert.equal(rows.find(r=>r[0]==='Balances')[4],-0.000001);
 assert.equal(rows.filter(r=>r[0]==='Componentes'&&r[3]==='Componente').length,2);assert.equal(rows.find(r=>r[3]==='Duración [s]')[4],3.5);assert.equal(rows.length,9);
});


test('intercambiador: exportación distingue intercambio de 40 kW y residuo prácticamente nulo',()=>{
 const graph={title:'HX13',nodes:[{id:'hx',type:'HeatExchanger',name:'HX1'},...['a','b','c','d'].map(id=>({id,type:'MaterialStream',name:id}))],edges:[
  {from:'a',to:'hx',toIndex:0},{from:'hx',to:'b',fromIndex:0},
  {from:'c',to:'hx',toIndex:1},{from:'hx',to:'d',fromIndex:1}
 ]};
 const s=(h)=>({mass_flow_kg_s:1,phases:[{name:'Mixture',enthalpy_kJ_kg:h}]});
 const result={streams:{a:s(335.1497),b:s(295.14969967),c:s(84.2),d:s(124.2)},balances:[{id:'hx',mass_in:2,mass_out:2,mass_residual:0,heat_to_fluid_kW:-0.00000033}]};
 const hx=api.thermalExchange(graph,result,'hx');
 assert.ok(Math.abs(hx.ceded_kW-40.00000033)<1e-8);
 assert.ok(Math.abs(hx.received_kW-40)<1e-8);
 assert.ok(Math.abs(hx.residual_kW+0.00000033)<1e-8);
 const data=api.tables(graph,result).find(x=>x.name==='Balances').rows;
 assert.match(data[0][7],/Potencia cedida/);
 assert.match(data[0][10],/Residuo energético/);
 assert.match(data[1][6],/no potencia interna/);
 assert.ok(Math.abs(data[1][9]-40)<1e-6);
 assert.equal(data[1][4],-0.00000033,'El valor original del gateway se preserva');
 assert.ok(api.unified(api.tables(graph,result)).some(row=>row[3].includes('Potencia intercambiada')&&Math.abs(row[4]-40)<1e-6));
 const incomplete={...result,streams:{...result.streams,d:{mass_flow_kg_s:1,phases:[]}}};
 assert.equal(api.thermalExchange(graph,incomplete,'hx'),null);
 assert.equal(api.tables(graph,incomplete).find(x=>x.name==='Balances').rows[1][9],null);
});

test('potencia de la corriente de energía sigue la flecha y conserva cero',()=>{
 const graph={nodes:[{id:'e',type:'EnergyStream'},{id:'u',type:'Cooler'}],edges:[{from:'u',to:'e'}]};
 const balance={id:'u',heat_to_fluid_kW:-82.4,energy_kind:'heat'};
 const result={balances:[balance]};
 assert.equal(api.energyTransfer(graph,result,'e').power_kW,82.4);
 assert.equal(api.energyTransfer(graph,result,'u'),null);
 balance.heat_to_fluid_kW=0;
 assert.equal(api.energyTransfer(graph,result,'e').power_kW,0);
 balance.heat_to_fluid_kW=12;
 assert.equal(api.energyTransfer(graph,result,'e').power_kW,-12);
 graph.edges=[{from:'e',to:'u'}];
 balance.energy_kind='shaft';
 assert.equal(api.energyTransfer(graph,result,'e').kind,'shaft');
 assert.equal(api.energyTransfer(graph,result,'e').power_kW,12);
 assert.equal(api.energyTransfer(graph,null,'e'),null);
 graph.edges=[];
 assert.equal(api.energyTransfer(graph,result,'e'),null);
});

test('La tabla Composición lista las fracciones por componente de cada fase, como el panel de la corriente',()=>{
 const graph={title:'Flash',nodes:[{id:'f',name:'Alimentación'},{id:'v',name:'Vapor'},{id:'z',name:'Sin flujo'}]};
 const phase=(name,fraction,w,y)=>({name,fraction,compounds:{Water:{mass_fraction:w,mole_fraction:y},Ethanol:{mass_fraction:1-w,mole_fraction:1-y}}});
 const result={model:'NRTL',streams:{
  f:{mass_flow_kg_s:2,phases:[phase('Mixture',1,.5,.7),phase('Vapor',.4,.3,.5),phase('OverallLiquid',.6,.6,.8),phase('Liquid1',.6,.6,.8)]},
  z:{mass_flow_kg_s:0,phases:[phase('Mixture',1,1,1)]}},balances:[]};
 const sheet=api.tables(graph,result).find(s=>s.name==='Composición');
 assert.deepEqual(Array.from(sheet.rows[0]),['Corriente','Fase','Fracción de la fase [mol/mol]','Componente','Fracción másica [kg/kg]','Fracción molar [mol/mol]']);
 assert.deepEqual(Array.from(sheet.rows.slice(1).map(r=>r.slice(0,4).join('|'))),['Alimentación|Mezcla global|1|Water','Alimentación|Mezcla global|1|Ethanol','Alimentación|Vapor|0.4|Water','Alimentación|Vapor|0.4|Ethanol','Alimentación|Líquido total|0.6|Water','Alimentación|Líquido total|0.6|Ethanol']);
 assert.equal(sheet.rows[3][4],.3);assert.equal(sheet.rows[3][5],.5);
 assert.equal(api.tables(graph,result).at(-1).name,'Datos');
 assert.ok(api.unified(api.tables(graph,result)).some(r=>r[0]==='Composición'&&r[3]==='Fracción molar [mol/mol]'));
});

test('exportación suma las hojas de cristalización y de reparto del separador',()=>{
 const crystallization={solute:'Potassium Nitrate',solvent:'Water',temperature_C:30,crystals_kg_s:0.006789,liquor_kg_s:0.020989,solute_in_kg_s:0.013386,solute_crystals_kg_s:0.006789,solute_liquor_kg_s:0.006597,yield_pct:50.7,feed_g_per_100g:93.01,liquor_g_per_100g:45.84,solubility_g_per_100g:45.84,feed_temperature_C:100,saturation_temperature_C:53.46,curve_error_pct:2.4,coefficients:{A:0.45,B:0.02,C:0.0002}};
 const sheets=api.tables({title:'Cristalizador',nodes:[{id:'c',name:'CR-1'},{id:'s',name:'CS-1'}]},{streams:{},balances:[],equipment:{c:{crystallization},s:{separation:{Water:{percent_outlet1:0,in_kg_s:1,outlet1_kg_s:0,outlet2_kg_s:1}}}}});
 const names=sheets.map(s=>s.name);
 assert.ok(names.indexOf('Cristalización')>=0&&names.indexOf('Cristalización')+1===names.indexOf('Reparto'));assert.equal(names.at(-1),'Datos');
 const row=sheets.find(s=>s.name==='Cristalización').rows[1];
 assert.equal(row[0],'CR-1');assert.equal(row[14],53.46);assert.equal(sheets.find(s=>s.name==='Reparto').rows[1][5],0);
 assert.equal(api.tables({title:'x',nodes:[]},{streams:{},balances:[]}).some(s=>s.name==='Cristalización'),false);
});

test('la hoja Resumen cuenta equipos, reciclo, balance global y energía',()=>{
 const graph={title:'Prueba',compounds:['A','B'],nodes:[
  {id:'f',type:'MaterialStream',name:'F'},{id:'m',type:'Mixer',name:'M-1'},{id:'h',type:'Heater',name:'H-1'},{id:'p',type:'MaterialStream',name:'P'},{id:'c',type:'MaterialStream',name:'C'},{id:'q',type:'EnergyStream',name:'Q'}],
  edges:[{from:'f',to:'m'},{from:'m',to:'c'},{from:'c',to:'h'},{from:'h',to:'p'},{from:'q',to:'h'}]};
 const stream=(m,T,h,a)=>({mass_flow_kg_s:m,molar_flow_mol_s:m*50,temperature_K:T,pressure_Pa:101325,phases:[{name:'Mixture',fraction:0,enthalpy_kJ_kg:h,density_kg_m3:1000,compounds:{A:{mass_fraction:a,mole_fraction:a},B:{mass_fraction:1-a,mole_fraction:1-a}}}]});
 const result={model:'NRTL',engine:'DWSIM 10.2.15',elapsed_s:3.2,
  streams:{f:stream(2,300,10,.5),c:stream(2,300,10,.5),p:stream(2,350,60,.5)},
  balances:[{id:'m',mass_in:2,mass_out:2,mass_residual:0,heat_to_fluid_kW:0,components:{}},{id:'h',mass_in:2,mass_out:2,mass_residual:0,heat_to_fluid_kW:100,components:{}}],
  recycle:{mode:'general_material',iterations:6,tear_streams:['c'],mass_residual_kg_s:1e-9,temperature_residual_K:0.001,pressure_residual_kPa:0}};
 const sheets=api.tables(graph,result,{portal:'0.82.3',gateway:'0.82.0',engine:'Windows',typeLabels:{Heater:'Calentador'}});
 assert.equal(sheets[0].name,'Resumen');
 const get=(group,field)=>sheets[0].rows.find(r=>r[0]===group&&r[1]===field)?.[2];
 assert.equal(get('Estructura','Equipos'),2);assert.equal(get('Estructura','Equipos · Calentador'),1);
 assert.equal(get('Estructura','Corrientes de materia'),3);assert.equal(get('Estructura','Corrientes de energía'),1);assert.equal(get('Estructura','Conexiones'),5);
 assert.equal(get('Estructura','Lista de alimentaciones'),'F');assert.equal(get('Estructura','Lista de productos'),'P');
 assert.equal(get('Reciclo','Iteraciones'),6);assert.equal(get('Reciclo','Corrientes de corte'),'C');
 assert.equal(get('Proyecto','Versión de SimProX Online'),'0.82.3');
 assert.equal(get('Balance global','Residuo global de masa [kg/s]'),0);
 assert.equal(get('Energía','Calor aportado al fluido [kW]'),100);
 assert.equal(get('Energía','Cambio de entalpía del proceso [kW]'),100);
 assert.equal(get('Energía','Diferencia con calor y trabajo externos [kW]'),0);
 assert.equal(get('Condiciones extremas','Temperatura máxima [°C]'),350-273.15);
 const global=sheets.find(x=>x.name==='Balance global').rows;
 assert.equal(JSON.stringify(global.at(-1)),JSON.stringify(['Total',2,2,0]));assert.equal(global[1][1],1);
 const flows=sheets.find(x=>x.name==='Flujos por compuesto').rows;assert.ok(flows.some(r=>r[0]==='P'&&r[1]==='A'&&r[2]===1));
 const props=sheets.find(x=>x.name==='Propiedades').rows;assert.equal(props[1][1],7200);
 const rows=api.unified(sheets);assert.ok(rows.every(r=>r.length===5));
 assert.ok(rows.some(r=>r[0]==='Resumen'&&r[2]==='Reciclo'&&r[3]==='Iteraciones'&&r[4]===6));
 assert.equal(rows[1][0],'Resumen');
});
test('sin metadatos ni reciclo la hoja Resumen no falla',()=>{
 const sheets=api.tables({title:'x',compounds:[],nodes:[],edges:[]},{streams:{},balances:[]});
 assert.equal(sheets[0].rows.find(r=>r[1]==='Hay reciclo')[2],'No');
});
