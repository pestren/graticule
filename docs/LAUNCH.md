# Launch checklist: graticule.pestren.com

Domain decided 2026-12-28 (DECISIONS D-38). Do these in order. Each needs a DNS record at whoever hosts DNS for `pestren.com`.

## 1. Vercel: put the site on the domain
1. Vercel → graticule project → Settings → **Domains** → Add `graticule.pestren.com`.
2. Vercel shows one record to add (usually `CNAME graticule → cname.vercel-dns.com`). Add it at the DNS host.
3. Wait for the green "Valid configuration". Vercel issues the HTTPS certificate itself.

## 2. Clerk: switch to production
1. Clerk → Graticule → **Go to prod** → domain `graticule.pestren.com`.
2. Clerk shows about 5 DNS records: `clerk.graticule` and `accounts.graticule` (sign-in), plus three for sending email (`clkmail`, `clk._domainkey`, `clk2._domainkey`). Add all of them. They live under `graticule.`, so they don't touch Pestren's own Clerk.
3. Copy the new **live** keys (`pk_live_…`, `sk_live_…`) into Vercel → Environment Variables → **Production only**. Keep the `_test_` keys for Preview and Development.
4. Recheck: email sign-in uses a code, password off, Google on with custom credentials (step 3).

5. Clerk → **Webhooks** → Add endpoint `https://graticule.pestren.com/api/webhooks/clerk`, events `user.created`, `user.updated`, `user.deleted`, `session.created` (sign-in audit rows). Copy its signing secret into Vercel as `CLERK_WEBHOOK_SIGNING_SECRET`. (The app also creates the user row on first visit, so sign-up works before this is set.)
6. Vercel → Environment Variables: `GRATICULE_ADMIN_EMAILS` = the founder's sign-in email(s), `INVITE_HMAC_SECRET` = a new value from `openssl rand -base64 48` (production only; never reuse the local one).

## 3. Google sign-in for production
1. Google Cloud (project **Graticule**) → Google Auth Platform → **Clients** → Clerk → Authorized redirect URIs → add `https://clerk.graticule.pestren.com/v1/oauth_callback` (Clerk shows the exact link in its production Google panel). Keep the dev link too.
2. Paste the same Client ID and secret into Clerk **production** → SSO connections → Google → Use custom credentials.
3. **Branding**:
   - Home page: `https://graticule.pestren.com`
   - Privacy policy: `https://graticule.pestren.com/legal/privacy`
   - Terms: `https://graticule.pestren.com/legal/terms`
   - Authorised domain: add `pestren.com`
   - Support email: a Graticule address, not core@pestren.com
   - Logo: `google-logo-120.png` (Desktop → graticule-logo)
4. `pestren.com` must be verified in Google Search Console under the same Google account (it may already be, for Pestren).
5. Audience → **Publish app** → submit for verification (needed once a logo is uploaded; takes a few days).

## 4. Before opening the doors
- [ ] Legal drafts in `docs/legal/` reviewed by a lawyer, then served at `/legal/privacy`, `/legal/terms`, `/legal/guidelines`, `/legal/copyright`.
- [ ] Cloudflare R2 production buckets and the media domain (`media.graticule.pestren.com`).
- [ ] Turnstile site key for `graticule.pestren.com`.
- [ ] Sentry and uptime check pointed at the domain.
- [ ] k6 load test passes (SCALING.md).

## Brand assets (2026-12-29)
- Logo: the red hand-painted pin. Repo copies: `public/brand/pin-512.png` (upload this to Clerk → Customization → Branding, in both Development and Production), `pin-96.png` (header), `src/app/icon.png` (favicon), `src/app/apple-icon.png`.
- Google consent-screen logo: `~/Desktop/graticule-logo/google-logo-120-pin.png` (120×120, white background).
- With a logo uploaded, Google needs app verification before the app leaves Testing. Until then add sign-in testers under Google Auth Platform → Audience → Test users (max 100).
- Production database: migrations 0002–0005 are applied to the Neon dev branch only. Apply them (0002–0005) to `main` before the first production deploy that uses sign-up.

## Status (2026-12-29)
- Done: Vercel domain graticule.pestren.com (Hostinger CNAME + `_vercel` TXT), Google Branding (links, pestren.com, pin logo; app in Testing), Clerk production as a *secondary* app on graticule.pestren.com (5 CNAMEs verified, live keys in Vercel Production), Google custom credentials in Clerk prod, webhook endpoint with 4 events, production database at migration 0005.
- Left: Google test users / verification before leaving Testing; lawyer review of /legal; Turnstile, Sentry, R2 media domain.
