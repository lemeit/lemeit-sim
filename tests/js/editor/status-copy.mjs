import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../../../site/status-copy.js',import.meta.url),'utf8');
function load({clipboard}={}){
  const made=[];
  const document={documentElement:{dataset:{portalVersion:'0.57.2'}},execCommandCalls:0,
    createElement:()=>{const node={value:'',focus(){},select(){},setAttribute(){}};made.push(node);return node;},
    execCommand(){document.execCommandCalls++;return true;}};
  const context={document,location:{host:'sim.lemeit.ar'},Intl,Date,navigator:clipboard?{clipboard}:{},setTimeout:()=>1,clearTimeout(){}};
  vm.runInNewContext(source,context);
  return {copier:context.SimStatusCopy,document,made};
}
const textButton=()=>({textContent:'Copiar estado',dataset:{},classList:{contains:()=>false},parentElement:{querySelector:()=>null},after(){}});
const iconButton=()=>{
  const body={prepended:null,querySelector:()=>null,prepend(node){this.prepended=node;}};
  return {innerHTML:'<svg>copiar</svg>',title:'Copiar estado al portapapeles',dataset:{},classList:{contains:name=>name==='dialog-copy'},closest:()=>({querySelector:()=>body}),parentElement:body,body};
};

test('el encabezado indica versión, momento y sitio, sin secretos',()=>{
  const {copier}=load();
  assert.match(copier.header('Estado de motores'),/^SimProX 0\.57\.2 · Estado de motores\nCopiado: .+\nSitio: sim\.lemeit\.ar$/);
});
test('el botón de ícono copia, muestra una tilde y luego recupera su ícono',async()=>{
  const copied=[];
  const {copier}=load({clipboard:{writeText:async text=>{copied.push(text);}}});
  const b=iconButton();
  assert.equal(await copier.copy('hola',b),true);
  assert.deepEqual(copied,['hola']);
  assert.match(b.innerHTML,/M5 12\.5/);assert.equal(b.title,'Copiado');
  assert.equal(b.dataset.original,'<svg>copiar</svg>'); // el ícono original se conserva para restaurarlo
});
test('un botón con texto también avisa',async()=>{
  const {copier}=load({clipboard:{writeText:async()=>{}}});
  const b=textButton();
  await copier.copy('hola',b);
  assert.equal(b.textContent,'Copiado ✓');
});
test('si el portapapeles está bloqueado, deja el texto seleccionado al comienzo de la ventana',async()=>{
  const {copier,made,document}=load({clipboard:{writeText:async()=>{throw new Error('denegado');}}});
  const b=iconButton();
  await copier.copy('estado',b);
  assert.equal(made[0].value,'estado');assert.equal(document.execCommandCalls,1);
  assert.equal(b.body.prepended,made[0]);
});
test('lee pares dt/dd en texto plano',()=>{
  const {copier}=load();
  const dl={querySelectorAll:()=>[{textContent:'Versión ',nextElementSibling:{textContent:' 0.57.2 '}},{textContent:'Estado',nextElementSibling:{textContent:'Disponible'}}]};
  assert.equal(copier.rows(dl),'Versión: 0.57.2\nEstado: Disponible');
  assert.equal(copier.rows(null),'');
});
test('el copiar de cada ventana es un botón de texto junto a las acciones, nunca un ícono en la barra de título',()=>{
  for(const page of ['index.html','admin.html']){
    const html=readFileSync(new URL('../../../site/'+page,import.meta.url),'utf8');
    assert.ok(html.indexOf('status-copy.js')>-1&&html.indexOf('status-copy.js')<html.indexOf('engines-monitor.js'),page);
    assert.match(html,/<button id="services-copy" type="button" class="portal-button"[^>]*>Copiar estado<\/button>/);
    assert.ok(!/class="dialog-copy"/.test(html),page);
  }
  const index=readFileSync(new URL('../../../site/index.html',import.meta.url),'utf8');
  assert.match(index,/<button id="server-copy" type="button" class="outline-button"[^>]*>Copiar consola<\/button>/);
  assert.match(index,/<button type="button" id="diagnostics-copy" class="outline-button"[^>]*>Copiar consola<\/button>/);
  assert.ok(!index.includes('server-copy-log'));
  assert.match(index,/<option value="cloud">/);
});
