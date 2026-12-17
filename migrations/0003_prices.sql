-- One row per date with a special offer. The row 'default' holds the everyday price in UAH.
CREATE TABLE prices (
  day TEXT NOT NULL PRIMARY KEY,
  price INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT ''
) WITHOUT ROWID;
