<p align="center">
  <img src="public/brand/pin-96.png" width="56" height="56" alt="" />
</p>

<h1 align="center">Graticule</h1>

<p align="center">
  Find, save and share geospatial maps of every kind.<br />
  Historic sheets, satellite and aerial images, hand-drawn art, GIS layers, CAD basemaps, all in one place, each with its source.
</p>

<p align="center">
  <a href="https://graticule.pestren.com">graticule.pestren.com</a> ·
  <a href="docs/README.md">Docs</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="SECURITY.md">Security</a>
</p>

<p align="center">
  <a href="https://github.com/pestren/graticule/actions/workflows/ci.yml"><img src="https://github.com/pestren/graticule/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-AGPL--3.0-1a1a18" alt="Code licence: AGPL-3.0" /></a>
</p>

![Graticule landing page](docs/images/landing.jpg)

## What it is

Graticule is a visual library for maps. People browse a feed of maps, save the ones they like into collections, follow other map lovers, and post maps they found or made.

- **Every map has a source.** A map someone found must say where it came from, who made it and its licence. A map someone made carries their confirmation that they hold the rights.
- **Quality first.** Joining is by invite, and posting opens once a member has earned trust (karma) by taking part.
- **AI is labelled.** Maps made with AI help are marked, and members choose to show, blur or hide them. Fully AI-generated maps aren't allowed.
- **Browse by topic.** Each map has one type (how it was made) and up to 3 topics (what it is about: cities, rivers, transit, islands…). Explore lists the busiest topics as big words, each with a strip of its newest maps.
- **Creators stay in control.** Uploaders keep ownership of their maps; Graticule only hosts and shows them. Anyone can file a copyright takedown at `/legal/takedown`.

![Explore](docs/images/explore.jpg)

## How it's built

| Part     | Choice                                                                                                                           |
| -------- | -------------------------------------------------------------------------------------------------------------------------------- |
| App      | [Next.js 16](https://nextjs.org) (App Router, React 19), TypeScript, Tailwind CSS 4                                              |
| Database | Postgres on [Neon](https://neon.tech) with PostGIS, pgvector and trigram search, through [Drizzle ORM](https://orm.drizzle.team) |
| Sign-in  | [Clerk](https://clerk.com): Google or a one-time email code. No passwords.                                                       |
| Images   | Re-encoded with [sharp](https://sharp.pixelplumbing.com) (location data removed), three sizes, near-duplicate detection          |
| Files    | Cloudflare R2 when configured, otherwise the database (small files)                                                              |
| Hosting  | Vercel                                                                                                                           |
| Tests    | Vitest with an in-process Postgres (PGlite), Playwright end to end, axe accessibility checks on 6 screen sizes                   |

More detail: [architecture](docs/ARCHITECTURE.md), [data model](docs/DATA_MODEL.md), [security](docs/SECURITY.md), [product rules](docs/PRODUCT_RULES.md), [decisions](docs/DECISIONS.md).

## Run it locally

You need Node 24 (see `.nvmrc`) and your own free accounts on Neon and Clerk.

```bash
git clone https://github.com/pestren/graticule.git
cd graticule
cp .env.example .env.local   # fill in your own keys; .env.local is never committed
npm install
npx drizzle-kit migrate      # create the tables in your database
npm run db:seed              # optional: 61 openly licensed sample maps
npm run dev                  # http://localhost:3000
```

| Command                                                       | What it does                                            |
| ------------------------------------------------------------- | ------------------------------------------------------- |
| `npm test`                                                    | Unit and database tests                                 |
| `npx playwright test`                                         | Browser tests (needs `.env.local` with Clerk test keys) |
| `npm run lint` · `npm run typecheck` · `npm run format:check` | The checks CI runs on every pull request                |

## Contributing

Fixes and ideas are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first; every change goes through a pull request and is reviewed by a maintainer before it's merged. By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

Found a security problem? Please don't open an issue. Follow [SECURITY.md](SECURITY.md).

## Licences: what covers what

| What                                                  | Licence                                                                                                                                                                |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The source code** in this repository                | [GNU AGPL-3.0](LICENSE). You may use, change and share it. If you run a changed version as a service for others, you must publish your changes under the same licence. |
| **Maps that members upload** to graticule.pestren.com | Owned by their uploaders or the original sources. Not covered by the code licence. See the [Terms](docs/legal/TERMS.md).                                               |
| **Sample maps** in `public/seed/`                     | Their own open licences (public domain, CC0, CC BY), listed in [CREDITS.md](public/seed/CREDITS.md).                                                                   |
| **The Graticule name and logo**                       | Not licensed for reuse. See [TRADEMARKS.md](TRADEMARKS.md).                                                                                                            |

© Pestren. Questions: core@pestren.com
