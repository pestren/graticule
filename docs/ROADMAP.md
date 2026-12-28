# Build order

Each phase ends with something real people can use. Week counts assume one full-time engineer with Claude.

## Phase 0: groundwork (week 1)
- Public repo with branch protection, CI, gitleaks, Dependabot and CodeQL; `.env.example`.
- Next.js 16 + Tailwind 4 + Drizzle. Neon project with branching. Clerk dev and prod instances. R2 buckets. Inngest. Sentry.
- Design tokens from the storyboard (paper #F5F4F1, ink #1A1A18, crimson #B3122E, Inter).
- **Done when:** a PR deploys a preview on its own database branch and CI is green.

## Phase 1: browse, join, save (weeks 2–3)
- Landing (spiral, typed headline), Explore, map page, search (text).
- Sign-up flow: invite → handle → 3 interests → AI setting. Invites with all limits.
- Collections (public or private), saves, likes, follows, the Following feed and a simple For You.
- Profile, Settings › Profile with karma, profile menu, Help email.
- Seed content: the founder's maps, uploaded by an admin script.
- **Done when:** the 25 founding members can join, browse, save and invite. The k6 browse test passes.

## Phase 2: posting and safety (weeks 3–4)
- Karma ledger and levels. Create menu (Map post greyed until 100 karma).
- Upload pipeline: presigned → process → dedupe → embed → moderate → ready.
- Required source flow, edit and delete, ⋯ menu, reports and the moderator queue, takedown form.
- Similar maps (pgvector). For You v2 based on embeddings.
- **Done when:** the upload burst test passes, and every report reason reaches the queue.

## Phase 3: maps, channels, AI export (weeks 5–6)
- GeoTIFF/GeoJSON with TiTiler and "Open on a live map".
- Channels (open and niche), threads, votes, stewards.
- "Use in Claude / GPT": Markdown and JSON export plus the MCP server.
- **Done when:** the full load test at 3× peak passes. Security checklist signed off.

## Phase 4: money (after launch, timing set by the founder)
- Pro and Insights subscriptions (Dodo). Creator pages (Dodo or Stripe Connect). Prints.
