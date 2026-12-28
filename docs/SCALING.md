# Scaling to 100,000 users without falling over

## 1. Sizing (assumptions written down so they can be checked)

| Quantity | Assumption | Number |
|---|---|---|
| Registered users | target | 100,000 |
| Daily active | 15% | 15,000 |
| Peak concurrent | 10% of daily, in the busiest hour | 1,500 |
| Page views per active user per day | browsing feeds | 40 → 600,000/day |
| Peak requests per second (app) | 3× the daily average, plus API calls | ~60–100 rps |
| New maps per day | karma-gated, at most 3–10 per poster | ≤ 3,000 |
| Saves per day | 5 per active user | 75,000 |
| Map rows after 1 year | | ~0.5–1 million |
| Originals storage after 1 year | avg 8 MB, GeoTIFFs larger | ~3–5 TB |
| Thumbnails | 3 sizes, ~250 KB total per map | ~250 GB |

This is a modest load for this stack. The real danger is a few common mistakes rather than raw traffic. They are listed next.

## 2. What crashes apps like this, and the guard for each

| Failure | Guard |
|---|---|
| **Database connection exhaustion.** Serverless functions each open connections, and a spike hits Postgres's limit. | Neon's pooled endpoint (PgBouncer, transaction mode) for every app query. The serverless driver over HTTP for one-off reads. Pool size capped per function. Alert at 80%. |
| **Big uploads through the app server** run out of memory or time. | Browser → R2 direct with presigned URLs. The app never touches file bytes. |
| **Image work inside a request.** | All of it runs in Inngest jobs with a concurrency limit (e.g. 20 at once), so a burst of uploads queues instead of crashing. |
| **Unbounded queries** (`select * from maps order by …`) and offset pagination. | Every list uses keyset pagination (`where created_at < $cursor limit 30`) and has a matching index. `statement_timeout = 5s` for the app role. |
| **N+1 queries** in feeds. | Feeds load IDs first, then hydrate them in one `where id = any($1)` query. Code review checks this. |
| **Hot rows** (a viral map's `save_count`). | Saves are plain inserts; a job adds them into `save_count` every 30 s, so the busy row is written twice a minute, not on every save. |
| **Thundering herd** when the cache is empty. | Cache rebuilds are single-flight: only one request rebuilds while the others wait briefly for its result. CDN `stale-while-revalidate` on public pages. |
| **Abuse and bots** (scraping, invite brute force, spam). | Cloudflare WAF and bot rules; per-user and per-IP limits in a Postgres `rate_limits` table (see SECURITY §6). |
| **Slow outside services** (the AI model, the link fetcher). | Only in jobs, with timeouts, retries with backoff, and circuit breakers. The page never waits on them. |
| **Search getting slow** as rows grow. | GIN, trigram and HNSW indexes. Search runs on the read replica. Move-out trigger in ARCHITECTURE §4. |
| **One bad deploy.** | Vercel instant rollback. Feature flags (PostHog, or a `flags` table) for risky features. Migrations are additive first. |
| **A region outage.** | Neon point-in-time restore (7–30 days, depending on plan). Daily logical dump to R2 in a second region. R2 objects are versioned. |

## 3. Capacity per component at 100k users

| Component | Plan | Headroom |
|---|---|---|
| Vercel functions | Pro | Scales on its own; cap concurrency per route if needed |
| Neon Postgres | 2–4 CU primary with autoscaling + 1 read replica | Feeds and search read from the replica |
| Cloudflare R2 | Pay as you go | No egress fees; thumbnails served through the CDN |
| Inngest | Paid tier | Concurrency limits per function |
| TiTiler | Cloud Run, min 0 / max 10 instances | Tiles cached at the CDN, so few reach it |
| Clerk | Pro | Billed per monthly active user; check the price before launch |

Rough monthly cost at 100k registered users is about $600–1,200. That excludes Clerk, which needs its current price checked, and AI model calls, which depend on the moderation volume. Recheck every price at build time.

## 4. Load testing (before inviting past the first 1,000)

- **Tool:** k6 scripts in `/load`, run against a preview deploy on a Neon branch seeded with 1 million fake maps and 100,000 fake users.
- **Scenarios:**
  - browse feeds;
  - search;
  - open a map page;
  - save;
  - burst uploads (200 in 1 minute);
  - an invite storm;
  - a viral map with 5,000 saves in 10 minutes.
- **Pass if, at 3× peak (300 rps) for 15 minutes:**
  - p95 under 800 ms;
  - error rate under 0.5%;
  - database connections under 70%;
  - no job backlog older than 5 minutes.

## 5. What we change past 100k (written now so the code doesn't block it)

- **Following feed:** add fan-out on write for accounts with many followers (a hybrid model).
- **Text search:** move to Typesense or Meilisearch.
- **Vector search:** move to a dedicated index if HNSW recall or latency drops.
- **Database:** split the busiest tables (activity, notifications) onto their own database, or partition by month.
- **Storage:** regional read replicas, and edge caching of personalised feeds.
