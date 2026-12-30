# Contributing to Graticule

Thanks for helping. This guide explains how changes get in, so your time isn't wasted.

## Before you start

- **Small fixes** (typos, clear bugs, accessibility): open a pull request directly.
- **Anything bigger** (a feature, a new dependency, a change to the database, the look, or a product rule): open an issue first and wait for a maintainer to agree. Graticule follows a storyboard and written [product rules](docs/PRODUCT_RULES.md); changes that conflict with them won't be merged, however good the code.
- Look for issues labelled `good first issue` or `help wanted`.

## How changes are accepted

1. Fork the repository and make a branch from `main`.
2. Make your change, with tests.
3. Run the checks locally (below). CI runs the same ones.
4. Open a pull request using the template and explain _why_, not just what.
5. A maintainer reviews it. Nothing is merged without a maintainer's approval, and maintainers may ask for changes or decline.

Nobody outside the maintainers can push to `main`. Pull requests from forks run CI without access to any secrets, and first-time contributors' workflows wait for a maintainer to approve them.

## Local setup

See [Run it locally](README.md#run-it-locally). Use your **own** Neon and Clerk accounts. Never ask for, share or commit real keys.

```bash
npm run lint
npm run typecheck
npm run format:check
npm test
```

Browser tests: `npx playwright test` (needs Clerk test keys in your `.env.local`).

## Standards

- **TypeScript, strict.** No `any` without a comment saying why.
- **Server checks every rule.** A greyed button is not a permission check: karma, limits, ownership and visibility are enforced on the server and, where possible, in the database.
- **No personal data in logs**, analytics or error reports.
- **User text is plain text.** Never render user input as HTML.
- **Accessibility:** keyboard reachable, labelled, visible focus, works on a 360 px phone. The device test (`e2e/devices.spec.ts`) must stay green.
- **Light mode only**, and the design tokens in `src/app/globals.css`. No new colours or fonts without discussion.
- **Database changes** go through a Drizzle migration (`npx drizzle-kit generate --name ...`), never by hand.
- **Dependencies:** each new one needs a reason in the pull request. Prefer the platform and what's already here.
- **Commits:** clear, present-tense messages. Keep unrelated changes in separate pull requests.

The pre-commit hook (lefthook) runs secret scanning, formatting, typecheck and lint for you.

## Maps and images in pull requests

Don't add maps or images you don't have the rights to. Sample maps must be public domain or openly licensed, credited in `public/seed/CREDITS.md`.

## Licence of contributions

Graticule's code is licensed under the [GNU AGPL-3.0](LICENSE). By submitting a pull request you confirm that you wrote the contribution (or have the right to submit it) and that it may be distributed under that licence. Add a `Signed-off-by:` line to your commits (`git commit -s`) to certify the [Developer Certificate of Origin](https://developercertificate.org/).
