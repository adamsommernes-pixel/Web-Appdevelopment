# Støtt RepGrade med Ko-fi: oppsett steg for steg

Appen (2.7.0) viser en «Støtt RepGrade»-bar under Profil. Den viser månedens utgifter
og hvor mye brukerne har gitt via Ko-fi. **Baren er skjult til du har satt Ko-fi-lenken i databasen (steg 5)**,
så appen kan publiseres før Ko-fi er klar.

Slik henger det sammen:

```
Ko-fi (noen gir)  →  webhook  →  Edge Function «kofi-webhook»  →  public.support_payments
                                                                       ↓
Appen  ←  support_status() (bare månedens summer og Ko-fi-lenken)  ←  public.support_settings (utgiftene dine)
```

Vi lagrer bare beløp, valuta, tidspunkt og Ko-fi sin transaksjons-id. Navn, e-post og melding fra giveren
leses aldri ut av Ko-fi-dataene.

## 1. Lag Ko-fi-siden

1. Gå til https://ko-fi.com og trykk **Sign up**. Bruk gjerne en e-post som hører til RepGrade.
2. Velg brukernavn, for eksempel `repgrade`. Siden blir da `https://ko-fi.com/repgrade`.
3. Koble utbetaling under **Settings → Payments**: **Stripe** (kort, Apple Pay, Google Pay) og/eller **PayPal**.
   Stripe ber om bankkonto og legitimasjon. Ko-fi tar 0 % på gaver; Stripe og PayPal tar sitt gebyr (ca. 3 %).
4. Ko-fi tilbyr ikke NOK (sjekket desember 2026), så RepGrade-siden står i USD. Appen regner om med en omtrentlig
   fast kurs (10,8 kr per dollar, i `supabase/functions/kofi-webhook/handler.ts`). Kronebeløpet er derfor et anslag.
5. Skriv en kort tekst på siden. Forslag:
   - **Norsk:** «RepGrade er gratis, uten reklame og uten abonnement. Det koster litt å drive (server og domene).
     Vil du hjelpe, kan du gi et frivillig bidrag her. Du får ingenting ekstra, og ingenting i appen låses.»
   - **English:** “RepGrade is free, with no ads and no subscription. Running it costs a little (server and domain).
     If you want to help, you can chip in here. You get nothing extra, and nothing in the app gets locked.”
6. Slå av eller la være å bruke Ko-fi Shop og Commissions. Bare **Donation** og **Subscription** (fast månedlig
   støtte) telles i appen.

## 2. Legg inn databasen (migrasjon 028)

Supabase → prosjektet ditt → **SQL Editor** → **New query**. Lim inn hele `supabase/migrations/028_support.sql`
og trykk **Run**. Den er trygg å kjøre flere ganger.

## 3. Hent nøkkelen fra Ko-fi

På Ko-fi: **Settings → API** (eller https://ko-fi.com/manage/webhooks). Åpne **Advanced** og kopier
**Verification Token**. Ikke legg den i kode, dokumenter eller chat.

## 4. Legg ut Edge Function-en

Fra mappen `gym-logger/` på maskinen din (med Supabase CLI innlogget):

```bash
supabase secrets set KOFI_VERIFICATION_TOKEN=<lim inn token> --project-ref gozsresvphewrciyfisb
supabase functions deploy kofi-webhook --no-verify-jwt --project-ref gozsresvphewrciyfisb
```

`--no-verify-jwt` trengs fordi Ko-fi ikke har en Supabase-nøkkel. Funksjonen sjekker i stedet Ko-fi sin token.

Tilbake på Ko-fi sin webhook-side: lim inn denne adressen under **Webhook URL** og trykk **Update**:

```
https://gozsresvphewrciyfisb.supabase.co/functions/v1/kofi-webhook
```

## 5. Sett utgiftene og lenken

SQL Editor (bytt tallet med det driften faktisk koster i måneden, i kroner):

```sql
update public.support_settings
set monthly_costs_nok = 300, kofi_url = 'https://ko-fi.com/repgrade', updated_at = now();
```

Nå vises baren i appen (etter at 2.7.0 er publisert). Endre tallet når kostnadene endrer seg, for eksempel når du
går over til Supabase Pro.

## 6. Test

1. Trykk **Send Single Donation Test** på Ko-fi sin webhook-side.
2. Sjekk i SQL Editor at den kom inn:
   ```sql
   select * from public.support_payments order by received_at desc limit 5;
   ```
3. Slett testbetalingen, ellers telles den med i måneden:
   ```sql
   delete from public.support_payments where kofi_transaction_id = '<id fra raden over>';
   ```
4. Ser du ingenting: Supabase → **Edge Functions → kofi-webhook → Logs**. «bad token» betyr at nøkkelen i
   steg 3–4 ikke stemmer.

## Greit å vite

- Baren viser bare inneværende måned (norsk tid) og nullstilles den 1. i hver måned.
- Ko-fi sender samme betaling på nytt hvis funksjonen ikke svarer. Den telles bare én gang.
- Alle betalinger: `select * from public.support_payments order by received_at;`
- Skjule baren for alle igjen: `update public.support_settings set kofi_url = null;`
- **Skatt og MVA:** gaver til noe du driver er trolig skattepliktig inntekt, og MVA-registrering gjelder først over
  50 000 kr i omsetning. Dette er generell informasjon, ikke råd fra regnskapsfører. Sjekk med en før pengene
  begynner å komme inn.
