CREATE TABLE managed_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  secret_digest TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  teacher_id TEXT UNIQUE REFERENCES teachers(id),
  student_id TEXT UNIQUE REFERENCES students(id),
  CHECK ((teacher_id IS NULL) <> (student_id IS NULL))
);

CREATE TABLE managed_sessions (
  session_digest TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES managed_accounts(id) ON DELETE CASCADE,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_managed_sessions_expire ON managed_sessions(expires_at);
CREATE INDEX idx_managed_sessions_account ON managed_sessions(account_id);

CREATE TRIGGER managed_account_username_available BEFORE INSERT ON managed_accounts
WHEN EXISTS (SELECT 1 FROM classes WHERE username = NEW.username)
BEGIN SELECT RAISE(ABORT, 'username already in use'); END;

CREATE TRIGGER class_insert_username_available BEFORE INSERT ON classes
WHEN EXISTS (SELECT 1 FROM managed_accounts WHERE username = NEW.username)
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER class_update_username_available BEFORE UPDATE OF username ON classes
WHEN EXISTS (SELECT 1 FROM managed_accounts WHERE username = NEW.username)
BEGIN SELECT RAISE(IGNORE); END;
