import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const source=readFileSync(new URL('../../../site/app.js',import.meta.url),'utf8').replace(/^init\(\);$/m,'');
function editor(){
 const context=vm.createContext({URLSearchParams,location:{search:''},crypto:webcrypto,document:{getElementById:id=>({innerHTML:'',getScreenCTM:()=>({a:1,b:0})})},console});
 vm.runInContext(readFileSync(new URL('../../../site/dwsim-symbols.js',import.meta.url),'utf8'),context);
 vm.runInContext(source,context);
 vm.runInContext(`graph=example();changed=()=>{};renderInspector=()=>{};renderDiagram=()=>{};notice=()=>{};`,context);
 return code=>JSON.parse(vm.runInContext(`JSON.stringify((()=>{${code}})())`,context));
}
test('una corriente conectada termina en el puerto del equipo y sigue su movimiento',()=>{
 const run=editor();const actual=run(`const n=nodeById('c1');const before=streamGeometry(n);nodeById('m1').x+=100;const after=streamGeometry(n);return {before:before.b,after:after.b,a:after.a};`);
 assert.equal(actual.after.x-actual.before.x,100);assert.equal(actual.after.y,actual.before.y);assert.deepEqual(actual.a,{x:90,y:135});
});
test('arrastrar un extremo libre conserva la corriente y desconecta solo ese extremo',()=>{
 const run=editor();const actual=run(`finishEndpointDrag({node:'c1',side:'out',preview:{x:300,y:400}});return {edges:graph.edges.length,ends:streamGeometry(nodeById('c1')),count:graph.nodes.length};`);
 assert.equal(actual.edges,2);assert.equal(actual.count,4);assert.deepEqual(actual.ends.b,{x:300,y:400});
});
test('un extremo se reconecta al puerto libre y conserva el otro extremo',()=>{
 const run=editor();const actual=run(`finishEndpointDrag({node:'c1',side:'out',preview:{x:435,y:254}});return {edges:graph.edges,ends:streamGeometry(nodeById('c1'))};`);
 assert.equal(actual.edges.length,3);assert.equal(actual.edges.find(e=>e.from==='c1').toIndex,2);assert.deepEqual(actual.ends.b,{x:435,y:254});
});
test('un puerto ocupado o del sentido incorrecto no destruye la conexión previa',()=>{
 for(const preview of [{x:435,y:230},{x:515,y:230}]){
 const run=editor();const actual=run(`const before=JSON.stringify(graph.edges);finishEndpointDrag({node:'c1',side:'out',preview:${JSON.stringify(preview)}});return before===JSON.stringify(graph.edges);`);assert.equal(actual,true);
 }
});
test('la salida libre puede conectarse desde el extremo inicial al equipo',()=>{
 const run=editor();const actual=run(`graph.edges=graph.edges.filter(e=>e.to!=='c3');finishEndpointDrag({node:'c3',side:'in',preview:{x:515,y:230}});return graph.edges.find(e=>e.to==='c3');`);
 assert.equal(actual.from,'m1');assert.equal(actual.to,'c3');
});
test('redimensionar un símbolo mueve los puertos y las corrientes conectadas sin alterar topología',()=>{
 const run=editor();const actual=run(`const before=JSON.stringify(graph.edges);nodeById('m1').scale=2;return {end:streamGeometry(nodeById('c3')).a,edges:before===JSON.stringify(graph.edges),nodes:graph.nodes.length};`);
 assert.equal(actual.end.x,595);assert.equal(actual.end.y,270);assert.equal(actual.edges,true);assert.equal(actual.nodes,4);
});
test('el movimiento de una corriente libre respeta ambos extremos explícitos',()=>{
 const run=editor();const actual=run(`const n=nodeById('c1');graph.edges=graph.edges.filter(e=>e.from!=='c1');Object.assign(n,{startX:80,startY:90,endX:250,endY:120});moveNode(n,{start:{x:0,y:0},x:n.x,y:n.y,endpoints:{startX:80,startY:90,endX:250,endY:120}},{x:30,y:40});return streamGeometry(n);`);
 assert.deepEqual(actual.a,{x:110,y:130});assert.deepEqual(actual.b,{x:280,y:160});
});
test('acomodar el recorrido no agrega objetos ni cambia la conexión',()=>{
 const run=editor();const actual=run(`const before=JSON.stringify(graph.edges);nodeById('c1').routeX=300;return {path:streamGeometry(nodeById('c1')).d,edges:before===JSON.stringify(graph.edges),nodes:graph.nodes.length};`);
 assert.match(actual.path,/H300/);assert.equal(actual.edges,true);assert.equal(actual.nodes,4);
});

test('el extremo permanece dibujable con coordenadas de acceso como DOMPoint',()=>{
 const run=editor();const actual=run(`const preview=Object.create({get x(){return 300;},get y(){return 400;}});endpointDrag={node:'c1',side:'out',moved:true,preview};return streamGeometry(nodeById('c1'));`);
 assert.deepEqual(actual.b,{x:300,y:400});assert.doesNotMatch(actual.d,/undefined|NaN/);
});
test('desconectar conserva el extremo fijo real aunque la posición histórica sea distinta',()=>{
 const run=editor();const actual=run(`const n=nodeById('c3');nodeById('m1').x=500;const original=streamGeometry(n);finishEndpointDrag({node:n.id,side:'out',original,preview:{x:900,y:400}});return streamGeometry(n);`);
 assert.deepEqual(actual.a,{x:580,y:230});assert.deepEqual(actual.b,{x:900,y:400});
});
test('soltar el extremo sobre el otro no colapsa la corriente en un punto',()=>{
 const run=editor();const actual=run(`const n=nodeById('c1'),original=streamGeometry(n);finishEndpointDrag({node:n.id,side:'out',original,preview:{...original.a}});const g=streamGeometry(n);return Math.hypot(g.b.x-g.a.x,g.b.y-g.a.y);`);
 assert.ok(actual>=23.99);
});
test('una corriente vertical libre termina con segmento vertical, sin tramo cero horizontal',()=>{
 const run=editor();const g=run(`graph.edges=[];const n=nodeById('c1');n.endX=n.x;n.endY=n.y+250;return streamGeometry(n);`);assert.match(g.d,/ V350$/);assert.doesNotMatch(g.d,/undefined|NaN/);
});
test('la energía entra al conector inferior del calentador apuntando hacia arriba',()=>{
 const run=editor();const g=run(`graph.nodes=[{id:'q',name:'Calor',type:'EnergyStream',x:80,y:350},{id:'h',name:'Calentador',type:'Heater',x:300,y:100}];graph.edges=[{from:'q',to:'h',fromPort:'out',toPort:'energy-in'}];return streamGeometry(nodeById('q'));`);assert.match(g.d,/ V180$/);assert.deepEqual(g.b,{x:340,y:180});
});
test('la energía sale hacia abajo del conector inferior del enfriador',()=>{
 const run=editor();const g=run(`graph.nodes=[{id:'c',name:'Enfriador',type:'Cooler',x:300,y:100},{id:'q',name:'Calor',type:'EnergyStream',x:320,y:350,endX:340,endY:450}];graph.edges=[{from:'c',to:'q',fromPort:'energy-out',toPort:'in'}];return streamGeometry(nodeById('q'));`);assert.match(g.d,/^M340 180 V/);assert.match(g.d,/ V450$/);
});
test('el extremo libre se orienta hacia donde se arrastra, aunque el archivo tenga una dirección anterior',()=>{
 const run=editor();const actual=run(`graph.edges=[];const n=nodeById('c1');n.orientation='right';n.endX=n.x;n.endY=20;return streamGeometry(n);`);assert.match(actual.d,/ V20$/);
});
test('la vista previa del extremo desconectado toma su nueva dirección',()=>{const run=editor();const g=run(`const n=nodeById('c1');endpointDrag={node:n.id,side:'out',moved:true,preview:{x:90,y:20}};return streamGeometry(n);`);assert.match(g.d,/ V20$/);});
test('el codo puede cambiar de eje sin cambiar la topología',()=>{const run=editor();const actual=run(`const n=nodeById('c1'),before=JSON.stringify(graph.edges);setStreamBend(n,'y',70);const g=streamGeometry(n);return {g,unchanged:before===JSON.stringify(graph.edges)};`);assert.equal(actual.g.bend.axis,'y');assert.match(actual.g.d,/V70/);assert.equal(actual.unchanged,true);});

test('divisor arriba y mezclador debajo: el recorrido evita ambos cuerpos aunque el codo guardado cruce el divisor',()=>{
 const run=editor();const data=run(`graph.nodes=[{id:'d',type:'Splitter',name:'D',x:100,y:100},{id:'m',type:'Mixer',name:'M',x:120,y:400},{id:'s',type:'MaterialStream',name:'S',x:0,y:0,routeX:40}];graph.edges=[{from:'d',to:'s',fromPort:'out',fromIndex:1,toPort:'in'},{from:'s',to:'m',fromPort:'out',toPort:'in',toIndex:0}];const g=streamGeometry(nodeById('s'));return {points:g.points,bend:g.bend};`);
 const boxes=[{left:100,right:180,top:100,bottom:180},{left:120,right:200,top:400,bottom:480}];
 for(let i=1;i<data.points.length;i++){const a=data.points[i-1],b=data.points[i];for(const o of boxes){const crosses=a.x===b.x?a.x>o.left&&a.x<o.right&&Math.max(a.y,b.y)>o.top&&Math.min(a.y,b.y)<o.bottom:a.y>o.top&&a.y<o.bottom&&Math.max(a.x,b.x)>o.left&&Math.min(a.x,b.x)<o.right;assert.equal(crosses,false);}}
 assert.equal(data.bend.axis,'y');
});

test('la referencia sigue el cuerpo de la flecha de alimentación y rota con ella',()=>{
 const run=editor();const a=run(`const n=nodeById('c1'),g=streamGeometry(n);return {g,c:calloutGeometry(n,g)};`);
 assert.deepEqual(a.c.anchor,a.g.arrowAnchor);assert.ok(Math.hypot(a.c.anchor.x-a.g.a.x,a.c.anchor.y-a.g.a.y)<=22);
 const b=run(`graph.edges=[];const n=nodeById('c1');Object.assign(n,{startX:100,startY:100,endX:100,endY:350});const g=streamGeometry(n);return {g,c:calloutGeometry(n,g)};`);
 assert.deepEqual(b.c.anchor,b.g.arrowAnchor);assert.equal(b.g.arrowDirection.x,0);assert.equal(b.g.arrowDirection.y,1);assert.ok(b.c.anchor.x>100);
});
test('la corriente de energía de la bomba se ofrece solo en modo avanzado o si ya está conectada',()=>{
 const run=editor();
 const a=run(`graph.nodes=[{id:'p',name:'Bomba',type:'Pump',x:300,y:100}];graph.edges=[];const simple=portList(nodeById('p')).map(p=>p.side);document.body={dataset:{workspaceView:'complete'}};const advanced=portList(nodeById('p'));return {simple,advanced};`);
 assert.deepEqual(a.simple,['in','out']);
 assert.deepEqual(a.advanced.map(p=>[p.side,p.medium,p.direction]),[['in','material',undefined],['out','material',undefined],['energy-in','energy','down']]);
 assert.deepEqual({x:a.advanced[2].x,y:a.advanced[2].y},{x:40,y:80});
 const b=run(`graph.nodes=[{id:'q',name:'Trabajo',type:'EnergyStream',x:80,y:350},{id:'p',name:'Bomba',type:'Pump',x:300,y:100}];graph.edges=[{from:'q',to:'p',fromPort:'out',toPort:'energy-in'}];return {sides:portList(nodeById('p')).map(p=>p.side),b:streamGeometry(nodeById('q')).b};`);
 assert.deepEqual(b.sides,['in','out','energy-in']);assert.deepEqual(b.b,{x:340,y:180});
});
