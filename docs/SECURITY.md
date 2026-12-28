# Security: login, invites, uploads, and a public repo

The repo will be **public**, so rule zero is that no secret ever lives in it. Everything below assumes that attackers can read the code.

## 1. Login and sessions (Clerk, separate instance from Pestren)

- **Ways to sign in:** Google, and email with a one-time code. Passkeys are offered after sign-up. There are no passwords, so there are no password leaks to handle.
- **Separate instance:** a Pestren account and a Graticule account are different users, by design. Linking them later is a deliberate feature, not an accident of shared cookies.
- **Two-factor:** optional for everyone. Required for moderators, stewards, admins and anyone receiving payouts.
- **Sessions:** short-lived JWTs (60 s), refreshed by Clerk. The server checks them in `proxy.ts` (Next 16 renamed middleware to proxy) and again in every server action or route handler with `auth()`. A page being hidden is never treated as permission.
- **Bot protection:** Clerk's sign-up bot protection, plus Cloudflare Turnstile on the invite-code and waitlist forms.
- **Account rules:** one account per Google identity or email. Disposable email domains are blocked. A new account starts in `limited` mode (no DMs, links disabled in comments) for 72 hours.
- **Webhooks from Clerk:** the Svix signature is verified before any user row is created or changed. Each event ID is stored and replays are ignored.
- **Admin access:** a separate `role` field set only from the database. Admin pages also check an IP allowlist or require two-factor within the last 12 hours.
- **Audit:** logins, handle changes, invite creation, role changes and payout changes go to `audit_log`. IPs and user agents are hashed.

## 2. Authorization (who may do what)

- **One place for permission checks:** `lib/authz.ts`, which holds `canPost(user)`, `canSeeCollection(user, col)`, `canPostInChannel(user, ch)` and so on. Every server action calls one of them, and tests cover each rule.
- **Private collections** are filtered in the query (`where visibility='public' or owner_id=$me or exists(member)`), never only in the UI. Their images use signed thumbnail URLs that expire after 1 hour, so a copied link stops working.
- **Optional second layer:** Postgres row-level security on `collections`, `saves` and `collection_members`, keyed on the user ID the app sets for each transaction.

## 3. Invite codes

- **Format:** 12 characters from a 31-character alphabet with no 0/O/1/I/L, e.g. `GRAT-7KQ2-MV61`. That's about 10^17 combinations, so guessing a code is hopeless.
- **Storage:** only `HMAC-SHA256(server_secret, code)` is kept. A database leak doesn't reveal any usable codes.
- **Lifetime:** single use, 14-day expiry, can be revoked by the inviter, and tied to the inviter so abuse can be traced up the tree.
- **Limits:** 25 for life, 5 a day, 12 in the first 7 days. Checked inside one transaction that locks the inviter row (`FOR UPDATE`), so double clicks and parallel requests can't exceed them.
- **Brute-force guard:** redeeming a code is limited to 5 tries per IP per 10 minutes and 20 per day, with Turnstile. Failures are logged.
- **Abuse:** if an invitee is banned for spam within 30 days, the inviter loses that invite and is flagged after 3 such cases.

## 4. Handles

`citext` makes handles case-insensitive. Look-alikes are normalised before the uniqueness check: confusable characters are folded with Unicode skeletons, and ASCII-only handles make most of this moot. Reserved and offensive handles are blocked. A handle can change once every 30 days, and the old handle is held for 30 days so nobody can grab it to impersonate.

## 5. Uploads

- **Upload URLs:** presigned PUT, valid for 10 minutes, with a fixed `Content-Length` limit and a server-chosen key (`u/{userId}/{uuid}`). The client never picks a path.
- **Type checks:** the real type is read from the file's first bytes on the worker; the file extension and the declared type are ignored. Anything not on the allowed list is rejected.
- **Images are always re-encoded** with sharp. This drops EXIF/GPS data and any extra content hidden in the file. The original file is kept private; only the re-encoded versions are public.
- **GeoTIFF** is inspected with GDAL in a separate container with CPU, memory and time limits, then converted to a Cloud-Optimized GeoTIFF. A file that can't be read is rejected.
- **GeoJSON:** a streaming parser with limits on file size (25 MB), nesting depth, feature count and coordinate count. It's never run as code, and any HTML in its properties is shown as plain text.
- **Virus scan:** ClamAV in the worker, or a scanning service.
- **No SVG, PDF or HTML in v1.** Those are the common ways to sneak scripts in.
- **Serving files:** user files come from a separate domain (`media.graticule…`), never the app domain. That domain sends `Content-Disposition` and `X-Content-Type-Options: nosniff`.

## 6. Rate limits (Postgres `rate_limits` table in one-minute buckets, plus a Cloudflare edge rule on sign-in and invite redeem)

| Action | Limit |
|---|---|
| Sign-in attempts | 10 / 10 min per IP |
| Invite redeem | 5 / 10 min per IP |
| Create invite | DB rules (25/5/12) + 10 / min |
| Upload URL | posting limit (3 or 10 a day) + 20 / hour |
| Comments | 30 / hour, 5 / min |
| Saves | 300 / hour |
| Search | 120 / min per user, 60 / min per IP when logged out |
| Reports | 20 / day |
| Link fetch ("Paste a link") | 20 / hour |

## 7. "Paste a link" (server-side fetching is a classic hole)

- The fetch runs in a job, never in the request.
- Only `https`, ports 443 and 80, and at most 3 redirects, each one checked again.
- Names are resolved first, and private, loopback, link-local and cloud metadata addresses are blocked (`10/8, 172.16/12, 192.168/16, 127/8, 169.254/16, ::1, fc00::/7`). The connection goes to the IP that was checked, so a second DNS lookup can't switch it.
- 10 s timeout, 50 MB cap, and the content type must be an image or a known map format.

## 8. Web security headers and the usual list

- **Content-Security-Policy:** nonce-based; `img-src` lists only our own domains and the CDN; `frame-ancestors 'none'`.
- **Transport:** HSTS with preload; `Referrer-Policy: strict-origin-when-cross-origin`; `Permissions-Policy` locked down.
- **Forms and HTML:**
  - Next.js server actions check the request origin; route handlers use SameSite cookies and check the origin.
  - User HTML: none. Bios, comments and descriptions are plain text, with links turned clickable by us and given `rel="nofollow ugc noopener"`.
- **Database:** queries are parameterised through Drizzle, and raw SQL is allowed only through the `sql` template tag. The database role used by the app can't run DDL.
- **Logs:** no personal data. Emails and IPs are hashed in logs, and Sentry scrubs personal data.

## 9. Secrets with a public repo

- Secrets live only in Vercel, Inngest and Cloud Run environment settings. `.env*` is in `.gitignore`, and `.env.example` lists the names with empty values.
- **Before a secret can reach GitHub:** a gitleaks pre-commit hook locally; GitHub secret scanning with push protection turned on; gitleaks in CI as well.
- **Keys:** a separate key for each environment, each with the narrowest scope. For example, the R2 token can write to the uploads bucket only.
- **Rotation:** every 90 days, and at once if a key may be exposed. A runbook in `docs/runbooks/rotate-keys.md` covers it.
- **GitHub settings:**
  - branch protection on `main`: PR plus a passing CI;
  - signed commits recommended;
  - Dependabot and CodeQL turned on;
  - Actions pinned to commit SHAs.
- **Pull requests from forks** don't receive secrets. Preview deploys for forks are off.

## 10. Moderation and legal

- **Automatic checks on every map** (in the `moderate` job):
  - nudity and violence classifier;
  - AI-generated image check;
  - face, house-number and address text detection (OCR) for the privacy rule;
  - sensitive-site list (protected species and archaeology) checked against the map's location.
  - If a check is unsure, the map goes to `in_review`. If it clearly fails, the map is rejected and the poster is told why.
- **Reports:** the reasons are listed in PRODUCT_RULES. Moderators get a queue. Every action is logged in `mod_actions`, and the poster can appeal once.
- **Copyright:**
  - Takedowns follow DMCA, with a registered agent and a counter-notice path.
  - Repeat infringers lose posting rights after 3 upheld claims.
  - An "I made it" post records that the poster accepted responsibility, with a timestamp.
- **Privacy law:** GDPR/CCPA requests (export and delete) are handled from Settings. Deleting an account removes maps, saves and comments within 30 days and scrubs backups as they expire.
- **Age:** users must be 13 or older (16 in the EU), the same rule Pinterest and Cosmos state.
