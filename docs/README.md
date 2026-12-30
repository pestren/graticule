# Graticule docs

A place to find, save and share geospatial maps of every kind: historic sheets, satellite and aerial images, hand-drawn and AI-assisted art, GIS layers, CAD basemaps, cadastre plats. Pinterest and Cosmos are the models for browsing and saving; Reddit is the model for channels; invite-only growth and a karma gate keep quality high.

Status: **live at [graticule.pestren.com](https://graticule.pestren.com), invite-only.** These documents are the plan the code follows; [TODO.md](TODO.md) shows what is done.

## The documents

| File | What it answers |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | The system: services, request paths, feeds, search, uploads, maps, AI export |
| [DATA_MODEL.md](DATA_MODEL.md) | Every table, key, index and the rules the database enforces |
| [SCALING.md](SCALING.md) | Sizing for 100,000 users, what breaks first, load tests, cost |
| [SECURITY.md](SECURITY.md) | Login, sessions, invites, uploads, link fetching, secrets in a public repo, moderation |
| [DECISIONS.md](DECISIONS.md) | Every choice: what we took, what we didn't, and why |
| [PRODUCT_RULES.md](PRODUCT_RULES.md) | Invites, handles, karma, posting, sources, visibility, reporting, AI policy |
| [ROADMAP.md](ROADMAP.md) | Build order in phases, and what "done" means for each |
| [TODO.md](TODO.md) | The roadmap broken into small tasks, ticked off as they're done |
| [DATASETS.md](DATASETS.md) | Later: Hugging Face-style datasets people upload and others use |
| [legal/](legal/) | Drafts: Terms, Privacy, Community guidelines, Copyright (need a lawyer's review) |

## One-paragraph summary

A Next.js 16 app on Vercel, with its own Clerk instance (separate from Pestren). Data lives in Neon Postgres, using pgvector for "similar maps" and Postgres full-text search for text search. Map files go straight from the browser to Cloudflare R2 through short-lived upload links. A job queue (Inngest) does the heavy work off the request path: thumbnails, metadata stripping, duplicate detection, embeddings and moderation. Rate limits, counters and feed lists are plain Postgres tables, so there is no Redis to run. A small tile server (TiTiler) renders GeoTIFFs on a live map. At 100,000 users this needs one primary database plus one read replica. The main risks are connection exhaustion, slow requests doing image work, and unbounded queries. Each of these is designed out in SCALING.md.

## Still to decide (owner: founder)

1. ~~Final name and domain~~ Decided 2026-12-28: **Graticule** at `graticule.pestren.com` (see LAUNCH.md).
2. Karma numbers (proposed: posting at 100, GeoTIFF at 500, paid page at 2,000).
3. The first 25 founding members, who seed the invite tree.
4. Insights (paid podcast and GeoJSON drops): launch in phase 3 or later?
5. Whether Dodo Payments can pay out to creators. If not, use Stripe Connect for creator payouts only.
