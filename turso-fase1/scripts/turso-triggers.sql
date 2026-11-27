-- Equivalente a los triggers BEFORE UPDATE de Supabase (set_updated_at / update_updated_at).
-- SQLite no permite modificar NEW dentro de un trigger, así que se actualiza la fila después del UPDATE.
-- La condición WHEN evita que el trigger se dispare a sí mismo.
-- Si el código escribe explícitamente un updated_at distinto, ese valor se respeta.

CREATE TRIGGER IF NOT EXISTS logs_updated_at
AFTER UPDATE ON logs
FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
BEGIN
  UPDATE logs SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS ff_feeding_plan_updated_at
AFTER UPDATE ON ff_feeding_plan
FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
BEGIN
  UPDATE ff_feeding_plan SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_muestreo_sessions_upd
AFTER UPDATE ON muestreo_sessions
FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
BEGIN
  UPDATE muestreo_sessions SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_muestreo_estanques_upd
AFTER UPDATE ON muestreo_estanques
FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
BEGIN
  UPDATE muestreo_estanques SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id;
END;
