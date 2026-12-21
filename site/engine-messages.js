/* Catálogo central de mensajes de error y advertencia de SimProX.
   DWSIM 10.2.15 (y su servidor MCP) devuelve sus errores en inglés; el gateway y el navegador agregan los suyos.
   Este módulo los traduce a un español homogéneo, con una sugerencia didáctica cuando corresponde.
   Si un mensaje del motor no está en el catálogo, se muestra igual, marcado como «mensaje del motor», para no ocultar información.
   Cada entrada tiene un identificador estable: una versión en otro idioma solo necesita otra tabla de textos con los mismos id. */
'use strict';
globalThis.SimMessages=(()=>{
  const C=k=>Number(k)-273.15;
  const num=(v,d=4)=>Number.isFinite(Number(v))?Number(v).toLocaleString('es-AR',{maximumFractionDigits:d}):String(v);
  // Límites de rangos: coma decimal y sin separador de miles (igual en todos los navegadores).
  const plain=v=>Number.isFinite(Number(v))?String(Number(v)).replace('.',','):String(v);
  const degC=k=>num(C(k),2)+' °C';
  const PRESSURE=pa=>num(Number(pa)/1000,3)+' kPa';
  const NODE_HINT='Revisá las conexiones del equipo en el diagrama: cada puerto de entrada y de salida necesita su corriente.';
  const SEAWATER_MAX_SALT=0.12;
  const FLASH_HINT='Revisá temperatura, presión y composición de las corrientes, y que el modelo termodinámico sea adecuado para la mezcla.';
  /* Mensajes conocidos del motor DWSIM y del servidor MCP. `en` reconoce el texto original; `es` da el texto en español. */
  const ENGINE=[
    // Validación de datos del gateway (server.py, number()): rango con coma decimal; la temperatura se explica con el cero absoluto.
    {id:'range',en:/ingresá un número entre (-?[\d.]+(?:e[-+]?\d+)?) y (-?[\d.]+(?:e[-+]?\d+)?)\./,es:m=>Number(m[1])===-273.14?`ingresá un valor por encima del cero absoluto (-273,15 °C) y de hasta ${plain(m[2])} °C.`:`ingresá un número entre ${plain(m[1])} y ${plain(m[2])}.`},
    // Conexiones
    {id:'connections',en:/Check the connections of the object\.?/,es:'Faltan conexiones en el equipo.',hint:NODE_HINT},
    {id:'no_inlet',en:/(?:There is no|No) material stream connected to the inlet(?: port)? of the (?:object|reactor)\.?/,es:'No hay una corriente de materia conectada a la entrada del equipo.',hint:NODE_HINT},
    {id:'no_outlet',en:/(?:There is no|No) material stream connected to the outlet(?: port)? of the (object|reactor|mixer|splitter|recycling)\.?/,es:m=>`No hay una corriente de materia conectada a la salida ${({mixer:'del mezclador',splitter:'del divisor',recycling:'del reciclo',reactor:'del reactor'})[m[1]]||'del equipo'}.`,hint:NODE_HINT},
    {id:'no_feed',en:/No feed material stream connected\.?/,es:'No hay una corriente de alimentación conectada.',hint:NODE_HINT},
    {id:'no_product',en:/No product material stream connected\.?/,es:'No hay una corriente de producto conectada.',hint:NODE_HINT},
    {id:'outlets_order',en:/Outlet streams must be connected sequentially[^.]*(?:\.|$)/,es:'Las salidas deben conectarse en orden: la primera corriente en el puerto 1, la segunda en el 2, y así sucesivamente.'},
    {id:'energy_required',en:/The current calculation mode requires an Energy Stream to be connected to the Unit Operation\.?/,es:'El modo de cálculo elegido necesita una corriente de energía conectada al equipo.',hint:'Conectá una corriente de energía o elegí un modo de cálculo que no la requiera.'},
    {id:'energy_primary',en:/This calculation mode requires an energy stream connected to the (primary|secondary) port\.?/,es:m=>`El modo de cálculo elegido necesita una corriente de energía en el puerto ${m[1]==='primary'?'principal':'secundario'}.`},
    {id:'heat_out',en:/Heat-Out energy stream needs to be connected\.?/,es:'Falta conectar la corriente de energía de calor retirado.'},
    {id:'inputs_not_calculated',en:/One or more streams in the input are not calculated\.?/,es:'Alguna corriente de entrada todavía no está calculada.',hint:'DWSIM no calcula un equipo mientras alguna de sus entradas no tenga resultado. Si hay otro error en un equipo anterior, resolvé ese primero.'},
    {id:'second_liquid',en:/A second liquid phase was found, please connect another stream to the second liquid phase vessel outlet\.?/,es:'Apareció una segunda fase líquida y el separador no tiene salida para ella.',hint:'Hay dos líquidos inmiscibles. Revisá la composición y el modelo, o usá un separador que admita dos fases líquidas.'},
    {id:'column_connection',en:/One or more (?:of the stream connections to the column is missing|streams specified in the column connections window is (missing|not calculated))\. Please check input data and try again\.?/,es:m=>m[1]==='not calculated'?'Alguna corriente conectada a la columna todavía no está calculada.':'Falta conectar alguna corriente de la columna.',hint:'La columna necesita alimentación, destilado y fondo conectados en sus puertos.'},
    // Bombas, compresores y expansores
    {id:'pump_no_liquid',en:/The inlet stream carries no liquid, so there is nothing for a pump to move\.[^]*?(?:compressor if it is a gas\.|$)/,es:'La corriente de entrada no tiene líquido: una bomba no tiene nada que mover.',hint:'Enfriá o presurizá la alimentación hasta que condense, o tomá la salida de líquido de un separador. Si es un gas, usá un compresor.'},
    {id:'pump_suction_vapor',en:/There is a vapou?r phase in the suction of the pump\.?/i,es:'Hay vapor en la succión de la bomba.',hint:'Una bomba mueve líquidos; con vapor cavitaría. Enfriá o condensá la corriente antes de bombearla, o tomá la salida de líquido de un separador.'},
    {id:'pump_vapor',en:/Vapor phase detected in pump inlet\.?/,es:'Hay vapor en la entrada de la bomba.',hint:'Una bomba mueve líquidos. Enfriá o condensá la corriente antes de bombearla.'},
    {id:'compressor_liquid',en:/Liquid phase detected in compressor inlet\.?/,es:'Hay líquido en la entrada del compresor.',hint:'Un compresor mueve gases. Separá el líquido o calentá la corriente antes de comprimirla.'},
    {id:'pump_efficiency',en:/The pump efficiency at the operating point must be greater than zero \(value: ([^)]*?) ?%\)\.?/,es:m=>`La eficiencia de la bomba en el punto de operación debe ser mayor que cero (valor: ${m[1]} %).`},
    {id:'outlet_pressure',en:/Unable to calculate the outlet pressure\.?/,es:'No se pudo calcular la presión de salida.',hint:'Revisá la presión de descarga, la diferencia de presión o la potencia indicada.'},
    {id:'negative_pressure_pipe',en:/A negative pressure was calculated inside the pipe segment\.?/,es:'Se calculó una presión negativa dentro del tramo de cañería.',hint:'La pérdida de carga supera la presión disponible: revisá longitud, diámetro y caudal.'},
    // Intercambiadores, calentadores y enfriadores
    {id:'hx_cold_outlet',en:/Invalid Outlet Temperature for Cold Fluid: ([-\d.eE+]+) kW required but only ([-\d.eE+]+) kW are available/,es:m=>`Temperatura de salida del fluido frío imposible: requiere ${num(m[1],1)} kW y el fluido caliente solo puede entregar ${num(m[2],1)} kW.`,hint:'Bajá la temperatura de salida del fluido frío o aumentá el caudal o la temperatura del fluido caliente.'},
    {id:'hx_hot_outlet',en:/Invalid Outlet Temperature for Hot Fluid: ([-\d.eE+]+) kW required but only ([-\d.eE+]+) kW are available/,es:m=>`Temperatura de salida del fluido caliente imposible: requiere ${num(m[1],1)} kW y el fluido frío solo puede recibir ${num(m[2],1)} kW.`,hint:'Subí la temperatura de salida del fluido caliente o aumentá el caudal del fluido frío.'},
    {id:'hx_cold_not_heated',en:/The cold fluid outlet temperature \(([-\d.eE+]+) K\) is not above the cold fluid inlet \(([-\d.eE+]+) K\)[^]*?hot inlet \(([-\d.eE+]+) K\), or specify the hot fluid outlet\./,es:m=>`La salida del fluido frío (${degC(m[1])}) no supera su entrada (${degC(m[2])}): el intercambiador lo enfriaría.`,hint:m=>`Indicá una salida del fluido frío entre su entrada (${degC(m[2])}) y la entrada caliente (${degC(m[3])}), o especificá la salida del fluido caliente.`},
    {id:'hx_hot_not_cooled',en:/The hot fluid outlet temperature \(([-\d.eE+]+) K\) is not below the hot fluid inlet \(([-\d.eE+]+) K\)[^]*?cold inlet \(([-\d.eE+]+) K\) and the hot inlet, or specify the cold fluid outlet\./,es:m=>`La salida del fluido caliente (${degC(m[1])}) no es menor que su entrada (${degC(m[2])}): el intercambiador lo calentaría.`,hint:m=>`Indicá una salida del fluido caliente entre la entrada fría (${degC(m[3])}) y su entrada (${degC(m[2])}), o especificá la salida del fluido frío.`},
    {id:'hx_over_max',en:/Defined heat exchange is invalid \(higher than the theoretical maximum\)\.?/,es:'El calor indicado supera el máximo teórico que pueden intercambiar las dos corrientes.',hint:'Reducí el calor intercambiado: ninguna corriente puede cruzar la temperatura de entrada de la otra.'},
    {id:'hx_inconsistent',en:/Error calculating the exchanger: input parameters generated a physically inconsistent solution\.?/,es:'Los datos del intercambiador llevan a una solución físicamente inconsistente.',hint:'Revisá que el lado caliente esté realmente más caliente que el frío y que las temperaturas no se crucen.'},
    {id:'hx_bound',en:/Could not bound the cold side of the maximum heat exchange:?/,es:'No se pudo acotar el máximo intercambio de calor del lado frío.'},
    {id:'heat_removed',en:/The heat removed is higher than the specific enthalpy of the inlet stream\.?/,es:'El calor retirado es mayor que la entalpía de la corriente de entrada.',hint:'Reducí el calor retirado o especificá la temperatura de salida.'},
    // Equilibrio de fases y propiedades
    {id:'flash_invalid_spec',en:/One or more flash specification values are invalid\.[^]*?miscalculated values\./,es:'Algún valor de especificación del equilibrio de fases no es válido.',hint:FLASH_HINT},
    {id:'stream_invalid',en:/A specified or calculated property for this Material Stream is invalid\.[^]*?miscalculated values\./,es:'Una propiedad indicada o calculada de la corriente no es válida.',hint:FLASH_HINT},
    {id:'unitop_invalid',en:/A specified or calculated property for this Unit Operation is invalid\.[^]*?miscalculated values\./,es:'Un dato indicado o calculado del equipo no es válido.',hint:'Revisá los parámetros del equipo y las corrientes que lo alimentan.'},
    {id:'flash_invalid_result',en:/The result of the flash calculation at the specified conditions is invalid\.[^]*?(?:adequate[^.]*\.|$)/,es:'El cálculo de equilibrio de fases dio un resultado inválido en esas condiciones.',hint:FLASH_HINT},
    {id:'flash_trivial',en:/(?:The Flash algorithm converged to the trivial solution\.[^]*?Property Package\.|Invalid result - converged to the trivial solution\.)/,es:'El equilibrio de fases convergió a la solución trivial (las fases quedaron iguales).',hint:'Probá con una temperatura o presión apenas distintas, o con otro modelo termodinámico.'},
    {id:'flash_error',en:/Phase equilibria calculation error\.?/,es:'Error en el cálculo del equilibrio de fases.',hint:FLASH_HINT},
    {id:'flash_ph',en:/P([HS]) Flash: Error calculating equilibrium temperature\.?/,es:m=>`No se encontró la temperatura de equilibrio para la presión y ${m[1]==='H'?'la entalpía':'la entropía'} indicadas.`,hint:FLASH_HINT},
    {id:'flash_tp_vapor',en:/PT Flash: Error calculating amount of the vapor phase in the mixture\.?/,es:'No se pudo calcular la fracción de vapor de la mezcla a la temperatura y presión indicadas.',hint:FLASH_HINT},
    {id:'flash_unsupported',en:/(PV|TH|TS|PSF) Flash is not supported(?: by this Property Package)?\.?/,es:m=>`El modelo termodinámico no admite la especificación ${m[1]}.`,hint:'Elegí otra especificación de la corriente (por ejemplo TP) u otro modelo.'},
    // Agua de mar (Seawater IAPWS-08, 0.76.0). 0.78.3: el texto informa solo lo que dice DWSIM (punto T y salinidad donde se detuvo)
    // y los límites verificados del modelo; no atribuye la falla a una variable. Los datos indicados por el usuario se agregan aparte (conditions).
    {id:'seawater_range',en:/Seawater vapor pressure did not converge at ([-\d.eE+]+) K and ([-\d.eE+]+) kg\/kg\.?/,es:m=>`No se pudo calcular la presión de vapor del agua de mar (modelo IAPWS-08) en el punto ${degC(m[1])} y ${num(Number(m[2])*100,3)} % de sal.`,hint:m=>['Ese punto es el estado que el motor estaba evaluando al detenerse; no es necesariamente un valor ingresado.',Number(m[2])>=SEAWATER_MAX_SALT-1e-9?'La salinidad informada coincide con el límite del modelo (12 % de sal).':'La salinidad informada está dentro del rango del modelo (hasta 12 % de sal).',C(m[1])<0?'La temperatura informada está por debajo de 0 °C.':''].filter(Boolean).join(' ')},
    {id:'seawater_salt',en:/Salt compound not found\.?/,es:'El modelo de agua de mar necesita el compuesto «Salt» (sal marina) además del agua.',hint:'Elegí el fluido «Agua de mar», o agregá Water y Salt a los compuestos.'},
    {id:'flash_spec_unsupported',en:/Flash spec(?:ification set)? not supported\.?/,es:'El modelo termodinámico no admite esa especificación de la corriente.'},
    {id:'z_error',en:/Error calculating compressibility factor\.?/,es:'No se pudo calcular el factor de compresibilidad.',hint:FLASH_HINT},
    {id:'negative_fractions',en:/Solution led to negative mole fractions\.?/,es:'La solución dio fracciones molares negativas.',hint:FLASH_HINT},
    {id:'negative_flow',en:/Calculated negative (mass|molar) flow for stream (.+?), compound (.+?) \[([-\d.eE+]+) (?:kg|mol)\/s\]\.?/,es:m=>`Se calculó un caudal ${m[1]==='mass'?'másico':'molar'} negativo de ${m[3]} en la corriente «${m[2]}» (${num(m[4])} ${m[1]==='mass'?'kg/s':'mol/s'}).`,hint:'Con los datos indicados, el balance de materia de ese compuesto da una salida negativa: el equipo debería sacar más de lo que recibe.'},
    {id:'formation_data',en:/(Enthalpy|Gibbs Energy) of Formation data for compound '([^']+)' is missing or equal to 0(?:, may impact equilibrium\/composition calculations)?\.?/,es:m=>`Falta el dato de ${m[1]==='Enthalpy'?'entalpía':'energía de Gibbs'} de formación de «${m[2]}» (o vale 0); puede afectar el equilibrio químico.`},
    {id:'stream_composition',en:/The composition of stream ?(.*?) is not defined: the mole fractions? (?:add up to ([^.]+?)|of (.+?) is not a number)\. Enter the composition and normali[sz]e it\./,es:m=>`La composición de ${m[1]?`la corriente «${m[1]}»`:'una corriente'} no está definida${m[2]?` (las fracciones molares suman ${m[2]==='NaN'?'un valor no numérico':m[2]==='zero'?'cero':m[2]})`:''}.`,hint:'Revisá la composición de las alimentaciones: las fracciones de cada corriente deben sumar 1.'},
    {id:'params_valid',en:/Check if the parameters are valid \(T, P, composition\)\.[^]*?Unit Operation properties\./,es:'Revisá que temperatura, presión y composición sean válidas; si el error persiste, probá con otro modelo termodinámico.'},
    {id:'tp_not_set',en:/Temperature and\/or Pressure not set\.?/,es:'Falta la temperatura o la presión de la corriente.'},
    {id:'supercritical',en:/Temperature is supercritical\.?/,es:'La temperatura es supercrítica.'},
    {id:'tv_not_impl',en:/Pressure calculation with T and V is not implemented by this Property Package\.?/,es:'El modelo termodinámico no admite calcular la presión a partir de temperatura y volumen.'},
    {id:'pressure_direction',en:/(?:The |A )?(pump|compressor|valve|expander) (raises|lowers) the pressure; [^]*?use (?:a pump or a compressor|a valve or an expander)\./i,es:m=>`${({pump:'La bomba',compressor:'El compresor',valve:'La válvula',expander:'El expansor'})[m[1].toLowerCase()]} ${m[2]==='raises'?'sube':'baja'} la presión: la presión de salida debe quedar ${m[2]==='raises'?'por encima':'por debajo'} de la de entrada.`,hint:m=>m[2]==='raises'?'Para bajar una presión usá una válvula o un expansor.':'Para subir una presión usá una bomba o un compresor.'},
    {id:'feed_no_flow',en:/A boundary feed carries no flow\.?/,es:'Una alimentación tiene caudal cero.'},
    {id:'feed_no_pressure',en:/A feed stream has no pressure, so its state cannot be computed\.?/,es:'Una alimentación no tiene presión: no se puede calcular su estado.'},
    {id:'stream_negative',en:/A (?:solved )?stream carries a negative (?:mass )?flow\.?/,es:'Una corriente quedó con caudal negativo.',hint:'Con los datos indicados, algún equipo debería sacar más de lo que recibe (balance de materia negativo).'},
    {id:'temperature_calc',en:/Error (?:calculating|in the calculation of the) temperature\.?/,es:'No se pudo calcular la temperatura.',hint:FLASH_HINT},
    {id:'pressure_calc',en:/Error calculating pressure\.?/,es:'No se pudo calcular la presión.'},
    {id:'iterations_p',en:/The calculator exceeded the number of iterations in (pressure|temperature)\.?/,es:m=>`El cálculo superó el número máximo de iteraciones en ${m[1]==='pressure'?'la presión':'la temperatura'}.`},
    {id:'no_solution_range',en:/There is no solution in the specified range\.?/,es:'No hay solución dentro del rango indicado.'},
    {id:'value_invalid',en:/The (?:given|value added) (?:value )?is not valid\.?/,es:'El valor indicado no es válido.'},
    {id:'mass_balance',en:/the mass balance did not converge within tolerance\.?/i,es:'el balance de masa no cerró dentro de la tolerancia.'},
    {id:'energy_balance',en:/the energy balance did not converge within tolerance\.?/i,es:'el balance de energía no cerró dentro de la tolerancia.'},
    {id:'mass_balance_fail',en:/Failed to fulfill mass balance for (.+?): Relative Error = ([^ ]+) \[Tolerance = ([^\]]+)\]/,es:m=>`No se cumplió el balance de masa en «${m[1]}» (error relativo ${m[2]}, tolerancia ${m[3]}).`},
    {id:'solids',en:/Solids precipitation may occur at the current conditions\.[^]*?(?:\.|$)/,es:'Puede haber precipitación de sólidos en estas condiciones.'},
    // Reactores
    {id:'stoichiometry',en:/Please check the reaction stoichiometry\.?/,es:'Revisá la estequiometría de la reacción.',hint:'Los reactivos llevan coeficiente negativo, los productos positivo y la reacción debe estar balanceada en átomos.'},
    {id:'no_base',en:/No (?:Base Component|base reactant) defined for reaction ?'?([^'.]*)'?\.?/,es:m=>`Falta el reactivo base de la reacción${m[1]?` «${m[1].trim()}»`:''}.`,hint:'Elegí como reactivo base un compuesto con coeficiente negativo.'},
    {id:'element_matrix',en:/The Element Matrix is invalid\. Check reacting components with zero flow at the reactor inlet\.?/,es:'La matriz de elementos no es válida: hay compuestos que reaccionan sin caudal en la entrada del reactor.',hint:'Agregá una pequeña cantidad de esos compuestos a la alimentación o quitálos de la reacción.'},
    {id:'element_matrix_undefined',en:/The (?:Element Matrix|list of reacting compounds) is not defined\.?/,es:'No están definidos los compuestos que reaccionan.'},
    {id:'element_balance',en:/The element balance of this reactor has no non-negative solution[^]*?(?:\)\.?|$)/,es:'El balance de elementos del reactor no tiene una solución sin caudales negativos.',hint:'Revisá la estequiometría y que la alimentación contenga los átomos necesarios.'},
    {id:'reaction_basis',en:/Selected Reaction Basis is not supported\.?/,es:'La base de reacción elegida no está admitida.'},
    {id:'reaction_phases',en:/Multiple reaction phases are not allowed in this reactor\.?/,es:'Este reactor no admite reacciones en más de una fase.'},
    {id:'reaction_phase_missing',en:/The reactions are set to take place in the (\w+) phase, and the stream has no \1 phase at ([-\d.,]+) K and ([-\d.,]+) Pa[^]*?property package\./,es:m=>`La reacción está definida en fase ${({Vapor:'vapor',Liquid:'líquida',Mixture:'mezcla',vapour:'vapor',liquid:'líquida'})[m[1]]||m[1]}, pero la corriente no tiene esa fase a ${degC(String(m[2]).replace(/,/g,''))} y ${PRESSURE(String(m[3]).replace(/,/g,''))}.`,hint:'Cambiá la fase de reacción o las condiciones de la alimentación.'},
    {id:'reactor_volume',en:/(?:Reactor volume must be greater than zero\.?|No reactor volume(?: and headspace)? defined)/,es:'El volumen del reactor debe ser mayor que cero.'},
    {id:'residence_zero',en:/Feed volumetric flow is zero; cannot define a residence time\.?/,es:'El caudal volumétrico de alimentación es cero: no se puede definir un tiempo de residencia.'},
    {id:'pfr_step',en:/The residence time of the fluid in the PFR is lower than the current Integrator Step\.[^]*?try again\./,es:'El tiempo de residencia en el PFR es menor que el paso de integración.',hint:'Aumentá el volumen del reactor o reducí el caudal.'},
    {id:'pfr_mass',en:/An error ocurred during the mass balance calculation\. Check reaction kinetics data and reactor sizing information as well\.?/,es:'Error en el balance de masa del reactor.',hint:'Revisá los datos cinéticos (A, Ea, órdenes) y el tamaño del reactor.'},
    {id:'pfr_pressure',en:/The pressure drop inside the PFR is too high\.[^]*?applicable\./,es:'La pérdida de presión dentro del PFR es demasiado alta.',hint:'Revisá volumen, diámetro y datos de catalizador.'},
    {id:'gibbs_local',en:/System is at local equilibrium - reactions may not be spontaneous at the given temperature and pressure\.?/,es:'El sistema está en un equilibrio local: la reacción puede no ser espontánea a esa temperatura y presión.'},
    {id:'equilibrium_composition',en:/Error calculating equilibrium composition\.?/,es:'No se pudo calcular la composición de equilibrio.',hint:'Revisá la estequiometría, la temperatura y que los compuestos tengan datos de formación.'},
    {id:'adiabatic_loop',en:/The adiabatic outlet temperature loop did not converge after (\d+) iterations \(last temperature change: ([-\d.]+) K\)\.?/,es:m=>`No convergió la temperatura de salida adiabática tras ${m[1]} iteraciones (último cambio: ${num(m[2],2)} K).`,hint:'Probá con modo isotérmico o con temperatura de salida especificada.'},
    {id:'no_kinetic',en:/No kinetic Or catalytic reaction found/i,es:'No hay una reacción cinética definida para este reactor.'},
    {id:'stoich_two',en:/Stoichiometry needs at least two compounds\.?/,es:'La estequiometría necesita al menos dos compuestos.'},
    {id:'not_balanced',en:/The reaction does not balance:?\s*([^;(]*?)\s*(?:\(products minus reactants\))?\.?(?=;|$)/,es:m=>`La reacción no está balanceada en átomos${m[1]?`: ${m[1].trim()} (productos menos reactivos)`:''}.`,hint:'Ajustá los coeficientes estequiométricos para conservar los elementos.'},
    {id:'must_be_reactant',en:/'([^']+)' must be a reactant \(negative coefficient\)\.?/,es:m=>`«${m[1]}» debe ser un reactivo (coeficiente negativo).`},
    // Columnas
    {id:'reflux_min',en:/Defined Reflux Ratio \(([-\d.eE+]+)\) lower than calculated minimum \(([-\d.eE+]+)\)/,es:m=>`La relación de reflujo (${num(m[1])}) es menor que la mínima calculada (Rmín = ${num(m[2])}).`,hint:'Aumentá la relación de reflujo por encima de la mínima.'},
    {id:'column_converge',en:/Could not converge to a valid solution\. Please check the column specs\.?/,es:'La columna no convergió a una solución válida.',hint:'DWSIM no informa qué especificación impidió la convergencia. Revisá que cada una sea alcanzable: destilado y fondo juntos no pueden superar la alimentación.'},
    {id:'column_general',en:/A convergence error was found while trying to solve the column\.[^]*?mixtures\.?/,es:'La columna no convergió.',hint:'DWSIM no informa qué especificación impidió la convergencia. Revisá que cada especificación sea alcanzable con esa alimentación.'},
    {id:'column_mass_balance',en:/The specifications provided violate the mass balance of the column\.?/,es:'Las especificaciones de la columna violan el balance de masa.',hint:'El destilado más el fondo no pueden superar la alimentación.'},
    {id:'column_bp',en:/The Bubble Point method of Wang and Henke doesn't support the defined specifications\.[^]*?support\./,es:'El método del punto de burbuja no admite esas especificaciones; usá el método Inside-Out.'},
    {id:'column_stage_t',en:/Converged to an invalid temperature at stage (\d+) \(Tcalc = ([-\d.eE+]+) K\)\.?/,es:m=>`La columna convergió a una temperatura inválida en la etapa ${m[1]} (${degC(m[2])}).`},
    {id:'column_distillate',en:/Invalid value for Distillate Rate:?\s*([^\s;]*)/,es:m=>`Caudal de destilado inválido${m[1]?': '+m[1]:''}.`},
    {id:'column_stage_comp',en:/Failed to update liquid phase composition on stage (\d+)/,es:m=>`No se pudo actualizar la composición del líquido en la etapa ${m[1]}.`},
    {id:'column_newton',en:/No step along the Newton direction reduced the residual; the column keeps the best solution found\.?/,es:'El método de Newton no logró mejorar la solución; la columna conserva la mejor encontrada.'},
    {id:'column_lle',en:/Unable to find a initial LLE estimate to solve the column\.?/,es:'No se encontró una estimación inicial líquido-líquido para resolver la columna.'},
    // Ajustes, reciclos y solver
    {id:'adjust_limits',en:/The adjustment has not found a solution within the limits informed for manipulated variable\.?/,es:'El ajuste no encontró solución dentro de los límites de la variable manipulada.',hint:'Ampliá los límites o revisá que el objetivo sea alcanzable.'},
    {id:'adjust_no_effect',en:/The manipulated variable does not seem to have effect on the controlled variable\.?/,es:'La variable manipulada no parece afectar a la variable controlada.',hint:'Elegí una variable manipulada que realmente influya en el objetivo.'},
    {id:'adjust_settings',en:/There is an error with the (adjust|spec) settings\. Check source and target objects\.?/,es:m=>`Hay un error en la configuración ${m[1]==='adjust'?'del ajuste':'de la especificación'}: revisá los objetos de origen y destino.`},
    {id:'adjust_simultaneous',en:/The simultaneous adjust solver stopped without meeting the targets of (.+?) \(sum of squared errors ([^)]+)\)\.[^]*?manipulated variable\./,es:m=>`Los ajustes simultáneos se detuvieron sin alcanzar los objetivos de ${m[1]} (suma de errores al cuadrado ${m[2]}).`,hint:'Las variables manipuladas ya no cambian las controladas: comprobá que cada objetivo sea alcanzable dentro del rango de su variable.'},
    {id:'adjust_general',en:/Simultaneous Adjust Solver error/,es:'Error en el cálculo de ajustes simultáneos.'},
    {id:'recycle_loop',en:/Infinite loop detected while obtaining flowsheet object calculation order\. Please insert recycle blocks where needed\.?/,es:'El proceso tiene un lazo cerrado sin bloque de reciclo.',hint:'Cada recirculación necesita un bloque de reciclo para que DWSIM pueda ordenar el cálculo.'},
    {id:'recycle_not_calculated',en:/The Recycle Inlet Stream is not calculated or not at equilibrium\.?/,es:'La corriente que entra al reciclo no está calculada o no está en equilibrio.'},
    {id:'iterations',en:/Calculation did not converge in (\d+) iterat(?:i)?ons\.?/,es:m=>`El cálculo no convergió en ${m[1]} iteraciones.`},
    {id:'solver_timeout',en:/The solver was unable to calculate the flowsheet within the specified timeout limit\.?/,es:'DWSIM no terminó de calcular el proceso dentro del tiempo disponible.',hint:'Simplificá el proceso o revisá recirculaciones y ajustes que puedan no converger.'},
    {id:'solver_stopped',en:/Flowsheet solving stopped by the user\.?/,es:'Se detuvo el cálculo del proceso.'},
    {id:'fs_errors',en:/Errors occurred during the calculation of the flowsheet, please read the following messages for more details\.?/,es:'Hubo errores al calcular el proceso; el detalle sigue a continuación.'},
    {id:'unitop_error_raised',en:/This error was raised during the calculation of a Unit Operation or Material Stream\.?/,es:'El error ocurrió al calcular un equipo o una corriente.'},
    {id:'check_input',en:/Check input parameters\. If this error keeps occurring, try another Property Package and\/or Flash Algorithm\.?/,es:'Revisá los datos de entrada; si el error persiste, probá con otro modelo termodinámico.'},
    {id:'mode_unsupported',en:/(?:Calculation Mode change through this function|Getting Calculation Modes through this function) not supported by this Unit Operation|This calculation mode is not supported while in Dynamic Mode\.?/,es:'Este equipo no admite ese modo de cálculo.'},
    // Dinámica
    {id:'dyn_pressure_spec',en:/Both onlet and outlet streams must be pressure-specified in dynamic mode\.?/,es:'En modo dinámico, la entrada y la salida deben tener la presión especificada.'},
    {id:'dyn_both_spec',en:/Inlet and Outlet Streams cannot be both (Flow|Pressure)-spec'd at the same time\.?/,es:m=>`La entrada y la salida no pueden tener ambas ${m[1]==='Flow'?'el caudal':'la presión'} especificado${m[1]==='Flow'?'':'a'} a la vez.`},
    {id:'dyn_running',en:/Another dynamic integration is already running in this process\.[^]*?cannot overlap\./,es:'Ya hay una integración dinámica en curso en el motor. Esperá a que termine.'},
    {id:'dyn_no_vars',en:/The integrator recorded no variables\.[^]*?again\./,es:'La integración dinámica no registró variables.'},
    {id:'dyn_no_results',en:/The run has produced no results yet\.?/,es:'La integración todavía no produjo resultados.'},
    // Servidor MCP de DWSIM (errores de protocolo que no deberían verse en uso normal)
    {id:'mcp_no_package',en:/No property package set\. Call dwsim_thermo_set_property_package first\.?/,es:'No hay un modelo termodinámico configurado en el motor.'},
    {id:'mcp_no_compounds',en:/No compounds added\. Call dwsim_thermo_add_compounds first\.?/,es:'No hay compuestos cargados en el motor.'},
    {id:'mcp_not_found',en:/(?:No (?:unit operation|simulation object) with tag or id|Flowsheet not found:|Graphic object not found:|Object not found\.?)\s*'?([^'.;]*)'?\.?/,es:m=>`El motor no encontró el objeto${m[1]?` «${m[1].trim()}»`:''}.`,hint:'Volvé a calcular; si persiste, guardá el proyecto y recargá la página.'},
    {id:'mcp_unknown',en:/(?:Unknown (?:unit operation type|tool|graphic object type|action|objective|transition|integration method|valve calculation mode|opening characteristic|dynamics spec)|Method not found|Missing required parameter|Missing tool name|Parse error|Invalid request):?\s*'?([^'.;]*)'?\.?/,es:m=>`El motor rechazó la operación solicitada${m[1]?` (${m[1].trim()})`:''}.`,hint:'Puede ser una versión del motor distinta de la esperada. El detalle está en Ayuda → Diagnóstico del proyecto.'},
    {id:'mcp_unauthorized',en:/Unauthorized\. Provide token via X-MCP-Token header[^"]*/,es:'El motor rechazó la credencial local.'},
  ];
  /* Errores del navegador, la red y el gateway. Reemplazan el mensaje entero. */
  const TRANSPORT=[
    {id:'network',en:/^(?:TypeError: )?(?:Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed|Network ?Error|network error)$/i,es:'No hay conexión con el servidor de SimProX.',hint:'Revisá tu conexión a internet y volvé a intentar.'},
    {id:'timeout',en:/^(?:The operation (?:was aborted due to timeout|timed out)\.?|signal timed out|TimeoutError.*|timed out|The read operation timed out)$/i,es:'El servidor tardó demasiado en responder.',hint:'Volvé a intentar en unos segundos. Si se repite, el detalle está en Ayuda → Diagnóstico del proyecto.'},
    {id:'aborted',en:/^(?:The (?:user|operation) aborted a request\.?|The operation was aborted\.?|AbortError.*|signal is aborted without reason)$/i,es:'La solicitud se canceló antes de terminar.'},
    {id:'json',en:/(?:Unexpected token|JSON\.parse|is not valid JSON|Unexpected end of JSON input|Expecting value: line \d+|Unexpected non-whitespace character after JSON)/i,es:'Los datos recibidos no tienen un formato válido (archivo dañado o respuesta inesperada del servidor).',hint:'Si abriste un archivo, comprobá que sea un proyecto de SimProX. Si ocurrió al calcular, volvé a intentar.'},
    {id:'quota',en:/(?:QuotaExceededError|exceeded the quota|quota has been exceeded)/i,es:'El almacenamiento del navegador está lleno.',hint:'Descargá el proyecto como archivo y liberá espacio borrando proyectos guardados que ya no uses.'},
    {id:'connection_refused',en:/(?:\[(?:Errno|WinError) \d+\][^]*?(?:refused|reset|actively refused|denegó)|Connection (?:refused|reset by peer|aborted)|Remote end closed connection without response)/i,es:'No se pudo conectar con el motor de cálculo.',hint:'Volvé a intentar en unos minutos. El detalle está en Ayuda → Diagnóstico del proyecto.'},
    {id:'python_internal',en:/^(?:'[^']{1,80}'|list index out of range|division by zero|float division by zero|'NoneType' object [^]*|[a-z_]+ object [^]*|StopIteration|math domain error|could not convert string to float[^]*|\w+Error: [^]*)$/,es:'El gateway encontró un error interno al leer los resultados del motor.',hint:'Revisá las especificaciones del proceso. Si se repite, avisá a quien administra SimProX con el mensaje original.'},
  ];
  const ENGLISH=/\b(?:the|is|are|was|not|cannot|could|must|please|check|error|invalid|stream|connected|calculation|failed|unable|found|required)\b/gi;
  const SPANISH=/[áéíóúñ¿¡]|\b(?:el|la|los|las|del|una|que|revisá|corriente|equipo|cálculo|motor|no se)\b/gi;
  const looksEnglish=text=>{const en=(String(text).match(ENGLISH)||[]).length,es=(String(text).match(SPANISH)||[]).length;return en>=2&&en>es;};
  const apply=(rule,m)=>typeof rule==='function'?rule(m):rule;
  // Reemplaza en el texto cada mensaje conocido del motor; reúne sugerencias e identificadores.
  function translateFragment(text,state){
    let out=String(text);
    for(const rule of ENGINE){
      const re=new RegExp(rule.en.source,rule.en.flags.includes('g')?rule.en.flags:rule.en.flags+'g');
      out=out.replace(re,(...args)=>{const m=args.slice(0,-2);if(typeof args.at(-1)==='object')m.pop();state.ids.push(rule.id);if(rule.hint)state.hints.push(apply(rule.hint,m));return apply(rule.es,m);});
    }
    return out;
  }
  const NAME=/^([^:;\n]{1,60}?):\s+(.+)$/s;
  const SEP=/;\s+(?=[^;:]{1,60}:\s)/;
  /* Traduce un mensaje y devuelve {text, hints, original, ids, objects, engineText}.
     `names` (opcional) son los nombres de objetos del proceso, para saber qué equipo marcar en el diagrama. */
  function translate(message,{names=[],graph=null}={}){
    if(graph&&!names.length)names=(graph.nodes||[]).map(n=>n.name);
    const raw=String(message??'').trim();let original=raw;
    // El servidor MCP a veces devuelve el error como JSON: {"error":"…","type":"ArgumentException"}.
    original=original.replace(/\{"error":\s*"((?:[^"\\]|\\.)*)"(?:,\s*"type":\s*"[^"]*")?\}/g,(all,text)=>{try{return JSON.parse('"'+text+'"');}catch{return text;}});
    const state={hints:[],ids:[],objects:[]};
    if(!original)return {text:'',hints:[],original,ids:[],objects:[],engineText:false,translated:false};
    if(original.includes('Mensaje del motor: «'))return {text:original,hints:[],original,ids:[],objects:[],engineText:false,translated:false};
    for(const rule of TRANSPORT){
      const m=original.match(rule.en);
      if(m)return {text:apply(rule.es,m),hints:rule.hint?[apply(rule.hint,m)]:[],original:raw,ids:[rule.id],objects:[],engineText:false,translated:true};
    }
    // Prefijos en español que agrega el gateway antes del texto del motor.
    const prefix=original.match(/^(DWSIM no resolvió el proceso|El motor no pudo cargar la columna|[^:]{1,60}: (?:la columna|el reactor) no terminó de calcularse\.)[:\s]*/);
    const head=prefix?prefix[0].replace(/[:\s]*$/,''):'';
    const body=prefix?original.slice(prefix[0].length):original;
    const parts=body?body.split(SEP):[];
    let untranslated=[];
    const translated=parts.map(part=>{
      const named=part.match(NAME);
      let name=named&&!looksEnglish(named[1])&&!/^(?:Error|Errors?|Parse error|Unknown \w+|Missing required parameter|Flowsheet not found|Graphic object not found|Method not found)$/i.test(named[1])?named[1].trim():'';
      const rest=name?named[2]:part;
      const es=translateFragment(rest,state);
      if(name){const known=names.find(n=>n===name||name.startsWith(n+' · '));if(known)state.objects.push(known);else if(!names.length)state.objects.push(name);}
      if(looksEnglish(es)){untranslated.push(part);return (name?name+': ':'')+'DWSIM informó un problema que SimProX todavía no traduce.';}
      return (name?name+': ':'')+es;
    });
    // Mensajes sin el formato «Nombre: texto» que nombran un objeto conocido.
    for(const n of names)if(!state.objects.includes(n)&&original.startsWith(n+':'))state.objects.push(n);
    const lead=head?head.replace(/\.?$/,'.'):'';
    let text=(lead&&translated.length?lead+' ':lead)+translated.join(' · ');
    text=text.replace(/\.{2,}/g,'.').replace(/\s+\./g,'.');
    // Con el proyecto, cada objeto que nombra DWSIM suma los datos que el usuario indicó en él (sin suponer causas).
    if(graph&&!selfExplanatory(original))for(const o of [...new Set(state.objects)].slice(0,2)){const c=conditions(graph,o);if(c)state.hints.push(c);}
    if(untranslated.length)state.hints.push('El texto original de DWSIM aparece como «mensaje del motor» en Ayuda → Diagnóstico del proyecto.');
    return {text:text||original,hints:[...new Set(state.hints)],original:raw,ids:state.ids,objects:[...new Set(state.objects)],engineText:untranslated.length>0,untranslated,translated:text!==raw};
  }
  // Texto listo para mostrar: traducción + sugerencias; conserva el original del motor cuando no hay traducción.
  function display(message,options){
    const t=translate(message,options);
    const engine=t.engineText?` Mensaje del motor: «${t.untranslated.join(' · ')}».`:'';
    return t.text+(t.hints.length?' '+t.hints.join(' '):'')+engine;
  }
  const fromError=(error,options)=>display(error?.message??String(error??''),options);
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // Bloque HTML homogéneo para paneles (inspector, Explorar proceso, Diagnóstico).
  function html(message,{title='Error de cálculo',names,graph,showOriginal=true}={}){
    const t=translate(message,{names,graph});if(!t.text)return '';
    return `<div class="sim-message sim-message-error" role="alert"><strong>✖ ${esc(title)}</strong><span>${esc(t.text)}</span>${t.hints.map(h=>`<span class="sim-message-hint">${esc(h)}</span>`).join('')}${showOriginal&&t.translated&&t.original!==t.text?`<details class="sim-message-original"><summary>Mensaje del motor</summary><code>${esc(t.original)}</code></details>`:''}</div>`;
  }
  /* Errores de validación de datos que ya dicen qué corregir («ingresá un número entre…», «conectá…», «completá…»).
     El aviso no les agrega «Ver detalle»: el diagnóstico no suma nada para quien está cargando datos. */
  const SELF_EXPLANATORY=/(?:^|:\s)(?:ingresá|conectá|completá|especificá|seleccioná|usá|elegí|agregá|quitalo|las fracciones deben sumar)(?=[\s,.]|$)/i;
  const selfExplanatory=message=>SELF_EXPLANATORY.test(String(message??''));

  /* Datos indicados (0.78.3). Junto al error se muestran los valores que el usuario cargó en el equipo afectado y en sus
     alimentaciones, para analizar la falla con las variables realmente operadas, sin suponer cuál la causó.
     Se describe solo lo que figura en el proyecto: nada se deduce ni se estima. */
  const qty=(v,unit,d=4)=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?'sin indicar':`${num(v,d)}${unit?' '+unit:''}`;
  const SPECS={
    Heater:n=>{const h=n.type==='Heater',m=n.calc_mode||'temperature';return [m==='temperature'&&`temperatura de salida ${qty(n.outlet_C,'°C')}`,m==='duty'&&`${h?'calor agregado':'calor retirado'} ${qty(n.duty_kW,'kW')}`,m==='delta_t'&&`${h?'aumento':'descenso'} de temperatura ${qty(n.delta_t_K,'K')}`,m==='vapor_fraction'&&`fracción de vapor de salida ${qty(n.outlet_vf,'')}`,Number(n.pressure_drop_kPa)>0&&`caída de presión ${qty(n.pressure_drop_kPa,'kPa')}`];},
    Pump:n=>{const m=n.calc_mode||'outlet_pressure',exp=n.type==='Expander';return [m==='outlet_pressure'&&`presión de descarga ${qty(n.outlet_pressure_kPa,'kPa')}`,m==='delta_p'&&`${exp?'caída':'aumento'} de presión ${qty(n.delta_p_kPa,'kPa')}`,m==='pressure_ratio'&&`relación de presiones ${qty(n.pressure_ratio,'')}`,m==='power'&&`potencia ${qty(n.power_kW,'kW')}`,`eficiencia ${qty(n.efficiency_pct,'%')}`,n.process_path==='polytropic'&&'camino politrópico'];},
    Valve:n=>{const m=n.calc_mode||'outlet_pressure';return [m==='outlet_pressure'&&`presión de salida ${qty(n.outlet_pressure_kPa,'kPa')}`,m==='delta_p'&&`caída de presión ${qty(n.delta_p_kPa,'kPa')}`,m==='kv'&&`Kv ${qty(n.kv,'m³/h')} y apertura ${qty(n.opening_pct,'%')}`];},
    Splitter:n=>{const m=n.split_mode||'ratio';return [m==='ratio'&&`fracción hacia la salida 1 ${qty(n.split,'')}`,m==='mass_flow'&&`caudal de la salida 1 ${qty(n.outlet1_mass_kg_s,'kg/s')}`,m==='molar_flow'&&`caudal de la salida 1 ${qty(n.outlet1_mol_s,'mol/s')}`];},
    Crystallizer:n=>[`soluto ${n.solute||'—'}`,`temperatura de operación ${qty(n.temperature_C,'°C')}`,`curva de solubilidad con ${(n.solubility||[]).length} puntos`],
    ComponentSeparator:n=>Object.entries(n.to_outlet1||{}).map(([c,v])=>`${c} a la salida 1 ${qty(v,'%')}`),
    Tank:n=>[`volumen ${qty(n.volume_m3,'m³')}`,`caída de presión ${qty(n.pressure_drop_kPa,'kPa')}`],
    HeatExchanger:n=>{const m=n.calc_mode||'duty';return [m==='duty'&&`calor transferido ${qty(n.heat_duty_kW,'kW')}`,m==='hot_out'&&`temperatura de salida caliente ${qty(n.hot_out_C,'°C')}`,m==='cold_out'&&`temperatura de salida fría ${qty(n.cold_out_C,'°C')}`];},
    Evaporator:n=>{const m=n.calc_mode||'concentration';return [`presión de operación ${qty(n.pressure_kPa,'kPa')}`,m==='concentration'&&`concentración final ${qty(n.concentrate_pct,'%')}`,m==='evaporated'&&`agua evaporada ${qty(n.evaporated_kg_s,'kg/s')}`,m==='duty'&&`calor entregado ${qty(n.duty_kW,'kW')}`,m==='temperature'&&`temperatura de operación ${qty(n.outlet_C,'°C')}`];},
    Mixer:n=>[n.dilute_with&&`dilución hasta ${qty(n.dilute_pct,'%')}`]
  };
  SPECS.Cooler=SPECS.Heater;SPECS.Compressor=SPECS.Pump;SPECS.Expander=SPECS.Pump;
  function streamData(s){
    const basis=s.composition_basis==='molar'?'mol/mol':'kg/kg';
    const comp=Object.entries(s.composition||{}).filter(([,v])=>Number(v)>0).map(([c,v])=>`${c} ${num(v,4)}`);
    return [qty(s.temperature_C,'°C'),qty(s.pressure_kPa,'kPa'),qty(s.mass_flow,'kg/s'),comp.length?`${comp.join(', ')} ${basis}`:'composición sin indicar'].join(', ');
  }
  // `name` puede ser un objeto interno del gateway («EV-1 · Evaporador · válvula»): se busca el objeto del proyecto más largo que lo encabeza.
  function conditions(graph,name){
    const nodes=graph?.nodes||[],edges=graph?.edges||[];
    const node=nodes.filter(n=>n.name===name||String(name).startsWith(n.name+' · ')).sort((a,b)=>b.name.length-a.name.length)[0];
    if(!node)return '';
    const byId=id=>nodes.find(n=>n.id===id);
    const feedText=s=>edges.some(e=>e.to===s.id)?`«${s.name}» (sale de «${byId(edges.find(e=>e.to===s.id).from)?.name||'otro equipo'}»; la calcula el motor)`:`«${s.name}»: ${streamData(s)}`;
    if(node.type==='MaterialStream'){
      const source=edges.find(e=>e.to===node.id);
      if(!source)return `Datos indicados en ${feedText(node)}.`;
      const eq=byId(source.from);
      return eq&&eq.type!=='MaterialStream'?`«${node.name}» es una salida de «${eq.name}». `+conditions(graph,eq.name):'';
    }
    const specs=(SPECS[node.type]?.(node)||[]).filter(Boolean);
    const feeds=edges.filter(e=>e.to===node.id).map(e=>byId(e.from)).filter(n=>n?.type==='MaterialStream');
    const parts=[];
    if(specs.length)parts.push(`Datos indicados en «${node.name}»: ${specs.join(', ')}.`);
    if(feeds.length)parts.push(`${feeds.length>1?'Alimentaciones':'Alimentación'} ${feeds.map(feedText).join('; ')}.`);
    return parts.join(' ');
  }
  return {translate,display,fromError,html,looksEnglish,selfExplanatory,conditions,ENGINE,TRANSPORT};
})();
