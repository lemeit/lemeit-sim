-- Estructura docente y de equipos. Las clases existentes quedan sin materia asignada.
CREATE TABLE subjects (
  id TEXT PRIMARY KEY NOT NULL,
  label TEXT NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 80)
);

CREATE TABLE teachers (
  id TEXT PRIMARY KEY NOT NULL,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 80)
);

ALTER TABLE classes ADD COLUMN subject_id TEXT REFERENCES subjects(id);
CREATE INDEX idx_classes_subject ON classes(subject_id);

CREATE TABLE teacher_classes (
  teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  PRIMARY KEY (teacher_id, class_id)
);

CREATE TABLE teams (
  id TEXT PRIMARY KEY NOT NULL,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 80),
  UNIQUE (class_id, label COLLATE NOCASE),
  UNIQUE (class_id, id)
);

-- Las claves compuestas impiden inscribir a un alumno en un equipo de otra clase.
CREATE UNIQUE INDEX idx_students_class_identity ON students(class_id, id);

CREATE TABLE team_members (
  class_id TEXT NOT NULL,
  team_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  PRIMARY KEY (class_id, team_id, student_id),
  FOREIGN KEY (class_id, team_id) REFERENCES teams(class_id, id) ON DELETE CASCADE,
  FOREIGN KEY (class_id, student_id) REFERENCES students(class_id, id) ON DELETE CASCADE
);
