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
  assert.equal(capitulos.length,8);
  for(const nombre of capitulos)for(const ext of ['webm','mp4','jpg']){
    const {size}=await stat(new URL(`${nombre}.${ext}`,carpeta));
    assert.ok(size>0&&size<3e6,`${nombre}.${ext} debe existir y pesar menos de 3 MB`);
  }
  assert.ok(portada.indexOf('id="guia"')>portada.indexOf('>Ingresar a SimProX Online</a>'),'La guía va debajo del ingreso');
});

test('el Worker permite los videos y carteles de la guía sin abrir otros orígenes',async()=>{
  const worker=await readFile(new URL('deploy/worker.mjs',root),'utf8');
  const csp=worker.match(/const CSP = "([^"]+)"/)[1];
  assert.match(csp,/media-src 'self' https:\/\/packages\.lemeit\.ar;/);
  assert.match(csp,/img-src 'self' data: https:\/\/packages\.lemeit\.ar;/);
  assert.match(csp,/script-src 'self';/);
});
