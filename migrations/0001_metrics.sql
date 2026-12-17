CREATE TABLE counters (
  day TEXT NOT NULL,
  metric TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(day, metric)
) WITHOUT ROWID;

CREATE TABLE daily_seen (
  day TEXT NOT NULL,
  token TEXT NOT NULL,
  PRIMARY KEY(day, token)
) WITHOUT ROWID;

CREATE TRIGGER count_new_visitor AFTER INSERT ON daily_seen
BEGIN
  INSERT INTO counters(day,metric) VALUES (NEW.day,'visitors')
  ON CONFLICT(day,metric) DO UPDATE SET n=n+1;
END;
