import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {pruneExpired} from '../../../deploy/auth.mjs';
const DAY=86400;
test('la limpieza borra solo filas vencidas hace más de un día',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  for(const f of ['0001_class_access.sql','0002_calculation_quotas.sql','0003_recoverable_class_codes.sql','0004_student_projects.sql','0005_class_usernames.sql','0006_teaching_structure.sql','0007_managed_accounts.sql'])db.exec(readFileSync(new URL('../../../migrations/'+f,import.meta.url),'utf8'));
  const d1={prepare(sql){return {bind(...p){return {sql,p}}}},async batch(items){for(const i of items)db.prepare(i.sql).run(...i.p);return []}};
  const t=1_800_000_000;
  db.exec("INSERT INTO classes(id,label,code_digest,created_at,expires_at,active) VALUES('c1','x','d',0,"+(t+DAY)+",1)");
  const ins=(sql,...p)=>db.prepare(sql).run(...p);
  ins("INSERT INTO sessions(session_digest,role,class_id,issued_at,expires_at) VALUES('viejo','student','c1',0,?)",t-2*DAY);
  ins("INSERT INTO sessions(session_digest,role,class_id,issued_at,expires_at) VALUES('reciente','student','c1',0,?)",t-3600);
  ins("INSERT INTO sessions(session_digest,role,class_id,issued_at,expires_at) VALUES('vigente','student','c1',0,?)",t+3600);
  ins("INSERT INTO login_attempts(actor_digest,failures,window_start) VALUES('a',5,?)",t-2*DAY);
  ins("INSERT INTO login_attempts(actor_digest,failures,window_start) VALUES('b',5,?)",t-60);
  ins("INSERT INTO calculation_usage(session_digest,window_start,requests) VALUES('s',?,3)",Math.floor((t-2*DAY)/60));
  ins("INSERT INTO calculation_usage(session_digest,window_start,requests) VALUES('s',?,3)",Math.floor(t/60));
  await pruneExpired(d1,t);
  assert.deepEqual(db.prepare('SELECT session_digest FROM sessions ORDER BY 1').all().map(r=>r.session_digest),['reciente','vigente']);
  assert.deepEqual(db.prepare('SELECT actor_digest FROM login_attempts').all().map(r=>r.actor_digest),['b']);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM calculation_usage').get().n,1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM classes').get().n,1);
 }finally{db.close()}
});
