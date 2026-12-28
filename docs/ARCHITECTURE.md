# Architecture

## 1. Shape of the system

```
Browser / mobile web
   │  HTML, JSON, images
   ▼
Cloudflare (DNS, WAF, bot rules, image resizing + CDN for R2)
   │
   ├──► Vercel: Next.js 16 app (App Router, React Server Components, route handlers)
   │        │  auth: Clerk (own instance)          rate limits/counters: Postgres    
   │        │  data: Drizzle ORM ─► Neon Postgres (primary + read replica, pooled)
   │        │  events ─► Inngest (job queue + schedules)
   │        └─ presigned PUT URLs ─► Cloudflare R2 (originals)
   │
   ├──► R2 public bucket via CDN: thumbnails, previews
   ├──► TiTiler (Cloud Run / Fly): GeoTIFF ─► map tiles, cached at the CDN
   └──► MCP server + llms.txt: collections exported as AI context

Inngest workers (run as Vercel functions, retried, rate-limited):
   media.process  ─ sniff type, virus scan, strip EXIF/GPS, re-encode, thumbnails (sharp)
   geo.process    ─ validate GeoTIFF → convert to Cloud-Optimized GeoTIFF, read bounds; parse GeoJSON safely
   dedupe         ─ perceptual hash (pHash) → nearest existing maps
   embed          ─ image embedding (CLIP-class model) → pgvector
   moderate       ─ nudity/violence classifier, AI-generated check, faces/addresses heuristics
   index          ─ refresh search document, counters, feeds
   digest/email   ─ Resend
```

Everything a person waits on is fast database reads and writes. Anything slow, such as image work, AI models or outside fetches, runs as a job.

## 2. Main request paths

| Path | How it is served | Target (p95) |
|---|---|---|
| Landing, Explore (logged out) | Static/ISR pages, cached at the CDN for 60 s | < 300 ms |
| For You feed | Server component; reads a candidate list from the `feed_candidates` table (built by a job) and hydrates rows in one query | < 400 ms |
| Following feed | Fan-out on read: one indexed query over follows, newest first, keyset pagination | < 400 ms |
| Map page | One query for map + author + source; comments and "similar" stream in | < 350 ms |
| Search | Postgres full-text search plus trigram, mixed with pgvector similarity when the query is visual | < 500 ms |
| Save to collection | One insert; counters updated by a job | < 200 ms |
| Upload | The browser PUTs to R2 directly; the app only signs the URL and records a pending map | < 200 ms for the app part |

## 3. Feeds

**For You.** Built from three inputs: the 3 interests picked at sign-up, the embeddings of the maps a person saves, and what is popular in those types this week. Every 15 minutes, and after every 5 saves, a job builds about 500 candidate map IDs per active user. It stores them in a `feed_candidates` table, replacing the old list. The page reads a slice and hides anything already seen. If no list exists yet (a new user), it falls back to the interest-based list shared by everyone with the same picks.

**Following.** Fan-out on read: `follows` joined to recent `activity` rows, using a composite index on `(actor_id, created_at desc)`. At 100k users, people follow at most a few hundred accounts, so this stays cheap. Fan-out on write (writing into every follower's inbox) is what Pinterest-scale systems need. Here it would be early complexity; see DECISIONS D-14.

**Explore.** Collections and maps picked by editors, trending searches (counted per hour in a `search_counts` table, 24 h window), and one masonry grid per category. All cached at the CDN.

## 4. Search

- **Text:** a `search_doc tsvector` column on `maps` (title, description, tags, place names, source maker), plus `pg_trgm` for typos and handles.
- **Visual and "similar maps":** a `vector(512)` embedding on `maps`, with an HNSW index (pgvector).
- **Place:** the bounding box is stored as PostGIS `geography`. Searching "maps of Milpitas" geocodes the place, then queries by bounding box.
- **Move-out trigger:** when maps pass about 5 million rows, or search p95 passes 500 ms, move text search to Typesense or Meilisearch. The query layer is hidden behind `searchMaps()` so this swap touches one file.

## 5. Uploads and map files

1. The client asks `POST /api/uploads`. The server checks karma, the daily limit, file size and the declared type. It creates a `maps` row in `pending`, then returns a presigned R2 PUT URL. The URL is valid for 10 minutes, fixes the content length and is tied to one object key.
2. The browser uploads straight to R2. The app server never handles the bytes, which is what keeps it from crashing on big files.
3. R2 sends an event, or the client calls `POST /api/uploads/:id/complete`. Either one fires `media.process`.
4. The jobs run in order, each step retried on its own: sniff → scan → re-encode → thumbnails → (geo) → dedupe → embed → moderate → index.
5. The status goes `pending → processing → ready | in_review | rejected`. The UI subscribes to it with a light poll every 2 s on that one map, with no WebSocket server to run.

Formats and limits: JPG/PNG/WebP/AVIF/TIFF up to 50 MB; GeoTIFF up to 500 MB, converted to a Cloud-Optimized GeoTIFF for TiTiler; GeoJSON up to 25 MB, parsed with a streaming parser and depth and feature limits. SVG, PDF and ZIP are not accepted in v1.

## 6. Live maps

The "Open on a live map" view uses MapLibre, as in `pestren_interface`. GeoTIFFs are served as tiles by TiTiler from R2, with the tile URLs cached at the CDN for 30 days. GeoJSON is served as a static file and drawn in the browser; above 5 MB, it is converted to vector tiles with tippecanoe → PMTiles in R2.

## 7. AI context export ("Use in Claude / GPT")

Each map gets a compact machine-readable record: title, source and licence, bounding box, date, type, description, and image URL. A collection exports as:
- a Markdown file with front matter, or a JSON file;
- an `llms.txt`-style public URL for public collections;
- an MCP server (`list_collections`, `get_collection`, `search_maps`) that signs in with the person's own token, so private collections stay private.

Licences travel with every item. Items marked "license unknown" are flagged in the export.

## 8. Channels (forum)

Channels are plain tables: `channels`, `threads`, `posts` and `votes`, with ranking computed by a job ("hot" score, Reddit-style). Open channels can be read by everyone. Posting needs 50 karma, or membership in a niche channel, granted by invite from a channel steward. No real-time chat in v1.

## 9. Payments (phase 3)

Pro ($8/mo) and Insights ($12/mo) go through Dodo Payments, which `pestren_interface` already uses. Webhooks are verified and handled idempotently by `webhook-id`. Creator subscriptions (10% platform fee) need payouts to creators. Use Dodo if it supports payouts; otherwise Stripe Connect Express for that part only.

## 10. Environments

| Env | App | DB | Storage | Auth |
|---|---|---|---|---|
| local | `next dev` | Neon branch per developer | R2 `-dev` bucket | Clerk dev instance |
| preview (each PR) | Vercel preview | Neon branch per PR, from a seed | R2 `-dev` | Clerk dev |
| production | Vercel prod | Neon main + read replica | R2 prod buckets | Clerk prod |

## 11. Observability

- **Errors:** Sentry, front end and server, with releases tagged.
- **Logs:** structured JSON sent to Axiom. Every request carries a request ID that is passed into its jobs.
- **Metrics:**
  - p95 latency per route;
  - database connections, slow queries (`pg_stat_statements`) and replica lag;
  - job queue depth and failure rate;
  - R2 egress.
- **Uptime:** 1-minute checks on `/api/health`, which checks the database and R2. Pages to the founder's phone.
- **Alerts:**
  - 5xx rate above 1% for 5 minutes;
  - p95 above 1 s;
  - database connections above 80%;
  - job failures above 5%.
