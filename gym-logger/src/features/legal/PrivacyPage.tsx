import type { ReactNode } from 'react';
import { Page } from '../../components/ui';
import { getLang, t } from '../../i18n';

// Personvernerklæring. Hold innholdet i sync med README og landingssiden.
// Bør gjennomgås av noen med juridisk kompetanse før lansering.

export const PRIVACY_UPDATED = '2026-12-07';
const CONTROLLER = 'Adam Sommernes';
const CONTACT = 'adamsommernes@icloud.com';

interface Section {
  h: string;
  body: ReactNode;
}

const mail = (
  <a className="font-semibold text-accent-ink underline" href={`mailto:${CONTACT}`}>
    {CONTACT}
  </a>
);
const dt = (
  <a className="font-semibold text-accent-ink underline" href="https://www.datatilsynet.no" target="_blank" rel="noreferrer">
    Datatilsynet
  </a>
);

const NB: Section[] = [
  {
    h: 'Kort fortalt',
    body: (
      <ul>
        <li>
          RepGrade lagrer treningen din for at appen skal virke. Vi selger ikke data, viser ikke reklame og bruker ingen sporing eller
          analyseverktøy.
        </li>
        <li>
          Med en <b>lokal konto</b> ligger alt bare på telefonen din.
        </li>
        <li>
          Med en <b>sky-konto</b> lagres dataene også hos Supabase i EU, så de kan synkes mellom enheter. Kroppsvekt, høyde, fødselsår og
          kjønn sendes bare til skyen hvis du samtykker. Det samme gjelder kaloridagboka.
        </li>
        <li>
          <b>Kaloridagboka er valgfri.</b> Matvaretabellen søkes på telefonen. Søker du i Open Food Facts, får de søketeksten (ikke noe
          annet fra RepGrade). Det smarte kalorimålet regnes ut på telefonen.
        </li>
        <li>Du kan når som helst laste ned alt (JSON eller CSV) og slette kontoen.</li>
        <li>
          <b>Sosialt er valgfritt.</b> Velger du sosial konto, deler du profilen og øktene dine med andre RepGrade-brukere etter synligheten
          du velger. Kroppsvekten din deles aldri.
        </li>
      </ul>
    ),
  },
  {
    h: 'Behandlingsansvarlig',
    body: (
      <p>
        {CONTROLLER} er behandlingsansvarlig for personopplysningene i RepGrade. Kontakt: {mail}.
      </p>
    ),
  },
  {
    h: 'Hva vi lagrer',
    body: (
      <ul>
        <li>
          <b>Konto:</b> navn og e-postadresse. Passordet lagres aldri i klartekst: lokalt som en PBKDF2-hash, i skyen av Supabase Auth.
        </li>
        <li>
          <b>Profil:</b> profilfarge, treningsmål, erfaring og økter per uke. Valgfritt: kroppsvekt, høyde, fødselsår og kjønn.
        </li>
        <li>
          <b>Trening:</b> økter, øvelser, sets (vekt, reps, tid, distanse), rutiner, notater, egne øvelser og innstillinger.
        </li>
        <li>
          <b>Varsler (hvis du slår dem på):</b> push-adressen telefonen din får for varsler, og når pausen din slutter, med teksten i
          varselet (f.eks. neste sett).
        </li>
        <li>
          <b>Kroppsvekt-logg:</b> dato og vekt, hvis du fører den.
        </li>
        <li>
          <b>Kaloridagbok (hvis du slår den på):</b> matvarene du logger, med dato, måltid, mengde, kalorier og eventuelt protein,
          karbohydrater og fett, og dagsmålet ditt. Velger du smart mål, brukes også hverdagsaktiviteten du oppgir (sittende, litt aktiv
          eller aktiv) og om du vil gå ned, holde vekten eller bygge. Valget om du bruker kaloridagboka og målet lagres på telefonen.
        </li>
        <li>
          <b>Sosialt (bare med sosial konto):</b> visningsnavn, @brukernavn, appfarge, synlighet, om du har sagt at du er 16 år eller eldre,
          styrkenivået og poengene per løft (regnet ut på telefonen), øktene du deler, hvem du følger og blokkerer, reaksjoner,
          utfordringer, varsler og rapporter du sender.
        </li>
        <li>
          <b>Forsidebilder (hvis du legger til et):</b> bildet du tar eller velger til en økt. Det gjøres mindre og lagres på telefonen; GPS
          og andre opplysninger fra kameraet tas bort. Det lastes bare opp hvis du deler økta i Sosialt.
        </li>
      </ul>
    ),
  },
  {
    h: 'Kroppsdata er særlig beskyttet',
    body: (
      <p>
        Kroppsvekt (og høyde, fødselsår og kjønn sammen med den) og kaloridagboka kan regnes som helseopplysninger etter
        personvernforordningen (GDPR) artikkel 9. De brukes bare til å beregne styrkenivået og kalorimålet ditt og vise grafer og dagbok.
        Med en sky-konto lagres de i skyen bare hvis du krysser av for samtykke. Uten samtykke blir de liggende på telefonen. Du kan trekke
        samtykket under Profil → Rediger profil; da slettes kroppsvekt-loggen og kaloridagboka i skyen og feltene tømmes der, mens dataene
        blir på telefonen. Kaloridagboka deles aldri i Sosialt.
      </p>
    ),
  },
  {
    h: 'Sosialt: hva andre ser',
    body: (
      <ul>
        <li>Sosialt krever en konto på nett og slås på under Profil → Innstillinger → Kontotype. Med treningskonto deles ingenting.</li>
        <li>
          <b>Synlighet du velger selv:</b> <i>Privat</i>: bare følgere du godtar ser øktene og nivået ditt. <i>Ledertavler</i>: som Privat,
          men navnet og nivået ditt vises på ledertavlene. <i>Åpen</i>: alle innloggede RepGrade-brukere ser profilen og øktene dine, du
          vises i Oppdag, og folk kan følge deg uten å spørre. Under 16 år kan du bare velge Privat.
        </li>
        <li>
          <b>En delt økt</b> viser navnet på økta, tidspunkt, varighet, øvelsene med alle sets, rekorder, volum og nivået ditt etter økta.
          Notatene dine deles ikke. Du kan slå av deling for en økt eller fjerne den fra feeden når som helst.
        </li>
        <li>
          <b>Kroppsvekten din deles aldri</b>, heller ikke høyde, fødselsår eller kjønn. Styrkenivået regnes ut på telefonen, og bare
          resultatet deles. Løft der kroppsvekten er med i tallet (som pull-ups), brukes ikke i utfordringer, så kroppsvekten ikke kan
          regnes ut.
        </li>
        <li>
          <b>Forslag og navnesøk:</b> er du 16 år eller eldre, kan navnet, @brukernavnet og appfargen din vises for andre sosiale brukere i
          «Folk du kanskje kjenner», i Oppdag og i navnesøk, også når kontoen er privat. Vi foreslår først folk dere begge følger. Øktene og
          nivået ditt vises ikke før du godtar. Du kan slå av forslag under Profil → Vis meg i forslag (åpne kontoer vises alltid). Under 16
          år blir du aldri foreslått. Den som skriver hele brukernavnet ditt kan alltid finne navnet ditt.
        </li>
        <li>
          <b>Blokkering og rapportering:</b> blokkerer du noen, slutter dere å følge hverandre og den andre kan ikke finne deg. Rapporter
          leses bare av RepGrade (vi får beskjed på e-post) og brukes til å stoppe misbruk. Den du rapporterer, får ikke vite hvem som
          rapporterte.
        </li>
        <li>Bytter du til treningskonto, skjules den sosiale profilen og øktene for alle. Følgerne dine beholdes til du bytter tilbake.</li>
      </ul>
    ),
  },
  {
    h: 'Hvor dataene ligger',
    body: (
      <ul>
        <li>
          <b>På enheten:</b> i nettleserens lagring (IndexedDB) for denne appen.
        </li>
        <li>
          <b>I skyen (bare sky-konto):</b> hos Supabase, i et datasenter i EU (Stockholm, Sverige). Supabase er databehandler for oss og
          behandler data bare etter våre instrukser.
        </li>
        <li>
          <b>E-post</b> (bekreftelse av konto og tilbakestilling av passord) sendes via Resend, fra et datasenter i EU (Irland). Resend får
          bare e-postadressen din og selve e-posten, er databehandler for oss og bruker ikke dataene til noe annet.
        </li>
        <li>
          <b>Feilrapporter:</b> krasjer appen eller feiler synken, sendes en kort teknisk feilmelding til databasen vår hos Supabase i EU:
          appversjonen, feilmeldingen, hvor i appen det skjedde og type enhet og nettleser (f.eks. «iOS Safari»). Den inneholder ikke navn,
          e-post, bruker-id, brukernavn eller treningsdata (det vaskes bort før den sendes), brukes bare til å rette feil og slettes etter
          90 dager.
        </li>
        <li>
          <b>Nettsiden</b> leveres av GitHub Pages, som kan registrere IP-adresse i tekniske logger. Vi har ikke tilgang til disse loggene.
        </li>
        <li>
          <b>Pausevarsler:</b> slår du på varsler, lagres push-adressen og pausetidspunktet hos Supabase i EU. Når pausen er over, sendes
          varselet via push-tjenesten til telefonen eller nettleseren din (Apple for iPhone og Safari, Google for Android og Chrome, Mozilla
          for Firefox). Innholdet er kryptert, så push-tjenesten kan ikke lese det. Alarmen slettes når varselet er sendt, og push-adressen
          slettes når du sletter kontoen.
        </li>
        <li>
          <b>Utenfor EU/EØS:</b> dataene lagres i EU, men Supabase har kundestøtte og drift i USA og Singapore som i noen tilfeller kan få
          tilgang til dem, f.eks. når vi ber om hjelp. Resend og GitHub er amerikanske selskaper, og push-tjenestene over kan behandle data
          utenfor EØS. Slik overføring skjer med EUs standard personvernbestemmelser (standard contractual clauses) eller andre godkjente
          garantier.
        </li>
        <li>Delekort lages på telefonen og deles bare når du selv trykker «Del».</li>
        <li>
          <b>Matvaretabellen</b> (Mattilsynet) ligger i appen. Søk i den skjer på telefonen, og ingenting sendes noe sted.
        </li>
        <li>
          <b>Open Food Facts:</b> trykker du «Søk i Open Food Facts», sendes søketeksten (eller strekkoden) direkte fra telefonen til Open
          Food Facts, en ideell forening i Frankrike med en åpen matvaredatabase. Som ved alle oppslag på nett ser de også IP-adressen din
          og hvilken nettleser du bruker. Ingenting annet sendes fra RepGrade, og ingenting sendes før du trykker. Open Food Facts er selv
          ansvarlig for det de mottar; se personvernerklæringen deres på openfoodfacts.org.
        </li>
        <li>
          <b>Støtt RepGrade (Ko-fi):</b> gaver er frivillige og betales hos Ko-fi, ikke i appen. Ko-fi er selv ansvarlig for det du gir dem
          der; se personvernerklæringen deres på ko-fi.com. Fra Ko-fi lagrer vi bare beløp, valuta, tidspunkt og Ko-fi sin transaksjons-id,
          aldri navn, e-post eller melding. Appen viser bare månedens sum, aldri hvem som har gitt.
        </li>
        <li>
          <b>Strekkodeskanneren</b> bruker kameraet bare mens skannevinduet er åpent. Bildet behandles på telefonen og blir verken lagret
          eller sendt noe sted; bare tallet i strekkoden brukes, til oppslaget i Open Food Facts.
        </li>
        <li>
          <b>Smart kalorimål</b> regnes ut på telefonen fra vekt, høyde, fødselsår, kjønn, treningsdager og hverdagsaktivitet. Det er et
          anslag, ikke medisinske råd.
        </li>
        <li>
          <b>Forsidebilder</b> du deler, lagres hos Supabase i EU i en lukket lagringsplass. Bare du og de som kan se økta i feeden, kan se
          bildet. Fjerner du økta fra feeden eller bildet, slettes det i skyen.
        </li>
        <li>
          <b>Claude og ChatGPT (hvis du kobler til):</b> du kan selv gi en KI-assistent, f.eks. Claude (Anthropic) eller ChatGPT (OpenAI),
          tilgang til treningen din. Da sendes det assistenten spør om (økter, sett, rekorder, rutiner, profilen og kroppsvekten hvis du har
          samtykket til å lagre den i skyen) til den tjenesten, som behandler det etter sine egne vilkår. Kaloridagboka sendes ikke. Som
          standard kan assistenten bare lese. Slår du på «La assistenten legge til økter og rutiner» i appen, kan den også lage og endre
          rutiner og logge økter når du ber om det. Den kan aldri slette noe, og du kan koble den fra når som helst under Profil →
          Innstillinger.
        </li>
      </ul>
    ),
  },
  {
    h: 'Behandlingsgrunnlag',
    body: (
      <ul>
        <li>Treningsdata og konto: for å levere tjenesten du har bedt om (GDPR art. 6 nr. 1 b).</li>
        <li>Kroppsdata og kaloridagbok i skyen: ditt uttrykkelige samtykke (art. 9 nr. 2 a og art. 6 nr. 1 a).</li>
        <li>Søk i Open Food Facts: for å levere søket du ber om (art. 6 nr. 1 b).</li>
        <li>Pausevarsler: for å levere varslene du har slått på (art. 6 nr. 1 b).</li>
        <li>Deling i Sosialt, også forsidebilder: for å levere funksjonen du har valgt å slå på (art. 6 nr. 1 b).</li>
        <li>
          Kobling til Claude eller ChatGPT: for å levere tilkoblingen du selv ber om (art. 6 nr. 1 b). Endringer bare når du har slått det
          på. Kroppsvekten følger samtykket ditt (art. 9 nr. 2 a).
        </li>
        <li>Blokkering og rapporter: berettiget interesse i å holde appen trygg (art. 6 nr. 1 f).</li>
        <li>Feilrapporter: berettiget interesse i en app som virker (art. 6 nr. 1 f).</li>
      </ul>
    ),
  },
  {
    h: 'Hvor lenge',
    body: (
      <p>
        Til du sletter dem. «Slett konto» under Profil → Innstillinger sletter alt på enheten og i skyen, også alt sosialt (profil, delte
        økter, forsidebilder, følgere, reaksjoner og utfordringer). Eventuelle sikkerhetskopier hos Supabase slettes etter deres faste
        rutine.
      </p>
    ),
  },
  {
    h: 'Dine rettigheter',
    body: (
      <ul>
        <li>
          <b>Innsyn og dataportabilitet:</b> Profil → Innstillinger → Data og backup → last ned JSON eller CSV.
        </li>
        <li>
          <b>Retting:</b> rediger profil, økter og sets i appen.
        </li>
        <li>
          <b>Sletting:</b> slett enkeltøkter, eller hele kontoen under Profil → Innstillinger.
        </li>
        <li>
          <b>Trekke samtykke:</b> Profil → Rediger profil.
        </li>
        <li>
          Du kan også kontakte oss på {mail}, og du kan klage til {dt}.
        </li>
      </ul>
    ),
  },
  {
    h: 'Alder',
    body: (
      <p>
        Appen er beregnet for personer fra 13 år, og du bekrefter alderen når du lager konto. Kroppsdata og kaloridagbok lagres bare i skyen
        hvis du er 16 år eller eldre og samtykker. Under 16 år kan du bare ha privat sosial profil, og du vises ikke på ledertavler eller i
        Oppdag.
      </p>
    ),
  },
  {
    h: 'Endringer',
    body: (
      <p>
        Ved vesentlige endringer oppdaterer vi denne siden og datoen under. Sist oppdatert: 7. desember 2026 (pausevarsler, overføring
        utenfor EØS, aldersbekreftelse og nye menyveier). Se også{' '}
        <a className="font-semibold text-accent-ink underline" href="#/terms">
          vilkårene for bruk
        </a>
        .
      </p>
    ),
  },
];

const EN: Section[] = [
  {
    h: 'In short',
    body: (
      <ul>
        <li>RepGrade stores your training so the app can work. We do not sell data, show ads or use any tracking or analytics.</li>
        <li>
          With a <b>local account</b> everything stays on your phone.
        </li>
        <li>
          With a <b>cloud account</b> the data is also stored with Supabase in the EU so it can sync between devices. Bodyweight, height,
          year of birth and sex only go to the cloud if you consent. The same goes for the calorie diary.
        </li>
        <li>
          <b>The calorie diary is optional.</b> Matvaretabellen is searched on your phone. If you search Open Food Facts, they get the
          search text (nothing else from RepGrade). The smart calorie goal is worked out on your phone.
        </li>
        <li>You can download everything (JSON or CSV) and delete your account at any time.</li>
        <li>
          <b>Social is optional.</b> If you choose a social account, you share your profile and workouts with other RepGrade users according
          to the visibility you pick. Your bodyweight is never shared.
        </li>
      </ul>
    ),
  },
  {
    h: 'Data controller',
    body: (
      <p>
        {CONTROLLER} is the data controller for personal data in RepGrade. Contact: {mail}.
      </p>
    ),
  },
  {
    h: 'What we store',
    body: (
      <ul>
        <li>
          <b>Account:</b> name and email address. The password is never stored in plain text: locally as a PBKDF2 hash, in the cloud by
          Supabase Auth.
        </li>
        <li>
          <b>Profile:</b> profile colour, training goal, experience and workouts per week. Optional: bodyweight, height, year of birth and
          sex.
        </li>
        <li>
          <b>Training:</b> workouts, exercises, sets (weight, reps, time, distance), routines, notes, custom exercises and settings.
        </li>
        <li>
          <b>Notifications (if you turn them on):</b> the push address your phone gets for notifications, and when your rest ends, with the
          text of the notification (for example your next set).
        </li>
        <li>
          <b>Bodyweight log:</b> date and weight, if you keep one.
        </li>
        <li>
          <b>Calorie diary (if you turn it on):</b> the food you log, with date, meal, amount, calories and optionally protein,
          carbohydrates and fat, and your daily goal. If you choose a smart goal, the everyday activity you give (sitting, somewhat active
          or active) and whether you want to lose, maintain or gain are used too. Whether you use the calorie diary, and your goal, are
          stored on your phone.
        </li>
        <li>
          <b>Social (social accounts only):</b> display name, @username, app colour, visibility, whether you said you are 16 or older, your
          strength level and points per lift (calculated on your phone), the workouts you share, who you follow and block, reactions,
          challenges, notifications and reports you send.
        </li>
        <li>
          <b>Cover photos (if you add one):</b> the photo you take or pick for a workout. It is made smaller and stored on your phone; GPS
          and other camera details are removed. It is only uploaded if you share the workout in Social.
        </li>
      </ul>
    ),
  },
  {
    h: 'Body data gets extra protection',
    body: (
      <p>
        Bodyweight (and height, year of birth and sex together with it) and the calorie diary may count as health data under the GDPR,
        Article 9. They are only used to calculate your strength level and calorie goal and to show charts and your diary. With a cloud
        account they are stored in the cloud only if you tick the consent box. Without consent they stay on your phone. You can withdraw
        consent under Profile → Edit profile; the bodyweight log and calorie diary are then deleted from the cloud and the fields are
        cleared there, while the data stays on your phone. The calorie diary is never shared in Social.
      </p>
    ),
  },
  {
    h: 'Social: what others see',
    body: (
      <ul>
        <li>
          Social needs an online account and is turned on under Profile → Settings → Account type. With a training account nothing is
          shared.
        </li>
        <li>
          <b>Visibility you choose:</b> <i>Private</i>: only followers you accept see your workouts and level. <i>Leaderboards</i>: like
          Private, but your name and level show on the leaderboards. <i>Open</i>: every logged-in RepGrade user can see your profile and
          workouts, you show up in Discover, and people can follow you without asking. Under 16 you can only choose Private.
        </li>
        <li>
          <b>A shared workout</b> shows its name, time, duration, the exercises with every set, records, volume and your level after the
          workout. Your notes are not shared. You can turn off sharing for a workout or remove it from the feed at any time.
        </li>
        <li>
          <b>Your bodyweight is never shared</b>, nor your height, year of birth or sex. Your strength level is calculated on your phone and
          only the result is shared. Lifts where bodyweight is part of the number (such as pull-ups) are not used in challenges, so your
          bodyweight cannot be worked out.
        </li>
        <li>
          <b>Suggestions and name search:</b> if you are 16 or older, your name, @username and app colour can be shown to other social users
          in “People you may know”, in Discover and in name search, also when your account is private. We suggest people you both follow
          first. Your workouts and level stay hidden until you accept. You can turn off suggestions under Profile → Show me in suggestions
          (open accounts always show up). Under 16 you are never suggested. Anyone who types your full username can always find your name.
        </li>
        <li>
          <b>Blocking and reporting:</b> if you block someone, you stop following each other and they cannot find you. Reports are only read
          by RepGrade (we are notified by email) and are used to stop abuse. The person you report is not told who reported them.
        </li>
        <li>
          If you switch to a training account, your social profile and workouts are hidden from everyone. Your followers are kept until you
          switch back.
        </li>
      </ul>
    ),
  },
  {
    h: 'Where the data lives',
    body: (
      <ul>
        <li>
          <b>On the device:</b> in the browser storage (IndexedDB) for this app.
        </li>
        <li>
          <b>In the cloud (cloud accounts only):</b> with Supabase, in a data centre in the EU (Stockholm, Sweden). Supabase is our data
          processor and only processes data on our instructions.
        </li>
        <li>
          <b>Email</b> (account confirmation and password reset) is sent through Resend, from a data centre in the EU (Ireland). Resend only
          receives your email address and the email itself, is our data processor and does not use the data for anything else.
        </li>
        <li>
          <b>Error reports:</b> if the app crashes or sync fails, a short technical error message is sent to our database at Supabase in the
          EU: the app version, the error message, where in the app it happened and the type of device and browser (e.g. “iOS Safari”). It
          contains no name, email, user ID, username or training data (that is removed before it is sent), is only used to fix bugs and is
          deleted after 90 days.
        </li>
        <li>
          <b>The website</b> is served by GitHub Pages, which may record IP addresses in technical logs. We have no access to those logs.
        </li>
        <li>
          <b>Rest notifications:</b> if you turn on notifications, the push address and the time your rest ends are stored with Supabase in
          the EU. When the rest is over, the notification is sent through the push service for your phone or browser (Apple for iPhone and
          Safari, Google for Android and Chrome, Mozilla for Firefox). The content is encrypted, so the push service cannot read it. The
          alarm is deleted once the notification is sent, and the push address is deleted when you delete your account.
        </li>
        <li>
          <b>Outside the EU/EEA:</b> the data is stored in the EU, but Supabase has support and operations staff in the USA and Singapore
          who can in some cases access it, for example when we ask for help. Resend and GitHub are US companies, and the push services above
          may process data outside the EEA. Such transfers use the EU standard contractual clauses or other approved safeguards.
        </li>
        <li>Share cards are made on your phone and only shared when you tap “Share”.</li>
        <li>
          <b>Matvaretabellen</b> (Norwegian Food Safety Authority) is built into the app. Searching it happens on your phone, and nothing is
          sent anywhere.
        </li>
        <li>
          <b>Open Food Facts:</b> when you tap “Search Open Food Facts”, the search text (or barcode) is sent directly from your phone to
          Open Food Facts, a non-profit association in France with an open food database. As with any online request, they also see your IP
          address and which browser you use. Nothing else is sent from RepGrade, and nothing is sent until you tap. Open Food Facts is
          responsible for what it receives; see their privacy policy at openfoodfacts.org.
        </li>
        <li>
          <b>Support RepGrade (Ko-fi):</b> gifts are voluntary and paid on Ko-fi, not in the app. Ko-fi is responsible for what you give
          them there; see their privacy policy at ko-fi.com. From Ko-fi we store only the amount, currency, time and Ko-fi's transaction id,
          never names, emails or messages. The app shows only the month's total, never who gave.
        </li>
        <li>
          <b>The barcode scanner</b> only uses the camera while the scan window is open. The image is processed on your phone and is neither
          stored nor sent anywhere; only the number in the barcode is used, for the Open Food Facts lookup.
        </li>
        <li>
          <b>The smart calorie goal</b> is worked out on your phone from your weight, height, year of birth, sex, training days and everyday
          activity. It is an estimate, not medical advice.
        </li>
        <li>
          <b>Cover photos</b> you share are stored with Supabase in the EU in private storage. Only you and the people who can see the
          workout in the feed can see the photo. If you remove the workout from the feed, or the photo, it is deleted in the cloud.
        </li>
        <li>
          <b>Claude and ChatGPT (if you connect one):</b> you can give an AI assistant, such as Claude (Anthropic) or ChatGPT (OpenAI), read
          access to your training. What the assistant asks for (workouts, sets, records, routines, your profile, and your bodyweight if you
          consented to storing it in the cloud) is then sent to that service, which processes it under its own terms. The calorie diary is
          not sent. By default the assistant can only read. If you turn on “Let the assistant add workouts and routines” in the app, it can
          also create and change routines and log workouts when you ask. It can never delete anything, and you can disconnect it at any time
          under Profile → Settings.
        </li>
      </ul>
    ),
  },
  {
    h: 'Legal basis',
    body: (
      <ul>
        <li>Training data and account: to provide the service you asked for (GDPR Art. 6(1)(b)).</li>
        <li>Body data and the calorie diary in the cloud: your explicit consent (Art. 9(2)(a) and Art. 6(1)(a)).</li>
        <li>Searching Open Food Facts: to provide the search you ask for (Art. 6(1)(b)).</li>
        <li>Rest notifications: to provide the notifications you turned on (Art. 6(1)(b)).</li>
        <li>Sharing in Social, including cover photos: to provide the feature you chose to turn on (Art. 6(1)(b)).</li>
        <li>
          Connecting Claude or ChatGPT: to provide the connection you ask for (Art. 6(1)(b)). Changes only when you have turned them on.
          Your bodyweight follows your consent (Art. 9(2)(a)).
        </li>
        <li>Blocking and reports: legitimate interest in keeping the app safe (Art. 6(1)(f)).</li>
        <li>Error reports: legitimate interest in an app that works (Art. 6(1)(f)).</li>
      </ul>
    ),
  },
  {
    h: 'How long',
    body: (
      <p>
        Until you delete it. “Delete account” under Profile → Settings deletes everything on the device and in the cloud, including
        everything social (profile, shared workouts, cover photos, followers, reactions and challenges). Any Supabase backups are deleted on
        their regular schedule.
      </p>
    ),
  },
  {
    h: 'Your rights',
    body: (
      <ul>
        <li>
          <b>Access and portability:</b> Profile → Settings → Data and backup → download JSON or CSV.
        </li>
        <li>
          <b>Rectification:</b> edit your profile, workouts and sets in the app.
        </li>
        <li>
          <b>Erasure:</b> delete single workouts, or your whole account under Profile → Settings.
        </li>
        <li>
          <b>Withdraw consent:</b> Profile → Edit profile.
        </li>
        <li>
          You can also contact us at {mail}, and you can complain to {dt}, the Norwegian Data Protection Authority.
        </li>
      </ul>
    ),
  },
  {
    h: 'Age',
    body: (
      <p>
        The app is intended for people aged 13 and over, and you confirm your age when you create an account. Body data and the calorie
        diary are only stored in the cloud if you are 16 or older and consent. Under 16 you can only have a private social profile, and you
        are not shown on leaderboards or in Discover.
      </p>
    ),
  },
  {
    h: 'Changes',
    body: (
      <p>
        If we make significant changes, we update this page and the date below. Last updated: 7 December 2026 (rest notifications, transfers
        outside the EEA, age confirmation and new menu paths). See also the{' '}
        <a className="font-semibold text-accent-ink underline" href="#/terms">
          terms of use
        </a>
        .
      </p>
    ),
  },
];

/** Selve teksten, også brukt i et ark under oppstart (der rutene ikke er tilgjengelige). */
export function PrivacyContent() {
  const sections = getLang() === 'en' ? EN : NB;
  return (
    <article className="privacy flex flex-col gap-5 pb-8 text-[15px] leading-relaxed text-muted">
      <p className="text-sm text-faint">{t('Personvernerklæring for RepGrade', 'Privacy policy for RepGrade')}</p>
      {sections.map((s) => (
        <section key={s.h}>
          <h2 className="mb-1.5 text-lg font-bold text-ink">{s.h}</h2>
          {s.body}
        </section>
      ))}
    </article>
  );
}

export function PrivacyPage() {
  return (
    <Page title={t('Personvern', 'Privacy')} back>
      <PrivacyContent />
    </Page>
  );
}
