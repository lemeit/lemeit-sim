import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../../../site/status-copy.js',import.meta.url),'utf8');
function load({clipboard}={}){
  const made=[];
  const document={documentElement:{dataset:{portalVersion:'0.57.0'}},execCommandCalls:0,
    createElement:()=>{const node={value:'',focus(){},select(){}, setAttribute(){}};made.push(node);return node;},
    execCommand(){document.execCommandCalls++;return true;}};
  const context={document,location:{host:'sim.lemeit.ar'},Intl,Date,navigator:clipboard?{clipboard}:{},setTimeout:()=>1,clearTimeout(){}};
  vm.runInNewContext(source,context);
  return {copier:context.SimStatusCopy,document,made};
}
const button=()=>({textContent:'Copiar estado',dataset:{},parentElement:{querySelector:()=>null},after(){}});

test('el encabezado indica versión, momento y sitio, sin secretos',()=>{
  const {copier}=load();
  const text=copier.header('Estado de motores');
  assert.match(text,/^SimProX 0\.57\.0 · Estado de motores\nCopiado: .+\nSitio: sim\.lemeit\.ar$/);
});
test('copia con el portapapeles y avisa',async()=>{
  const copied=[];
  const {copier}=load({clipboard:{writeText:async text=>{copied.push(text);}}});
  const b=button();
  assert.equal(await copier.copy('hola',b),true);
  assert.deepEqual(copied,['hola']);assert.equal(b.textContent,'Copiado ✓');
});
test('si el portapapeles está bloqueado, deja el texto seleccionado para copiar a mano',async()=>{
  const {copier,made,document}=load({clipboard:{writeText:async()=>{throw new Error('denegado');}}});
  const b=button();
  await copier.copy('estado',b);
  assert.equal(made[0].value,'estado');assert.equal(document.execCommandCalls,1);
});
test('lee pares dt/dd en texto plano',()=>{
  const {copier}=load();
  const dl={querySelectorAll:()=>[{textContent:'Versión ',nextElementSibling:{textContent:' 0.57.0 '}},{textContent:'Estado',nextElementSibling:{textContent:'Disponible'}}]};
  assert.equal(copier.rows(dl),'Versión: 0.57.0\nEstado: Disponible');
  assert.equal(copier.rows(null),'');
});
test('las páginas cargan el copiador antes del monitor y tienen los botones',()=>{
  for(const page of ['index.html','admin.html']){
    const html=readFileSync(new URL('../../../site/'+page,import.meta.url),'utf8');
    assert.ok(html.indexOf('status-copy.js')>-1&&html.indexOf('status-copy.js')<html.indexOf('engines-monitor.js'),page);
    assert.match(html,/id="services-copy"/);assert.match(html,/id="cloud-check"/);
  }
  const index=readFileSync(new URL('../../../site/index.html',import.meta.url),'utf8');
  assert.match(index,/id="server-copy"/);assert.match(index,/id="server-copy-log"/);assert.match(index,/<option value="cloud">/);
});
