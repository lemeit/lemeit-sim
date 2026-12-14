// Envía al motor real las solicitudes guardadas por grabar-guia.mjs y guarda las respuestas sin cambios.
// Uso: node tools/demo/calcular-solicitud.mjs [Nombre…] [http://127.0.0.1:5910]
// Sin nombres, calcula todas las de tools/demo/solicitudes/.
import {readFile,readdir,writeFile} from 'node:fs/promises';
const args=process.argv.slice(2);
const base=(args.find(a=>/^https?:\/\//.test(a))||'http://127.0.0.1:5910').replace(/\/$/,'');
let nombres=args.filter(a=>!/^https?:\/\//.test(a));
const carpeta=new URL('./solicitudes/',import.meta.url);
if(!nombres.length)nombres=(await readdir(carpeta)).filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5)).sort();
// Primero, el catálogo y el estado del motor actual (los usa la grabación).
const leer=async path=>{const r=await fetch(base+path,{headers:{'X-SIM-Engine':'windows'}});return {status:r.status,body:await r.json()};};
const estado={'GET /api/catalog':await leer('/api/catalog'),'GET /api/status':await leer('/api/status')};
await writeFile(new URL('./respuestas-motor/catalogo-y-estado.json',import.meta.url),JSON.stringify(estado,null,1));
console.log('Motor',estado['GET /api/status'].body.gateway_version,'·',estado['GET /api/catalog'].body.compound_count,'compuestos');
let fallas=0;
for(const nombre of nombres){
  if(!/^\w+$/.test(nombre))throw Error('Nombre de solicitud no válido: '+nombre);
  const {path,body}=JSON.parse(await readFile(new URL(`${nombre}.json`,carpeta),'utf8'));
  const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','X-SIM-Engine':'windows'},body:JSON.stringify(body)});
  const data=await response.json();
  if(!response.ok){fallas++;console.error(`${nombre}: el motor respondió ${response.status}: ${data.error||''}`);continue;}
  await writeFile(new URL(`./respuestas-motor/${nombre}.json`,import.meta.url),JSON.stringify({[`POST ${path}`]:{status:response.status,request:body,body:data}},null,1));
  console.log(nombre,'calculado:',Object.keys(data.streams||{}).length,'corrientes',data.status?'· '+data.status:'');
}
if(fallas)process.exitCode=1;
