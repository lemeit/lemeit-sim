import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../../../site/engine-messages.js',import.meta.url),'utf8');
const context=vm.createContext({});
vm.runInContext(source,context);
const M=context.SimMessages;
const names=['Bomba 1','HX-1','Mezclador','R-1','Columna'];

test('el error de bomba sin líquido de DWSIM queda en español, con sugerencia y equipo señalado',()=>{
  const raw='DWSIM no resolvió el proceso: Bomba 1: The inlet stream carries no liquid, so there is nothing for a pump to move. Cool or pressurise the feed until it condenses, or use a compressor if it is a gas.';
  const t=M.translate(raw,{names});
  assert.equal(t.text,'DWSIM no resolvió el proceso. Bomba 1: La corriente de entrada no tiene líquido: una bomba no tiene nada que mover.');
  assert.match(t.hints[0],/compresor/);
  assert.deepEqual([...t.objects],['Bomba 1']);
  assert.equal(t.engineText,false);
  assert.equal(t.original,raw);
});

test('varios errores del motor se traducen por separado y se convierten unidades',()=>{
  const t=M.translate('DWSIM no resolvió el proceso: HX-1: Invalid Outlet Temperature for Cold Fluid: 125.3 kW required but only 80.1 kW are available; Mezclador: Check the connections of the object.',{names});
  assert.match(t.text,/HX-1: Temperatura de salida del fluido frío imposible: requiere 125,3 kW .* 80,1 kW\. · Mezclador: Faltan conexiones en el equipo\./);
  assert.deepEqual([...t.objects],['HX-1','Mezclador']);
  const k=M.translate('HX-1: The cold fluid outlet temperature (290 K) is not above the cold fluid inlet (300 K), so the exchanger would cool the cold fluid. Enter a cold outlet temperature between the cold inlet and the hot inlet (360 K), or specify the hot fluid outlet.',{names});
  assert.match(k.text,/16,85 °C.*26,85 °C/);assert.match(k.hints[0],/86,85 °C/);
});

test('un mensaje del motor sin traducción se conserva marcado como mensaje del motor',()=>{
  const raw='DWSIM no resolvió el proceso: R-1: The widget exploded because the bar is not set.';
  const t=M.translate(raw,{names});
  assert.equal(t.engineText,true);
  assert.match(t.text,/R-1: DWSIM informó un problema que SimProX todavía no traduce/);
  const shown=M.display(raw,{names});
  assert.match(shown,/Mensaje del motor: «R-1: The widget exploded because the bar is not set\.»/);
  // Mostrar de nuevo un texto ya procesado no lo vuelve a transformar.
  assert.equal(M.display(shown),shown);
});

test('los mensajes en español del gateway y del editor no cambian',()=>{
  for(const raw of ['Bomba 1: ingresá un número entre 0 y 10.','Motor ocupado. Volvé a intentar en unos segundos.','El reactor cinético no convergió. Revisá el volumen, los órdenes de reacción, A y Ea: una reacción muy rápida o con órdenes negativos puede no tener solución.']){
    const t=M.translate(raw,{names});
    assert.equal(t.text,raw);assert.equal(t.engineText,false);assert.equal(t.hints.length,0);
  }
});

test('errores del navegador, la red y Python se explican en español',()=>{
  assert.equal(M.translate('Failed to fetch').text,'No hay conexión con el servidor de SimProX.');
  assert.equal(M.translate('NetworkError when attempting to fetch resource.').ids[0],'network');
  assert.equal(M.translate('The operation was aborted due to timeout').ids[0],'timeout');
  assert.equal(M.translate(`Unexpected token '<', "<!DOCTYPE "... is not valid JSON`).ids[0],'json');
  assert.equal(M.translate("'Vapor'").ids[0],'python_internal');
  assert.equal(M.translate('list index out of range').ids[0],'python_internal');
  assert.equal(M.fromError(new Error('Failed to fetch')),'No hay conexión con el servidor de SimProX. Revisá tu conexión a internet y volvé a intentar.');
});

test('el catálogo tiene identificadores únicos y textos en español',()=>{
  const all=[...M.ENGINE,...M.TRANSPORT];
  assert.equal(new Set(all.map(r=>r.id)).size,all.length);
  for(const rule of all){
    if(typeof rule.es==='string'){assert.equal(M.looksEnglish(rule.es),false,rule.id);}
    if(typeof rule.hint==='string')assert.equal(M.looksEnglish(rule.hint),false,rule.id);
  }
});

test('mensajes reales de DWSIM 10.2.15 frecuentes en clase quedan traducidos',()=>{
  const cases=[
    'Defined Reflux Ratio (1.2) lower than calculated minimum (1.85)',
    'Could not converge to a valid solution. Please check the column specs',
    'Please check the reaction stoichiometry.',
    'The Element Matrix is invalid. Check reacting components with zero flow at the reactor inlet.',
    'The result of the flash calculation at the specified conditions is invalid. Please try a different flash algorithm and, if the error condition persists, check if the thermodynamic model is adequate and supports the compounds.',
    'PH Flash: Error calculating equilibrium temperature.',
    'Infinite loop detected while obtaining flowsheet object calculation order. Please insert recycle blocks where needed.',
    'The adjustment has not found a solution within the limits informed for manipulated variable.',
    'Defined heat exchange is invalid (higher than the theoretical maximum).',
    'The heat removed is higher than the specific enthalpy of the inlet stream.',
    'No material stream connected to the outlet of the splitter.',
    'Calculated negative molar flow for stream S-3, compound Water [-0.02 mol/s].',
    'The reactions are set to take place in the Liquid phase, and the stream has no Liquid phase at 400.00 K and 101,325 Pa (phase molar fractions: vapour 1.0000, liquid 0.0000, solid 0.0000). Check the reaction phase and the phase mapping of the property package.',
    'The simultaneous adjust solver stopped without meeting the targets of AJ-1 (sum of squared errors 0.25). The manipulated variables no longer change the controlled ones: check that each target can be reached within the range of its manipulated variable.',
  ];
  for(const raw of cases){
    const t=M.translate('X-1: '+raw);
    assert.equal(t.engineText,false,raw);
    assert.equal(M.looksEnglish(t.text),false,t.text);
  }
});

test('el HTML escapa el texto y ofrece el original del motor',()=>{
  const html=M.html('<b>: Check the connections of the object.');
  assert.match(html,/role="alert"/);assert.doesNotMatch(html,/<b>/);assert.match(html,/Mensaje del motor/);
});

test('el editor y el panel administrativo cargan el catálogo antes de usarlo',()=>{
  const index=readFileSync(new URL('../../../site/index.html',import.meta.url),'utf8');
  assert.ok(index.indexOf('engine-messages.js')>0&&index.indexOf('engine-messages.js')<index.indexOf('app.js?v='));
  for(const page of ['admin.html','acceso.html'])assert.match(readFileSync(new URL('../../../site/'+page,import.meta.url),'utf8'),/engine-messages\.js/);
});

test('el rango de datos del gateway usa coma decimal y explica la temperatura mínima con el cero absoluto',()=>{
  const t=M.translate('Entrada 1: temperatura (°C): ingresá un número entre -273.14 y 3000.',{names:['Entrada 1']});
  assert.equal(t.text,'Entrada 1: temperatura (°C): ingresá un valor por encima del cero absoluto (-273,15 °C) y de hasta 3000 °C.');
  assert.equal(t.engineText,false);
  assert.equal(M.translate('Divisor: fracción: ingresá un número entre 0.001 y 0.999.').text,'Divisor: fracción: ingresá un número entre 0,001 y 0,999.');
});

test('los errores de carga de datos se explican solos; los del motor y la conexión piden ver el detalle',()=>{
  for(const text of ['Entrada 1: temperatura (°C): ingresá un número entre -273.14 y 3000.','Mezclador: conectá la corriente o eliminala.','Entrada 1: completá la composición.','Entrada 1: las fracciones deben sumar 1.','Usá entre 2 y 30 objetos.','Seleccioná una fase de reacción.'])assert.equal(M.selfExplanatory(text),true,text);
  for(const text of ['DWSIM no resolvió el proceso: Bomba 1: Vapor phase detected in pump inlet.','Failed to fetch','El gateway seleccionado todavía no admite bloques de ajuste.','Error calculating pressure.'])assert.equal(M.selfExplanatory(text),false,text);
});

test('ningún mensaje manda a un menú que no existe en modo Simple',()=>{
  const all=[...M.ENGINE,...M.TRANSPORT].flatMap(rule=>[rule.hint].filter(h=>typeof h==='string'));
  for(const hint of all)assert.doesNotMatch(hint,/Herramientas|modo avanzado/i,hint);
  assert.doesNotMatch(M.display('DWSIM no resolvió el proceso: X: Something completely unknown happened in the engine.'),/Herramientas/);
});

test('agua de mar fuera de rango y sin sal quedan en español (0.76.0)',()=>{
  const t=M.translate('DWSIM no resolvió el proceso: Evaporador 1: Seawater vapor pressure did not converge at 380.3767462890414 K and 0.035 kg/kg.',{names:['Evaporador 1']});
  assert.match(t.text,/Evaporador 1: No se pudo calcular la presión de vapor del agua de mar \(modelo IAPWS-08\) en el punto 107,23 °C y 3,5 % de sal\./);
  assert.match(t.hints[0],/dentro del rango del modelo \(hasta 12 % de sal\)/);
  assert.equal(t.engineText,false);
  assert.match(M.translate('Calentador: Salt compound not found.',{names:['Calentador']}).text,/compuesto «Salt»/);
});

// 0.78.2: los errores informan lo que dice DWSIM y los datos que el usuario indicó, sin atribuir causas no validadas.
test('agua de mar: no culpa a la concentración y muestra los datos indicados (0.78.2)',()=>{
  const graph={nodes:[{id:'f',type:'MaterialStream',name:'F1 · Agua de mar',temperature_C:25,pressure_kPa:101.325,mass_flow:1,composition:{Water:0.965,Salt:0.035}},{id:'e',type:'Evaporator',name:'EV-1 · Evaporador',pressure_kPa:1,calc_mode:'concentration',concentrate_pct:7},{id:'p',type:'MaterialStream',name:'P2 · Salmuera'}],edges:[{from:'f',to:'e'},{from:'e',to:'p',fromIndex:1}]};
  const low=M.translate('DWSIM no resolvió el proceso: EV-1 · Evaporador · válvula: Seawater vapor pressure did not converge at 265 K and 0.035 kg/kg.',{graph});
  assert.deepEqual([...low.objects],['EV-1 · Evaporador']);
  assert.match(low.text,/-8,15 °C y 3,5 % de sal/);
  const hints=low.hints.join(' ');
  assert.doesNotMatch(hints+low.text,/concentración final menor|evaporá menos/i);
  assert.match(hints,/no es necesariamente un valor ingresado/);
  assert.match(hints,/por debajo de 0 °C/);
  assert.match(hints,/Datos indicados en «EV-1 · Evaporador»: presión de operación 1 kPa, concentración final 7 %\./);
  assert.match(hints,/Alimentación «F1 · Agua de mar»: 25 °C, 101,325 kPa, 1 kg\/s, Water 0,965, Salt 0,035 kg\/kg\./);
  const edge=M.translate('DWSIM no resolvió el proceso: P2 · Salmuera: Seawater vapor pressure did not converge at 223.15 K and 0.12 kg/kg.',{graph});
  assert.match(edge.hints.join(' '),/coincide con el límite del modelo \(12 % de sal\).*«P2 · Salmuera» es una salida de «EV-1 · Evaporador»/);
  // Validación de datos: ya dice qué corregir, no agrega datos.
  assert.equal(M.translate('EV-1 · Evaporador: ingresá un número entre 0.7 y 10000.',{graph}).hints.length,0);
});

test('datos indicados según el modo de cada equipo (0.78.2)',()=>{
  const graph={nodes:[{id:'s',type:'MaterialStream',name:'S1',temperature_C:null,pressure_kPa:200,mass_flow:2,composition:{Water:1}},{id:'h',type:'Heater',name:'Calentador 1',calc_mode:'duty',duty_kW:50,outlet_C:70},{id:'b',type:'Pump',name:'Bomba 1',outlet_pressure_kPa:500,efficiency_pct:75},{id:'m',type:'MaterialStream',name:'S2'}],edges:[{from:'s',to:'h'},{from:'h',to:'m'},{from:'m',to:'b'}]};
  assert.equal(M.conditions(graph,'Calentador 1'),'Datos indicados en «Calentador 1»: calor agregado 50 kW. Alimentación «S1»: sin indicar, 200 kPa, 2 kg/s, Water 1 kg/kg.');
  assert.equal(M.conditions(graph,'Bomba 1'),'Datos indicados en «Bomba 1»: presión de descarga 500 kPa, eficiencia 75 %. Alimentación «S2» (sale de «Calentador 1»; la calcula el motor).');
  assert.equal(M.conditions(graph,'Desconocido'),'');
});

test('ninguna sugerencia del catálogo afirma causas habituales sin casos validados (0.78.2)',()=>{
  for(const rule of M.ENGINE)if(typeof rule.hint==='string')assert.doesNotMatch(rule.hint,/\bsuele\b|causas habituales|suele indicar/i,rule.id);
});
