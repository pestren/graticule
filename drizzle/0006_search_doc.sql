-- Fills maps.search_doc for /search (TODO E8): title weighs most, then type, then description and the source's maker.
CREATE OR REPLACE FUNCTION maps_search_doc(p_title text, p_type text, p_description text, p_maker text) RETURNS tsvector
LANGUAGE sql IMMUTABLE AS $$
  SELECT setweight(to_tsvector('english', coalesce(p_title, '')), 'A')
      || setweight(to_tsvector('english', replace(coalesce(p_type, ''), '_', ' ')), 'B')
      || setweight(to_tsvector('english', coalesce(p_description, '')), 'C')
      || setweight(to_tsvector('english', coalesce(p_maker, '')), 'C')
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION maps_search_doc_trg() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.search_doc := maps_search_doc(NEW.title, NEW.type, NEW.description,
    (SELECT maker FROM map_sources WHERE map_id = NEW.id));
  RETURN NEW;
END $$;--> statement-breakpoint
DROP TRIGGER IF EXISTS maps_search_doc ON maps;--> statement-breakpoint
CREATE TRIGGER maps_search_doc BEFORE INSERT OR UPDATE OF title, type, description ON maps
  FOR EACH ROW EXECUTE FUNCTION maps_search_doc_trg();--> statement-breakpoint
CREATE OR REPLACE FUNCTION map_sources_search_doc_trg() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE maps SET search_doc = maps_search_doc(title, type, description, NEW.maker) WHERE id = NEW.map_id;
  RETURN NEW;
END $$;--> statement-breakpoint
DROP TRIGGER IF EXISTS map_sources_search_doc ON map_sources;--> statement-breakpoint
CREATE TRIGGER map_sources_search_doc AFTER INSERT OR UPDATE OF maker ON map_sources
  FOR EACH ROW EXECUTE FUNCTION map_sources_search_doc_trg();--> statement-breakpoint
UPDATE maps m SET search_doc = maps_search_doc(m.title, m.type, m.description, s.maker)
  FROM map_sources s WHERE s.map_id = m.id;--> statement-breakpoint
UPDATE maps SET search_doc = maps_search_doc(title, type, description, NULL) WHERE search_doc IS NULL;
