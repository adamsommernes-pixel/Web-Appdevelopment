# Context for the next Claude session

Read this together with `CLAUDE.md` (branch rules, always) and `CONTRIBUTING.md` (code rules). Last updated: 1 December 2026.

## The owner and how to work with them

- The owner is Adam. He writes in English in chat; the app is Norwegian first, with English alongside.
- He tests on his phone, so **screenshots are the best way to show results**. Take them with Playwright at iPhone size, seeded with realistic data (see "Screenshots" below), and send them.
- He likes a minimalist, calm look. Black and white, with his chosen colour only on records and completed sets.
- **Always ask before:** adding third-party services or libraries, changing the privacy policy or terms, dropping or renaming database columns, sending anything to users (push, email), or merging.
- **Branches** (see `CLAUDE.md`): work on a new branch from `developing`, and open pull requests to `developing`. Only merge when Adam says "merge". Only move `developing` → main when he says publish or merge to main. Never touch main or `stable` directly.
- **Every user-visible change** bumps the version in `gym-logger/package.json` (and the lock file) and adds a "What's new" entry in `gym-logger/public/whats-new.json` (Norwegian and English), in the same pull request. A new feature bumps the minor version; fixes only bump the patch version.

## The product

- **What it is:** RepGrade, a PWA strength-training log that installs from the browser. Live at https://repgrade.app: the landing page in Norwegian at `/` and English at `/en/`, and the app at `/app/`. It has real users (about 14 accounts as of 1 Dec 2026).
- **Live version:** 2.1.0. Version 2.1.1 (an iOS database reconnect fix) is in pull request #59 to `developing`, not merged yet.
- **Features:**
  - workout logging, offline first
  - strength level: 10 tiers from push/pull/legs lifts relative to bodyweight
  - Social (opt-in): feed, follows, leaderboards, challenges
  - RepGrade Coach (opt-in): automatic program with progression, plus a `/coach` page to see and reorder days
  - routine folders
  - calorie diary (opt-in):
    - Matvaretabellen bundled on the device, Open Food Facts only on tap, barcode scanner
    - smart calorie goal (Mifflin-St Jeor: lean, maintain or bulk) or your own goals
  - privacy policy (`/privacy`) and terms (`/terms`), in Norwegian and English

## Code map (`gym-logger/`)

- **Stack:** React 19, TypeScript, Vite, Tailwind 4 (tokens in `src/index.css`), Dexie (IndexedDB) and Supabase.
- **Local database and sync:**
  - The local database is `src/db/dexie.ts`. A new schema version needs a frozen copy in `src/db/upgrade.test.ts`.
  - Sync is `src/db/sync.ts`, which sends full rows. The server must have a new column before the app sends it.
  - `food_entries` is an optional table: sync skips it if it's missing on the server.
- **Health consent (`src/db/consent.ts`):** bodyweight, height, birth year, sex and the calorie diary only go to the cloud with consent.
- **iOS database reconnect:** `src/db/connection.ts` (pull request #59).
- **Feature folders (`src/features/`):** `coach`, `food`, `social`, `progress`, `level`, `workout`, `routines`, `legal`.
- **Pure, tested logic:** `src/lib/coach.ts`, `src/lib/calorieGoal.ts`, `src/lib/foodSearch.ts`, `src/lib/strength.ts`.
- **Database migrations:** `supabase/migrations/` (001–021). Never edit one that has been applied. Add a new numbered file, then run `node scripts/make-setup-sql.mjs`.
- **Website:** `landing/index.html` (bilingual template) and `landing/404.html`, built by `scripts/build-site.mjs`. The site screenshots come from `scripts/screenshots.mjs` (`ONLY=food` makes a subset).

## Tests (run before every pull request, from `gym-logger/`)

- `npm test`: unit tests (about 371)
- `npm run lint` and `npm run format:check`
- `npm run test:db`: migrations and security rules on a temporary Postgres
- `npm run build && npm run e2e`: full browser run, about 85 screenshots in `tests/screens/`. Takes about 6 minutes.
- `npm run visual`: compares against `tests/visual/baseline/`. Use `npm run visual -- --update` only for intended changes, and look at the images first.
- **On GitHub:** the required checks are `app` and `db` on every pull request. `source` must pass for pull requests into main, and only allows ones from `developing` or `stable`.

## Supabase

- **Production:** project `gozsresvphewrciyfisb` (region eu-north-1).
  - Migrations 001–021 are applied; 020 and 021 were applied with the MCP tool.
  - Edge functions:
    - `quick-worker`: rest-timer push notifications. Its source is in `supabase/functions/rest-alarms`.
    - `report-alert`
    - `announce`: a one-off push broadcast that requires the stored cron secret. It's deployed but **not in the repo**.
- **Staging:** project `zpklluiuexcjjirgcukz`. It's outdated: migrations 015 and later aren't applied.
- **Error reports:** `public.client_errors` (cleaned of personal data, deleted after 90 days). Check it when users report bugs.

## Screenshots with realistic data

The scratchpad script from the previous session isn't saved. The approach: sign up a local account in Playwright, then import a demo backup through Profile → Data og backup → "Velg fil å importere". The backup holds about 5 months of push/pull/legs workouts, bodyweight entries and today's meals. For Social, set `localStorage['repgrade-social-fake'] = '1'` and put friends and posted workouts into `localStorage['repgrade-fake-social']`. Its format is in `src/social/fake.ts`, and `tests/e2e.mjs` has examples.

## Open items

1. **Pull request #59** (iOS reconnect, 2.1.1) is waiting for Adam to merge it to `developing` and then publish. Afterwards, check that the iOS errors "without an in-progress transaction" and "Transaction aborted" stop appearing in `client_errors`.
2. **Barcode scanner:** not yet tested with a real camera on iPhone and Android.
3. **Privacy policy:** it says the cloud data is in Frankfurt, but production is in eu-north-1 (Stockholm). Correct it with Adam's approval.
4. **Legal review:** the privacy policy and terms haven't been reviewed by a lawyer (`gym-logger/docs/LEGAL_TODO.md`).
5. **CSP:** the security header is planned in `gym-logger/docs/HOSTING_CSP.md` but not active.
6. **Exercise names:** some built-in exercises show English names in the Norwegian app ("Leg press", "Incline dumbbell press", "Bulgarian split squat").
7. **`announce` function:** consider adding it to `supabase/functions/` in the repo.
8. **Old pull requests:** #44 (ad video, waiting for release assets) and the Dependabot pull requests #46, #48 and #58 target main. Dependabot now targets `developing`.
9. **Leaked-password protection** was dropped: it needs a paid Supabase plan.
10. **Claude/ChatGPT connector (MCP):** the code is in `gym-logger/supabase/functions/mcp` and `src/features/connect`. It is not live until Adam turns on the Supabase OAuth server and deploys the function; the steps are in `gym-logger/docs/AI_CONNECTOR.md`. The Profile section stays hidden until then. The privacy policy needs a line about it, which needs Adam's approval.
11. **Workout cover photos:** stored on the device, and uploaded to the private Storage bucket `workout-photos` only when the workout is shared to the feed (migration `024_workout_photos.sql`; only those who can see the activity can read the photo). Until Adam runs migration 024 in production, uploading fails quietly and workouts are shared without the photo. The privacy policy should mention that shared workouts can include a photo; that needs Adam's approval.
12. **Støtt RepGrade (2.7.0):** bar only in Profile (Adam decided 2026-12-07: not on Home), showing the month's costs against Ko-fi gifts. Migration `028_support.sql`, Edge Function `kofi-webhook` (stores only amount, currency, time, transaction id). Hidden until `support_settings.kofi_url` is set. Setup steps for Adam: `gym-logger/docs/KOFI.md`. Tests/screenshots use localStorage `repgrade-support-fake`.
