# Hosting and Content-Security-Policy: proposal

Status: **proposal, owner decides**. Nothing in this document is applied yet. (Review task 13.)

Kort på norsk: GitHub Pages kan ikke sette HTTP-headere, så vi kan ikke ha en ordentlig CSP (eller HSTS,
`frame-ancestors` osv.) der. Anbefalingen er å flytte publiseringen til **Cloudflare Pages** med en
`_headers`-fil i repoet, starte med CSP i «Report-Only» og skru den på etter en uke uten brudd. GitHub Pages
må fortsatt publiseres en stund, så gamle installasjoner på `adamsommernes-pixel.github.io` ikke brytes.

## Why

The app and landing page are served from GitHub Pages at `repgrade.app`. GitHub Pages does not let us set
response headers, so we cannot send:

- `Content-Security-Policy` (limits which scripts, styles and connections the page may use, the main defence
  if an XSS bug ever slips in; the app stores health data in the browser and holds a Supabase session)
- `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`
- `frame-ancestors` (clickjacking). This one **cannot** be set with a `<meta>` tag at all.

A `<meta http-equiv="Content-Security-Policy">` tag works on Pages for most directives, but not
`frame-ancestors`, `report-uri`/`report-to` or Report-Only mode, so we can't roll it out safely or see what
it breaks.

## Options

| | A. Cloudflare proxy in front of GitHub Pages | B. Cloudflare Pages (recommended) | C. Netlify |
|---|---|---|---|
| Where headers live | Cloudflare dashboard (Transform Rules → Response headers) | `_headers` file in the repo, versioned with the code | `_headers` / `netlify.toml` in the repo |
| Deploy | unchanged (GitHub Actions → Pages) | GitHub Actions → `wrangler pages deploy dist` (needs a Cloudflare API token as a repo secret) | Netlify GitHub app or CLI from Actions |
| DNS change | nameservers Namecheap → Cloudflare | nameservers Namecheap → Cloudflare (needed for the apex domain) | A record `75.2.60.5` at Namecheap, or Netlify DNS |
| Cost | free | free (unlimited static bandwidth) | free tier is credit based; bandwidth counts |
| PR previews | no | yes (`<hash>.repgrade.pages.dev`) | yes |
| Risks | GitHub's certificate renewal can fail behind the proxy (needs SSL mode "Full", sometimes DNS-only to renew); headers drift from code | one more account and a token in GitHub secrets | one more account; plan limits |

**Recommendation: B.** Headers are reviewed in PRs next to the code that needs them, the inline-script
hash can be computed by the build, and it's free. A is the smallest change if you want to keep Pages, but
the policy then lives outside the repo and is easy to forget when code changes.

Either A or B means moving DNS to Cloudflare. Before switching nameservers, recreate **every** record from
Namecheap in Cloudflare, especially the Resend email records (MX/SPF/DKIM/DMARC for the sending domain) and the
Google verification TXT record, or sign-up emails stop working.

### Must keep working

- **Old installs on `adamsommernes-pixel.github.io/Web-Appdevelopment/`.** Today GitHub redirects these to
  `repgrade.app` because Pages has the custom domain. If Pages is switched off, that redirect disappears and
  old home-screen installs break. Keep the GitHub Pages deploy running (it can stay exactly as it is) for
  several months after moving, and only remove it once the update banner has had time to move everyone.
- **The service worker.** Precached responses keep the headers they were fetched with, so a CSP change only
  reaches installed apps after the next service-worker update. That is fine, but it's another reason to start
  in Report-Only.

## What the policy must allow (from the current code)

| Need | Where | Directive |
|---|---|---|
| App bundle, CSS, fonts (`@fontsource`, bundled, no Google Fonts) | Vite output | `script-src 'self'`, `style-src 'self'`, `font-src 'self'` |
| Startup fallback script in `index.html` (shows "RepGrade kunne ikke starte") | inline `<script>` | `script-src 'sha256-…'` (today: `sha256-rfTSdjNrFO8htV0evG7SNcwzg2ENeAwjEmNn17takpI=`; changes whenever the script changes) |
| Language switch on the landing page | inline `<script>` in `dist-site/index.html` | its own hash (today: `sha256-Y+DsxlN7HGApk2N+n/pWc7IfSYsI5tf53PtQcVZy+f4=`) |
| Landing page `<style>` block and one `style=` attribute | `scripts/build-site.mjs` | move to a CSS file, or a style hash plus `'unsafe-hashes'` |
| Supabase REST/Auth/RPC (also client error reports) | `src/lib/supabase.ts` | `connect-src https://<project-ref>.supabase.co` (no `wss:` today; add it if Realtime is ever used) |
| `whats-new.json` | `fetch` from same origin | `connect-src 'self'` |
| Open Food Facts search and barcode lookup (calorie diary, only when the user taps the search button) | `src/lib/foodSearch.ts` | `connect-src https://search.openfoodfacts.org https://world.openfoodfacts.org` |
| Share cards: SVG drawn to canvas through a `data:` image, PNG download through `blob:` | `src/features/share/cards.ts`, `ShareSheet.tsx`, `src/db/backup.ts` | `img-src 'self' data: blob:` |
| Workout cover photos: own photo from IndexedDB as `blob:`, others' photos as signed Supabase Storage URLs | `src/features/photo/WorkoutCover.tsx`, `ActivityCard.tsx` | `img-src blob: https://<project-ref>.supabase.co` |
| Service worker (Workbox) and `push-sw.js` via `importScripts` | `vite.config.ts` | `worker-src 'self'` |
| Ad video | `public/ad/` today; GitHub Releases if review task 14 moves it | `media-src 'self'` (+ `https://github.com https://objects.githubusercontent.com https://release-assets.githubusercontent.com` if moved, check the final redirect host) |
| PWA manifest | `manifest.webmanifest` | `manifest-src 'self'` |

### Two small code changes needed first

1. **Startup fallback in `index.html`** builds its message with `innerHTML` containing `style="…"` attributes
   and an inline `onclick="location.reload()"`. Under a strict policy both are blocked (the screen would be
   unstyled and the reload button dead). Rewrite it to create elements with `document.createElement`, set
   styles through `el.style`, and attach the click with `addEventListener`. Same look, no inline handlers.
2. **Compute hashes at build time.** Add a step to the build (`vite` plugin or a small script after
   `vite build` / `build-site.mjs`) that hashes every inline `<script>` and writes `dist/_headers`, so a
   change to the fallback script can't silently break the app. A test should fail if an inline script has no
   matching hash.

## Draft policy

App (`/app/` or `/`):

```
Content-Security-Policy:
  default-src 'none';
  script-src 'self' 'sha256-<fallback script>';
  style-src 'self';
  font-src 'self';
  img-src 'self' data: blob: https://<project-ref>.supabase.co;
  media-src 'self';
  connect-src 'self' https://<project-ref>.supabase.co https://search.openfoodfacts.org https://world.openfoodfacts.org;
  worker-src 'self';
  manifest-src 'self';
  base-uri 'self';
  form-action 'self';
  frame-ancestors 'none';
  object-src 'none';
  upgrade-insecure-requests
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
```

`style-src 'self'` works with React, because React sets `style={…}` through the DOM API, which CSP allows.
Only `style=` attributes in HTML strings are blocked. If anything still needs inline styles after the
fallback fix, use `style-src 'self' 'unsafe-inline'` for now. That carries far less risk than inline scripts.

Landing page: same as above, but `connect-src 'self'`, its own script hash, and no `worker-src`.

## Rollout

1. Make the two code changes above (one PR).
2. Move hosting (one PR + DNS change). Keep the GitHub Pages deploy running.
3. Send the policy as `Content-Security-Policy-Report-Only` for about a week. Watch the browser console on
   iPhone Safari, Android Chrome and desktop for violations (installed PWA too). A reporting endpoint is
   optional: it would be either a third-party service or a small Supabase function, and the owner decides
   (no report should contain anything but the blocked URL and directive).
4. Switch to the enforcing header. Keep `frame-ancestors 'none'` and HSTS from day one.

## Decisions for the owner

- [ ] Option A, B or C (recommended: B, Cloudflare Pages)
- [ ] OK to move DNS to Cloudflare (all records copied first, including Resend's)
- [ ] Collect CSP reports? (none / small Supabase function / third-party service)
- [ ] How long to keep the GitHub Pages deploy for old installs (suggested: at least 6 months)
