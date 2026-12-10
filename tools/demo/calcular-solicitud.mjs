// Envía al motor real una solicitud guardada por grabar-guia.mjs y guarda la respuesta sin cambios.
// Uso: node tools/demo/calcular-solicitud.mjs ArmarProceso [http://127.0.0.1:5910]
import {readFile,writeFile} from 'node:fs/promises';
const nombre=process.argv[2],base=(process.argv[3]||'http://127.0.0.1:5910').replace(/\/$/,'');
if(!/^\w+$/.test(nombre||''))throw Error('Indicá el nombre de la solicitud, por ejemplo ArmarProceso.');
const {path,body}=JSON.parse(await readFile(new URL(`./solicitudes/${nombre}.json`,import.meta.url),'utf8'));
const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','X-SIM-Engine':'windows'},body:JSON.stringify(body)});
const data=await response.json();
if(!response.ok)throw Error(`El motor respondió ${response.status}: ${data.error||''}`);
await writeFile(new URL(`./respuestas-motor/${nombre}.json`,import.meta.url),JSON.stringify({[`POST ${path}`]:{status:response.status,request:body,body:data}},null,1));
console.log(nombre,'calculado:',Object.keys(data.streams||{}).length,'corrientes');
