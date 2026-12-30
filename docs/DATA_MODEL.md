# Data model (Postgres 16 on Neon)

IDs are UUIDv7: they sort by time, make good index keys and are safe to show in URLs. Public URLs use short slugs (`/m/7kq2mv61`), never raw IDs. All times are `timestamptz`. Soft deletes are used only where a moderator may need to restore something.

## Tables

```sql
-- People
users (
  id uuid pk, clerk_user_id text unique not null,
  handle citext unique not null,            -- rules enforced by a CHECK and app code (see PRODUCT_RULES)
  handle_changed_at timestamptz,
  display_name text, bio text check (length(bio) <= 160), link_url text,
  avatar_key text,
  karma int not null default 0,              -- cached sum of karma_events, rebuilt nightly
  level text not null default 'explorer',    -- explorer|contributor|cartographer|curator|steward
  interests text[] not null default '{}' check (cardinality(interests) <= 3),
  ai_pref text not null default 'blur',      -- show|blur|hide
  invited_by uuid references users(id),
  status text not null default 'active',     -- active|limited|suspended|deleted
  created_at, updated_at
)
reserved_handles (handle citext pk)          -- brand, staff, offensive, 1–2 letter, look-alikes

-- Invites (limits enforced in one transaction with row locks; see SECURITY §3)
invites (
  id uuid pk, inviter_id uuid not null references users(id),
  code_hash bytea unique not null,           -- HMAC-SHA256 of the code; the code itself is never stored
  email_hint text,                           -- optional, only for "resend"
  expires_at timestamptz not null,           -- now() + 14 days
  used_by uuid references users(id), used_at timestamptz,
  revoked_at timestamptz, created_at
)
-- index (inviter_id, created_at)

-- Maps (one file per map, by design)
maps (
  id uuid pk, slug text unique not null, owner_id uuid not null references users(id),
  status text not null,                      -- pending|processing|ready|in_review|rejected|deleted
  kind text not null,                        -- image|geotiff|geojson|link
  type text not null,                        -- historic|orbit|planet|ai_assisted|artisanal|3d|professional|state|illustration|farm|animal|niche
  title text not null check (length(title) between 1 and 80),
  description text check (length(description) <= 500),
  link_url text,                             -- at most one, checked in app + CHECK on URL count
  original_key text, width int, height int, bytes bigint, mime text,
  bbox geography(polygon), map_date daterange,
  phash bit(64), embedding vector(512),
  ai_label text not null default 'none',     -- none|assisted
  search_doc tsvector,
  save_count int not null default 0, comment_count int not null default 0,
  duplicate_of uuid references maps(id),
  created_at, updated_at, deleted_at
)
-- indexes: (owner_id, created_at desc); (type, created_at desc) where status='ready';
--          gin(search_doc); gin(title gin_trgm_ops); hnsw(embedding vector_cosine_ops);
--          gist(bbox); (phash) via bk-tree in app or hamming search job

map_sources (                               -- required before status can leave 'pending'
  map_id uuid pk references maps(id),
  origin text not null,                     -- found|made
  source_url text, maker text, license text not null,  -- public_domain|cc_by|cc_by_nc|all_rights|unknown
  data_used text,
  rights_attested_at timestamptz,           -- set when origin='made' and the box is ticked
  confirmed_by uuid references users(id), confirmed_at timestamptz,
  check (origin <> 'found' or source_url is not null),
  check (origin <> 'made' or rights_attested_at is not null)
)

-- Collections and saves
collections (
  id uuid pk, slug text unique, owner_id uuid not null references users(id),
  name text not null check (length(name) <= 60), description text,
  visibility text not null default 'public', -- public|private
  cover_map_ids uuid[] check (cardinality(cover_map_ids) <= 3),
  item_count int not null default 0, created_at, updated_at
)
collection_members (collection_id, user_id, role)   -- collaborators on private collections
saves (
  collection_id uuid references collections(id), map_id uuid references maps(id),
  user_id uuid not null, created_at, pk (collection_id, map_id)
)
-- index (map_id, created_at) for "Saved by"; (user_id, created_at desc)

-- Social
follows (follower_id, followee_id, created_at, pk(follower_id, followee_id))
-- index (followee_id)
activity (id, actor_id, verb, object_type, object_id, target_id, created_at)
-- index (actor_id, created_at desc)   -- Following feed reads this
notifications (id, user_id, kind, actor_id, object_id, read_at, created_at)
likes (user_id, map_id, created_at, pk(user_id, map_id))
comments (id, map_id, author_id, body check (length(body) <= 1000), parent_id, status, created_at)

-- Karma: an append-only ledger, never edited in place
karma_events (
  id, user_id, delta int not null, reason text not null,  -- comment_upvote|collection_follow|source_confirmed|daily_streak|mod_adjust
  ref_type text, ref_id uuid, day date not null default current_date, created_at,
  unique (user_id, reason, ref_type, ref_id)               -- same action can't pay twice
)
-- daily cap (30) enforced in the insert function

-- Channels
channels (id, slug unique, name, kind open|niche, steward_id, post_min_karma int default 50)
channel_members (channel_id, user_id, role member|steward, invited_by, created_at)
threads (id, channel_id, author_id, title, body, score, hot_rank, created_at)
posts (id, thread_id, author_id, body, parent_id, score, created_at)
votes (user_id, target_type, target_id, value smallint, pk(user_id, target_type, target_id))

-- Trust and safety
reports (
  id, reporter_id, target_type, target_id,
  reason text not null,   -- copyright|source|ai|fake|privacy|sensitive|spam|hate|adult|other
  note text, status open|actioned|dismissed, handled_by, handled_at, created_at,
  unique (reporter_id, target_type, target_id)
)
takedowns (id, map_id, claimant_name, claimant_email, work_url, statement, signature, status, created_at)
mod_actions (id, moderator_id, action, target_type, target_id, reason, created_at)   -- audit trail
audit_log (id, actor_id, action, ip_hash, user_agent_hash, meta jsonb, created_at)    -- logins, handle changes, invites, payouts

-- Things a cache server would usually hold (no Redis at launch, see DECISIONS D-22)
rate_limits (key text, bucket timestamptz, hits int not null default 1, pk(key, bucket))   -- key like 'redeem:ip:<hash>'; rows older than 1 day deleted hourly
feed_candidates (user_id uuid pk, map_ids uuid[] not null, built_at timestamptz)        -- For You list, rebuilt by a job
search_counts (term text, hour timestamptz, n int not null default 1, pk(term, hour))   -- trending searches, 24 h window

-- Money (phase 3)
subscriptions (id, user_id, plan pro|insights|creator, provider_sub_id, status, current_period_end)
creator_tiers (id, creator_id, price_cents, perks jsonb, active)
webhook_events (provider, event_id pk, received_at, processed_at)   -- idempotency
```

## Rules the database itself enforces

- One map is one file: there is no `map_files` table, so albums aren't possible.
- A map can't become `ready` without a `map_sources` row. A trigger on `maps.status` checks this.
- Interests are capped at 3, and collections at 3 cover images.
- A karma action can't pay twice (unique key on `karma_events`), and the 30-a-day cap is applied in the insert function.
- Invite limits (25 for life, 5 a day, 12 in the first 7 days) are checked by `create_invite(inviter)` under `SELECT … FOR UPDATE` on the inviter row. Two clicks at once can't slip past.
- Handles are `citext`, so `MapFolk` and `mapfolk` collide, and look-alikes are normalised before insert (see PRODUCT_RULES).

## Counters

Save, comment and follower counts are kept on the row for fast reads. A job updates them; they are never updated inline by every request, which would make busy rows wait on each other. A nightly job recomputes them from the source tables and fixes any drift.

## Migrations

- Drizzle Kit writes SQL migration files, which are reviewed in the PR.
- Every PR's Neon branch runs `migrate` before tests.
- Changes that could break running code are done in two steps: first add (new column, backfill, dual-write), then remove in a later release.
