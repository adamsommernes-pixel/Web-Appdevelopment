# RepGrade-koblingen for Claude og ChatGPT / The RepGrade connector for Claude and ChatGPT

Brukere kan koble Claude, ChatGPT eller en annen KI-assistent til RepGrade og spørre om sin egen trening
(«Hvordan har knebøyen min utviklet seg?», «Lag et program ut fra det jeg har trent»). Koblingen er en
**MCP-server** (Model Context Protocol) som kjører som Supabase Edge Function. Den **bare leser**.

Users can connect Claude, ChatGPT or another AI assistant to RepGrade and ask about their own training. The connector
is a read-only **MCP server** running as a Supabase Edge Function.

## Slik henger det sammen / How it fits together

1. Brukeren legger inn adressen `https://<prosjekt>.supabase.co/functions/v1/mcp` i Claude eller ChatGPT
   (adressen står i appen under Profil → Innstillinger → Claude og ChatGPT).
2. Assistenten spør serveren uten nøkkel og får `401` med lenke til `/.well-known/oauth-protected-resource`.
   Der står det at innloggingen skjer hos **Supabase Auth** (`https://<prosjekt>.supabase.co/auth/v1`).
3. Assistenten registrerer seg selv (dynamisk klientregistrering) og sender brukeren til Supabase Auth, som sender
   brukeren videre til appen med `?authorization_id=…`.
4. Appen (`src/features/connect/OAuthConsent.tsx`) ber brukeren logge inn og viser «Gi Claude tilgang til RepGrade?».
   Tillat/Avbryt sender brukeren tilbake til assistenten.
5. Assistenten bruker tilgangsnøkkelen mot MCP-serveren. Serveren sjekker nøkkelen hos Supabase Auth på hver
   forespørsel og leser med brukerens egen nøkkel, så **RLS** («own rows») gjelder som i appen.

Brukeren ser og fjerner tilkoblede apper under Profil → Innstillinger → Claude og ChatGPT («Koble fra»).

## Filer / Files

| Fil | Hva |
|---|---|
| `supabase/functions/mcp/handler.ts` | Protokollen (JSON-RPC over HTTP, uten økter) og verktøyene. Testes i `src/lib/mcp.test.ts`. |
| `supabase/functions/mcp/index.ts` | Kobler handler.ts til Supabase: sjekker nøkkelen og leser tabellene. |
| `supabase/functions/mcp/exercises.ts` | Navnene på de innebygde øvelsene (de synkes ikke). **Generert:** `npx tsx scripts/make-mcp-exercises.ts` etter endringer i øvelsesbiblioteket. Testen feiler hvis fila er gammel. |
| `src/features/connect/` | Samtykkesiden, profilseksjonen og håndteringen av `authorization_id`. |

## Verktøy / Tools (alle bare leser / all read-only)

`get_overview`, `list_workouts`, `get_workout`, `get_exercise_history`, `get_personal_records`, `list_routines`,
`get_bodyweight`, `search_exercises`. Vekter er alltid i kg. Kroppsvekt finnes bare i skyen for brukere som har
samtykket (`src/db/consent.ts`), så koblingen kan ikke se den ellers. Kaloridagboka er ikke med.

## Oppsett i Supabase (gjøres én gang, av Adam) / One-time setup in Supabase

> Sjekk navnene i Supabase-dashboardet: OAuth-serveren var ny da dette ble skrevet, og menyene kan ha endret seg.
> Docs: https://supabase.com/docs/guides/auth/oauth-server

1. **Migrasjoner først:** 022 og 023 må være kjørt i produksjon (funksjonen leser `incline`, `routine_exercises.notes` og `sets.stats`).
2. **Asymmetriske signeringsnøkler:** Authentication → Signing Keys / JWT Keys. Bytt til en asymmetrisk nøkkel
   (ES256/RS256) hvis prosjektet fortsatt bruker den gamle delte hemmeligheten. Appen og de andre funksjonene
   virker som før.
3. **Slå på OAuth-serveren:** Authentication → OAuth Server:
   - Enable OAuth server: **på**
   - Authorization path: **`/app/`** (Site URL er `https://repgrade.app`, så Supabase sender brukeren til
     `https://repgrade.app/app/?authorization_id=…`. Står Site URL til noe annet, juster slik at adressen blir den samme.)
   - Allow dynamic client registration: **på** (Claude og ChatGPT registrerer seg selv)
4. **Deploy funksjonen:**
   ```bash
   supabase functions deploy mcp --no-verify-jwt --project-ref gozsresvphewrciyfisb
   ```
   `--no-verify-jwt` trengs fordi assistenten først spør uten nøkkel for å finne innloggingen. Funksjonen sjekker
   nøkkelen selv. Ingen hemmeligheter trengs (`SUPABASE_URL` og `SUPABASE_ANON_KEY` finnes fra før).
5. **Test:** legg inn `https://gozsresvphewrciyfisb.supabase.co/functions/v1/mcp` som custom connector i Claude
   (Settings → Connectors → Add custom connector), logg inn og trykk Tillat. Spør «Hva trente jeg sist?».

Funksjonen kan også nås via eget domene (f.eks. `https://mcp.repgrade.app`): sett da hemmeligheten `MCP_PUBLIC_URL`
til den adressen, så metadataene peker riktig.

## Personvern / Privacy

Når brukeren selv kobler til en assistent, sendes svarene fra verktøyene til Anthropic (Claude) eller OpenAI
(ChatGPT) og behandles etter deres vilkår. Personvernerklæringen (`/privacy`) bør nevne dette før funksjonen
slås på. **Ikke endret ennå: trenger Adams godkjenning.**

When a user connects an assistant, tool results go to Anthropic or OpenAI under their terms. The privacy policy should
say so before the feature is switched on. Not changed yet: needs Adam's approval.
