import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {test} from 'node:test';

const root=new URL('../../../',import.meta.url);
const portada=await readFile(new URL('site/portada.html',root),'utf8');

test('la guía en video de la portada tiene sus archivos y se sirve desde packages.lemeit.ar',async()=>{
  const base=portada.match(/data-guia-base="([^"]+)"/)?.[1];
  assert.match(base,/^https:\/\/packages\.lemeit\.ar\/guia\/v\d+\/$/);
  const carpeta=new URL('media/'+base.replace('https://packages.lemeit.ar/',''),root);
  const capitulos=[...portada.matchAll(/data-capitulo="([\w-]+)"/g)].map(m=>m[1]);
  assert.equal(capitulos.filter(c=>c.startsWith('s')).length,7,'7 capítulos de Simple');
  assert.equal(capitulos.filter(c=>c.startsWith('a')).length,6,'6 capítulos de Avanzado');
  for(const nombre of capitulos)for(const ext of ['webm','mp4','jpg']){
    const {size}=await stat(new URL(`${nombre}.${ext}`,carpeta));
    assert.ok(size>0&&size<3e6,`${nombre}.${ext} debe existir y pesar menos de 3 MB`);
  }
  assert.ok(portada.indexOf('id="guia"')>portada.indexOf('>Ingresar a SimProX Online</a>'),'La guía va debajo del ingreso');
});

test('la guía separa los capítulos por modo, con Simple primero como en el programa',()=>{
  const modos=[...portada.matchAll(/data-guia-elegir="(\w+)" aria-pressed="(\w+)"/g)].map(m=>[m[1],m[2]]);
  assert.deepEqual(modos,[['simple','true'],['avanzado','false']]);
  assert.match(portada,/<ol class="guia-capitulos" data-guia-modo="simple">/);
  assert.match(portada,/<ol class="guia-capitulos" data-guia-modo="avanzado" hidden>/);
  assert.match(portada,/poster="https:\/\/packages\.lemeit\.ar\/guia\/v\d+\/s1-ingreso\.jpg"/);
});

test('el Worker permite los videos y carteles de la guía sin abrir otros orígenes',async()=>{
  const worker=await readFile(new URL('deploy/worker.mjs',root),'utf8');
  const csp=worker.match(/const CSP = "([^"]+)"/)[1];
  assert.match(csp,/media-src 'self' https:\/\/packages\.lemeit\.ar;/);
  assert.match(csp,/img-src 'self' data: https:\/\/packages\.lemeit\.ar;/);
  assert.match(csp,/script-src 'self';/);
});
