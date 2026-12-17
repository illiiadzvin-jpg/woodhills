-- One row per special date. The row 'default' holds the everyday sessions.
-- Empty sessions on a date mean that the park is closed that day.
CREATE TABLE schedule (
  day TEXT NOT NULL PRIMARY KEY,
  sessions TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
) WITHOUT ROWID;
