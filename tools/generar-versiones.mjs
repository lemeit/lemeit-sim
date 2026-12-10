// Genera site/versiones.json a partir de los historiales y de tools/versiones-hitos.json.
// Uso: node tools/generar-versiones.mjs [--check]  (--check falla si el archivo no está al día)
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const plain=text=>text.replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/[`*_]/g,'').replace(/\s+/g,' ').trim();
const brief=text=>{const clean=plain(text);return clean.length>150?clean.slice(0,147).replace(/\s+\S*$/,'')+'…':clean;};
const iso=raw=>{const a=raw.match(/(\d{4})-(\d{2})-(\d{2})/);if(a)return a[0];const b=raw.match(/(\d{1,2})\/(\d{2})\/(\d{4})/);return b?`${b[3]}-${b[2]}-${b[1].padStart(2,'0')}`:null;};
function parse(file,headingPattern){
  const out=[];
  for(const block of read(file).split(/\n(?=## )/).slice(1)){
    const [head,...lines]=block.split('\n'),m=head.match(headingPattern);if(!m)continue;
    const date=iso(head);if(!date)continue;
    const bullet=lines.find(line=>line.startsWith('- '));
    out.push({id:m[1],fecha:date,resumen:bullet?brief(bullet.slice(2)):''});
  }
  return out.reverse(); // el historial va de lo nuevo a lo viejo
}
const config=JSON.parse(read('tools/versiones-hitos.json'));
const online=parse('docs/CHANGELOG.md',/^## (\d+\.\d+\.\d+) /);
const desktop=parse('desktop/CHANGELOG.md',/^## (\d+\.\d+\.\d+-alpha\.\d+) /);
const milestones=new Map(config.hitos.map(h=>[h.rama+':'+h.version,h.titulo]));
const versions=[];
const push=(rama,list)=>{let parent=null;for(const v of list){const entry={id:v.id,rama,fecha:v.fecha,...(parent?{padre:parent}:{}),resumen:v.resumen};const hito=milestones.get(rama+':'+v.id);if(hito)entry.hito=hito;versions.push(entry);parent=v.id;}};
push('online',online);push('desktop',desktop);
// Ramas derivadas: nodos curados que nacen del último de su rama padre.
for(const rama of config.ramas.filter(r=>['debian','windows'].includes(r.id))){
  // Cada publicación es un nodo; la primera toma la fecha en que nació la rama.
  config.hitos.filter(h=>h.rama===rama.id).forEach((hito,i)=>{
    const parent=desktop.find(v=>v.id===hito.version)||desktop.at(-1);
    versions.push({id:hito.version,rama:rama.id,fecha:hito.fecha||(i?parent.fecha:rama.desde),padre:parent.id,resumen:hito.titulo,hito:hito.titulo});
  });
}
const documento={ramas:config.ramas,versiones:versions};
const text=JSON.stringify(documento,null,1)+'\n';
const target=new URL('site/versiones.json',root);
if(process.argv.includes('--check')){
  if(!existsSync(target)||readFileSync(target,'utf8')!==text){console.error('site/versiones.json no está al día: ejecutá node tools/generar-versiones.mjs');process.exit(1);}
}else writeFileSync(target,text);
export {documento};
