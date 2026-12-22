/* Exportaciones locales. Valores numéricos originales del motor; sin red ni dependencias. */
'use strict';
const SimproxFiles=(()=>{
 const xml=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'');
 const text=s=>{const v=String(s??'');return /^[=+@\-\t\r]/.test(v)?"'"+v:v;};
 const finite=value=>typeof value==='number'&&Number.isFinite(value);
 function csv(rows,locale='es-AR'){
  const local=locale==='es-AR',separator=local?';':',';
  const field=value=>{
   if(typeof value==='number')return finite(value)?(local?String(value).replace('.',','):String(value)):'';
   const escaped=text(value);
   return escaped.includes(separator)||/["\r\n]/.test(escaped)?'"'+escaped.replaceAll('"','""')+'"':escaped;
  };
  return (local?'\ufeff':'')+rows.map(row=>row.map(field).join(separator)).join('\r\n')+'\r\n';
 }
 const convert=(value,fn)=>finite(value)?fn(value):null;
 // Intercambiador de dos lados: cada puerto de materia debe estar conectado una vez.
 // Los valores se DEDUCEN de caudal y entalpía de las corrientes devueltos por DWSIM.
 // No interpretar el cambio neto de entalpía como la potencia intercambiada.
 function thermalExchange(graph,result,id){
  const edges=graph?.edges||[],nodes=new Map((graph?.nodes||[]).map(n=>[n.id,n]));
  const hflow=streamId=>{
   const s=result?.streams?.[streamId],p=s?.phases?.find(x=>x.name==='Mixture')??s?.phases?.[0];
   return finite(s?.mass_flow_kg_s)&&finite(p?.enthalpy_kJ_kg)?s.mass_flow_kg_s*p.enthalpy_kJ_kg:null;
  };
  const side=[];
  for(let i=0;i<2;i++){
   const incoming=edges.filter(e=>e.to===id&&nodes.get(e.from)?.type==='MaterialStream'&&(e.toIndex??0)===i);
   const outgoing=edges.filter(e=>e.from===id&&nodes.get(e.to)?.type==='MaterialStream'&&(e.fromIndex??0)===i);
   if(incoming.length!==1||outgoing.length!==1)return null;
   const hin=hflow(incoming[0].from),hout=hflow(outgoing[0].to);
   if(!finite(hin)||!finite(hout))return null;
   side.push(hout-hin);
  }
  const gained=side.filter(v=>v>0).reduce((s,v)=>s+v,0);
  const lost=-side.filter(v=>v<0).reduce((s,v)=>s+v,0);
  if(!(gained>0&&lost>0))return null;
  return {ceded_kW:lost,received_kW:gained,exchanged_kW:(lost+gained)/2,residual_kW:side[0]+side[1],side_delta_kW:side};
 }
 // El balance usa signo positivo hacia el fluido. La corriente usa el sentido de su flecha.
 function energyTransfer(graph,result,id){
  if(!graph.nodes.some(n=>n.id===id&&n.type==='EnergyStream'))return null;
  const edges=graph.edges.filter(edge=>edge.from===id||edge.to===id);
  if(edges.length!==1)return null;
  const edge=edges[0],intoEquipment=edge.from===id;
  const equipmentId=intoEquipment?edge.to:edge.from;
  const balance=result?.balances?.find(entry=>entry.id===equipmentId);
  if(!finite(balance?.heat_to_fluid_kW))return null;
  const power=intoEquipment?balance.heat_to_fluid_kW:-balance.heat_to_fluid_kW;
  return {equipmentId,power_kW:power===0?0:power,kind:balance.energy_kind==='shaft'?'shaft':'heat'};
 }

 // Resumen del proceso: estructura, ejecución, reciclo, balance global y energía.
 // Todo se deduce de la gráfica y del resultado de DWSIM; nada se estima fuera del motor.
 const isStream=n=>String(n.type||'').endsWith('Stream');
 const isMaterial=n=>isStream(n)&&n.type!=='EnergyStream';
 const mixtureOf=s=>s?.phases?.find(p=>p.name==='Mixture')??s?.phases?.[0];
 function boundaryStreams(graph){
  const nodes=graph.nodes||[],edges=graph.edges||[],ids=new Set(nodes.filter(isMaterial).map(n=>n.id));
  const feeds=[],products=[];
  for(const n of nodes.filter(isMaterial)){
   const fromEquipment=edges.some(e=>e.to===n.id&&!ids.has(e.from)),toEquipment=edges.some(e=>e.from===n.id&&!ids.has(e.to));
   if(!fromEquipment)feeds.push(n.id);
   if(!toEquipment)products.push(n.id);
  }
  return {feeds,products};
 }
 const componentFlow=(result,id,compound)=>{
  const s=result.streams?.[id],c=mixtureOf(s)?.compounds?.[compound];
  return finite(s?.mass_flow_kg_s)&&finite(c?.mass_fraction)?s.mass_flow_kg_s*c.mass_fraction:null;
 };
 const enthalpyFlow=(result,id)=>{const s=result.streams?.[id],p=mixtureOf(s);return finite(s?.mass_flow_kg_s)&&finite(p?.enthalpy_kJ_kg)?s.mass_flow_kg_s*p.enthalpy_kJ_kg:null;};
 const sum=values=>values.every(finite)?values.reduce((a,b)=>a+b,0):null;
 function globalBalance(graph,result){
  const {feeds,products}=boundaryStreams(graph);
  const massIn=sum(feeds.map(id=>result.streams?.[id]?.mass_flow_kg_s)),massOut=sum(products.map(id=>result.streams?.[id]?.mass_flow_kg_s));
  const rows=[['Compuesto','Entrada al proceso [kg/s]','Salida del proceso [kg/s]','Residuo o consumo neto [kg/s]']];
  for(const compound of graph.compounds||[]){
   const cin=sum(feeds.map(id=>componentFlow(result,id,compound))),cout=sum(products.map(id=>componentFlow(result,id,compound)));
   rows.push([compound,cin,cout,finite(cin)&&finite(cout)?cin-cout:null]);
  }
  rows.push(['Total',massIn,massOut,finite(massIn)&&finite(massOut)?massIn-massOut:null]);
  return {rows,feeds,products,massIn,massOut};
 }
 const ADIABATIC=['Mixer','Splitter','Valve'];
 function energySummary(graph,result,boundary){
  const typeOf=id=>graph.nodes.find(n=>n.id===id)?.type;
  let heatIn=0,heatOut=0,shaftIn=0,shaftOut=0,exchanged=0,usable=true;
  for(const b of result.balances||[]){
   const type=typeOf(b.id);
   if(!finite(b.heat_to_fluid_kW)){usable=false;continue;}
   if(ADIABATIC.includes(type))continue;
   if(type==='HeatExchanger'){const hx=thermalExchange(graph,result,b.id);if(hx)exchanged+=hx.exchanged_kW;continue;}
   if(b.energy_kind==='shaft'){if(b.heat_to_fluid_kW>=0)shaftIn+=b.heat_to_fluid_kW;else shaftOut+=b.heat_to_fluid_kW;}
   else if(b.heat_to_fluid_kW>=0)heatIn+=b.heat_to_fluid_kW;else heatOut+=b.heat_to_fluid_kW;
  }
  const hIn=sum(boundary.feeds.map(id=>enthalpyFlow(result,id))),hOut=sum(boundary.products.map(id=>enthalpyFlow(result,id)));
  const delta=finite(hIn)&&finite(hOut)?hOut-hIn:null,external=heatIn+heatOut+shaftIn+shaftOut;
  return {usable,heatIn,heatOut,shaftIn,shaftOut,exchanged,hIn,hOut,delta,external};
 }
 function summarySheet(graph,result,meta){
  const nodes=graph.nodes||[],edges=graph.edges||[],name=id=>nodes.find(n=>n.id===id)?.name||id;
  const label=type=>meta.typeLabels?.[type]||type;
  const rows=[['Grupo','Campo','Valor']];
  const add=(group,field,value)=>rows.push([group,field,value===undefined?null:value]);
  const now=new Date();
  add('Proyecto','Proyecto',graph.title);
  add('Proyecto','Modelo termodinámico',result.model);
  add('Proyecto','Motor de simulación',result.engine||'DWSIM');
  add('Proyecto','Motor usado en esta corrida',meta.engine??null);
  add('Proyecto','Versión de SimProX Online',meta.portal??null);
  add('Proyecto','Versión del gateway',meta.gateway??null);
  add('Proyecto','Exportado (hora local)',now.toLocaleString('es-AR',{hour12:false}));
  add('Proyecto','Exportado [UTC]',now.toISOString());
  const equipment=nodes.filter(n=>n.type&&!isStream(n)),counts=new Map();
  for(const n of equipment)counts.set(n.type,(counts.get(n.type)||0)+1);
  const material=nodes.filter(isMaterial),energy=nodes.filter(n=>n.type==='EnergyStream');
  add('Estructura','Equipos',equipment.length);
  for(const [type,count] of [...counts].sort((a,b)=>label(a[0]).localeCompare(label(b[0]),'es')))add('Estructura','Equipos · '+label(type),count);
  add('Estructura','Corrientes de materia',material.length);
  add('Estructura','Corrientes de energía',energy.length);
  add('Estructura','Conexiones',edges.length);
  add('Estructura','Compuestos',(graph.compounds||[]).length);
  add('Estructura','Lista de compuestos',(graph.compounds||[]).join(', '));
  const balance=globalBalance(graph,result);
  add('Estructura','Alimentaciones al proceso',balance.feeds.length);
  add('Estructura','Lista de alimentaciones',balance.feeds.map(name).join(', '));
  add('Estructura','Productos del proceso',balance.products.length);
  add('Estructura','Lista de productos',balance.products.map(name).join(', '));
  add('Ejecución','Duración del cálculo [s]',result.elapsed_s);
  const recycle=result.recycle;
  add('Reciclo','Hay reciclo',recycle?'Sí':'No');
  if(recycle){
   add('Reciclo','Método',recycle.mode==='general_material'?'Reciclo general (corrientes de corte con aceleración de Anderson)':recycle.mode==='simple_material'?'Reciclo simple (sustitución directa)':recycle.mode);
   add('Reciclo','Iteraciones',recycle.iterations);
   if(recycle.tear_streams)add('Reciclo','Corrientes de corte',recycle.tear_streams.map(name).join(', '));
   add('Reciclo','Residuo del caudal de retorno [kg/s]',recycle.mass_residual_kg_s);
   add('Reciclo','Residuo de temperatura [K]',recycle.temperature_residual_K);
   add('Reciclo','Residuo de presión [kPa]',recycle.pressure_residual_kPa);
  }
  add('Balance global','Masa que entra al proceso [kg/s]',balance.massIn);
  add('Balance global','Masa que sale del proceso [kg/s]',balance.massOut);
  add('Balance global','Residuo global de masa [kg/s]',finite(balance.massIn)&&finite(balance.massOut)?balance.massIn-balance.massOut:null);
  const hasReaction=(result.balances||[]).some(b=>b.reactive);
  add('Balance global','Reacción en el proceso',hasReaction?'Sí · el residuo por compuesto es consumo o generación':'No');
  const e=energySummary(graph,result,balance);
  if(e.usable){
   add('Energía','Calor aportado al fluido [kW]',e.heatIn);
   add('Energía','Calor retirado del fluido [kW]',e.heatOut);
   add('Energía','Trabajo de eje recibido [kW]',e.shaftIn);
   add('Energía','Trabajo de eje producido [kW]',e.shaftOut);
   add('Energía','Potencia intercambiada entre corrientes (intercambiadores, aprox.) [kW]',e.exchanged);
   add('Energía','Entalpía de las alimentaciones [kW]',e.hIn);
   add('Energía','Entalpía de los productos [kW]',e.hOut);
   add('Energía','Cambio de entalpía del proceso [kW]',e.delta);
   add('Energía','Diferencia con calor y trabajo externos [kW]',finite(e.delta)?e.delta-e.external:null);
  }
  const live=Object.entries(result.streams||{}).filter(([,r])=>finite(r.temperature_K)&&r.mass_flow_kg_s>1e-12);
  if(live.length){
   const by=(key,pick)=>live.reduce((a,b)=>pick(b[1][key],a[1][key])?b:a);
   const hot=by('temperature_K',(x,y)=>x>y),cold=by('temperature_K',(x,y)=>x<y),high=by('pressure_Pa',(x,y)=>x>y),low=by('pressure_Pa',(x,y)=>x<y);
   add('Condiciones extremas','Temperatura máxima [°C]',hot[1].temperature_K-273.15);
   add('Condiciones extremas','Corriente más caliente',name(hot[0]));
   add('Condiciones extremas','Temperatura mínima [°C]',cold[1].temperature_K-273.15);
   add('Condiciones extremas','Corriente más fría',name(cold[0]));
   add('Condiciones extremas','Presión máxima [kPa]',high[1].pressure_Pa/1000);
   add('Condiciones extremas','Corriente de mayor presión',name(high[0]));
   add('Condiciones extremas','Presión mínima [kPa]',low[1].pressure_Pa/1000);
   add('Condiciones extremas','Corriente de menor presión',name(low[0]));
  }
  return {sheet:{name:'Resumen',keyValue:true,rows},balance};
 }
 // Propiedades derivadas de las corrientes, sin rehacer cálculos termodinámicos.
 function streamExtras(graph,result){
  const name=id=>graph.nodes.find(n=>n.id===id)?.name||id;
  const props=[['Corriente','Caudal [kg/h]','Caudal molar [kmol/h]','Masa molar [kg/kmol]','Caudal volumétrico [m³/h]','Fracción de vapor [mol/mol]','Fracción de líquido [mol/mol]','Temperatura [K]','Presión [Pa]']];
  const flows=[['Corriente','Compuesto','Caudal másico [kg/s]','Caudal molar [mol/s]']];
  for(const [id,r] of Object.entries(result.streams||{})){
   const live=Math.abs(r.mass_flow_kg_s)>=1e-12,mix=mixtureOf(r),vapor=r.phases?.find(p=>p.name==='Vapor'),liquid=r.phases?.find(p=>p.name==='OverallLiquid');
   const mw=live&&finite(r.molar_flow_mol_s)&&r.molar_flow_mol_s>0?r.mass_flow_kg_s/r.molar_flow_mol_s*1000:null;
   props.push([name(id),convert(r.mass_flow_kg_s,v=>v*3600),convert(r.molar_flow_mol_s,v=>v*3.6),mw,live&&finite(mix?.density_kg_m3)&&mix.density_kg_m3>0?r.mass_flow_kg_s/mix.density_kg_m3*3600:null,live?(vapor?.fraction??0):null,live?(liquid?.fraction??null):null,r.temperature_K,r.pressure_Pa]);
   for(const [compound,v] of Object.entries(mix?.compounds||{}))flows.push([name(id),compound,live?r.mass_flow_kg_s*v.mass_fraction:0,live&&finite(r.molar_flow_mol_s)?r.molar_flow_mol_s*v.mole_fraction:0]);
  }
  return [{name:'Propiedades',rows:props},{name:'Flujos por compuesto',rows:flows}];
 }
 function tables(graph,result,meta={}){
  const name=id=>graph.nodes.find(n=>n.id===id)?.name||id;
  const streams=[['Corriente','Caudal [kg/s]','Temperatura [°C]','Presión [kPa]','Entalpía [kJ/kg]','Entropía [kJ/(kg K)]','Densidad [kg/m³]','Caudal molar [mol/s]']];
  for(const [id,r] of Object.entries(result.streams||{})){const p=Math.abs(r.mass_flow_kg_s)<1e-12?{}:r.phases?.find(p=>p.name==='Mixture')??r.phases?.[0]??{};streams.push([name(id),r.mass_flow_kg_s,convert(r.temperature_K,v=>v-273.15),convert(r.pressure_Pa,v=>v/1000),p.enthalpy_kJ_kg,p.entropy_kJ_kgK,p.density_kg_m3,r.molar_flow_mol_s]);}
  const balances=[['Equipo','Entrada [kg/s]','Salida [kg/s]','Residuo masa [kg/s]','Energía neta al fluido [kW]','Reactivo','Tipo de transferencia','Potencia cedida (HX) [kW]','Potencia recibida (HX) [kW]','Potencia intercambiada aprox. (HX) [kW]','Residuo energético (HX) [kW]']];
  const components=[['Equipo','Componente','Entrada [kg/s]','Salida [kg/s]','Residuo o consumo neto [kg/s]','Interpretación']];
  for(const b of result.balances||[]){const type=graph.nodes.find(n=>n.id===b.id)?.type;const hx=type==='HeatExchanger'?thermalExchange(graph,result,b.id):null;balances.push([name(b.id),b.mass_in,b.mass_out,b.mass_residual,b.heat_to_fluid_kW,b.reactive?'Sí':'No',['Mixer','Splitter','Valve'].includes(type)?'Residuo de entalpía (adiabático)':type==='HeatExchanger'?'Cambio neto de entalpía · no potencia interna':b.energy_kind==='shaft'?'Trabajo de eje':'Calor',hx?.ceded_kW??null,hx?.received_kW??null,hx?.exchanged_kW??null,hx?.residual_kW??null]);for(const [compound,c] of Object.entries(b.components||{}))components.push([name(b.id),compound,c.in_kg_s,c.out_kg_s,c.residual_kg_s,b.reactive?'Consumo (+), generación (−)':'Residuo']);}
  // Composición por fase de cada corriente, con las mismas reglas que el panel de la corriente: la mezcla global siempre;
  // el vapor y los líquidos solo si existen (Líquido 1 solo si hay un segundo líquido).
  const phaseNames={Mixture:'Mezcla global',Vapor:'Vapor',Liquid:'Líquido total',OverallLiquid:'Líquido total',Liquid1:'Líquido 1',Liquid2:'Líquido 2',Aqueous:'Acuosa',Solid:'Sólido'};
  const composition=[['Corriente','Fase','Fracción de la fase [mol/mol]','Componente','Fracción másica [kg/kg]','Fracción molar [mol/mol]']];
  for(const [id,r] of Object.entries(result.streams||{})){
   if(Math.abs(r.mass_flow_kg_s)<1e-12)continue;
   const phases=r.phases||[],mixture=phases.find(p=>p.name==='Mixture')??phases[0],twoLiquids=phases.some(p=>p.name==='Liquid2'&&p.fraction>1e-10);
   for(const ph of phases){
    if(ph!==mixture&&!(ph.fraction>1e-10))continue;
    if(ph.name==='Liquid1'&&!twoLiquids)continue;
    for(const [compound,v] of Object.entries(ph.compounds||{}))composition.push([name(id),phaseNames[ph.name]||ph.name,ph===mixture?1:ph.fraction,compound,v.mass_fraction,v.mole_fraction]);
   }
  }
  // Equipos con resultados propios: cristalizador y reparto del separador de componentes.
  const crystallization=[['Equipo','Soluto','Solvente','Temperatura de operación [°C]','Cristales [kg/s]','Aguas madres [kg/s]','Soluto en la alimentación [kg/s]','Soluto en los cristales [kg/s]','Soluto en las aguas madres [kg/s]','Soluto recuperado [%]','Alimentación [g/100 g solvente]','Aguas madres [g/100 g solvente]','Solubilidad a la temperatura de operación [g/100 g solvente]','Temperatura de la alimentación [°C]','Temperatura de saturación de la alimentación [°C]','Error del ajuste de la curva [%]','Coeficiente A [g/g]','Coeficiente B [g/g/K]','Coeficiente C [g/g/K²]']];
  const separation=[['Equipo','Compuesto','Entrada [kg/s]','Salida 1 [kg/s]','Salida 2 [kg/s]','Porcentaje a la salida 1 [%]']];
  for(const [id,unit] of Object.entries(result.equipment||{})){
   const c=unit?.crystallization;
   if(c)crystallization.push([name(id),c.solute,c.solvent,c.temperature_C,c.crystals_kg_s,c.liquor_kg_s,c.solute_in_kg_s,c.solute_crystals_kg_s,c.solute_liquor_kg_s,c.yield_pct,c.feed_g_per_100g,c.liquor_g_per_100g,c.solubility_g_per_100g,c.feed_temperature_C,c.saturation_temperature_C,c.curve_error_pct,c.coefficients?.A,c.coefficients?.B,c.coefficients?.C]);
   for(const [compound,v] of Object.entries(unit?.separation||{}))separation.push([name(id),compound,v.in_kg_s,v.outlet1_kg_s,v.outlet2_kg_s,v.percent_outlet1]);
  }
  const extra=[...(crystallization.length>1?[{name:'Cristalización',rows:crystallization}]:[]),...(separation.length>1?[{name:'Reparto',rows:separation}]:[])];
  const {sheet:summary,balance}=summarySheet(graph,result,meta||{});
  return [summary,{name:'Corrientes',rows:streams},{name:'Balances',rows:balances},{name:'Componentes',rows:components},{name:'Composición',rows:composition},...extra,{name:'Balance global',rows:balance.rows},...streamExtras(graph,result),{name:'Datos',rows:[['Proyecto',graph.title],['Modelo',result.model],['Motor','DWSIM'],['Duración [s]',result.elapsed_s],['Exportado [UTC]',new Date().toISOString()],['Origen','Simulación calculada por DWSIM; no mediciones experimentales']]}];
 }
 // Una tabla rectangular: cada valor conserva sección, registro, objeto y unidad en el campo.
 function unified(sheets){
  const rows=[['Sección','Registro','Objeto','Campo','Valor']];
  for(const sheet of sheets){
   if(sheet.keyValue){sheet.rows.slice(1).forEach((row,i)=>rows.push([sheet.name,i+1,row[0],row[1],row[2]]));continue;}
   if(sheet.name==='Datos'){sheet.rows.forEach((row,i)=>rows.push([sheet.name,i+1,'Proyecto',row[0],row[1]]));continue;}
   const [headers,...records]=sheet.rows;
   records.forEach((record,i)=>headers.slice(1).forEach((field,j)=>rows.push([sheet.name,i+1,record[0],field,record[j+1]])));
  }
  return rows;
 }
 const encoder=new TextEncoder();
 const crcTable=Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0;});
 function crc(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
 function zip(files){const chunks=[],central=[];let offset=0;for(const [path,source] of Object.entries(files)){const name=encoder.encode(path),data=encoder.encode(source),sum=crc(data),header=new Uint8Array(30+name.length),h=new DataView(header.buffer);h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(12,33,true);h.setUint32(14,sum,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,name.length,true);header.set(name,30);chunks.push(header,data);const directory=new Uint8Array(46+name.length),d=new DataView(directory.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,33,true);d.setUint32(16,sum,true);d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);directory.set(name,46);central.push(directory);offset+=header.length+data.length;}const size=central.reduce((s,v)=>s+v.length,0),end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,central.length,true);e.setUint16(10,central.length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true);chunks.push(...central,end);const all=new Uint8Array(offset+size+22);let cursor=0;for(const part of chunks){all.set(part,cursor);cursor+=part.length;}return all;}
 function xlsx(sheets){
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files={'[Content_Types].xml':head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
   '_rels/.rels':head+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
   'xl/workbook.xml':head+`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>`+sheets.map((s,i)=>`<sheet name="${xml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')+'</sheets></workbook>',
   'xl/_rels/workbook.xml.rels':head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')+`<Relationship Id="rIdStyles" Type="${rel}/styles" Target="styles.xml"/></Relationships>`};
  files['xl/styles.xml']=head+`<styleSheet xmlns="${ns}">
   <numFmts count="2"><numFmt numFmtId="164" formatCode="0.############"/><numFmt numFmtId="165" formatCode="0.############E+00"/></numFmts>
   <fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
   <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
   <borders count="1"><border/></borders>
   <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
   <cellXfs count="3"><xf xfId="0" numFmtId="0"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/><xf xfId="0" numFmtId="165" applyNumberFormat="1"/></cellXfs>
   <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  </styleSheet>`;
  const cell=value=>{
   if(finite(value)){
    const magnitude=Math.abs(value);
    const style=magnitude!==0&&(magnitude<1e-8||magnitude>=1e9)?2:Number.isInteger(value)?0:1;
    return `<c t="n" s="${style}"><v>${value}</v></c>`;
   }
   if(value==null||typeof value==='number')return '<c/>';
   return `<c t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
  };
  sheets.forEach((sheet,i)=>{
   const widths=[];
   for(const row of sheet.rows)row.forEach((value,j)=>{
    const width=typeof value==='number'?24:String(value??'').length+3;
    widths[j]=Math.min(64,Math.max(widths[j]??12,width));
   });
   const cols=widths.map((width,i)=>`<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`).join('');
   const rows=sheet.rows.map((row,r)=>`<row r="${r+1}">${row.map(cell).join('')}</row>`).join('');
   files[`xl/worksheets/sheet${i+1}.xml`]=head+`<worksheet xmlns="${ns}"><cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`;
  });
  return zip(files);
 }
 return {csv,tables,unified,xlsx,thermalExchange,energyTransfer};
})();
