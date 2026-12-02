CREATE TABLE managed_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  secret_digest TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  teacher_id TEXT UNIQUE REFERENCES teachers(id),
  student_id TEXT UNIQUE REFERENCES students(id),
  CHECK ((teacher_id IS NULL) <> (student_id IS NULL))
);

CREATE TABLE sessions_with_accounts (
  session_digest TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
  class_id TEXT REFERENCES classes(id) ON DELETE CASCADE,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  student_id TEXT REFERENCES students(id),
  account_id TEXT REFERENCES managed_accounts(id),
  CHECK (role <> 'teacher' OR account_id IS NOT NULL)
);
INSERT INTO sessions_with_accounts (session_digest, role, class_id, issued_at, expires_at, student_id)
  SELECT session_digest, role, class_id, issued_at, expires_at, student_id FROM sessions;
DROP TABLE sessions;
ALTER TABLE sessions_with_accounts RENAME TO sessions;
CREATE INDEX idx_sessions_expire ON sessions(expires_at);
CREATE INDEX idx_sessions_account ON sessions(account_id);

CREATE TRIGGER managed_account_username_available BEFORE INSERT ON managed_accounts
WHEN EXISTS (SELECT 1 FROM classes WHERE username = NEW.username)
BEGIN SELECT RAISE(ABORT, 'username already in use'); END;

CREATE TRIGGER class_insert_username_available BEFORE INSERT ON classes
WHEN EXISTS (SELECT 1 FROM managed_accounts WHERE username = NEW.username)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER class_update_username_available BEFORE UPDATE OF username ON classes
WHEN EXISTS (SELECT 1 FROM managed_accounts WHERE username = NEW.username)
BEGIN SELECT RAISE(IGNORE); END;
