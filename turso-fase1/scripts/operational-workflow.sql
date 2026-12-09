CREATE TABLE IF NOT EXISTS shift_handoffs (
  id TEXT PRIMARY KEY NOT NULL,
  log_id TEXT NOT NULL UNIQUE REFERENCES logs(id) ON DELETE CASCADE,
  module_id TEXT NOT NULL REFERENCES modules(id),
  source_date TEXT NOT NULL,
  source_shift TEXT NOT NULL CHECK (source_shift IN ('noche', 'dia', 'tarde')),
  note TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT REFERENCES profiles(id),
  resolved_by_name TEXT
);
CREATE INDEX IF NOT EXISTS shift_handoffs_module_date_idx ON shift_handoffs(module_id, source_date);

CREATE TABLE IF NOT EXISTS bodega_stock_minimums (
  id TEXT PRIMARY KEY NOT NULL,
  nombre TEXT NOT NULL,
  calibre TEXT NOT NULL,
  medicado INTEGER NOT NULL,
  minimum INTEGER NOT NULL CHECK (minimum >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS bodega_stock_minimums_product_idx
ON bodega_stock_minimums(nombre, calibre, medicado);
