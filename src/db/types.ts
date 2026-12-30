import { customType } from "drizzle-orm/pg-core";

/** Case-insensitive text (extension `citext`): `MapFolk` and `mapfolk` are the same handle. */
export const citext = customType<{ data: string }>({ dataType: () => "citext" });

/** Raw bytes, used for HMAC hashes of invite codes. */
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/** Postgres full-text search document. Written by the index job, never by app code. */
export const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

/** PostGIS geography polygon (WGS84) for a map's footprint. Stored as WKT/EWKB, read through SQL helpers. */
export const geographyPolygon = customType<{ data: string }>({
  dataType: () => "geography(Polygon, 4326)",
});

/** Postgres date range, e.g. the years a historic sheet covers. */
export const daterange = customType<{ data: string }>({ dataType: () => "daterange" });
