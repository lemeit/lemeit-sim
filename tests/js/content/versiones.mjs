import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const read=p=>readFileSync(new URL('../../../'+p,import.meta.url),'utf8');
const doc=JSON.parse(read('site/versiones.json'));
const version=JSON.parse(read('package.json')).version;
test('la historia de versiones está generada desde los historiales',async()=>{
  const {documento}=await import('../../../tools/generar-versiones.mjs');
  assert.deepEqual(JSON.parse(JSON.stringify(documento)),doc,'ejecutá node tools/generar-versiones.mjs');
});
test('la versión actual figura en la rama Online',()=>{
  assert.ok(doc.versiones.some(v=>v.rama==='online'&&v.id===version),`falta ${version} en site/versiones.json`);
  assert.equal(doc.versiones.filter(v=>v.rama==='online').at(-1).id,version);
});
function history(){const context={document:undefined,globalThis:{}};context.globalThis=context;vm.createContext(context);vm.runInContext(read('site/historia.js'),context);return context.SimHistory;}
test('el gráfico ubica el tronco, la bifurcación de Desktop y sus ramas',()=>{
  const H=history(),plan=H.layout(doc,'completo');
  const lanes=new Set(plan.nodes.map(n=>n.rama));
  assert.deepEqual([...lanes].sort().map(String),['debian','desktop','online','windows']);
  const forks=[...plan.links].filter(l=>l.fork).map(l=>String(l.rama)).sort();
  assert.deepEqual(forks,['debian','desktop','windows']);
  for(const l of plan.links)assert.ok(l.to.x>l.from.x,'las ramas avanzan hacia la derecha');
  assert.ok(H.layout(doc,'resumen').nodes.length<plan.nodes.length);
});
test('la historia queda en el portal y el Worker la sirve',()=>{
  assert.match(read('site/portada.html'),/data-version-history="resumen"/);
  assert.match(read('site/historia.html'),/data-version-history="completo"/);
  assert.match(read('site/portada.html'),/href="\/historia\.html"/);
  assert.doesNotMatch(read('site/index.html'),/href="\/historia\.html"/);
  assert.match(read('deploy/worker.mjs'),/'\/historia\.html','\/historia\.js','\/historia\.css','\/versiones\.json'/);
});
