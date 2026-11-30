ALTER TABLE classes ADD COLUMN username TEXT COLLATE NOCASE;
CREATE UNIQUE INDEX classes_username_unique ON classes(username);
UPDATE classes SET username = 'lab-ind' WHERE id = (
  SELECT id FROM classes WHERE lower(trim(label)) = 'laboratorio de industrias'
  ORDER BY active DESC, expires_at DESC, id LIMIT 1
);
