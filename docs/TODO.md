# To-do list

How to read it: `[ ]` not started · `[~]` in progress · `[x]` done and checked. Each item is small enough to finish and check in one sitting. **An item is ticked only after it has been run and checked, not just written.** The check is noted after the arrow (→).

**Scope of this build (founder, 2026-12-28):** screens 01 Landing, 02 Explore, 03 Map detail, 04 Settings›Profile + New map, 05 Join/handle/invites, 08 Sign-up flow, 09 For You + Create menu, 10 Following + ⋯ menu + Report + profile menu, and **13 Posting a map, the full cycle** (including 11 Add source).
**Later:** 06 Channels, 12 Profile page, live map/GeoTIFF tiles, AI export/MCP, payments, datasets.

---

## A. Repo and tooling
- [x] A1 Founder created `pestren/graticule` (public) → repo opens (2026-12-28)
- [x] A2 Push access from this machine (SSH as a collaborator) → push succeeded (2026-12-28)
- [x] A3 Scaffold Next.js 16.5.3 + React 19.3 + TypeScript + Tailwind 4 (npm, Node 24) → `npm run build` passes (2026-12-28)
- [x] A4 `.gitignore` ignores .env* except `.env.example` (names only) → `.env.local` ignored, example tracked (2026-12-28)
- [x] A5 ESLint + Prettier + typecheck (`next typegen && tsc`) scripts → pass locally and in CI (2026-12-28)
- [x] A6 lefthook pre-commit: secretlint + Prettier → a test private key is blocked. Token formats are covered by gitleaks in CI and GitHub push protection (2026-12-28)
- [x] A7 Vitest + Playwright → both smoke tests pass (2026-12-28)
- [x] A8 CI: lint, typecheck, format, unit tests, secretlint, gitleaks history scan; Actions pinned to SHAs; Dependabot (grouped, no majors) → green on main at 2da5696 (2026-12-28)
- [ ] A9 Repo settings: branch protection, secret scanning, push protection, Dependabot, CodeQL → visible in Settings (2026-12-29: Dependabot and CodeQL run (CodeQL passed); branch protection, secret scanning and push protection are GitHub settings for the repo owner)
- [x] A10 Docs and legal drafts in `docs/` → on GitHub (2026-12-28)
- [x] A11 First commit and push → `main` at e89b14f on GitHub (2026-12-28)

## B. Design system (from the storyboard)
- [x] B1 Tokens in Tailwind 4 `@theme`; Inter + JetBrains Mono; focus ring; reduced motion → `/dev/tokens` screenshot checked (2026-12-28)
- [x] B2 Components: Button, IconButton, Input/Textarea with counters, Select, Toggle, Chip, Avatar, Menu, Dialog, Tooltip, Notice, Toast → `/dev/components` screenshot with menu and dialog open checked (2026-12-28)
- [x] B3 Public and app headers, logo, search box → both render on `/dev/layout` (2026-12-28)
- [x] B4 Masonry grid (CSS columns, AI blur label), 40 seed maps with credits → `/dev/layout` screenshot checked (2026-12-28)
- [x] B5 Accessibility: focus rings, reduced-motion, labels; axe check in Playwright → 0 serious issues (2026-12-29: e2e/devices.spec runs axe on 17 pages × 6 screen sizes (360–1920): 0 serious or critical issues; also checks nothing scrolls sideways on phones, iPads, laptops, desktops)

## C. Database (Neon + Drizzle)
- [x] C1 Neon project, `main` branch, pooled + direct connection strings in Vercel and `.env.local` (founder adds the keys) → `select 1` works (2026-12-28: Neon on Vercel, us-east-1; migrations 0000 and 0001 applied to main)
- [x] C2 Turn on extensions: `citext`, `pg_trgm`, `vector`, `postgis` → listed in `pg_extension` (2026-12-28: citext, pg_trgm, vector, postgis confirmed on Neon)
- [x] C3 Drizzle schema for users, reserved_handles, invites, maps, map_sources, collections, collection_members, saves, follows, activity, notifications, likes, comments, karma_events, reports, mod_actions, audit_log → `drizzle-kit generate` makes the SQL (2026-12-28: also stores rate_limits, feed_candidates, search_counts, webhook_events)
- [x] C4 CHECKs and triggers: 3 interests, title 80 / description 500, a source is needed before `ready`, the karma uniqueness rule → a test inserts bad rows and each is rejected (2026-12-28: 15 tests pass in PGlite with PostGIS and pgvector)
- [x] C5 `create_invite()` function with the 25/5/12 limits under `FOR UPDATE` → a test fires 10 parallel calls and only the allowed number succeed (2026-12-28: scripts/invite-race.mts on Neon dev — 10 parallel calls, 5 created, 5 refused; plus 8 PGlite tests)
- [x] C6 Indexes from DATA_MODEL.md → `explain` on the feed queries shows index scans (2026-12-29: indexes now match the queries (newest first + id, migration 0008); explain on 40k maps shows index scans, no sort, for Explore, by type, profile, Following, notifications)
- [x] C7 Seed script: the founder as user #1, 40 maps from the four tile sets, 6 collections → `pnpm db:seed` (2026-12-28: `npm run db:seed` on Neon dev: @mapfolk, 40 ready maps with sources, 6 collections; a second run does nothing. The founder becomes an admin via GRATICULE_ADMIN_EMAILS instead of a seeded row)
- [ ] C8 Per-PR Neon branch in CI (Neon GitHub Action) → a PR gets its own database (2026-12-29: needs a Neon API key in GitHub secrets)

## D. Sign-in and sign-up (screens 05, 08)
- [x] D1 Clerk app "Graticule" (separate from Pestren); Google + email code; keys in env → sign in works locally (2026-12-29: passwords switched off in Clerk dev + prod; our own Join/Log in screen offers Google or an email code only. 2026-12-28: a real sign-up with an email code against the Clerk dev instance passes in e2e/signup.spec.ts; the Google button renders, clicking through it needs a person)
- [x] D2 `proxy.ts` (Next 16 renamed middleware to proxy) protecting `/(app)` routes; `auth()` checked in every server action → a logged-out request to a protected action gets 401 (2026-12-28: e2e/auth.spec.ts — /home redirects to /sign-in, /api/me returns 401)
- [x] D3 Clerk webhook `user.created` / `user.updated` with the Svix signature verified, writing the users row → a replayed event is ignored (2026-12-28: users.test.ts — replay ignored, forged signature rejected; row also created on first visit; endpoint gets registered at launch, LAUNCH.md)
- [x] D4 Step 1, sign in: Google / email buttons (storyboard 08) → reaches step 2 (2026-12-28: e2e — Clerk email + code lands on /onboarding step 2)
- [x] D5 Step 2, invite code: Turnstile, HMAC lookup, expiry and used checks, "Invited by @x", waitlist link → expired and used codes show clear errors (2026-12-28: wrong code shows the friendly error, right code shows "Invited by @mapfolk" in e2e; expired/used/revoked messages unit-tested; Turnstile renders and is verified once TURNSTILE keys exist)
- [x] D6 Redeem rate limit: 5 per 10 min per IP (Postgres `rate_limits` + Cloudflare rule) → the 6th try is blocked (2026-12-28: Postgres limit per IP and per user, onboarding.test.ts — 6th try refused. The Cloudflare rule waits for the domain, LAUNCH.md)
- [x] D7 Step 3, username: live check (debounced 300 ms), rules from PRODUCT_RULES, reserved list, look-alike fold, 3 suggestions → unit tests on 40 handle cases (2026-12-28: 43 handle tests; live check in the browser refuses "rnapfolk" with suggestions; stale slow answers ignored)
- [x] D8 Step 4, pick up to 3 interests; others greyed after 3; Continue enables at 1+ → saved to `users.interests` (2026-12-28: e2e — 4th pick disabled, saved as [historic, orbit, planet])
- [x] D9 Step 5, AI setting Show/Blur/Hide (Blur default) with the removal note → saved to `users.ai_pref` (2026-12-28: e2e — Blur preselected, saved)
- [x] D10 Finish → For You. Users who are half signed up are sent back to the step they reached → an e2e test runs the full sign-up (2026-12-28: e2e/signup.spec.ts runs the whole thing and checks the row; leaving at step 3 and opening /home returns to step 3)
- [x] D11 Invites page (screen 05): 17 of 25 left, today x/5, first week x/12, create/copy/revoke → the limits show and hold (2026-12-28: /settings/invites — e2e shows 25 left and 0/5 today, creates a link, 24 left, revokes, back to 25; codes are shown once since only a hash is stored; an invite link pre-fills step 2 via a 1-hour cookie)
- [x] D12 Audit log rows for sign-in, handle set and invite created → rows appear (2026-12-28: dev database has handle_set, invite_created, invite_redeemed, invite_revoked rows from the e2e run; sign_in comes from Clerk's session.created webhook, unit-tested, live once the webhook is registered at launch)
- [x] D13 Poster invites: admins make up to 25 codes that let the new member post before 100 karma → only admins can, 25 cap holds, the member can post (2027-01-01: migration 0011, create_poster_invite + redeem_invite set users.can_post; unit tests for admin-only, 25 cap and grant; e2e signs up with a poster invite at 0 karma and opens New map)
- [x] D14 Members agree to the current Terms; other members' maps can't be copied, fed to AI, printed or sold without permission → existing members are asked once, the box is required, links open in a new tab, map pages say who holds the rights (2027-01-01: lib/terms-version.ts TERMS_VERSION; requireMember sends anyone without a terms_accepted row for it to /agree; TERMS 4a + Guideline 3; rights line under Source; e2e post.spec goes through /agree and checks the rights line)
- [x] D15 Search and AI visibility (SEO/AEO/GEO): robots.txt, sitemap of every ready map, llms.txt, site-wide share previews, public map pages with schema.org Map data, topic and type shelves at /maps/…, an About page with FAQ data → crawlers and visitors get them, members keep saving and comments (2027-01-02: e2e explore.spec checks robots, sitemap, llms.txt, /about, /maps/rivers and a signed-out map page with JSON-LD, og:image and the Join box; post.spec checks guests can't save or see comments)

## E. Landing and Explore (screens 01, 02)
- [x] E1 Landing hero: the spiral (upright tiles, every type mixed, fixed), header fade/blur, reduced-motion still frame → matches the storyboard (2026-12-29: desktop + phone screenshots checked; tiles shrink on phones; live on graticule.pestren.com)
- [x] E2 Headline types the 5 words (no cursor); the 2 overlapping maps pop in after the last letter; the search box types its example → timing checked by eye; no layout jump (2026-12-29: "map reference" typed with the pair popped and the example typing in the search box, screenshot checked)
- [x] E3 Search box submits to `/search?q=`; "Join for free" → sign-up → both links work (2026-12-29: both work; visitors who search are asked to sign in first, since search is members-only)
- [x] E4 Landing is static and cached at the CDN; logged-in visitors are redirected to For You → Lighthouse performance ≥ 90 (2026-12-29: live Lighthouse mobile: performance 93–100 (was 52), accessibility 100; spiral moves with GPU transforms only)
- [x] E5 Explore: category pills (Featured + 12), "Selected by Graticule" collection cards, Trending searches, "Explore maps" masonry → renders with seed data (2026-12-29: screenshot checked; captions "Historic · @mapfolk 1961" as in the storyboard)
- [x] E5b Signed-out Explore: first 20 maps, then a "Join to see more" card; clicking any tile opens the Join / Log in prompt (PRODUCT_RULES "Signed-out visitors") → e2e: signed out sees exactly 20 tiles and no map page (2026-12-29: e2e/explore.spec.ts passes)
- [ ] E5c Share preview: map pages set Open Graph + X card tags (title, 1200×630 watermarked image, "on Graticule"); signed out, `/m/[slug]` shows title + small image + Log in / Join, nothing else → X Card Validator and a WhatsApp paste show the card; e2e: signed-out page has no source or description (2026-12-29: tags, 1200×630 card and the signed-out view are done and checked in e2e; X Card Validator / WhatsApp need the live site)
- [x] E6 Category filter via `?type=` with keyset pagination (infinite scroll, 30 per page) → no duplicates across pages (2026-12-29: unit test walks 74 maps over 3 pages with ties, no repeats; e2e member scrolls past 30 with no repeats)
- [x] E7 Trending searches counted per hour in `search_counts` (24 h) → a search bumps its count (2026-12-29: unit tests + e2e search row counted; 2026-12-30: a term now trends only when 3+ different people searched it, it finds a map and it passes the word filter)
- [x] E8 `/search`: full text + trigram, filter by type, empty state → typos still find "Sanborn" (2026-12-29: "Sanbron" finds the Sanborn map in unit tests; "Milpitsa" finds seed maps in e2e; migration 0006 fills search_doc)
- [x] E9 Topics: up to 3 topic tags per map (fixed list), big-word topic list on Explore (top 10 + up to 10 at random, 8 thumbnails each), `/explore?topic=` → (2026-12-30: unit + e2e; migration 0009 and topics backfill on dev and prod; live Explore shows topics)

## F. Map page (screen 03)
- [x] F1 `/m/[slug]`: image, title, type, description, required Source card, posted-by card, karma level → renders a seed map (2026-12-29: e2e opens a seed map: source card, creator, posted-by with level)
- [x] F2 Like (heart) and Save → collection picker ("Profile ▾", new collection with Make private) → save shows in "Saved by" (2026-12-29: e2e: heart on/off, new private collection from the picker; unit: Saved by counts public saves only)
- [x] F3 Comments: list, add (1,000 chars), plain text, links get `nofollow ugc` → XSS test string is shown as text (2026-12-29: e2e: an HTML/script comment shows as text, its link has rel nofollow ugc)
- [x] F4 "Similar maps" from pgvector (placeholder ordering until embeddings exist) → shows 12 maps (2026-12-29: e2e shows 12; same type first until embeddings exist)
- [x] F5 ⋯ menu: Download, Copy image, Edit source (owner), Find similar, Report, Delete (owner) → each works or is hidden correctly (2026-12-29: e2e: Download gives the file, Find similar jumps to the list, Report works; Edit source and Delete only on my own map)
- [x] F6 Private collections never appear to others; their thumbnails use signed URLs → a test as another user gets 404 (2026-12-29: unit: private collection is a 404 for others; e2e: signed-out is sent to sign in. Thumbnails come from the same 404-guarded page (no R2 signed URLs yet))

## G. Feeds, Create menu, menus (screens 09, 10)
- [x] G1 For You: chips for the 3 interests with Edit; candidates = picked types + popular this week; "Save 5 maps" progress card → card fills as saves happen (2026-12-29: e2e: picks chips + Edit, save-5 card; unit: picked types first, my own and saved maps left out)
- [x] G2 AI pref applied: blurred with "tap to view" / hidden / shown → each setting checked (2026-12-29: e2e: blur on the map page by default, Show removes the blur, Hide empties AI-assisted in Explore)
- [x] G3 Following: activity cards ("@x saved 1 map to Y"), keyset pagination, Suggested sidebar → follow someone, see their activity (2026-12-29: unit: follow → '@x saved 1 map to Y' in Following; keyset paging; Suggested sidebar on the page)
- [x] G4 For You and Following appear only when logged in → logged-out header shows Explore and Channels only (2026-12-29: signed-out header shows Explore and Channels only (PublicHeader in the e2e guest view))
- [x] G5 Lightning panel: Today (followed you back), Suggested with Follow → notifications are marked read when opened (2026-12-29: e2e: a follow-back shows in the panel and opening it marks everything read)
- [x] G6 Profile menu: View profile, Saved maps, Invites, Settings, Help center (mailto), Switch account, Log out, Grid size; no theme switch → each item works (2026-12-29: e2e: every item shows, View profile, grid size, Log out signs out; Help center is a mailto)
- [x] G7 Create menu: Collection; Map post greyed out with a hover/focus tooltip below 100 karma; Import and Extension "soon" → tooltip is reachable by keyboard (2026-12-29: e2e: Map post is greyed at 38 karma and the tooltip opens on keyboard focus)
- [x] G8 Report dialog: 10 reasons → `reports` row; copyright goes to the takedown form; thanks state; 20/day limit → row created, duplicate blocked (2026-12-29: e2e: Spam report → row + thanks; unit: 10 reasons, duplicate blocked, 21st report a day refused; Copyright links to /legal/takedown)

## H. Settings › Profile and karma (screen 04, left)
- [x] H1 Settings tabs: Profile, Account, Feed & AI maps, Invites → each tab renders (2026-12-29: e2e: Profile, Account, Feed & AI maps, Invites all render)
- [x] H2 Profile fields: photo, name, username (30-day rule), bio (160), link → edits save (2026-12-29: e2e: bio edit saves; unit-tested rules: 160 bio, link, username 30-day rule with the old handle held)
- [x] H3 Karma row: number, level, progress to 100, "How to earn" → matches `karma_events` (2026-12-29: e2e: '150 · Contributor' with How to earn and recent events)
- [x] H4 Karma ledger function: +2 / +3 / +5 / +1, 30-a-day cap, no paying twice → unit tests (2026-12-29: unit: +1/+2/+3/+5, once per ref, 30 a day, sum matches users.karma)
- [x] H5 "Show karma level on my profile" switch → hidden on the public profile when off (2026-12-29: e2e: switch off → the profile shows the handle without the level)

## I. Posting a map, full cycle (screen 13, with 11)
- [x] I1 Step 01: "+ Create" opens the menu; the karma check runs on the server too (not just a greyed button) → posting with 38 karma via the API is refused (2026-12-29: unit: 38 karma refused by the server; e2e: greyed button)
- [x] I2 Step 02: "New map" dialog with Browse files / Paste a link; daily limit 3/10 checked first → the 4th post today is refused with a message (2026-12-29: unit: the 4th post today is refused with 'You've posted 3 today. Back tomorrow.'; e2e shows '0 of 3 today')
- [x] I3 Step 03: dropping 2+ files is refused ("One map per post. Pick one"); wrong type or too big is refused before upload → tests for each (2026-12-29: unit: 2 files, a ZIP and a 60 MB file are refused before upload)
- [ ] I4 Step 04a: `POST /api/uploads` creates a `pending` map and a presigned R2 PUT (10 min, fixed length, server key) → the URL fails after expiry and with a bigger file (2026-12-29: /api/uploads works with the database store (4 MB); R2 presigned PUT is written but R2 isn't set up yet)
- [ ] I5 Step 04b: browser uploads straight to R2 with a progress bar; the form stays usable → 40 MB upload works on a throttled connection (2026-12-29: progress bar works with the database store; needs R2 for 40 MB)
- [x] I6 Step 04c: `media.process` job: sniff the real type, re-encode with sharp (EXIF/GPS gone), 3 thumbnail sizes, width and height → a photo's GPS data is gone in the output (2026-12-29: unit: a JPEG with GPS EXIF comes out with no EXIF, 3 sizes, width and height)
- [x] I7 Step 04d: virus scan step (ClamAV container or service; a stub with a clear TODO if the service isn't chosen yet) → the EICAR test file is rejected (2026-12-29: unit: the EICAR test file is rejected (stub with TODO for ClamAV))
- [x] I8 Step 05: pHash dedupe; the "already on Graticule" card with Save theirs / It's different (sets `duplicate_of`) → re-uploading a seed map shows the card (2026-12-29: unit: a resized, recompressed re-upload finds the original; the card has Save theirs / It's different)
- [x] I9 Step 06: title 80 / description 500 counters, one link only (a second link turns red), type, Save to (profile or collection) → validation runs on both client and server (2026-12-29: e2e: a second link turns red and Post stays off; unit: the same rules on the server)
- [x] I10 Step 07 (screen 11): Add source; "I found it" needs link + maker + licence; "I made it" needs the rights tick; Post stays grey until then → the database trigger also blocks `ready` without a source (2026-12-29: e2e: Post stays grey until the source is added; unit: the database trigger refuses ready without a source)
- [x] I11 Step 08: Post → `processing`; the moderate job (classifier stubs behind one interface: nudity/violence, AI-generated, privacy, sensitive site) → unsure → `in_review`, fail → `rejected` with a reason (2026-12-29: unit: unsure → in_review, fail → rejected with the reason)
- [x] I12 Step 08: status polling every 2 s on that map only; "Checking your map" view → switches to the map page when ready (2026-12-29: e2e: 'Checking your map' polls and opens the map page)
- [x] I13 Step 09: map page opens; activity row written (shows in followers' Following); appears in Explore and search; "2 of 3 today" → seen from a second account (2026-12-29: e2e: map page opens; the follower's Following feed has the post)
- [x] I14 Edit later (text and source only; the file can't be changed) and Delete (removed from all collections) → both checked (2026-12-29: unit: edit text and source (not the file), others refused; delete removes it from every collection)
- [x] I15 Drafts kept 7 days; files never posted are deleted by a daily job → a job test (2026-12-29: unit: drafts older than 7 days and their files are deleted; daily cron in vercel.json)
- [x] I16 Paste a link: a job fetches it with the SSRF guard (https only, private IPs blocked, 3 redirects, 10 s, 50 MB) and fills in the source link → `http://169.254.169.254` is refused (2026-12-29: unit: http://169.254.169.254, https to private IPs and logins in URLs are refused)
- [ ] I17 End-to-end Playwright: join → earn karma (seeded) → post → see it in a follower's feed → report it → moderator dismisses → passes in CI (2026-12-29: the e2e passes locally (join is covered by signup.spec); CI doesn't run e2e yet)

## J. Safety, limits and monitoring
- [x] J1 Postgres rate limits from SECURITY §6 on every listed action → each one tested (2026-12-29: every SECURITY §6 limit exists and has a test (max allowed, next refused, per person, next window opens))
- [ ] J2 Security headers: CSP with nonce, HSTS, nosniff, frame-ancestors none; media served from a separate domain → securityheaders.com shows A (2026-12-29: HSTS, nosniff, frame-ancestors none, CSP without nonce (nonce would stop static pages); media domain needs R2)
- [ ] J3 Sentry (client + server) with personal data scrubbed; request ID passed into jobs → a thrown test error appears (2026-12-29: wired and scrubbed (unit-tested); switches on when SENTRY_DSN / NEXT_PUBLIC_SENTRY_DSN are set in Vercel — needs a Sentry project)
- [x] J4 `/api/health` checks the database and R2 → returns 200, and 503 when the database is down (2026-12-29: unit: 200 when database + store answer, 503 when the database or the store is down, no details leaked)
- [ ] J5 Moderator queue page (admin only, two-factor required): reports, in-review maps, actions logged → actions show in `mod_actions` (2026-12-29: /admin queue with approve/reject/remove/dismiss, logged in mod_actions (unit); 2FA turns on with GRATICULE_MOD_REQUIRE_2FA=1)

## K. Load and launch checks (for this scope)
- [ ] K1 Seed a Neon branch with 100k users and 1M maps → the seed script finishes (2026-12-29: not run: 1M maps on a Neon branch uses paid storage; waiting for a go-ahead)
- [ ] K2 k6: browse, search, map page, save, burst uploads, invite storm, viral map, at 300 rps for 15 min → p95 < 800 ms, errors < 0.5% (2026-12-29: not run: load testing hits the live services; waiting for a go-ahead)
- [ ] K3 Fix whatever K2 finds; re-run → passes
- [x] K4 Legal pages live: /legal/terms, /legal/privacy, /legal/guidelines, /legal/copyright (marked as draft until the lawyer signs off) → linked from the footer and sign-up (2026-12-29: /legal/privacy, /legal/terms, /legal/guidelines, /legal/copyright render from docs/legal with a draft banner, linked under sign-up; footer on the landing links all four, checked live on graticule.pestren.com)
- [ ] K5 Production deploy: Vercel prod, Neon main, Clerk prod, domain, R2 prod → the founder's 25 invites work (2026-12-29: Vercel, Neon main, Clerk prod and the domain are live; the production database needs migrations 0006–0008 and the seed; R2 optional)

---
Done items: 79 of 92
