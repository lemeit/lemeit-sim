/* Conversiones de presentación. El archivo guarda valores canónicos, sin redondearlos. */
'use strict';
globalThis.SimproxStreams=(()=>{
  const bases={temperature_C:['temperature','°C'],pressure_kPa:['pressure','kPa'],mass_flow:['mass_flow','kg/s'],molar_flow:['molar_flow','mol/s'],enthalpy_kJ_kg:['enthalpy','kJ/kg'],entropy_kJ_kgK:['entropy','kJ/(kg·K)'],vapor_fraction:['fraction','mol/mol'],density_kg_m3:['density','kg/m³'],volume_flow:['volume_flow','m³/s'],power_kW:['power','kW']};
  const units=Object.fromEntries(Object.entries(bases).map(([key,[category,base]])=>{const g=SimUnits.groups[category].units,[factor,offset]=g[base];return [key,Object.fromEntries(Object.entries(g).map(([u,[a,b]])=>[u,[(a/factor),(b-offset)/factor]]))];}));
  const systems={engineering:{label:'Ingeniería · °C, kPa, kg/s',temperature_C:'°C',pressure_kPa:'kPa',mass_flow:'kg/s',molar_flow:'mol/s',enthalpy_kJ_kg:'kJ/kg',entropy_kJ_kgK:'kJ/(kg·K)',vapor_fraction:'mol/mol',density_kg_m3:'kg/m³',volume_flow:'m³/s',power_kW:'kW'},si:{label:'SI · K, Pa, kg/s, mol/s',temperature_C:'K',pressure_kPa:'Pa',mass_flow:'kg/s',molar_flow:'mol/s',enthalpy_kJ_kg:'J/kg',entropy_kJ_kgK:'J/(kg·K)',vapor_fraction:'mol/mol',density_kg_m3:'kg/m³',volume_flow:'m³/s',power_kW:'W'},english:{label:'Anglosajón · °F, psia, lb/h',temperature_C:'°F',pressure_kPa:'psi',mass_flow:'lb/h',molar_flow:'lbmol/h',enthalpy_kJ_kg:'Btu/lb',entropy_kJ_kgK:'Btu/(lb·°R)',vapor_fraction:'mol/mol',density_kg_m3:'lb/ft³',volume_flow:'ft³/min',power_kW:'Btu/h'}};
  let system='engineering';
  function setSystem(value){if(Object.hasOwn(systems,value))system=value;}
  function defaultUnit(key){return systems[system][key==='outlet_C'?'temperature_C':key]||Object.keys(units[key])[0];}
  units.outlet_C=units.temperature_C;
  const specs={TP:['temperature_C','pressure_kPa'],PH:['pressure_kPa','enthalpy_kJ_kg'],PS:['pressure_kPa','entropy_kJ_kgK'],PV:['pressure_kPa','vapor_fraction'],TV:['temperature_C','vapor_fraction']};
  function unit(n,key){const selected=n.units?.[key];return Object.hasOwn(units[key],selected)?selected:defaultUnit(key);}
  function toCanonical(key,value,selected){const [factor,offset]=units[key][selected];return value*factor+offset;}
  function fromCanonical(key,value,selected){if(!Number.isFinite(value))return null;const [factor,offset]=units[key][selected];return (value-offset)/factor;}
  function issues(n,compounds){const out=[],spec=n.flash_spec||'TP';if(!Object.hasOwn(specs,spec))return ['Especificación flash inválida.'];for(const k of specs[spec]){const v=n[k];if(!Number.isFinite(v))out.push('Falta definir '+(missingLabels[k]||k)+'.');else if(k==='temperature_C'&&v<=-273.15)out.push('La temperatura debe superar el cero absoluto.');else if(k==='pressure_kPa'&&v<=0)out.push('La presión absoluta debe ser positiva.');else if(k==='vapor_fraction'&&(v<0||v>1))out.push('La fracción de vapor debe estar entre 0 y 1.');}if(!['mass','molar'].includes(n.flow_basis||'mass'))out.push('Base de caudal inválida.');if(!['mass','molar'].includes(n.composition_basis||'mass'))out.push('Base de composición inválida.');if(!(n[(n.flow_basis||'mass')==='mass'?'mass_flow':'molar_flow']>0))out.push(n[(n.flow_basis||'mass')==='mass'?'mass_flow':'molar_flow']==null?'Falta definir el caudal.':'El caudal debe ser positivo.');const fractions=compounds.map(c=>n.composition?.[c]);if(fractions.some(v=>!Number.isFinite(v)||v<0||v>1)||Math.abs(fractions.reduce((a,b)=>a+b,0)-1)>1e-6)out.push('Las fracciones deben estar entre 0 y 1 y sumar 1.');return out;}
  const missingLabels={temperature_C:'temperatura',pressure_kPa:'presión',enthalpy_kJ_kg:'entalpía',entropy_kJ_kgK:'entropía',vapor_fraction:'fracción de vapor'};
  // Datos que el usuario todavía no cargó en una corriente de entrada nueva (valores vacíos, no inválidos).
  function missing(n,compounds){
    const out=[],spec=n.flash_spec||'TP';
    for(const k of specs[spec]||[])if(n[k]===null||n[k]===undefined)out.push(missingLabels[k]);
    const flow=(n.flow_basis||'mass')==='mass'?'mass_flow':'molar_flow';
    if(n[flow]===null||n[flow]===undefined)out.push('caudal');
    const sum=compounds.reduce((total,c)=>total+(Number(n.composition?.[c])||0),0);
    if(!(sum>0))out.push('composición');
    return out;
  }
  return {units,systems,specs,unit,defaultUnit,setSystem,toCanonical,fromCanonical,issues,missing};
})();
