# Renaming the GitHub account, repo and folder: plan

Status: **proposal, owner decides**. Nothing has been renamed. (Review task 14.)

Kort på norsk: Ikke gi nytt navn til GitHub-brukeren eller repoet ennå. Begge deler gjør at den gamle
adressen `adamsommernes-pixel.github.io/Web-Appdevelopment/` slutter å virke, og gamle installasjoner som
ikke har flyttet til repgrade.app mister appen. Etter et brukernavnbytte kan i tillegg hvem som helst ta det
gamle navnet og publisere en side på den gamle adressen, som da får tilgang til dataene som ligger lagret i
nettleseren der. Gjør det først når nesten ingen bruker den gamle adressen, og ta da det gamle brukernavnet
selv med en gang.

## What we'd rename

| Today | Proposed | Why |
|---|---|---|
| GitHub user `adamsommernes-pixel` | `repgrade` (or an organization `repgrade`) | looks more trustworthy on links, releases and the privacy policy |
| Repo `Web-Appdevelopment` | `repgrade` | same |
| Folder `gym-logger/` | `app/` (or keep) | the folder name is only seen by developers; lowest value, most churn |

## What breaks, and what GitHub redirects

| Thing | After **repo** rename | After **user** rename |
|---|---|---|
| `github.com/<old>/<repo>` web pages, `git clone`/`push` | redirected | redirected, **until someone claims the old username** |
| Release downloads (the ad video, `src/lib/media.ts`) | redirected | redirected until the old name is claimed; update `MEDIA_BASE` anyway |
| `repgrade.app` (custom domain on Pages) | keeps working (re-check Settings → Pages → custom domain) | keeps working (same) |
| `adamsommernes-pixel.github.io/Web-Appdevelopment/…` | **stops redirecting** (the project path changes) | **stops working**: `github.io` sites are not redirected after a username change |
| Old home-screen installs and their local data on that origin | broken until users open repgrade.app | broken, and **the origin can be taken over** (see below) |
| Supabase "Site URL" and redirect URLs | unchanged if they use repgrade.app | same |
| GitHub Actions secrets, Pages settings, Dependabot | move with the repo | move with the repo |

### The takeover risk with a username change

After a username change, the old name is free for anyone to register. Whoever takes
`adamsommernes-pixel` can publish `adamsommernes-pixel.github.io/Web-Appdevelopment/`. Browsers treat that
as the **same origin** our old installs used, so their page could read what the old app version left in
IndexedDB/localStorage on that origin: local accounts, workouts, bodyweight and a Supabase session. That's
health data, so this is the main reason to wait.

## Recommended order

1. **Now: do nothing.** Keep showing the "we've moved to repgrade.app" notice in old installs (already in the
   app since the domain change), and keep the GitHub Pages deploy running.
2. **Measure without tracking:** the app already knows its own origin. If wanted, a later version can add one
   anonymous counter (no user id, no data) of launches on the old origin, but the owner decided against
   measurement for now (task 15), so we judge by support messages and time instead.
3. **When few or no users are left on the old origin (suggested: 6+ months):**
   - Rename the repo first (`Web-Appdevelopment` → `repgrade`). Update `MEDIA_BASE` in `src/lib/media.ts`
     and the README links in the same PR.
   - Then, if still wanted, rename the user, or better, **create an organization `repgrade` and transfer the
     repo to it**, keeping `adamsommernes-pixel` as your personal account. Transferring keeps the old username
     owned by you, so nobody else can claim it, and avoids the takeover risk entirely.
   - If you do rename the user: **immediately register a new free account with the old name**
     (`adamsommernes-pixel`) and publish a tiny Pages site there that only redirects to `repgrade.app`. That
     keeps the origin in your hands.
4. **Folder `gym-logger/` → `app/`:** optional and independent. It needs every path in the workflows, README,
   scripts and `vite.config.ts` updated in one PR, and nothing user-facing changes. Only worth doing together
   with a bigger restructure.

## Private repo option

You can make the repo private to hide the code, but on a free personal account:

- **GitHub Pages from a private repo needs a paid plan** (GitHub Pro or an organization on Team). Without it,
  the site, including repgrade.app, goes offline. Moving hosting to Cloudflare Pages (see `HOSTING_CSP.md`)
  avoids this.
- **Release assets in a private repo are not public**, so the ad video would stop loading. It would have
  to move elsewhere first, for example the Cloudflare Pages site itself or Cloudflare R2.
- **Actions minutes** become limited (2,000 min/month on the free plan). Current CI plus deploys fit
  comfortably, but the nightly e2e run counts too.

Making it private is reversible, but every point above must be handled first, or the live app breaks.

## Decisions for the owner

- [ ] Rename at all? If yes: repo only, user, or organization + transfer (recommended)
- [ ] When (suggested: 6+ months after the domain move, judged by support messages)
- [ ] Rename the `gym-logger/` folder: yes / no (suggested: no, for now)
- [ ] Private repo: yes / no (needs hosting and video moved off GitHub first)
