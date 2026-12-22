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
 function tables(graph,result){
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
  return [{name:'Corrientes',rows:streams},{name:'Balances',rows:balances},{name:'Componentes',rows:components},{name:'Composición',rows:composition},...extra,{name:'Datos',rows:[['Proyecto',graph.title],['Modelo',result.model],['Motor','DWSIM'],['Duración [s]',result.elapsed_s],['Exportado [UTC]',new Date().toISOString()],['Origen','Simulación calculada por DWSIM; no mediciones experimentales']]}];
 }
 // Una tabla rectangular: cada valor conserva sección, registro, objeto y unidad en el campo.
 function unified(sheets){
  const rows=[['Sección','Registro','Objeto','Campo','Valor']];
  for(const sheet of sheets){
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
