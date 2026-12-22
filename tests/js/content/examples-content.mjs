import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../../../site/' + path,import.meta.url),'utf8');
const projects = ['mix','HeaterWater','CoolerWater','SplitterWater','WaterEthanol','MulticomponentBalance','ConversionReactor','EquilibriumReactor','ThermalNetwork','AmmoniaBypass','FlashDrum','PumpValve','HeatExchangerWater'];
const close = (a,b,tol=1e-9) => assert.ok(Math.abs(a-b)<tol,`Se esperaba ${b} pero se obtuvo ${a}`);

test('menú, selector y guía incluyen los trece ejemplos en orden',()=>{
  const index=read('index.html'),guide=read('ejemplos.html');
  const positions=projects.map(id=>{
    assert.ok(index.includes(`<option value="${id}">`),`Falta la opción ${id}`);
    assert.ok(index.includes(`data-example="${id}"`),`Falta el botón ${id}`);
    assert.ok(guide.includes(`href="examples/${id}.json"`),`Falta descarga ${id}`);
    return index.indexOf(`data-example="${id}"`);
  });
  assert.deepEqual(positions,[...positions].sort((a,b)=>a-b));
  for(let i=5;i<projects.length;i++)assert.ok(guide.includes(`id="${projects[i]}"`));
});

test('el índice enlaza todos los ejercicios en orden',()=>{
  const guide=read('ejemplos.html');
  const index=guide.match(/<nav class="exercise-index"[^>]*>(.*?)<\/nav>/s)[1];
  const links=[...index.matchAll(/href="#([^"]+)"/g)].map(match=>match[1]);
  const sections=[...guide.matchAll(/<section id="([^"]+)"><details/g)].map(match=>match[1]);
  assert.deepEqual(links,sections);
  assert.deepEqual(links.slice(-10),['RigorousColumn','KineticReactors','CstrButylAcetate','PfrEthyleneGlycol','EthyleneGlycolCSTR','EthyleneGlycolPFR','SeawaterEvaporator','SugarVacuumEvaporator','Felder4_7','Felder6_5_2']);
});

test('caso 06 utiliza operaciones admitidas y conexiones únicas',()=>{
  const g=JSON.parse(read('examples/MulticomponentBalance.json'));
  assert.equal(g.version,1);assert.equal(g.model,'NRTL');
  assert.deepEqual(g.compounds,['Water','Ethanol','Acetone']);
  assert.equal(g.nodes.length,11);
  assert.equal(g.edges.length,10);
  assert.equal(g.nodes.filter(n=>n.type==='Mixer').length,2);
  assert.equal(g.nodes.filter(n=>n.type==='Splitter').length,1);
  const byId=new Map(g.nodes.map(n=>[n.id,n]));
  assert.equal(byId.size,g.nodes.length);
  const occupied=new Set();
  for(const edge of g.edges){
    const a=byId.get(edge.from),b=byId.get(edge.to);
    assert.ok(a&&b);
    assert.notEqual(a.type.endsWith('Stream'),b.type.endsWith('Stream'));
    for(const key of [`${edge.from}:out:${edge.fromIndex??0}`,`${edge.to}:in:${edge.toIndex??0}`]){
      assert.ok(!occupied.has(key),`Puerto duplicado: ${key}`);
      occupied.add(key);
    }
  }
  assert.equal(byId.get('d1').split,0.6);
  assert.equal(g.edges.filter(e=>e.to==='m1').length,3);
  assert.equal(g.edges.filter(e=>e.to==='m2').length,2);
  for(const n of g.nodes.filter(n=>n.type==='MaterialStream'&&!g.edges.some(e=>e.to===n.id))){
    assert.deepEqual(Object.keys(n.composition).sort(),[...g.compounds].sort());
    close(Object.values(n.composition).reduce((a,b)=>a+b),1);
  }
});

test('caso 06 resuelve el sistema inverso y conserva cada componente',()=>{
  const g=JSON.parse(read('examples/MulticomponentBalance.json'));
  const feed=id=>g.nodes.find(n=>n.id===id);
  const x=feed('f2').mass_flow,y=feed('f3').mass_flow;
  // Dos especificaciones independientes: agua 41,5 %, etanol 35 % en S1.
  close(.265*x+.315*y,.285);
  close(.35*x-.15*y,.15);
  const det=.265*(-.15)-.315*.35;
  assert.ok(Math.abs(det)>1e-8);
  const xSolve=(.285*(-.15)-.315*.15)/det;
  const ySolve=(.265*.15-.35*.285)/det;
  close(xSolve,.6);close(ySolve,.4);
  const component=id=>g.compounds.map(c=>feed(id).mass_flow*feed(id).composition[c]);
  const f1=component('f1'),f2=component('f2'),f3=component('f3'),f4=component('f4');
  const s1=f1.map((v,i)=>v+f2[i]+f3[i]);
  const p1=s1.map(v=>.6*v);
  const p2=s1.map((v,i)=>.4*v+f4[i]);
  [s1,p1,p2].forEach((values,i)=>values.forEach((v,j)=>close(v,[[.83,.7,.47],[.498,.42,.282],[.382,.43,.488]][i][j])));
  close(p1.reduce((a,b)=>a+b),1.2);
  close(p2.reduce((a,b)=>a+b),1.3);
  for(let i=0;i<3;i++)close(f1[i]+f2[i]+f3[i]+f4[i],p1[i]+p2[i]);
});

test('los reactores de conversión y equilibrio conservan sus proyectos descargables',()=>{
  const conversion=JSON.parse(read('examples/ConversionReactor.json'));
  const equilibrium=JSON.parse(read('examples/EquilibriumReactor.json'));
  assert.ok(conversion.nodes.some(n=>n.type==='ConversionReactor'));
  assert.ok(equilibrium.nodes.some(n=>n.type==='EquilibriumReactor'));
  assert.ok(conversion.nodes.find(n=>n.type==='ConversionReactor').conversion===50);
  assert.ok(equilibrium.nodes.find(n=>n.type==='EquilibriumReactor').stoichiometry.Ammonia===2);
  assert.ok(read('ejemplos.html').includes('no se impone como en un reactor de conversión'));
});

test('la guía distingue referencias analíticas de ejemplos DWSIM verificados',()=>{
  const guide=read('ejemplos.html');
  assert.match(guide,/resultados de referencia calculados con DWSIM/);
  assert.match(guide,/referencias de materia verificadas analíticamente/i);
  assert.doesNotMatch(guide.split('<section id="TankFillingDynamic">')[0],/Windows|Debian/);
  assert.match(guide,/id="TankFillingDynamic"/);
  assert.match(guide,/no mediciones experimentales/i);
  assert.match(guide,/modelo termodinámico/i);
});

test('cada ejercicio 01–13 conserva una resolución numerada paso a paso',()=>{
 const guide=read('ejemplos.html');
 for(const id of projects){
  const section=guide.split(`<section id="${id}">`)[1]?.split('</section>')[0];
  assert.ok(section?.includes('Resolución paso a paso'),id);
  assert.ok((section.match(/<ol>/g)||[]).length>=1,id);
  assert.ok((section.match(/<li>/g)||[]).length>=4,id);
 }
});

test('caso 11 flash NRTL conecta entrada, vapor y líquido y documenta residuo del motor',()=>{
 const g=JSON.parse(read('examples/FlashDrum.json'));
 const guide=read('ejemplos.html'),app=read('app.js');
 assert.equal(g.model,'NRTL');
 assert.deepEqual(g.compounds,['Water','Ethanol']);
 assert.equal(g.nodes.find(n=>n.id==='flash').type,'Separator');
 assert.deepEqual(g.edges.filter(e=>e.from==='flash').map(e=>e.fromIndex).sort(),[0,1]);
 assert.match(guide,/7,131099×10⁻⁶/);
 assert.match(guide,/1,171057×10⁻⁵/);
 assert.match(app,/Separator: \{label:'Separador flash'/);
});

test('caso 12 bomba y válvula, catálogo y referencias didácticas consistentes',()=>{
 const graph=JSON.parse(read('examples/PumpValve.json'));
 const guide=read('ejemplos.html');
 const catalog=read('catalogo.html');
 assert.equal(graph.model,'Steam Tables (IAPWS-IF97)');
 assert.equal(graph.nodes.find(n=>n.type==='Pump').outlet_pressure_kPa,500);
 assert.equal(graph.nodes.find(n=>n.type==='Pump').efficiency_pct,75);
 assert.equal(graph.nodes.find(n=>n.type==='Valve').outlet_pressure_kPa,200);
 assert.match(guide,/id="PumpValve"/);
 assert.match(guide,/Entalpía de válvula/);
 assert.ok(catalog.includes('<td>Pump</td><td>Disponible · 0.11.0'));
 assert.ok(catalog.includes('<td>Valve</td><td>Disponible · 0.11.0'));
});

test('caso 13 intercambiador con dos entradas, dos salidas y resultados térmicos Debian',()=>{
 const graph=JSON.parse(read('examples/HeatExchangerWater.json'));
 const guide=read('ejemplos.html'),catalog=read('catalogo.html');
 const hx=graph.nodes.find(n=>n.type==='HeatExchanger');
 assert.equal(hx.heat_duty_kW,40);
 assert.deepEqual(graph.edges.filter(e=>e.to==='hx').map(e=>e.toIndex).sort(),[0,1]);
 assert.deepEqual(graph.edges.filter(e=>e.from==='hx').map(e=>e.fromIndex).sort(),[0,1]);
 assert.match(guide,/id="HeatExchangerWater"/);
 assert.match(guide,/0,00000033 kW/);
 assert.ok(catalog.includes('<td>HeatExchanger</td><td>Disponible · 0.12.0'));
});

test('caso 21 · columna shortcut: ficha, selector y datos coherentes',()=>{
  const index=read('index.html'),guide=read('ejemplos.html');
  assert.ok(index.includes('<option value="ShortcutColumn">'));assert.ok(index.includes('data-example="ShortcutColumn"'));
  assert.ok(guide.includes('href="examples/ShortcutColumn.json"'));assert.ok(guide.includes('id="ShortcutColumn"'));
  const g=JSON.parse(read('examples/ShortcutColumn.json'));
  assert.equal(g.version,1);assert.deepEqual(g.compounds,['Benzene','Toluene']);
  const column=g.nodes.find(n=>n.type==='ShortcutColumn');
  assert.equal(column.light_key,'Benzene');assert.equal(column.heavy_key,'Toluene');
  assert.equal(g.edges.filter(e=>e.from===column.id).length,2);
});

test('caso 22 · columna rigurosa: ficha, selector y datos coherentes',()=>{
  const index=read('index.html'),guide=read('ejemplos.html');
  assert.ok(index.includes('<option value="RigorousColumn">'));assert.ok(index.includes('data-example="RigorousColumn"'));
  assert.ok(guide.includes('href="examples/RigorousColumn.json"'));assert.ok(guide.includes('id="RigorousColumn"'));
  const g=JSON.parse(read('examples/RigorousColumn.json'));
  assert.equal(g.version,1);assert.deepEqual(g.compounds,['Benzene','Toluene']);
  const column=g.nodes.find(n=>n.type==='RigorousColumn');
  assert.equal(column.stages,20);assert.equal(column.feed_stage,10);assert.equal(column.reboiler_spec,'bottoms_mol_s');
  assert.equal(g.edges.filter(e=>e.from===column.id).length,2);
});

test('caso 23 · reactores cinéticos: ficha, selector y datos coherentes',()=>{
  const index=read('index.html'),guide=read('ejemplos.html');
  assert.ok(index.includes('<option value="KineticReactors">'));assert.ok(index.includes('data-example="KineticReactors"'));
  assert.ok(guide.includes('href="examples/KineticReactors.json"'));assert.ok(guide.includes('id="KineticReactors"'));
  const g=JSON.parse(read('examples/KineticReactors.json'));
  assert.equal(g.version,1);assert.equal(g.compounds.length,4);
  const cstr=g.nodes.find(n=>n.type==='CSTR'),pfr=g.nodes.find(n=>n.type==='PFR');
  assert.equal(cstr.volume_m3,1);assert.ok(Math.abs(Math.PI/4*pfr.diameter_m**2*pfr.length_m*pfr.tubes-1)<1e-3);
  assert.equal(cstr.orders['Ethyl acetate'],1);assert.equal(cstr.A,pfr.A);
});

test('casos 24 y 25 · CSTR y PFR por separado, con datos de los tutoriales de DWSIM',()=>{
  const index=read('index.html'),guide=read('ejemplos.html');
  for(const id of ['CstrButylAcetate','PfrEthyleneGlycol']){
    assert.ok(index.includes(`<option value="${id}">`));assert.ok(index.includes(`data-example="${id}"`));
    assert.ok(guide.includes(`href="examples/${id}.json"`));assert.ok(guide.includes(`id="${id}"`));
    const g=JSON.parse(read(`examples/${id}.json`));
    assert.equal(g.version,1);assert.equal(g.model,"Raoult's Law");assert.equal(g.nodes.length,3);assert.equal(g.edges.length,2);
    const feed=g.nodes.find(n=>n.type==='MaterialStream'&&n.composition);
    assert.equal(feed.composition_basis,'molar');close(Object.values(feed.composition).reduce((a,b)=>a+b),1);
    assert.deepEqual(Object.keys(feed.composition).sort(),[...g.compounds].sort());
  }
  const cstr=JSON.parse(read('examples/CstrButylAcetate.json')).nodes.find(n=>n.type==='CSTR');
  assert.equal(cstr.volume_m3,4);assert.equal(cstr.A,1e-5);assert.equal(cstr.orders['Methyl acetate'],1);assert.equal(cstr.orders['1-butanol'],1);
  // Balance del CSTR de segundo orden equimolar con el τ y la C0 del motor: X/(1−X)² = Da.
  const Da=1e-5*3208.7*5165,X=1-(-1+Math.sqrt(1+4*Da))/(2*Da);close(X,0.9252,5e-4);
  const pfr=JSON.parse(read('examples/PfrEthyleneGlycol.json')).nodes.find(n=>n.type==='PFR');
  assert.ok(Math.abs(Math.PI/4*pfr.diameter_m**2*pfr.length_m*pfr.tubes-1)<1e-3);assert.equal(pfr.A,0.005);assert.equal(pfr.orders['Ethylene oxide'],1);
});

test('casos 26 y 27 · CSTR y PFR de casos publicados y datos coherentes',()=>{
  const index=read('index.html'),guide=read('ejemplos.html');
  for(const id of ['EthyleneGlycolCSTR','EthyleneGlycolPFR']){
    assert.ok(index.includes(`<option value="${id}">`));assert.ok(index.includes(`data-example="${id}"`));
    assert.ok(guide.includes(`href="examples/${id}.json"`));assert.ok(guide.includes(`id="${id}"`));
  }
  assert.ok(index.indexOf('data-example="PfrEthyleneGlycol"')<index.indexOf('data-example="EthyleneGlycolCSTR"'));
  assert.ok(index.indexOf('data-example="EthyleneGlycolCSTR"')<index.indexOf('data-example="EthyleneGlycolPFR"'));
  assert.ok(guide.includes('dwsim.fossee.in/lab-migration/lab-migration-run/1'));assert.ok(guide.includes('dwsim.fossee.in/flowsheeting-project/dwsim-flowsheet-run/255'));
  const c=JSON.parse(read('examples/EthyleneGlycolCSTR.json')),p=JSON.parse(read('examples/EthyleneGlycolPFR.json'));
  for(const g of [c,p]){
    assert.equal(g.version,1);assert.equal(g.model,"Raoult's Law");assert.deepEqual(g.compounds,['Ethylene oxide','Water','Ethylene glycol']);
    const reactors=g.nodes.filter(n=>n.type==='CSTR'||n.type==='PFR');assert.equal(reactors.length,1);
    const r=reactors[0];assert.equal(r.A,0.005);assert.equal(r.Ea_kJ_mol,0);assert.equal(r.orders['Ethylene oxide'],1);assert.equal(r.base_compound,'Ethylene oxide');
    const feed=g.nodes.find(n=>n.type==='MaterialStream'&&n.composition);close(Object.values(feed.composition).reduce((a,b)=>a+b,0),1);
    assert.equal(g.edges.length,2);
  }
  const cstr=c.nodes.find(n=>n.type==='CSTR'),pfr=p.nodes.find(n=>n.type==='PFR');
  assert.equal(cstr.volume_m3,2);assert.equal(cstr.thermal_mode,'isothermal');assert.equal(cstr.phase,'Liquid');
  assert.ok(Math.abs(Math.PI/4*pfr.diameter_m**2*pfr.length_m*pfr.tubes-350)<0.01);assert.equal(pfr.thermal_mode,'temperature');close(pfr.outlet_C,146.85,1e-9);
});

test('casos 28 y 29 · evaporadores con soluciones acuosas',()=>{
  const index=read('index.html'),guide=read('ejemplos.html');
  for(const id of ['SeawaterEvaporator','SugarVacuumEvaporator']){
    assert.ok(index.includes(`<option value="${id}">`));assert.ok(index.includes(`data-example="${id}"`));
    assert.ok(guide.includes(`href="examples/${id}.json"`));assert.ok(guide.includes(`id="${id}"`));
    const g=JSON.parse(read(`examples/${id}.json`));const evap=g.nodes.filter(n=>n.type==='Evaporator');
    assert.equal(evap.length,1);assert.equal(evap[0].calc_mode,'concentration');assert.equal(g.edges.length,3);
    assert.deepEqual(g.edges.filter(e=>e.from===evap[0].id).map(e=>e.fromIndex),[0,1]);
  }
  const sea=JSON.parse(read('examples/SeawaterEvaporator.json')),sugar=JSON.parse(read('examples/SugarVacuumEvaporator.json'));
  assert.equal(sea.model,'Seawater IAPWS-08');assert.deepEqual(sea.compounds,['Water','Salt']);
  assert.equal(sugar.model,'NRTL');assert.equal(sugar.nodes.find(n=>n.type==='Evaporator').pressure_kPa,20);
  assert.ok(index.indexOf('data-example="EthyleneGlycolPFR"')<index.indexOf('data-example="SeawaterEvaporator"'));
});

test('los ejemplos cumplen las reglas de identificadores y nombres que valida el editor al abrir un archivo',()=>{
  const ids=[...read('index.html').matchAll(/data-example="([^"]+)"/g)].map(m=>m[1]);
  for(const id of new Set(ids)){
    const graph=JSON.parse(read(`examples/${id}.json`));
    const seen=new Set();
    for(const n of graph.nodes){
      assert.match(n.id,/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/,`${id}: identificador ${n.id}`);
      assert.ok(!seen.has(n.id),`${id}: identificador repetido ${n.id}`);seen.add(n.id);
      assert.ok(typeof n.name==='string'&&n.name.trim()&&n.name.length<=45,`${id}: nombre inválido (${n.name.length} caracteres) ${n.name}`);
    }
  }
});
