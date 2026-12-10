import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../../../site/app.js',import.meta.url),'utf8');

test('el reactor de polimerización sale de la paleta pero los proyectos que lo tienen siguen abriendo',()=>{
  const groups=app.slice(app.indexOf('const EQUIPMENT_GROUPS='),app.indexOf('function objectButtons'));
  assert.doesNotMatch(groups,/Polymerization/);
  assert.match(app,/Polymerization: \{[^}]*diagramOnly:true,retired:true\}/);
  assert.match(app,/Object\.entries\(TYPES\)\.filter\(\(\[,t\]\)=>!t\.retired\)/);
  assert.match(app,/Equipo retirado de la paleta/);
});
