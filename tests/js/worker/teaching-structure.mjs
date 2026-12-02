import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'

const migrations = new URL('../../../migrations/', import.meta.url)
const apply = (db, filename) => db.exec(readFileSync(new URL(filename, migrations), 'utf8'))

test('teaching structure preserves existing access and enforces team membership by class', () => {
  const db = new DatabaseSync(':memory:')
  try {
    for (const filename of [
      '0001_class_access.sql',
      '0002_calculation_quotas.sql',
      '0003_recoverable_class_codes.sql',
      '0004_student_projects.sql',
      '0005_class_usernames.sql',
    ]) apply(db, filename)

    db.exec(`
      INSERT INTO classes (id, label, code_digest, created_at, expires_at, username)
      VALUES ('a', 'Laboratorio de Industrias', 'code-a', 1, 100, 'lab-ind'),
             ('b', 'Otra clase', 'code-b', 1, 100, 'otra');
      INSERT INTO students (id, class_id, alias, alias_key, secret_digest, created_at)
      VALUES ('student-a', 'a', 'Ana', 'ana', 'secret-a', 1),
             ('student-b', 'b', 'Beto', 'beto', 'secret-b', 1);
      INSERT INTO sessions (session_digest, role, class_id, issued_at, expires_at, student_id)
      VALUES ('session-a', 'student', 'a', 1, 100, 'student-a');
      INSERT INTO projects (id, class_id, student_id, title, graph_json, created_at, updated_at)
      VALUES ('project-a', 'a', 'student-a', 'Tanque', '{}', 1, 1);
    `)

    apply(db, '0006_teaching_structure.sql')

    assert.equal(db.prepare("SELECT username FROM classes WHERE id = 'a'").get().username, 'lab-ind')
    assert.equal(db.prepare("SELECT subject_id FROM classes WHERE id = 'a'").get().subject_id, null)
    assert.equal(db.prepare("SELECT student_id FROM sessions WHERE session_digest = 'session-a'").get().student_id, 'student-a')
    assert.equal(db.prepare("SELECT student_id FROM projects WHERE id = 'project-a'").get().student_id, 'student-a')

    db.exec(`
      INSERT INTO subjects VALUES ('lab', 'Laboratorio de Industrias');
      UPDATE classes SET subject_id = 'lab' WHERE id = 'a';
      INSERT INTO teachers VALUES ('teacher-a', 'Docente A');
      INSERT INTO teacher_classes VALUES ('teacher-a', 'a');
      INSERT INTO teams VALUES ('team-a', 'a', 'Grupo 3');
      INSERT INTO team_members VALUES ('a', 'team-a', 'student-a');
    `)
    assert.throws(() => db.exec("INSERT INTO teacher_classes VALUES ('teacher-a', 'missing')"), /FOREIGN KEY/)
    assert.throws(() => db.exec("INSERT INTO team_members VALUES ('a', 'team-a', 'student-b')"), /FOREIGN KEY/)
    assert.throws(() => db.exec("INSERT INTO team_members VALUES ('b', 'team-a', 'student-b')"), /FOREIGN KEY/)
    assert.equal(db.prepare('SELECT count(*) AS total FROM team_members').get().total, 1)

    apply(db, '0007_managed_accounts.sql')
    const previousSession = db.prepare("SELECT role, class_id, student_id, account_id FROM sessions WHERE session_digest = 'session-a'").get()
    assert.deepEqual({...previousSession}, {role: 'student', class_id: 'a', student_id: 'student-a', account_id: null})
    assert.equal(db.prepare('SELECT COUNT(*) AS total FROM projects').get().total, 1)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  } finally {
    db.close()
  }
})
