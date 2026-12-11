import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const env={};runInNewContext(readFileSync(new URL('../../../site/simple-fluids.js',import.meta.url),'utf8'),env);
const fluids=env.SimFluids;
const catalog=JSON.parse(readFileSync(new URL('../../../site/catalog-cache.json',import.meta.url),'utf8'));
const html=readFileSync(new URL('../../../site/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../../../site/simple-view.css',import.meta.url),'utf8');

test('fluidos tipo: todos existen en el catálogo del motor y usan modelos de los ejemplos validados',()=>{
  assert.deepEqual([...fluids.available(catalog)].map(f=>f.id),['agua','agua-etanol','aire','benceno-tolueno','gas-natural','agua-de-mar','agua-azucar','salmuera-nacl']);
  for(const f of fluids.FLUIDS)assert.ok(catalog.models.includes(f.model),f.model);
  assert.equal(fluids.byId('agua').model,'Steam Tables (IAPWS-IF97)');
  assert.deepEqual([...fluids.byId('agua').compounds],['Water']);
});
test('fluidos tipo: un motor sin el compuesto o el modelo no los ofrece',()=>{
  assert.deepEqual([...fluids.available({compounds:['Water','Ethanol'],models:['NRTL']})].map(f=>f.id),['agua-etanol']);
  assert.equal(fluids.available(null).length,0);
});
test('fluidos tipo: reconoce el fluido de un proyecto sin importar el orden de los compuestos',()=>{
  assert.equal(fluids.match(['Ethanol','Water'],'NRTL')?.id,'agua-etanol');
  assert.equal(fluids.match(['Water','Ethanol'],'UNIQUAC'),null);
  assert.equal(fluids.match(['Nitrogen','Hydrogen','Ammonia'],'Peng-Robinson (PR)'),null);
});
test('fluidos tipo: «Otro…» siempre está y la opción elegida queda marcada',()=>{
  const out=fluids.choices(catalog,'aire');
  assert.match(out,/data-fluid-choice="otro"/);
  assert.match(out,/data-fluid-choice="aire" aria-pressed="true"/);
  assert.equal((out.match(/aria-pressed="true"/g)||[]).length,1);
});
test('Simple: catálogo y modelo se ocultan salvo con «Otro…»; Avanzado no cambia',()=>{
  for(const id of ['new-fluid','new-fluid-options','new-catalog','fluid-summary','fluid-options','compounds-catalog'])assert.ok(html.includes(`id="${id}"`),id);
  assert.match(html,/id="new-fluid" class="simple-only/);assert.match(html,/id="fluid-summary" class="simple-only/);
  assert.ok(html.indexOf('simple-fluids.js')<html.indexOf('src="app.js'));
  assert.match(css,/#new-project-dialog:not\(\[data-fluid="otro"\]\) #new-catalog/);
  assert.match(css,/#compounds-dialog:not\(\[data-fluid="otro"\]\) #compounds-catalog/);
});

const app=readFileSync(new URL('../../../site/app.js',import.meta.url),'utf8');
const column=readFileSync(new URL('../../../site/column-shortcut.js',import.meta.url),'utf8');
test('Simple: biblioteca con equipos básicos; columnas rigurosas, reactores, intercambiador y expansor quedan en Avanzado',()=>{
  const block=app.slice(app.indexOf('const SIMPLE_EQUIPMENT_GROUPS'),app.indexOf('const equipmentGroups'));
  for(const type of ['Mixer','Splitter','Separator','Tank','Heater','Cooler','Pump','Valve','Compressor','ShortcutColumn'])assert.match(block,new RegExp(`'${type}'`),type);
  for(const type of ['RigorousColumn','AbsorptionColumn','ConversionReactor','EquilibriumReactor','CSTR','PFR','HeatExchanger','Expander','ReliefValve'])assert.doesNotMatch(block,new RegExp(`'${type}'`),type);
  assert.match(app,/SIMPLE_STREAM_GROUPS=\[\['Corrientes',\['MaterialStream','EnergyStream'\]\]\]/);
  assert.match(app,/objectButtons\(\[\.\.\.streamGroups\(\),\.\.\.equipmentGroups\(\)\]\)/);
});
test('Simple: fichas sin tamaño del símbolo, corriente con temperatura, presión y caudal, y unidades de clase',()=>{
  assert.match(app,/if\(!isStream\(n\)&&isAdvancedView\(\)\)html\+=`<p class="inspector-section">DISEÑO/);
  assert.match(app,/\['temperature_C','pressure_kPa','mass_flow'\]\.map\(key=>streamField\(n,key\)\)/);
  assert.match(app,/SIMPLE_UNITS=\[\['°C','K'\],\['kPa','bar','atm'\],\['kg\/s','kg\/h'\]/);
  assert.match(app,/group\.includes\(u\)\|\|u===unit/,'conserva la unidad que ya usa el proyecto');
  assert.match(column,/if \(simple && !custom\)/);
});

test('fluidos tipo: soluciones acuosas para evaporadores (0.76.0)',()=>{
  assert.equal(fluids.match(['Salt','Water'],'Seawater IAPWS-08')?.id,'agua-de-mar');
  assert.equal(fluids.byId('agua-azucar').model,'NRTL');
  assert.deepEqual([...fluids.byId('salmuera-nacl').compounds],['Water','Sodium Chloride']);
  for(const id of ['agua-de-mar','agua-azucar','salmuera-nacl'])assert.ok(fluids.byId(id).compounds.every(c=>catalog.compounds.includes(c)),id);
});
