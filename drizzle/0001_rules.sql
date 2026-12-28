-- A map can only be shown publicly (status 'ready') once it has a source row (PRODUCT_RULES: source is mandatory).
CREATE FUNCTION maps_require_source() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'ready' AND NOT EXISTS (SELECT 1 FROM map_sources WHERE map_id = NEW.id) THEN
    RAISE EXCEPTION 'map % has no source and cannot be ready', NEW.id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER maps_require_source
  BEFORE INSERT OR UPDATE OF status ON maps
  FOR EACH ROW EXECUTE FUNCTION maps_require_source();--> statement-breakpoint

-- Keep updated_at honest without relying on app code.
CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER users_touch BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION touch_updated_at();--> statement-breakpoint
CREATE TRIGGER maps_touch BEFORE UPDATE ON maps FOR EACH ROW EXECUTE FUNCTION touch_updated_at();--> statement-breakpoint
CREATE TRIGGER collections_touch BEFORE UPDATE ON collections FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
