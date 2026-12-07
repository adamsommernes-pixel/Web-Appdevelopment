# RepGrade

> **Ikke endre kode på main.** Jobb på en gren fra `developing` og send pull request dit. Se [CONTRIBUTING.md](../CONTRIBUTING.md). / **Do not change code on main.** Work on a branch from `developing` and open pull requests there.

*Tidligere «Gym Logger». Mappen i repoet heter fortsatt `gym-logger/`, og databasen og gamle backupfiler fungerer som før.*

Treningsapp (PWA) for gymmen: velg øvelse, logg sets, reps og vekt, og følg fremgangen. Svart og grønt design, norsk og engelsk, virker uten nett.

> **English:** A gym-logging PWA. Pick an exercise, log sets, reps and weight, and follow your progress. Black and green design, works offline.
> - Available in **Norwegian and English**. Switch on the welcome page (NO / EN) or under Profile → Settings → Language. On first visit the app follows the browser language.
> - Built-in exercises have English names and how-to guides, and search finds them in both languages («squat» finds Knebøy).
> - **Muscles trained**: a front and back body figure on Home shows which muscle groups you have trained in the last 7 or 30 days. Secondary muscles count half a set. Tap a muscle for sets and the date you last trained it.
> - **Strength level**: ten levels from Newbie to Olympia, based on the heaviest weight you actually lifted (1–10 reps, no estimated 1RM) in the lifts that count (bench, squat, deadlift, overhead press, rows, pull-ups and variations; marked “Level” in the app) relative to bodyweight, with separate standards for men and women. Push, pull and legs are averaged. A new best lift pops up a record card, and a new overall level shows a full-screen «Level up». The level shows on Home and on its own page.
> - **Social** (1.3, cloud accounts): choose *Training* (the app as before) or *Social* under Profile → Account type. Social adds a tab with a feed of full workouts and kudos, following (Private, Leaderboards or Open), leaderboards, challenges and an in-app inbox. Bodyweight is never shared. On a social account History moves into Progress.
> - **RepGrade Coach** (2.0, valgfritt under Profil): lager dagens økt øverst på Hjem. Programmet velges etter mål, dager i uka og erfaring; vekt og reps følger dobbel progresjon (tyngre når alle reps er nådd, 10 % lettere etter to tunge økter), tilbehørsøvelser byttes hver 5. uke, og «Bytt for meg» i økta finner en lignende øvelse. Endringene vises med grunn og kan angres. Logikken ligger i `src/lib/coach.ts` (testet i `coach.test.ts`).
> - **Mapper for rutiner** (2.0): rutiner kan samles i mapper (`routines.folder`, migrasjon `020_routine_folder.sql`). Programmer legges i en mappe med programnavnet. Lukkede mapper huskes per enhet.
> - **Kaloridagbok** (2.0, valgfritt): velges i oppstarten, eller i et spørsmål én gang for eksisterende brukere (`CaloriesPrompt`), og kan endres under Profil (innstillingen `calories`). Når den er på, har Start-arket «Kalorier», som åpner kaloridagboka, og Hjem viser dagens kalorier. Søk er hovedveien; «Egendefinert» viser feltene for egen mat. Mat logges per lokal dag og måltid (`food_entries`, migrasjon `021_food_entries.sql`), med valgfrie makroer, mål per dag (lokal innstilling `foodGoal`) og «Spist før». Regnes som helsedata: synkes bare med samtykke, og hoppes over i synken til migrasjonen er kjørt (`OPTIONAL_TABLES` i `src/db/sync.ts`). Siden er `/food` (`src/features/food`). Matsøk: Matvaretabellen (Mattilsynet) ligger i appen (`src/data/matvaretabellen.json`, lages med `scripts/make-foods.mjs`, oppdateres hver høst; kilden oppgis i appen). Open Food Facts (ODbL) søkes på nett bare når brukeren trykker på knappen, og bare søketeksten sendes (`src/lib/foodSearch.ts`). Smart mål (`src/lib/calorieGoal.ts`, testet): Mifflin-St Jeor × hverdagsaktivitet + 0,05 per treningsdag, så −20 % (slankere, aldri under en trygg grense, ikke under 18 år), ±0 eller +10 % (bulk); protein 2,0 eller 1,8 g/kg. Regnes ut på nytt når vekten endres. «Mine egne mål» er alternativet. Strekkodeskanner (2.1, `src/features/food/BarcodeScanner.tsx`): nettleserens BarcodeDetector der den finnes, ellers ZXing (`@zxing/browser`, MIT) som lastes først ved trykk; kontrollsifferet sjekkes før oppslag, og bildet blir på telefonen.
> - **Vilkår** (`/terms`, `src/features/legal/TermsPage.tsx`) og personvernerklæringen er oppdatert 30.11.2026 for kaloridagbok, Open Food Facts og smart mål. Bør gjennomgås av noen med juridisk kompetanse.
> - **Share cards**: after a workout (or from History) share an image in four levels: Basic, Stats, Highlights (muscle figure, records, top sets) and Full workout, in story 9:16 or post 4:5.
> - Development: `npm install`, `npm run dev`, `npm test`, `npm run build && npm run e2e`.

## Funksjoner

**Konto og oppstart**
- Velkomstside første gang og etter utlogging.
- Registrering og innlogging med e-post og passord. Man kan bytte passord, logge ut og slette kontoen.
- Oppstart i fire steg: navn og farge, mål, økter per uke og erfaring, og til slutt enhet og kroppsvekt. Til slutt lages ferdige startrutiner etter mål og frekvens (Fullkropp A/B, Overkropp/Underkropp eller Push/Pull/Bein).
- Hver konto har sin egen database, så flere personer kan bruke samme enhet uten å se hverandres data.

**Språk**
- Norsk og engelsk. Bytt med NO / EN på velkomstsiden eller under Profil → Innstillinger → Språk. Første gang følger appen nettleserens språk.
- Øvelsesnavn og fremgangsmåter finnes på begge språk. Søket finner øvelser på begge, og egne øvelser beholder navnet du ga dem.
- Datoer og tall følger språket (desimalkomma på norsk, punktum på engelsk).

**Øvelsesbibliotek**
- **131 innebygde øvelser** fordelt på bryst, rygg, skuldre, biceps, triceps, underarmer, bein, rumpe, mage og kondisjon.
- **Fremgangsmåte for hver øvelse**, på norsk og engelsk:
  - steg for steg
  - tips
  - vanlige feil
  - hvilke muskler som jobber
  - nivå
- Fremgangsmåten åpnes med «i» i øvelsesvelgeren og på hvert øvelseskort i økta. Du trenger ikke forlate økta.
- **Øvelsestyper** med riktige felt:
  - vekt × reps
  - kroppsvekt (reps, med valgfri ekstra vekt)
  - tid (sekunder, med stoppeklokke: ✓ starter og stopper tidtakingen)
  - kondisjon (km og minutter)
- Rekorder følger typen: tyngste og 1RM, flest reps, lengst tid eller lengst distanse.
- **Egne øvelser** kan lages, redigeres og slettes, og slettingen kan angres.
- **Favoritter** (stjerne) vises først i velgeren.
- Nye innebygde øvelser legges automatisk inn i eksisterende kontoer.

**Trening**
- **Hjem**: ukemål som ring, streak i uker, ukas treningsdager, neste rutine og siste rekorder.
- **Startknapp** i midten av menyen: tom økt, rutine eller «Gjenta forrige».
- **Aktiv økt**:
  - forrige økt vises ved siden av hvert set
  - set-typer: vanlig, oppvarming, drop-set og til feil
  - notat per øvelse
  - platekalkulator
  - hold-inne-knapper for vekt og reps
  - fremdriftslinje
  - neste tomme sets får samme vekt når du fullfører et set
  - **progresjonsforslag**: nådde du mål-reps på alle sett sist, foreslås ett steg tyngre (+2,5 kg stang, +1 kg annet)
  - **oppvarming med ett trykk** for stangøvelser (40/60/80 %, avrundet til skivene dine)
  - **Enter-flyt**: Enter i vekt går til reps, og Enter i reps fullfører settet og går til neste
  - **skjermen holdes på** under økta (kan slås av)
  - **neste set er markert** («du er her») og rulles fram etter hvert fullførte set
  - **bytt øvelse** midt i økta, f.eks. når maskinen er opptatt
  - **hviletid huskes** per øvelse, og **notatet fra sist** vises som et forslag
- **Øvelsesvelger**:
  - velg flere øvelser på én gang
  - favoritter og «Nylig brukt» øverst, så alle øvelser gruppert på muskelgruppe med fargekode
  - filter for utstyr, og siste resultat ved hver øvelse
  - søket tåler at du skriver uten æ, ø og å («kneboy» finner Knebøy)
- **Angre**: sletting av set, øvelse, økt, rutine og kroppsvekt kan angres fra meldingen nederst på skjermen.
- **Hviletimer** starter når du huker av et set. Den viser en ring, har −15/+15, lyd og vibrasjon, og viser hvilket set som er det neste. Den teller riktig når skjermen er låst.
- **Oppsummering** etter økta: rekorder med konfetti, volum mot forrige gang og muskelgrupper. Har du endret en rutine-økt underveis, kan rutinen oppdateres.
- **Glemt å avslutte?** Hjem spør når en økt har stått åpen i over 3 timer, og du setter varigheten selv.
- **Logg tidligere økt**: registrer en økt i ettertid med dato og klokkeslett.

**Styrkenivå**
- Ti nivåer: Nybegynner, Rookie, Stamgjest, Gymrotte, Løfter, Sterk, Beist, Titan, Elite og Olympia.
- Regnes ut fra den tyngste vekten brukeren faktisk har løftet (arbeidssett med 1–10 reps, ingen beregnet 1RM) i løftene som teller (benk, knebøy, markløft, skulderpress, roing, pull-ups og varianter) delt på kroppsvekt, med egne standarder for menn og kvinner (snitt hvis kjønn ikke er valgt). Snittet av press, trekk og bein gir nivået.
- Disse løftene gir nivå (merket «Nivå» i appen): benkpress, skråbenk, smal benkpress, benk og skråbenk med manualer, militærpress; pull-ups (også med vekt), stangroing, nedtrekk, bicepscurl med manualer; knebøy, markløft, sumo- og trap bar-markløft, rumensk markløft, bulgarsk splittbøy, beinpress, hack squat og beinspark. Manualøvelser regnes per manual. Alt annet logges som vanlig, men teller ikke. Maskinløft (beinpress, hack squat, beinspark, nedtrekk) gir høyst Sterk og vises i egen seksjon. Et løft teller bare hvis det er trent de siste 30 dagene (ellers vises det grått); brukeren varsles en uke før, og kan markere løft de ikke trener lenger. Alle grafer og tall kan vises for 7 dager, 30 dager, 12 måneder eller et bestemt år.
- Testet mot realistiske løftere (`src/lib/strength.personas.test.ts`), mann 80 kg / kvinne 62 kg:

  | Løfter | Eksempel (tyngste løft benk / knebøy / markløft + trekk) | Nivå |
  |---|---|---|
  | Første måned | 40 / 50 / – + roing 40 | Nybegynner (9) |
  | 6 måneder | 65 / 90 / 110 + pull-ups +12,5 × 1 | Gymrotte (33) |
  | 2 år | 90 / 120 / 150 + pull-ups +25 × 1 | Sterk (52) |
  | Avansert | 120 / 160 / 200 + pull-ups +47,5 × 1 | Titan (71) |
  | Nasjonalt nivå | 160 / 210 / 240 + pull-ups +60 × 1 | Elite (84) |
  | Verdensklasse | 195 / 260 / 290 + pull-ups +82,5 × 1 | Olympia (97) |
  | Bare maskiner, enorme tall | beinpress 600, hip thrust 400 … | Beist (69, taket) |
  | Kvinne, 2 år | 50 / 85 / 105 + pull-ups +7,5 × 1 | Sterk (52) |
  | Kvinne, verdensklasse | 100 / 165 / 190 + pull-ups +50 × 1 | Olympia (92) |
- Nytt beste løft viser et rekordkort med animert poengsum; nytt totalnivå gir fullskjerm «Nivå opp» med konfetti.
- Merke med fremgang under hilsenen på Hjem, egen nivåside med stigen og hvert løft, og nivå per løft på øvelsessiden.

**Sosialt (1.3, bare konto på nett)**
- **Kontotype** under Profil: *Trening* (appen som før) eller *Sosial*. Sosial gir fanen Sosialt i stedet for Historikk, og Historikk flyttes inn under Fremgang. Bytter du tilbake til Trening, skjules den sosiale profilen (følgerne beholdes).
- **Sosial profil**: visningsnavn, @brukernavn (forslag fra navnet, sjekkes mens du skriver, reserverte og støtende navn stoppes), «Er du 16 år eller eldre?» og synlighet:
  - *Privat*: bare følgere du godtar ser øktene og nivået ditt. Finnes bare på hele brukernavnet.
  - *Ledertavler*: som Privat, men navn og nivå vises på ledertavlene (og du får se dem).
  - *Åpen*: alle innloggede ser deg, du vises i Oppdag, og følging skjer uten forespørsel.
  - Under 16 år: bare Privat. Ved oppstart velger du om øktene fra de siste 7 dagene skal deles, eller om du starter fra null.
- **Feed**: ferdige økter publiseres automatisk (hele økta med alle sets, rekorder og nivå; aldri kroppsvekt eller notater), oppdateres når de endres og forsvinner når de slettes. «Del i feeden» kan slås av per økt (på oppsummeringen og i historikken). Kudos 💪 🔥 👏 🏆, én per person.
- **Folk**: ett søkefelt (åpne kontoer på navn/brukernavn, alle på eksakt brukernavn), Oppdag (åpne kontoer, sist aktive først), forespørsler, følger/følgere, invitasjonslenke (`…/app/#/u/brukernavn`, husker lenken gjennom registreringen), blokkering og rapportering. Går du fra Åpen til strengere, spør appen om du vil beholde følgere du ikke følger tilbake.
- **Topp** (Ledertavler og Åpen): *Sterkest* (styrkenivå), *Fremgang* (nivåpoeng økt denne måneden) og *Flest økter* denne måneden, for alle eller bare dem du følger.
- **Utfordringer**: flest økter, mest volum, ukemål eller et løft (ikke pull-ups, siden kroppsvekten ville blitt synlig), 1 uke, 2 uker eller 1 måned. Bare gjensidige følgere og åpne kontoer du følger kan inviteres. Stillingen regnes ut av serveren fra delte økter.
- **Varsler** i appen: bjelle på Sosialt og merke i bunnmenyen (forespørsler, nye følgere, kudos, utfordringer). Ingen push-varsler ennå.

**Delekort**
- Etter en økt (og fra Historikk) kan du dele et bilde i fire nivåer: Enkel, Tall, Høydepunkter (muskelfigur, rekorder, toppsett) og Hele økta.
- Story 9:16 eller post 4:5. Deles via telefonens delemeny, eller lastes ned.

**Oversikt**
- **Trent kropp** på Hjem: en figur forfra og bakfra som farges etter hvor mange arbeidssett hver muskelgruppe har fått siste 7 eller 30 dager (1–3, 4–8, 9–15 og 16+ sets per uke). Sekundære muskler teller et halvt sett. Trykk på en muskel for antall sets og når den sist ble trent.
- **Historikk** som liste eller kalender. Du kan rette vekt og reps, og endre navn, dato og varighet på ferdige økter.
- **Fremgang**: volum og økter per uke (12 uker), fordeling på muskelgrupper og 1RM per øvelse.
- **Øvelsesside**: rekorder, graf (tyngste, 1RM, volum), prosenttabell for 1RM, historikk og egne notater.
- **Rutiner** kan dupliseres.
- **Kroppsvekt**: logg og graf.
- **Profil**: livstidstall, rediger profil, konto, innstillinger (enhet, hvile, stang og skiver, lyd og vibrasjon) og backup til JSON.

## To typer konto

| | Lokal konto | Sky-konto |
|---|---|---|
| Når | Appen er bygget uten Supabase-nøkler (bl.a. claude.ai-versjonen) | `VITE_SUPABASE_URL` og `VITE_SUPABASE_ANON_KEY` er satt |
| Lagring | Bare på enheten (IndexedDB) | Lokalt først, og synket til Supabase |
| Passord | PBKDF2-SHA256, 210 000 runder, tilfeldig salt | Supabase Auth |
| Glemt passord | Kan ikke tilbakestilles | Lenke på e-post |

Data fra versjon 1, fra før appen hadde kontoer, kan flyttes inn i den første kontoen som lages på enheten. Appen spør om det under oppstarten.

## Utvikling

```bash
cd gym-logger
npm install
npm run dev        # http://localhost:5173
npm test           # enhetstester (Vitest)
npm run build
npm run e2e        # ende-til-ende i iPhone-visning (Playwright + Chromium)
ARTIFACT=1 npx vite build   # versjon for claude.ai (dist-artifact/)
```

Teknologi: React 19, TypeScript, Vite, Tailwind CSS 4, Dexie (IndexedDB), Recharts, vite-plugin-pwa, Supabase, Inter og Space Grotesk (pakket med appen).

## Publisering (GitHub Pages)

1. I GitHub: **Settings → Pages → Source: GitHub Actions**.
2. Workflowen `.github/workflows/gym-logger-pages.yml` bygger og publiserer når `gym-logger/` endres på repoets standardgren. Den kan også startes manuelt under **Actions**.
3. Nettstedet bygges med `npm run build:site` (til `dist-site/`):
   - **Landingsside** på norsk i roten (`/`) og på engelsk under `/en/`, begge laget fra malen `landing/index.html` (ren HTML; hver tekst har en `<span data-nb>` og en `<span data-en>`) av `scripts/landing.mjs`. Hver side har egen tittel, beskrivelse, JSON-LD og hreflang-lenker, og begge står i `sitemap.xml`. Språkvelgeren er lenker; besøkende med en nettleser på det andre språket får et lite hint, ingen omdirigering.
   - **Appen** på `https://<brukernavn>.github.io/<repo>/app/` (installerbar PWA, virker offline).
4. Sjekk nettstedet lokalt med `npm run build:site && npm run site:check` (landingsside, lenker, manifest, ikoner og offline).
5. Nye skjermbilder til manifestet og landingssiden: `npm run build && npm run screenshots` (lager en demokonto og skriver `public/screenshots/*-nb.webp` / `*-en.webp`).

**Sjekker før publisering (CI):** `.github/workflows/gym-logger-ci.yml` kjører typesjekk (`tsc -b`), enhetstester, bygg og databasetester (`scripts/test-db.sh` mot Postgres på runneren) på hver pull request og push til andre grener. Publiseringen på standardgrenen kjører de samme sjekkene først og stopper om noe feiler. Hele brukerflyten (`npm run e2e`) kjøres hver natt og for hånd (`gym-logger-e2e.yml`). Dependabot foreslår oppdateringer av npm-pakker og Actions hver uke.

PWA-detaljer: manifest med ikoner, snarvei «Start økt» og skjermbilder (rikere installasjonsdialog på Android), knappen «Installer appen» der nettleseren støtter det, og «Ny versjon klar – Oppdater» i stedet for automatisk omlasting midt i en økt. claude.ai-lenken kan ikke installeres eller brukes offline; bruk GitHub Pages-adressen til det.

Slik installeres den på telefonen:
- **iPhone**: Safari → Del → «Legg til på Hjem-skjerm».
- **Android**: Chrome → meny → «Installer app».

## Kontoer på nett med Supabase

Når appen bygges med Supabase-nøkler, lagres alle kontoer og all trening på nett og synkes mellom enheter. Telefonen beholder en kopi, så appen virker også uten dekning.

1. Lag en gratis konto på [supabase.com](https://supabase.com) → **New project**. Navn `repgrade`, et sterkt databasepassord (ta vare på det), og region **North EU (Stockholm)** (det sier personvernerklæringen, og produksjonen ligger der).
2. **SQL Editor → New query**: lim inn hele `supabase/setup.sql` og trykk **Run**. Filen er trygg å kjøre flere ganger. (Den lages fra `supabase/migrations/` med `node scripts/make-setup-sql.mjs`.)
3. **Authentication → Sign In / Providers → Email**: slå av **Confirm email** foreløpig. Supabase sin innebygde e-post sender bare noen få e-poster i timen; slå det på igjen når du har koblet til en egen e-posttjeneste (f.eks. Resend) under **Authentication → Emails → SMTP**.
4. **Authentication → URL Configuration**: sett **Site URL** til appens adresse, f.eks. `https://adamsommernes-pixel.github.io/Web-Appdevelopment/app/`.
5. **Project Settings → API Keys**: kopier **Project URL** og **Publishable key** (eller den eldre `anon`-nøkkelen).
6. GitHub → repoet → **Settings → Secrets and variables → Actions → New repository secret**:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = Publishable key
7. GitHub → **Actions** → «RepGrade → GitHub Pages» → **Run workflow**. Når den er grønn, er kontoene på nett.

Lokalt utviklingsoppsett: legg de samme to verdiene i `.env.local` (se `.env.example`).

Den publiserbare nøkkelen er laget for å ligge i nettleseren. Row Level Security sørger for at hver bruker bare ser og endrer egne rader (testet mot Postgres 16). Synken skriver alt lokalt først; når det er nett, sendes endringene og nye hentes. Ved konflikt vinner siste endring. Feil i oppsettet (f.eks. at setup.sql ikke er kjørt) vises med en forståelig melding under Profil → Synk nå.

**Konflikter (siste endring vinner):** hver rad har `updated_at` (satt av enheten) og `server_updated_at` (satt av serveren, brukes bare til «hent alt siden sist»). Når en rad hentes, erstatter den den lokale hvis den lokale ikke har usendte endringer, eller hvis den hentede er nyere (`src/db/merge.ts`). Telefoner med klokka langt fram kunne vunnet for alltid; derfor kappes `updated_at` til nå + 5 minutter både når appen sender og på serveren (`018_clamp_updated_at.sql`, med serverens klokke). Klokker som går bak taper bare mot nyere endringer. Slettede rader er «gravsteiner» (`deleted = 1`) og ryddes ikke automatisk: en opprydding må vente til alle enheter har hentet slettingen, så den er ikke laget ennå.

**Før det kommer ekte brukere:** godta databehandleravtalen (DPA) i Supabase, og slå på e-postbekreftelse med egen e-posttjeneste.

## Eget domene: repgrade.app

Appen ligger på **https://repgrade.app/app/** (landingssiden på https://repgrade.app/). Domenet er kjøpt hos Namecheap.

1. GitHub → repoet → **Settings → Secrets and variables → Actions → Variables**: `SITE_DOMAIN` = `repgrade.app`. Workflowen bygger da med landingssiden på `/`, appen på `/app/` og en `CNAME`-fil.
2. Namecheap → **Domain List → Manage → Advanced DNS**: slett parkeringspostene, og legg inn fire `A Record` for Host `@` til `185.199.108.153`, `185.199.109.153`, `185.199.110.153` og `185.199.111.153`, og en `CNAME Record` for Host `www` til `adamsommernes-pixel.github.io.`
3. GitHub → **Settings → Pages → Custom domain**: `repgrade.app`, vent på grønn hake, kryss av **Enforce HTTPS** (`.app` virker bare med HTTPS).
4. Kjør workflowen på nytt (Actions → «RepGrade → GitHub Pages» → Run workflow).
5. Supabase → **Authentication → URL Configuration**: **Site URL** = `https://repgrade.app/app/`, og legg til `https://repgrade.app/app/**` under **Redirect URLs** (behold den gamle til alle har flyttet).

Den gamle adressen (`adamsommernes-pixel.github.io/Web-Appdevelopment/`) sender videre til domenet. Installerte apper som fortsatt åpner den gamle adressen fra nettleserens lager, viser «RepGrade har flyttet» med lenke og backup (data på enheten hører til adressen). På den nye adressen vises «Vi er live på repgrade.app» én gang.

## Struktur

```
src/
  features/share  delekort (canvas)
  i18n/        språk: t('norsk', 'english'), valgt språk og locale
  auth/        innlogging: lokal og Supabase bak samme grensesnitt, passord-hashing
  db/          Dexie-skjema (én database per konto), datafunksjoner, maler, synk, backup, v1-migrering
  lib/         1RM, PR, statistikk (ukemål, streak), platekalkulator, formatering, innstillinger
  components/  knapper, kort, ark, stepper, ring, avatar, kalender, grafer, platekalkulator, kroppskart
  features/    welcome, auth, onboarding, home, workout, summary, history, progress,
               exercise, bodyweight, routines, profile
supabase/      SQL-migreringer
tests/         e2e-skript (Playwright)
```

## Sosialt: oppsett og drift

Alt sosialt ligger i `supabase/migrations/012_social.sql` (tabeller, sikkerhetsregler og funksjonene appen kaller). Venner leser aldri de private treningstabellene; appen legger en kopi av hver delt økt i `activities`. Alle regler for hvem som ser hva går gjennom databasefunksjonen `can_see()`, og følging, blokkering og utfordringer endres bare via funksjoner, så reglene ikke kan omgås fra appen.

**Ta det i bruk (én gang):** kjør hele `012_social.sql` i Supabase → SQL Editor (trygt å kjøre flere ganger) **før** appen med Sosialt publiseres. Appen sender kolonnen `profiles.social`, og en database uten den avviser synken.

**Forslag (1.4):** `013_suggestions.sql` legger til «Folk du kanskje kjenner» (`suggestions()`, felles venner først), lar private kontoer på 16+ finnes i navnesøk (bare navn, @brukernavn og farge), kolonnen `social_profiles.suggestable` («Vis meg i forslag») og `follow_counts()`. Kjør den på samme måte før 1.4 publiseres. Uten den viser appen bare ingen forslag; resten virker.

**Ledertavler som ikke kan jukses (015):** `015_strength_integrity.sql` gjør at serveren aldri tar nivå og poeng fra telefonen. `score` og `tier_index` regnes ut på serveren fra poengene per løft; et løft teller bare om det finnes i en delt økt de siste 30 dagene, kan ikke gi mer enn det tyngste delte settet tillater (for en person på 45 kg, de rauseste standardene), og kan stige høyst 10 poeng per døgn. «Fremgang» bruker serverens egen poenghistorikk (`score_history`). Kroppsvekten forlater fortsatt aldri telefonen. Formelen og løftlista i SQL holdes lik appen av `src/lib/strengthSql.test.ts` og `supabase/tests/fixtures/score-from-ratio.json`. Den falske varianten (`src/social/fake.ts`, brukt i e2e) stoler fortsatt på telefonen.

**Ledertavler for mange brukere (019):** `019_board_aggregates.sql` lar *Flest økter* og *Fremgang* lese små månedstabeller (`activity_months`, `score_months`) som triggere holder oppdatert, i stedet for å telle økter og slå opp poeng for hver profil. Månedene er UTC; appen ber om lokal midnatt den 1., og tavla retter for timene imellom. Andre tidspunkter regnes som før. Bygger på 015. Ytelsestest med 10 000 brukere og 400 000 økter: `BENCH=1 npm run test:db` (økter 436 → 45 ms, fremgang 101 → 36 ms lokalt).

**Id-er per bruker (017, to faser):** primærnøkkelen i de synkede tabellene er `(user_id, id)`, og appen sender med `on conflict (user_id, id)`. I fase 1 (`017_user_scoped_keys.sql`) er `id` fortsatt unik i hele tabellen (indeksen `<tabell>_id_key`), så eldre app-versjoner virker, og synken reparerer kollisjoner som før (rekey/ownId). Fase 2 (`supabase/pending/drop_global_id_keys.sql`) kjøres når alle har oppdatert: da kan to brukere ha samme id. Flytt fila til `migrations/` når den er kjørt.

**Faktisk løft i utfordringer (1.4):** `014_heaviest.sql` gjør at «Først til målet» og «Størst fremgang» regnes fra den tyngste vekten som faktisk ble løftet (minst 1 rep, ikke oppvarming, ikke kroppsvekt), hentet fra settene i de delte øktene. Kjør den sammen med 013.

**Rapporter** lagres i tabellen `reports` og kan bare leses i Supabase-dashbordet (Table Editor → `reports`, eller SQL Editor):

```sql
select r.created_at, rp.handle as fra, tp.handle as gjelder, r.reason, r.activity_id
from public.reports r
left join public.social_profiles rp on rp.user_id = r.reporter
left join public.social_profiles tp on tp.user_id = r.target
order by r.created_at desc;
```

Skjul en profil som bryter reglene: `update public.profiles set social = 0 where user_id = '<id>';` (den sosiale profilen skjules for alle). Slett kontoen helt under Authentication → Users.

**Tester:**
- `npm run test:db`: migrasjonene og sikkerhetsreglene mot en midlertidig lokal Postgres (krever Postgres installert), med testbrukere på alle nivåer.
- `npm test`: blant annet en falsk Sosialt-variant (`src/social/fake.ts`) med de samme reglene, som e2e-testene bruker.
- Komponenttester (`*.test.tsx`, jsdom + Testing Library) for økta, settradene, hvilenedtellingen og innlogging/registrering. Hjelpere i `src/test/render.tsx`.
- `npm run lint` (ESLint, `react-hooks/exhaustive-deps` er en feil) og `npm run format` / `npm run format:check` (Prettier). Begge kjøres i CI.
- `STAGING_SUPABASE_URL=… STAGING_SUPABASE_KEY=<publishable key> npm run test:staging`: den ekte koden mot et eget staging-prosjekt (lager og sletter testkontoer). Krever «Confirm email» slått av i staging.

## Navn og varemerke (sjekk før lansering)

Navnet **RepGrade** ble valgt etter et søk i App Store, Google Play og på nettet (november 2026): ingen app med det navnet ble funnet. Nisjen «rangert styrketrening» har flere apper (Liftoff – Ranked Gym Workouts, IronRank, WeLift), derfor ble navn med «rank» droppet.

Ikke sjekket ennå (gjør dette selv før lansering, det tar noen minutter):

- **Domener:** søk etter `repgrade.com`, `repgrade.app` og `repgrade.no` hos en registrar, eller på [norid.no](https://www.norid.no/no/domenenavn/sok/) for .no.
- **Brukernavn:** `instagram.com/repgrade` og `tiktok.com/@repgrade`.
- **Varemerke:** søk «RepGrade» i [TMview](https://www.tmdn.org/tmview/) (EU og mange land) og i [Patentstyrets søk](https://search.patentstyret.no/), klasse 9 (programvare) og 41 (trening). Ved treff som ligner, eller før du bruker penger på merkevaren, bør du spørre en varemerkerådgiver.

## Personvern (GDPR)

- Personvernerklæringen ligger i appen under `/privacy` (`src/features/legal/PrivacyPage.tsx`), på norsk og engelsk, og lenkes fra velkomstsiden, registreringen, Profil og landingssiden. Behandlingsansvarlig: Adam Sommernes.
- Kroppsvekt, høyde, fødselsår og kjønn behandles som mulige helseopplysninger (art. 9). Med sky-konto sendes de bare til Supabase etter uttrykkelig samtykke (avkrysning i oppstarten og under Rediger profil). Uten samtykke hoppes kroppsvekt-loggen over i synken og feltene sendes tomme (`src/db/consent.ts`). Trekkes samtykket, slettes kroppsvekt-loggen i skyen.
- Ingen analyse, reklame eller sporingscookies.
- Feilrapporter (016): krasj, uventede feil og synkfeil sendes til `client_errors` uten bruker-id, e-post, navn, brukernavn eller treningsdata (`src/lib/errorReport.ts` vasker meldingen og gjør ruten generell). Slettes etter 90 dager. Beskrevet i personvernerklæringen.

## Moderering (rapporter)

Når noen rapporterer en bruker eller en økt, lagres rapporten i `public.reports` (brukere kan bare legge inn, ikke lese), og en trigger kaller Edge-funksjonen `report-alert`, som sender deg en e-post via Resend.

**Oppsett (én gang):**
1. Supabase → **Edge Functions → Secrets**: `RESEND_API_KEY` (en Resend-nøkkel med «Sending access»), `REPORT_ALERT_TO` (e-posten din) og `REPORT_ALERT_SECRET` (en lang tilfeldig streng).
2. Deploy funksjonen: `supabase functions deploy report-alert --no-verify-jwt` (eller lim inn `supabase/functions/report-alert/index.ts` som ny funksjon «report-alert» i dashbordet, med «Verify JWT» av).
3. SQL Editor: `select vault.create_secret('https://<prosjekt>.supabase.co/functions/v1/report-alert', 'report_alert_url'); select vault.create_secret('<samme REPORT_ALERT_SECRET>', 'report_alert_secret');`
4. Test: legg inn en rapport i appen; e-posten kommer innen et minutt. Feiler varselet, lagres rapporten likevel (se Edge Functions → Logs).

**Behandling:** åpne `supabase/admin/moderation.sql` i SQL Editor. Se åpne rapporter, se økta som ble rapportert, fjern en økt eller hele den sosiale profilen ved behov, og marker rapporten som `resolved` eller `dismissed` med et notat. Gjentatt misbruk: slett kontoen under Authentication → Users. Samme fil viser de vanligste feilene fra appen (`client_errors`).
- **Før lansering:** få erklæringen gjennomgått av noen med juridisk kompetanse, og inngå databehandleravtale (DPA) med Supabase (de har en standard DPA i dashbordet).

## Versjonsnummer

Appen viser «Versjon 1.0.0 (bygg 42 · a1b2c3d)» nederst i Profil:

- **1.0.0** står i `package.json`. Øk det ved hver utgivelse: siste tall for småfikser (1.0.1), midterste for nye funksjoner (1.1.0).
- **Bygg** er GitHub Actions sitt løpenummer og commit-ID, så hver publisering har sitt eget, unike nummer automatisk. Lokalt står det «lokal».

## Tredjepartsinnhold

- **Kroppskartet** er tegnet for RepGrade i `src/components/bodymap/anatomy.ts`: bare venstre halvdel er beskrevet og speiles om midtlinja, og punktene glattes til myke former i `BodyMap.tsx`.
- **3D-demoene** (de 12 store løftene) er laget her: en mannekeng tegnet med [three.js](https://threejs.org) (MIT-lisens). Bevegelsene står i `src/features/exercise/demo3d/moves.ts`; knær og albuer regnes ut med invers kinematikk i `rig.ts`, og `moves.test.ts` sjekker at hendene holder stanga, føttene står i gulvet og leddvinklene er normale. Etter endringer: `npm run demo:stills` lager stillbildene som vises uten WebGL, og `node scripts/demo/shots.mjs <mappe>` tar bilder av alle demoene til visuell sjekk.

## Varsel når pausen er over (låst skjerm)

Nettleseren stopper appen når skjermen låses, så lyd og vibrasjon fra appen selv virker ikke da. I stedet sender serveren et varsel (web push) når pausen er over. Telefonen spiller lyd og vibrerer etter sine egne innstillinger for varsler. Det krever konto på nett, og på iPhone at appen er lagt på Hjem-skjermen (iOS 16.4+). Brukeren slår det på under Profil → «Varsel når pausen er over».

Oppsett (én gang, ca. 10 minutter):

1. **Lag nøkler** på din egen maskin: `npx web-push generate-vapid-keys`. Du får en offentlig og en privat nøkkel.
2. **GitHub:** Settings → Secrets and variables → Actions → **Variables** → ny variabel `VITE_VAPID_PUBLIC_KEY` = den offentlige nøkkelen (den er ikke hemmelig).
3. **Supabase → Edge Functions → Secrets:** legg inn `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (f.eks. `mailto:deg@eksempel.no`) og `CRON_SECRET` (en lang tilfeldig tekst du finner på).
4. **Deploy funksjonen** (navnet kan bli noe annet enn `rest-alarms` i editoren; bruk da det navnet i adressen i steg 5) (Supabase CLI): `supabase functions deploy rest-alarms --no-verify-jwt --project-ref <prosjekt-id>`. Eller i Supabase → Edge Functions → «Deploy a new function»: kall den `rest-alarms`, lim inn `supabase/functions/rest-alarms/index.ts`, legg til en fil til som heter `handler.ts` med innholdet fra `supabase/functions/rest-alarms/handler.ts`, og slå av «Verify JWT». Mangler en hemmelighet, svarer funksjonen med 500 og navnet på det som mangler (se Logs). Mislykkede sendinger telles i svaret (`failed`) og logges uten innholdet i varselet.
5. **Supabase → SQL Editor**, kjør (bytt ut verdiene):
   ```sql
   select vault.create_secret('https://<prosjekt-id>.supabase.co/functions/v1/rest-alarms', 'rest_alarm_url');
   select vault.create_secret('<samme CRON_SECRET som i steg 3>', 'rest_alarm_secret');
   ```
6. Kjør så `supabase/migrations/010_push.sql` i SQL Editor (lager tabellene og jobben som sjekker hvert 5. sekund).
7. Publiser appen på nytt (merge til main), så bygget får den offentlige nøkkelen.

**Oppdatering i 1.2 (én gang):** kjør `supabase/migrations/011_push_device.sql` i SQL Editor og lim inn den nye koden fra `supabase/functions/rest-alarms/` (`index.ts` og `handler.ts`) i funksjonen din (heter den noe annet, f.eks. `quick-worker`, bruk den). Da går varselet bare til telefonen som startet pausen. Appen virker også før dette (varselet går da til alle enhetene dine).

Sjekk: slå på varselet i Profil, start en økt, fullfør et set og lås telefonen. Når pausen er over, kommer «Pausen er over – Benkpress – neste set». Funksjonens logg i Supabase viser `{"alarms":1,"sent":1}`.

## Ny versjon med «Nytt i denne versjonen»

1. Øk `version` i `package.json` (f.eks. 1.1.0 → 1.2.0, eller 1.1.1 for småfikser).
2. Sett samme versjon i `public/whats-new.json` og skriv 3–7 punkter (`nb`, `en`, valgfritt `icon` fra `src/components/Icon.tsx`).
3. Merge til main.

Har brukeren appen åpen, vises nyhetene i fullskjerm med «Oppdater nå» / «Senere». Oppdaterte appen seg uten at de så skjermen, vises listen én gang med «Fortsett» neste gang de åpner appen. Nye brukere får den ikke. En test stopper bygget hvis versjonene i de to filene ikke er like.
