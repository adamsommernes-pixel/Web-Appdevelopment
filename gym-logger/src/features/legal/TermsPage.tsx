import type { ReactNode } from 'react';
import { Page } from '../../components/ui';
import { getLang, t } from '../../i18n';

// Vilkår for bruk av RepGrade. Hold i sync med personvernerklæringen (PrivacyPage.tsx) og landingssiden.
// Bør gjennomgås av noen med juridisk kompetanse før lansering.
// Terms of use. Keep in sync with the privacy policy and the landing page.

export const TERMS_UPDATED = '2026-11-30';
const OWNER = 'Adam Sommernes';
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
const privacy = (label: string) => (
  <a className="font-semibold text-accent-ink underline" href="#/privacy">
    {label}
  </a>
);

const NB: Section[] = [
  {
    h: 'Om RepGrade',
    body: (
      <p>
        RepGrade er en gratis treningsapp laget og drevet av {OWNER} i Norge («vi»). Disse vilkårene gjelder når du bruker appen og
        nettsiden. Ved å lage en konto eller bruke appen godtar du dem. Hvordan vi behandler personopplysninger står i{' '}
        {privacy('personvernerklæringen')}. Spørsmål: {mail}.
      </p>
    ),
  },
  {
    h: 'Alder',
    body: (
      <p>
        Du må være minst 13 år for å bruke RepGrade. Er du under 18, bør du snakke med en forelder eller foresatt før du bruker appen. Under
        16 år kan du bare ha privat sosial profil.
      </p>
    ),
  },
  {
    h: 'Kontoen din',
    body: (
      <ul>
        <li>Kontoen er personlig. Hold passordet for deg selv, og si fra til oss hvis du tror noen andre har brukt den.</li>
        <li>Gi riktige opplysninger, og ikke utgi deg for å være noen andre.</li>
        <li>
          Du kan slette kontoen når som helst under Profil → Innstillinger. Da slettes dataene dine som beskrevet i personvernerklæringen.
        </li>
      </ul>
    ),
  },
  {
    h: 'Helse, trening og kosthold',
    body: (
      <ul>
        <li>
          <b>RepGrade gir ikke medisinske råd.</b> Styrkenivå, progresjonsforslag, RepGrade Coach og kalorimål er beregnede anslag ment som
          hjelp, ikke som behandling eller faglig veiledning for deg personlig.
        </li>
        <li>
          Du trener på eget ansvar. Bruk god teknikk, øk gradvis, og stopp ved smerte, svimmelhet eller ubehag. Har du en sykdom eller
          skade, er gravid eller er usikker, snakk med lege eller fysioterapeut før du begynner.
        </li>
        <li>
          Kaloridagboka og det smarte kalorimålet er valgfrie. Har du eller tror du at du har en spiseforstyrrelse, bør du ikke telle
          kalorier uten oppfølging. Snakk med fastlegen din, eller kontakt ROS – Rådgivning om spiseforstyrrelser (ros.no).
        </li>
        <li>Under 18 år regner appen ikke ut et kaloriunderskudd.</li>
      </ul>
    ),
  },
  {
    h: 'Matdata fra andre',
    body: (
      <p>
        Næringsinnhold kommer fra Matvaretabellen (Mattilsynet) og Open Food Facts (en åpen database der hvem som helst kan bidra, lisens
        ODbL). Vi kontrollerer ikke tallene og kan ikke garantere at de er riktige eller oppdaterte. Sjekk emballasjen hvis det er viktig
        for deg, for eksempel ved allergi.
      </p>
    ),
  },
  {
    h: 'Sosialt: regler for oppførsel',
    body: (
      <>
        <p>Sosialt er valgfritt. Når du bruker det, skal du ikke:</p>
        <ul>
          <li>trakassere, true, mobbe eller henge ut andre, eller dele hatefulle, seksuelle eller ulovlige ting,</li>
          <li>utgi deg for å være en annen person, eller bruke andres navn eller bilde uten lov,</li>
          <li>logge oppdiktede løft for å vinne ledertavler eller utfordringer, eller jukse på andre måter,</li>
          <li>sende spam, reklame eller lenker til svindel,</li>
          <li>prøve å få tilgang til andres kontoer eller data, eller angripe eller overbelaste tjenesten.</li>
        </ul>
        <p className="mt-2">
          Du kan rapportere og blokkere andre i appen. Bryter du reglene, kan vi skjule eller fjerne innhold, ta deg av ledertavler, slå av
          Sosialt for kontoen din eller stenge kontoen. Ved alvorlige brudd kan vi gjøre det uten forvarsel.
        </p>
      </>
    ),
  },
  {
    h: 'Innholdet ditt',
    body: (
      <p>
        Treningsdataene og det du skriver er ditt. Du gir oss rett til å lagre, behandle og vise det så langt det trengs for å levere appen,
        og til å vise det du deler i Sosialt til andre brukere etter synligheten du har valgt. Retten gjelder bare for å drive RepGrade og
        slutter når du sletter innholdet eller kontoen. Du kan når som helst laste ned dataene dine under Profil → Innstillinger → Data og
        backup.
      </p>
    ),
  },
  {
    h: 'Tjenesten',
    body: (
      <ul>
        <li>
          RepGrade er gratis og leveres «som den er». Vi gjør vårt beste for at den virker og at dataene dine er trygge, men kan ikke love
          at den alltid er tilgjengelig eller uten feil.
        </li>
        <li>
          Vi kan endre, legge til eller fjerne funksjoner. Skulle vi legge ned tjenesten, sier vi fra i god tid så du kan laste ned dataene
          dine.
        </li>
        <li>
          Ta gjerne backup av og til (Profil → Innstillinger → Data og backup), særlig med en lokal konto, der dataene bare ligger på
          telefonen.
        </li>
      </ul>
    ),
  },
  {
    h: 'Ansvar',
    body: (
      <p>
        Så langt loven tillater det, er vi ikke ansvarlige for indirekte tap, for skader som følge av trening eller kosthold, eller for tap
        av data som skyldes forhold utenfor vår kontroll. Ingenting i disse vilkårene begrenser rettigheter du har etter ufravikelig lov,
        for eksempel som forbruker.
      </p>
    ),
  },
  {
    h: 'Endringer i vilkårene',
    body: (
      <p>
        Endrer vi vilkårene vesentlig, sier vi fra i appen før endringene gjelder. Bruker du appen etter det, godtar du de nye vilkårene.
        Vil du ikke det, kan du laste ned dataene dine og slette kontoen.
      </p>
    ),
  },
  {
    h: 'Lov og tvister',
    body: (
      <p>
        Norsk lov gjelder. Er du misfornøyd, ta kontakt på {mail} først, så prøver vi å finne en løsning. Som forbruker kan du også få hjelp
        av Forbrukerrådet. Tvister som ikke løses, avgjøres av norske domstoler.
      </p>
    ),
  },
  {
    h: 'Sist oppdatert',
    body: <p>30. november 2026.</p>,
  },
];

const EN: Section[] = [
  {
    h: 'About RepGrade',
    body: (
      <p>
        RepGrade is a free training app made and run by {OWNER} in Norway (“we”). These terms apply when you use the app and the website. By
        creating an account or using the app you accept them. How we handle personal data is described in the {privacy('privacy policy')}.
        Questions: {mail}.
      </p>
    ),
  },
  {
    h: 'Age',
    body: (
      <p>
        You must be at least 13 to use RepGrade. If you are under 18, you should talk to a parent or guardian before using the app. Under 16
        you can only have a private social profile.
      </p>
    ),
  },
  {
    h: 'Your account',
    body: (
      <ul>
        <li>Your account is personal. Keep your password to yourself, and tell us if you think someone else has used it.</li>
        <li>Give correct information, and do not pretend to be someone else.</li>
        <li>
          You can delete your account at any time under Profile → Settings. Your data is then deleted as described in the privacy policy.
        </li>
      </ul>
    ),
  },
  {
    h: 'Health, training and diet',
    body: (
      <ul>
        <li>
          <b>RepGrade does not give medical advice.</b> Strength levels, progression suggestions, RepGrade Coach and calorie goals are
          calculated estimates meant to help, not treatment or professional guidance for you personally.
        </li>
        <li>
          You train at your own risk. Use good technique, progress gradually, and stop if you feel pain, dizziness or discomfort. If you
          have an illness or injury, are pregnant or are unsure, talk to a doctor or physiotherapist before you start.
        </li>
        <li>
          The calorie diary and smart calorie goal are optional. If you have, or think you may have, an eating disorder, you should not
          count calories without support. Talk to your doctor, or in Norway contact ROS – Rådgivning om spiseforstyrrelser (ros.no).
        </li>
        <li>Under 18 the app does not work out a calorie deficit.</li>
      </ul>
    ),
  },
  {
    h: 'Food data from others',
    body: (
      <p>
        Nutrition values come from Matvaretabellen (Norwegian Food Safety Authority) and Open Food Facts (an open database anyone can
        contribute to, licensed under ODbL). We do not check the numbers and cannot guarantee that they are correct or up to date. Check the
        packaging if it matters to you, for example with allergies.
      </p>
    ),
  },
  {
    h: 'Social: rules of conduct',
    body: (
      <>
        <p>Social is optional. When you use it, you must not:</p>
        <ul>
          <li>harass, threaten, bully or shame others, or share hateful, sexual or illegal content,</li>
          <li>pretend to be another person, or use someone else’s name or picture without permission,</li>
          <li>log made-up lifts to win leaderboards or challenges, or cheat in other ways,</li>
          <li>send spam, ads or links to scams,</li>
          <li>try to access other people’s accounts or data, or attack or overload the service.</li>
        </ul>
        <p className="mt-2">
          You can report and block others in the app. If you break the rules, we may hide or remove content, take you off leaderboards, turn
          off Social for your account or close your account. For serious breaches we may do so without notice.
        </p>
      </>
    ),
  },
  {
    h: 'Your content',
    body: (
      <p>
        Your training data and what you write are yours. You give us the right to store, process and show it as far as needed to provide the
        app, and to show what you share in Social to other users according to the visibility you chose. This right is only for running
        RepGrade and ends when you delete the content or your account. You can download your data at any time under Profile → Settings →
        Data and backup.
      </p>
    ),
  },
  {
    h: 'The service',
    body: (
      <ul>
        <li>
          RepGrade is free and provided “as is”. We do our best to keep it working and your data safe, but cannot promise it is always
          available or free of errors.
        </li>
        <li>
          We may change, add or remove features. Should we shut the service down, we will tell you in good time so you can download your
          data.
        </li>
        <li>
          Take a backup now and then (Profile → Settings → Data and backup), especially with a local account, where your data is only on
          your phone.
        </li>
      </ul>
    ),
  },
  {
    h: 'Liability',
    body: (
      <p>
        As far as the law allows, we are not liable for indirect losses, for injuries resulting from training or diet, or for data loss
        caused by things outside our control. Nothing in these terms limits rights you have under mandatory law, for example as a consumer.
      </p>
    ),
  },
  {
    h: 'Changes to the terms',
    body: (
      <p>
        If we change the terms significantly, we will tell you in the app before the changes apply. If you keep using the app after that,
        you accept the new terms. If you do not, you can download your data and delete your account.
      </p>
    ),
  },
  {
    h: 'Law and disputes',
    body: (
      <p>
        Norwegian law applies. If you are unhappy, contact us at {mail} first and we will try to find a solution. As a consumer you can also
        get help from the Norwegian Consumer Council (Forbrukerrådet). Disputes that are not resolved are settled by the Norwegian courts.
      </p>
    ),
  },
  {
    h: 'Last updated',
    body: <p>30 November 2026.</p>,
  },
];

/** Selve teksten, også brukt i et ark der rutene ikke er tilgjengelige. */
export function TermsContent() {
  const sections = getLang() === 'en' ? EN : NB;
  return (
    <article className="privacy flex flex-col gap-5 pb-8 text-[15px] leading-relaxed text-muted">
      <p className="text-sm text-faint">{t('Vilkår for bruk av RepGrade', 'Terms of use for RepGrade')}</p>
      {sections.map((s) => (
        <section key={s.h}>
          <h2 className="mb-1.5 text-lg font-bold text-ink">{s.h}</h2>
          {s.body}
        </section>
      ))}
    </article>
  );
}

export function TermsPage() {
  return (
    <Page title={t('Vilkår', 'Terms')} back>
      <TermsContent />
    </Page>
  );
}
