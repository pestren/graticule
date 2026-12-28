# Decision log: what we took, what we didn't, and why

Each entry: the choice, the options not taken, the reason, and what would make us revisit it. "Founder" means the decision came from the founder in the planning chat. "Proposed" means it is waiting for approval.

## Product

| # | Decision | Not taken | Why | Revisit if |
|---|---|---|---|---|
| D-01 | **Invite-only at launch**: 25 invites for life, max 5 a day, max 12 in the first week (founder) | Open sign-up; waitlist only | Keeps quality high and makes spam expensive. Every account traces back up an invite tree | Growth stalls after the first 2,000 users |
| D-02 | **Anyone can browse; posting is karma-gated** (proposed: 100) (founder) | Anyone posts; posting paid | Lurkers become contributors by saving and commenting first | Too few posters after 60 days |
| D-03 | **One map per post, no albums** (founder) | Pinterest-style multi-image posts | Each map gets its own source, comments and search entry. Keeps "similar maps" clean | Never, for posts. Collections are the grouping |
| D-04 | **Source required on every map**: "found it" needs a link + maker + licence; "made it" needs a rights attestation (founder) | Optional source like Cosmos ("Add source" in the ⋯ menu) | Maps are often copied. Attribution is the core value, and the attestation moves copyright risk to the poster | Licence-unknown posts exceed 30% |
| D-05 | **Posts public; collections public or private** (founder) | Private or unlisted posts | Cosmos and Pinterest pattern. Private posts would make moderation and dedupe harder | Professional users ask for private uploads (possible Pro feature) |
| D-06 | **Pure AI-generated maps are removed; AI-assisted maps are labelled**; feed setting is Show / Blur (default) / Hide (founder + proposed default) | Allow everything; ban all AI | Keeps trust in maps as records. AI land-cover on real imagery is legitimate | The AI detector's false-positive rate exceeds 5% |
| D-07 | **Pick up to 3 interests at sign-up** (founder) | Cosmos's "Choose 3" minimum; free-form tags | Gives For You a start without a long quiz | — |
| D-08 | **Handles: 3–20 chars, a–z 0–9 `.` `_`, start with a letter, no doubled symbols, change every 30 days** (founder: "like Instagram") | Unicode handles; display-name only | Easy to read aloud; avoids look-alike impersonation | — |
| D-09 | **Channels: open to read; niche channels are invite-to-post** (founder) | Discord; open forum | Like Reddit, but tighter for expert groups | — |
| D-10 | **Light mode only in v1** (founder) | Light, dark and system themes like Cosmos | Less design and testing; maps are made for paper colours | Users ask, or after v1 |
| D-11 | **Import collection and browser extension shown as "soon"** (founder) | Build now | Not needed to test the core idea | After phase 2 |
| D-12 | **For You and Following only when logged in** (founder) | Personal feed by cookie | No profile means nothing to personalise; keeps logged-out pages cacheable | — |
| D-13 | **Working name "Graticule"** (proposed) | MapCosmos, Mapboard, Atlasly, Legend, Quadrangle | Graticule is the latitude/longitude grid on every map: short and meaningful. Domain not checked | Domain or trademark conflict |

## Engineering

| # | Decision | Not taken | Why | Revisit if |
|---|---|---|---|---|
| D-14 | **Following feed: fan-out on read** | Fan-out on write (inbox per user), which large feed systems use | At 100k users a single indexed query is fast and has no backfill bugs | Any account passes ~50k followers, or the feed p95 > 400 ms |
| D-15 | **Next.js 16 (App Router) on Vercel**, React 19, Tailwind 4 | Next 15 (what `pestren_interface` uses); Remix; a separate API in Go or FastAPI | Next 16 is the current stable line (16.5.3 on 2026-12-28). A new app shouldn't start a major version behind. Same React and Clerk family as Pestren, so knowledge carries over | A heavy realtime need appears |
| D-16 | **Separate Clerk instance** (founder: "separate login") | Shared Pestren Clerk; Auth.js; Supabase Auth; Better Auth | Clerk is already known from `pestren_interface`. It gives Google, passkeys, two-factor and bot protection without custom code, and stays separate as requested | Clerk's per-user price at 100k is too high → Better Auth (open source, self-hosted) |
| D-17 | **Postgres (Neon)** | MongoDB (used by the Pestren landing page); MySQL; Supabase; PlanetScale | The data is relational (follows, saves, karma ledger, invites with locked limits). We also need pgvector, PostGIS and full-text search in one place. Neon gives per-PR branches and serverless pooling | Write load needs sharding → Citus or splitting tables out |
| D-18 | **Drizzle ORM** | Prisma; Kysely; raw `pg` | SQL-first, light in serverless, typed, handles pgvector/PostGIS with custom types, and migrations are plain SQL files to review | Team prefers Prisma's tooling |
| D-19 | **Cloudflare R2 for files, Cloudflare for CDN and image resizing** | S3 + CloudFront; Vercel Blob; Cloudinary | No egress fees, which matters most for an image site. S3-compatible API | — |
| D-20 | **Direct-to-R2 uploads with presigned URLs** | Upload through the app | Stops big files from crashing functions | — |
| D-21 | **Inngest for background jobs** | BullMQ + a Redis worker server; AWS SQS + Lambda; Trigger.dev | Runs on Vercel, with step-level retries, concurrency limits and cron, and no server to run | Job volume makes per-step pricing expensive → BullMQ on Fly |
| D-22 | **No Redis at launch** (changed 2026-12-28 after the founder asked "why Upstash?"): rate limits, counters, feed candidates and trending are Postgres tables; Cloudflare's free rate-limit rule guards sign-in and invite redeem at the edge | Upstash Redis (first plan); Vercel KV | At 100k users these are a few hundred writes a minute, easy for Postgres. One less account, bill and thing to break | Rate-limit writes pass 20% of database CPU, or feeds need < 50 ms → add Redis then |
| D-23 | **Search in Postgres** (FTS + trigram + pgvector HNSW + PostGIS) | Algolia; Elasticsearch; Typesense now | One system to run. Fast enough well past 1 million maps | p95 > 500 ms or rows > 5 M |
| D-24 | **Image embeddings (CLIP-class model) in pgvector** for similar maps and For You | Tag-only recommendations; PinSage-style graph models | Works from day one with no history. Graph models need far more data | Over 1 M saves → train on save graph |
| D-25 | **pHash dedupe on upload**, offering "save theirs" | Allow duplicates | Keeps one home per map, and its saves and comments stay together | — |
| D-26 | **TiTiler for GeoTIFF tiles; PMTiles for large GeoJSON** | GeoServer; Mapbox upload API | Open source and stateless. COGs read directly from R2 | — |
| D-27 | **MapLibre for live maps** | Mapbox GL JS | Free, already used in `pestren_interface` | — |
| D-28 | **UUIDv7 IDs + short public slugs** | Bigint serials; snowflake IDs (64-bit: time + worker + sequence) | UUIDv7 is also sorted by time, like snowflake, so indexes stay compact. It needs no worker-ID service and has no clock-skew bookkeeping. Any server, job or browser can make one. Costs 16 bytes vs 8, about 8 MB per million rows: nothing at our size. Snowflake earns its keep when the ID must say which shard holds the row, which we don't need | We shard Postgres by ID |
| D-29 | **Polling for upload status and notifications** | WebSockets; Pusher; Ably | Nothing to run. Polls are cheap and short | Live chat or collaboration is added |
| D-30 | **Dodo Payments for subscriptions** (already used) | Stripe Billing | Already integrated in Pestren; merchant of record handles tax | Creator payouts unsupported → Stripe Connect for payouts only |
| D-31 | **Resend for email** | SES; Postmark | Simple API, React email templates | — |
| D-32 | **Sentry + Axiom + Better Stack uptime** | Datadog | Cost at this size | — |
| D-33 | **Monorepo, one Next.js app plus `packages/db`, `packages/jobs`, `packages/mcp`** | Microservices | One deploy, shared types; easy for a small team | Separate teams form |
| D-34 | **Public GitHub repo** (founder) | Private repo | Openness. Means strict secret handling (SECURITY §9) and no customer data in fixtures | — |
| D-35 | **One repo** (`pestren/graticule`): app, database schema, jobs and docs together | Two repos (app + infra or docs) | One PR changes schema, code and docs together; one CI; one place for issues. Split only if a separate team or an open-source package appears | We publish a reusable package |
| D-36 | **Neon = database, Cloudflare = files and CDN**, both from day one | Cloudflare D1 (SQLite) as the main database | D1 has no pgvector, PostGIS or row locks for invite limits. Neon holds the records; R2 holds the bytes | — |
| D-37 | **Datasets (later)** on R2 + Neon, like Hugging Face | A separate data platform | R2 has no download fees, which is what makes free public datasets affordable. See DATASETS.md | Phase 5 |
| D-38 | **Domain: `graticule.pestren.com`** (decided 2026-12-28) | A separate new domain | Launches under the Pestren brand with no new domain to buy; its own Clerk and Google sign-in records live under `graticule.`, so they don't clash with Pestren's. Can move to its own domain later with redirects | Launch |

## What we took from Pinterest and Cosmos, and what we left

| From | Took | Left | Why |
|---|---|---|---|
| Pinterest | Save-to-board model (our collections); visual "more like this"; interest picks at sign-up; aggressive CDN caching of images; reporting categories; DMCA flow | Ads business at launch; multi-image pins; idea pins; shopping tags | Ads need scale; one map per post (D-03) |
| Pinterest (engineering, as described publicly) | Time-sortable IDs; caching counts away from the database; recommendations from embeddings | Sharded MySQL, HBase and the large ML platform | Not needed below millions of users |
| Cosmos | Spiral landing with a typed word and pop-in images; "Choose a username" step; interest pills; "Save 5 to shape your feed" card; Create menu; ⋯ menu (Download, Copy image, Add source, Visual search, Report, Delete); New collection with "Make private"; profile empty state; profile menu with Help center; no ads, paid Pro | Shop tab; dark theme (for now); optional sources; Chrome extension (for now) | Sources must be required for maps; Shop replaced by Insights later |
| Reddit | Channels, votes, stewards, karma | Anonymous accounts; downvote-to-hide on posts | Real handles; karma comes only from positive actions |
| Substack | Paid creator pages (10% fee) | Newsletters at launch | Phase 3 |
| Sequence-like paid insights | Paid Insights (podcast + GeoJSON drops) | — | Phase 3, timing to be confirmed by the founder |

## Changes during planning (kept for the record)

- **Landing tiles:**
  - three rings → one inward spiral (founder's sketch);
  - rotating tiles → a fixed tilt → no tilt at all;
  - tiles swapping per word → one fixed, mixed spiral.
  - The headline types a word, then its 2 overlapping maps pop in. 5 words: map reference, dream map, map style, GIS layer, site basemap.
- **Karma progress:** moved out of the Create menu into Settings › Profile.
- **Create menu:** "Map post" is greyed out with a hover note until the person has enough karma.
