// Ende-til-ende-test i iPhone-visning. Kjør etter `npm run build`:
//   npm run e2e
// Starter `vite preview` og går gjennom hele appen med to kontoer. Skjermbilder i tests/screens/.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
let pw;
pw = require('playwright'); // devDependency (CI installerer nettleseren med «npx playwright install --with-deps chromium»)
const { chromium, devices } = pw;

const PORT = 4179;
const URL = `http://localhost:${PORT}/`;
const server = spawn('node_modules/.bin/vite', ['preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((res, rej) => {
  server.stdout.on('data', (d) => d.toString().includes('Local') && res());
  server.on('exit', (c) => rej(new Error('preview avsluttet ' + c)));
  setTimeout(() => rej(new Error('preview startet ikke')), 15000);
});

await rm('tests/screens', { recursive: true, force: true });
await mkdir('tests/screens', { recursive: true });
// SwiftShader gir WebGL uten skjermkort, så 3D-demoene kan testes.
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// 0. Intro ved oppstart: logo og navn bare mens appen laster (minst 450 ms), så flyr logoen til hjørnet og forsvinner
{
  const ic = await browser.newContext({ ...devices['iPhone 13'], locale: 'nb-NO' });
  const ip = await ic.newPage();
  const t0 = Date.now();
  await ip.goto(URL);
  await ip.locator('[data-intro="show"]').waitFor({ timeout: 3000 });
  await ip.locator('[data-intro]').waitFor({ state: 'detached', timeout: 3500 });
  assert.ok(Date.now() - t0 < 2500, `introen holdt appen for lenge: ${Date.now() - t0} ms`);
  await ip.locator('[data-logo-anchor]').waitFor();
  await ic.close();
}

const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'nb-NO' });
// Headless Chromium har ingen skjermlås: tell kallene i stedet, så vi ser at appen ber om den.
await ctx.addInitScript(() => {
  localStorage.setItem('repgrade-skip-intro', '1');
  // Hovedflyten kjøres på norsk; den engelske har egen kontekst lenger ned.
  if (!sessionStorage.getItem('lang-set')) {
    localStorage.setItem('gym-lang', 'nb');
    // Avviklingsbeskjeden testes for seg lenger ned. The wind-down popup is tested on its own below.
    localStorage.setItem('repgrade-wind-down-seen', 'e2e');
    sessionStorage.setItem('lang-set', '1');
  }
  window.__wakeLocks = 0;
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: { request: async () => (window.__wakeLocks++, { released: false, release: async () => {} }) },
  });
});
const page = await ctx.newPage();
const errors = [];
const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
const isoDay = (daysAgo) => {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
page.on('pageerror', (e) => errors.push(e.message));
let n = 0;
const shot = async (name) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: `tests/screens/${String(++n).padStart(2, '0')}-${name}.png` });
};

/** Markeringen i en fanerad: x-posisjonen nå og når den har stoppet. The sliding tab highlight's position. */
const thumbX = (scope) => scope.locator('[data-segment-thumb]').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
async function expectSlide(scope, click, name) {
  const before = await thumbX(scope);
  await click();
  await page.waitForTimeout(90);
  const mid = await thumbX(scope);
  await page.screenshot({ path: `tests/screens/${String(++n).padStart(2, '0')}-${name}-glir.png` });
  await page.waitForTimeout(450);
  const after = await thumbX(scope);
  assert.ok(after > before + 20, `${name}: markeringen flyttet seg (${before} → ${after})`);
  assert.ok(mid > before && mid < after, `${name}: markeringen gled (${before} → ${mid} → ${after})`);
}
const btn = (name, opts = {}) => page.getByRole('button', { name, ...opts });
// Tidsrom er en knapp som åpner et ark nedenfra med valgene. The range button opens a bottom sheet.
const pickRange = async (v) => {
  await page.getByRole('button', { name: 'Tidsrom' }).click();
  await page.getByRole('dialog', { name: 'Tidsrom' }).locator(`[data-range="${v}"]`).click();
  await page.getByRole('dialog', { name: 'Tidsrom' }).waitFor({ state: 'detached' });
};
const dialog = () => page.getByRole('dialog');
// Innstillinger ligger bak tannhjulet øverst til høyre i Profil. Settings live behind the gear on Profile.
const openSettings = async () => {
  await page.getByRole('navigation').getByRole('link', { name: 'Profil' }).click();
  await page.getByRole('button', { name: 'Innstillinger', exact: true }).click();
  await page.getByRole('heading', { name: 'Innstillinger', exact: true }).waitFor();
};

async function signUp(name, email, password) {
  await btn('Lag konto').click();
  await page.getByLabel('Navn').fill(name);
  await page.getByLabel('E-post').fill(email);
  await page.getByLabel('Passord (minst 8 tegn)').fill(password);
  await page.getByLabel('Jeg er 13 år eller eldre').check();
  await page.locator('form').getByRole('button', { name: 'Lag konto' }).click();
  await page.getByText(new RegExp(`^Hei, ${name}$`)).waitFor();
}

async function onboard({ goal, perWeek, sex, program, calories = false }, shots = false) {
  if (shots) await shot('oppstart-navn');
  await btn('Fortsett').click();
  await page.getByRole('radio', { name: new RegExp(goal) }).click();
  if (shots) await shot('oppstart-mal');
  await btn('Fortsett').click();
  await page.getByRole('radio', { name: new RegExp(`^${perWeek}`) }).click();
  await btn('Fortsett').click();
  if (sex) await btn(sex, { exact: true }).click();
  await btn(calories ? 'Ja, tell kalorier' : 'Nei, bare trening').click();
  if (shots) await shot('oppstart-om-deg');
  await btn('Fortsett').click();
  await page
    .getByRole('radio', { name: /Anbefalt/ })
    .first()
    .waitFor();
  if (program) await page.getByRole('radio', { name: new RegExp(`^${program} `) }).click();
  if (shots) await shot('oppstart-program');
  await page.getByText('Bytter du fra en annen app?').waitFor();
  if (shots) {
    await page.getByText('Bytter du fra en annen app?').scrollIntoViewIfNeeded();
    await shot('oppstart-importer');
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  await btn('Start å trene').click();
  await page
    .getByText(/God (morgen|kveld|natt)|Hei,/)
    .first()
    .waitFor();
}

async function logSet(i, weight, reps) {
  await page.getByLabel(`Vekt set ${i} (kg)`).first().fill(String(weight));
  await page.getByLabel(`Reps set ${i}`).first().fill(String(reps));
  await page.getByLabel(`Reps set ${i}`).first().blur();
  await btn(`Fullfør set ${i}`).first().click();
  await dismissLevelUp();
}

/** «Nivå opp» dekker skjermen til man trykker Fortsett. */
const levelUp = () => page.getByRole('dialog').filter({ has: page.getByText('Nytt nivå', { exact: true }) });
async function dismissLevelUp() {
  await page.waitForTimeout(250);
  if (await levelUp().count()) await levelUp().getByRole('button', { name: 'Fortsett' }).click();
}

async function finish() {
  await btn('Avslutt', { exact: true }).click();
  await btn('Lagre økt').click();
  await page.getByText('Økt fullført').waitFor();
}

try {
  // 1. Velkomst
  await page.goto(URL);
  await btn('Lag konto').waitFor();
  await shot('velkomst');

  // 1-0. Lenken fra bekreftelses-e-posten fører til innlogging med en melding
  await page.goto(URL + '?confirmed=1#access_token=x&type=signup');
  await page.getByText('E-posten er bekreftet. Logg inn for å starte.').waitFor();
  assert.equal(await page.evaluate(() => location.search), '', 'markøren fjernes fra adressen');
  await page.evaluate(() => {
    location.hash = '#/';
  });
  await btn('Lag konto').waitFor(); // velkomstsiden, ikke tilbake til innlogging

  // 1a. Personvernerklæringen kan leses før man lager konto
  await page.getByRole('link', { name: 'Personvern' }).click();
  await page.getByRole('heading', { name: 'Kroppsdata er særlig beskyttet' }).waitFor();
  await page.getByText(/Adam Sommernes er behandlingsansvarlig/).waitFor();
  await shot('personvern');
  await btn('Tilbake').click();
  await btn('Lag konto').waitFor();

  // 2. Registrering med svakt passord gir feilmelding, så riktig
  await btn('Lag konto').click();
  await page.getByLabel('Navn').fill('Ola');
  await page.getByLabel('E-post').fill('ola@eksempel.no');
  await page.getByLabel('Passord (minst 8 tegn)').fill('kort');
  // Uten alderskrysset stopper skjemaet før kontoen lages. Without the age tick the form stops first.
  await page.locator('form').getByRole('button', { name: 'Lag konto' }).click();
  await page.getByRole('alert').filter({ hasText: '13 år eller eldre' }).waitFor();
  await page.getByLabel('Jeg er 13 år eller eldre').check();
  await page.locator('form').getByRole('button', { name: 'Lag konto' }).click();
  await page.getByRole('alert').filter({ hasText: 'minst 8 tegn' }).waitFor();
  await page.getByLabel('Passord (minst 8 tegn)').fill('Sterkt-passord-2026');
  await shot('lag-konto');
  // Vilkårene kan leses fra registreringen. The terms can be read from sign-up.
  await page.getByRole('link', { name: 'vilkårene' }).click();
  await page.getByRole('heading', { name: 'Helse, trening og kosthold' }).waitFor();
  await page.getByText(/RepGrade gir ikke medisinske råd/).waitFor();
  await shot('vilkar');
  await btn('Tilbake').click();
  await page.getByLabel('Passord (minst 8 tegn)').waitFor();
  if (!(await page.getByLabel('Passord (minst 8 tegn)').inputValue())) {
    await page.getByLabel('Navn').fill('Ola');
    await page.getByLabel('E-post').fill('ola@eksempel.no');
    await page.getByLabel('Passord (minst 8 tegn)').fill('Sterkt-passord-2026');
  }
  await page.getByLabel('Jeg er 13 år eller eldre').check();
  await page.locator('form').getByRole('button', { name: 'Lag konto' }).click();
  await page.getByText(/^Hei, Ola$/).waitFor();

  // 3. Oppstart → Hjem med startrutiner
  await onboard({ goal: 'Bli sterkere', perWeek: 3, sex: 'Mann', program: 'Fullkropp A/B' }, true);
  await page.getByRole('link', { name: /^Styrkenivå: Nybegynner/ }).waitFor();
  await page.getByRole('img', { name: '0 av 3 økter denne uka' }).waitFor();
  await page.getByText('Fullkropp A').first().waitFor();
  await shot('hjem-ny');
  // Del-knappen øverst: delemeny der den finnes, ellers kopieres lenken (vises som melding)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });
  // Delingen ligger under Profil (Hjem viser bare dagen)
  await page.getByRole('navigation').getByRole('link', { name: 'Profil' }).click();
  await btn('Del RepGrade').click();
  await page
    .getByText(/Lenken er kopiert|http/)
    .first()
    .waitFor();
  // Snarveier på profilen: statistikk, øvelser, kroppsmål og kalender. Profile shortcuts.
  const shortcuts = page.getByRole('navigation', { name: 'Snarveier' });
  for (const name of ['Statistikk', 'Øvelser', 'Kroppsmål', 'Kalender']) await shortcuts.getByRole('button', { name }).waitFor();
  await shortcuts.getByRole('button', { name: 'Kalender' }).click();
  await page.waitForURL(/\/history\?vis=kalender/);
  await page.goBack();
  await page.getByRole('navigation').getByRole('link', { name: 'Hjem' }).click();
  assert.equal(await page.getByText('Vil du importere data?').count(), 0, 'nye brukere fikk tilbudet i oppstarten, ikke banner');

  // 4. Første økt fra rutine, med platekalkulator
  await btn('Start Fullkropp A').click();
  await page.getByText('Knebøy').first().waitFor();
  await btn('Fullfør set 5').first().waitFor(); // styrkerutine gir 5 sets
  // 4-0. Det du skriver er lagret selv om siden lastes på nytt før du forlater feltet
  await page.getByLabel('Vekt set 3 (kg)').first().fill('97,5');
  await page.waitForTimeout(700);
  await page.reload();
  await page.getByText('Knebøy').first().waitFor();
  assert.equal(await page.getByLabel('Vekt set 3 (kg)').first().inputValue(), '97,5', 'vekten overlevde omlasting');
  await page.getByLabel('Vekt set 3 (kg)').first().fill('100');
  await page.getByLabel('Vekt set 3 (kg)').first().blur();
  // 4a. Første knebøy gir nytt totalnivå: fullskjerm «Nivå opp»
  await page.getByLabel('Vekt set 1 (kg)').first().fill('100');
  await page.getByLabel('Reps set 1').first().fill('5');
  await page.getByLabel('Reps set 1').first().blur();
  await btn('Fullfør set 1').first().click();
  await levelUp().waitFor();
  await levelUp().getByRole('heading', { name: 'Rookie' }).waitFor();
  await page.waitForTimeout(2200);
  await shot('niva-opp');
  await levelUp().getByRole('button', { name: 'Se styrkenivå' }).waitFor();
  await levelUp().getByRole('button', { name: 'Fortsett' }).click();
  await levelUp().waitFor({ state: 'detached' });
  // 3D-demoen ligger i «Slik gjør du» under ··· (roligere meny)
  await btn('Valg for øvelse').first().click();
  await shot('ovelsesmeny');
  await btn('Slik gjør du').click();
  await btn('Vis 3D-demo av Knebøy').click();
  await dialog().locator('[data-demo3d="kneboy"] canvas').waitFor();
  await dialog().getByRole('button', { name: 'Lukk' }).last().click();
  await dialog().waitFor({ state: 'detached' });
  // Trykk på øvelsesnavnet åpner øvelsessiden; tilbake går til økta som fortsatt pågår
  await btn(/^Knebøy: rekorder, grafer og historikk/)
    .first()
    .click();
  await page.getByRole('tab', { name: 'Oversikt' }).waitFor();
  await page.goBack();
  await page.getByRole('timer').waitFor();

  // 4b. Hvilelinja: +15 og −15 virker
  const timerText = async () => (await page.getByRole('timer').innerText()).match(/\d+:\d\d/)?.[0];
  const toSec = (v) => v.split(':').reduce((m, x) => m * 60 + Number(x), 0);
  const t0 = toSec(await timerText());
  await page.getByRole('timer').getByRole('button', { name: '+15' }).click();
  await page.waitForTimeout(400);
  assert.ok(toSec(await timerText()) >= t0 + 13, 'hviletiden økte med 15 s');
  await page.getByRole('timer').getByRole('button', { name: '−15' }).click();
  await page.waitForTimeout(400);
  assert.ok(toSec(await timerText()) <= t0 + 2, 'hviletiden gikk ned igjen');

  // 4c. Ark oppå ark (velger → øvelsesinfo → rekorder) låser ikke scrollingen etterpå
  const locked = () => page.evaluate(() => document.body.style.overflow === 'hidden');
  await btn(/Legg til øvelse/)
    .first()
    .click();
  // «i» vises på valgte øvelser: velg en først. Info shows on picked exercises.
  await page.getByPlaceholder('Søk blant øvelser').fill('benk');
  await page.getByRole('checkbox', { name: /^Benkpress Bryst/ }).click();
  await btn('Slik gjør du: Benkpress').click();
  assert.ok(await locked(), 'låst mens arkene er åpne');
  await btn('Rekorder og grafer').click();
  await page.waitForTimeout(400);
  assert.equal(await locked(), false, 'scrolling virker på øvelsessiden');
  await page.goBack();
  await page.getByText('Knebøy').first().waitFor();
  assert.equal(await locked(), false, 'scrolling virker tilbake i økta');
  await page.getByRole('timer').waitFor();
  await logSet(2, 100, 5);
  await btn('Valg for øvelse').first().click();
  await btn('Platekalkulator').first().click();
  await dialog().getByText('25 + 15').waitFor();
  await shot('platekalkulator');
  await dialog().getByRole('button', { name: 'Lukk' }).last().click();
  await shot('aktiv-okt');
  await finish();
  await shot('oppsummering-1');
  await btn('Ferdig').click();
  await page.getByRole('img', { name: '1 av 3 økter denne uka' }).waitFor();

  // 5. Andre økt: gjenta forrige, tyngre → PR
  await btn('Start økt').click();
  await btn(/Gjenta forrige/).click();
  await page.getByText('Knebøy').first().waitFor();
  await page.getByRole('button', { name: 'Bruk forrige: 100 × 5' }).first().waitFor();

  // 5a. Progresjonsforslag (målet 5 reps ble nådd sist) og skjermlås
  await page
    .getByRole('button', { name: /^Bruk forslaget 102,5 kg/ })
    .first()
    .waitFor();
  assert.ok((await page.evaluate(() => window.__wakeLocks)) > 0, 'skjermen holdes på under økta');

  // 5b. Oppvarming med ett trykk: 40/60/80 % av 100 kg
  await btn('Valg for øvelse').first().click();
  await btn('Legg til oppvarming (40 / 60 / 80 kg)').click();
  await btn('Fullfør set oppvarming 3').waitFor();
  await shot('oppvarming-og-forslag');

  // 5c. Enter-flyt: vekt → reps → fullført, og fokus til neste set
  const weight1 = page.getByLabel('Vekt set 1 (kg)').first();
  await weight1.fill('105');
  await weight1.press('Enter');
  assert.equal(await focused(), 'Reps set 1', 'Enter i vekt går til reps');
  await page.keyboard.type('5');
  await page.keyboard.press('Enter');
  await btn('Angre set 1').first().waitFor();
  assert.equal(await focused(), 'Vekt set 2 (kg)', 'Enter i reps fullfører og går til neste set');
  await page.getByText('Tyngste').first().waitFor();
  // Rekorden kom nettopp: merket animeres inn (ikke et banner). The record just happened: the badge animates in.
  assert.ok((await page.locator('.pr-fresh').count()) > 0, 'ny rekord animeres inn');
  await shot('pr-i-okt');

  // 5d. Slett et set og angre
  await btn('Set 2, rediger').first().click();
  assert.equal(await dialog().locator('[data-set-type]').getAttribute('data-set-type'), 'normal', 'set-menyen viser typen i farge');
  await dialog().getByRole('button', { name: 'Oppvarming' }).waitFor();
  await page.waitForTimeout(300);
  await shot('set-meny');
  await dialog().getByRole('button', { name: 'Slett' }).click();
  await page.getByText('Settet er slettet').waitFor();
  assert.equal(await btn('Set 2, rediger').count(), 0);
  await btn('Angre', { exact: true }).click();
  await btn('Set 2, rediger').first().waitFor();
  // Dra settet til venstre for å slette (og angre)
  const row = page
    .locator('[data-swipe-row]')
    .filter({ has: btn('Set 2, rediger') })
    .first();
  const rb = await row.boundingBox();
  await page.mouse.move(rb.x + rb.width * 0.3, rb.y + rb.height / 2);
  await page.mouse.down();
  await page.mouse.move(rb.x + rb.width * 0.3 - rb.width * 0.6, rb.y + rb.height / 2, { steps: 10 });
  await page.mouse.up();
  await page.getByText('Settet er slettet').waitFor();
  assert.equal(await btn('Set 2, rediger').count(), 0, 'settet ble slettet med sveip');
  await btn('Angre', { exact: true }).click();
  await btn('Set 2, rediger').first().waitFor();

  // 5e. Flervalg og søk uten æøå
  await btn('Legg til øvelse').click();
  await page.getByPlaceholder('Søk blant øvelser').fill('kneboy');
  await page
    .getByRole('checkbox', { name: /^Knebøy/ })
    .first()
    .waitFor();
  await page.getByPlaceholder('Søk blant øvelser').fill('benk');
  await page.getByRole('checkbox', { name: /^Benkpress Bryst/ }).click();
  await page.getByPlaceholder('Søk blant øvelser').fill('tåhev');
  await page.getByRole('checkbox', { name: /^Standing calf raise/ }).waitFor();
  // Blandet norsk og engelsk, i hvilken som helst rekkefølge
  await page.getByPlaceholder('Søk blant øvelser').fill('decline benk');
  await page.getByRole('checkbox', { name: /^Decline bench press Bryst/ }).waitFor();
  await shot('sok-decline-benk');
  await page.getByPlaceholder('Søk blant øvelser').fill('sidehev'); // norsk søk finner det engelske navnet;
  await page.getByRole('checkbox', { name: /^Lateral raise Skuldre/ }).click();
  await shot('flervalg');
  await btn('Legg til (2)').click();
  await page.getByRole('heading', { name: 'Lateral raise' }).waitFor();
  await page.getByRole('heading', { name: 'Benkpress' }).waitFor();
  // 5e1. Manualøvelse: vekten per manual står tydelig, og «Del på to» retter opp om begge ble logget samlet
  const lr = page
    .locator('.card')
    .filter({ has: page.getByRole('heading', { name: 'Lateral raise' }) })
    .first();
  await lr.getByText('kg/stk').waitFor();
  await lr.locator('[data-per-hand="hint"]').waitFor();
  await lr.getByLabel('Vekt set 1 (kg)').fill('60');
  await lr.getByLabel('Vekt set 1 (kg)').blur();
  await lr.locator('[data-per-hand="warn"]').waitFor();
  await page.getByText(/60 kg per manual\?/).waitFor(); // varsel hver gang over 50 kg
  await lr.scrollIntoViewIfNeeded();
  await shot('manual-del-pa-to');
  await lr.getByRole('button', { name: 'Logget feil? Del på to' }).click();
  await page.getByText(/Vektene er delt på to/).waitFor();
  assert.equal(await lr.getByLabel('Vekt set 1 (kg)').inputValue(), '30', 'vekten ble delt på to');
  await btn('Angre', { exact: true }).click();
  await page.waitForTimeout(300);
  assert.equal(await lr.getByLabel('Vekt set 1 (kg)').inputValue(), '60', 'angre gir tilbake vekten');
  await lr.getByLabel('Vekt set 1 (kg)').fill('0');
  await lr.getByLabel('Vekt set 1 (kg)').blur();
  // «Skjul» fjerner merknaden (for denne og de neste 3 øktene)
  await lr.locator('[data-per-hand="hint"]').getByRole('button', { name: 'Skjul' }).click();
  await page.getByText(/Skjult for denne og de neste 3 øktene/).waitFor();
  await lr.locator('[data-per-hand]').waitFor({ state: 'detached' });

  // 5e2. Endre rekkefølge: dra første øvelse ned én plass og flytt siste opp med pil
  const cardTitles = async () => (await page.locator('main h2').allInnerTexts()).map((x) => x.split('\n')[0].trim());
  await btn('Endre rekkefølge').click();
  await page.waitForTimeout(500); // arket glir opp
  const items = () => dialog().locator('[data-reorder-item]').allInnerTexts();
  const before = (await items()).map((x) =>
    x
      .replace(/[≡\s]+$/g, '')
      .replace(/^≡\s*/, '')
      .trim(),
  );
  const handle = dialog().locator('[data-reorder-item] [role=button]').first();
  const hb = await handle.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + hb.height + 14, { steps: 8 });
  await page.mouse.up();
  const after = (await items()).map((x) => x.replace(/^≡\s*/, '').trim());
  assert.equal(after[1], before[0], `dra flyttet ${before[0]} ned (${after.join(' | ')})`);
  await shot('endre-rekkefolge');
  await dialog().getByRole('button', { name: 'Ferdig' }).click();
  await dialog().waitFor({ state: 'detached' });
  assert.equal((await cardTitles())[1], before[0], 'rekkefølgen er lagret i økta');

  // 5f. Økta avviker fra rutinen → spørsmål om å lagre endringene i rutinen (bare denne gangen)
  await btn('Avslutt', { exact: true }).click();
  // 5e. Egen tittel på økta når den avsluttes
  assert.equal(await page.locator('#finish-title').inputValue(), 'Fullkropp A');
  await page.locator('#finish-title').fill('Tunge bein');
  await btn('Lagre økt').click();
  await dialog()
    .getByText(/Du endret økta i forhold til rutinen «Fullkropp A»/)
    .waitFor();
  await shot('lagre-i-rutinen');
  await btn('Bare denne gangen').click();
  await page.getByText('Økt fullført').waitFor();
  await page
    .getByText(/ny rekord|nye rekorder/)
    .first()
    .waitFor();
  await page.getByRole('heading', { name: 'Tunge bein' }).waitFor();
  await shot('oppsummering-pr');
  // …og kan endres fra oppsummeringen
  await btn(/^Endre tittel: Tunge bein/).click();
  await page.locator('#summary-title').fill('Tunge bein – ny PR');
  await dialog().getByRole('button', { name: 'Lagre' }).click();
  await page.getByRole('heading', { name: 'Tunge bein – ny PR' }).waitFor();

  // 5d. Delekort: fire nivåer i to formater, og nedlasting gir en PNG
  await btn('Del økta').click();
  const share = page.getByRole('dialog', { name: 'Del økta' });
  await share.getByRole('img', { name: /Delekort/ }).waitFor();
  for (const [i, name] of [
    [1, /Enkel/],
    [2, /Tall/],
    [3, /Høyde.?punkter/],
    [4, /Hele økta/],
  ]) {
    await share.getByRole('tab', { name }).click();
    await share.getByRole('tab', { name, selected: true }).waitFor();
    await page.waitForTimeout(500);
    if (i === 3) await shot('delekort-hoydepunkter');
  }
  await share.getByRole('button', { name: 'Post 4:5' }).click();
  await page.waitForTimeout(600);
  await shot('delekort-full-post');
  const [download] = await Promise.all([page.waitForEvent('download'), share.getByRole('button', { name: 'Last ned' }).click()]);
  assert.match(download.suggestedFilename(), /\.png$/);
  const { size } = await (await import('node:fs/promises')).stat(await download.path());
  assert.ok(size > 50_000, `PNG er ${size} bytes`);
  await share.getByRole('button', { name: 'Lukk' }).last().click();
  await share.waitFor({ state: 'detached' });
  await btn('Ferdig').click();
  await page.getByText('Denne uka').waitFor();
  await shot('hjem-med-data');

  // 5b1. Gjenta en tidligere økt (ikke bare forrige)
  await btn('Start økt').click();
  await dialog()
    .getByRole('button', { name: /Gjenta en tidligere økt/ })
    .click();
  await dialog().locator('[data-repeat-earlier] li button').first().waitFor();
  assert.ok((await dialog().locator('[data-repeat-earlier] li button').count()) >= 1, 'tidligere økter listes');
  await shot('gjenta-tidligere');
  await dialog().getByRole('button', { name: 'Lukk' }).last().click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  // 5b2. Nivåmerket på Hjem og nivåsiden
  await page.getByRole('link', { name: /^Styrkenivå: / }).click();
  await page.getByRole('heading', { name: 'Styrkenivå' }).waitFor();
  await page.getByText(/Tren (press|trekk).*-løft/).waitFor();
  // Ryddig side: nivå, én forklaring, press/trekk/bein, løftene. Stigen og utregningen er foldet sammen.
  await page.locator('[data-level-explain]').waitFor();
  await page.locator('[data-categories]').getByText('Bein').waitFor();
  const levelHeads = await page.locator('main h2').allTextContents(); // tekstinnholdet, ikke visningen (overskriftene vises med versaler)
  assert.ok(levelHeads.includes('Dine løft'), `løftene vises (${levelHeads.join(' | ')})`);
  assert.equal(await page.getByText('Olympia', { exact: true }).isVisible(), false, 'nivåstigen er foldet sammen');
  await page.getByText('Alle nivåene').click();
  await page.getByText('Olympia', { exact: true }).waitFor();
  await page
    .getByText(/^Tyngst .* til /)
    .first()
    .waitFor();
  await shot('styrkeniva');
  await btn('Tilbake').click();
  // Siste rekorder og kroppskartet ligger under Fremgang
  await page.getByRole('navigation').getByRole('link', { name: 'Fremgang' }).click();
  await page.getByText('Siste rekorder').waitFor();

  // 5c. Kroppskartet: knebøy farger beina, brystet er ikke trent
  const bodyMap = page.getByRole('img', { name: /^Trent: .*bein/ });
  await bodyMap.waitFor();
  assert.match(await bodyMap.getAttribute('aria-label'), /Ikke trent: .*bryst/);
  await btn('Bein', { exact: true }).click();
  await page
    .getByRole('status')
    .filter({ hasText: /Bein · .*sets siste 3 måneder/ })
    .waitFor();
  await page.waitForTimeout(350);
  await page
    .getByRole('region', { name: 'Trent kropp' })
    .screenshot({ path: `tests/screens/${String(++n).padStart(2, '0')}-kroppskart.png` });
  // Tidsrom: 4 uker, 12 mnd og år virker på kroppskartet (én nedtrekksliste); dagvalgene er borte
  await page.getByRole('button', { name: 'Tidsrom' }).click();
  assert.equal(await page.getByRole('dialog', { name: 'Tidsrom' }).locator('[data-range="7d"]').count(), 0, 'ingen «Siste 7 dager»');
  await page.getByRole('dialog', { name: 'Tidsrom' }).getByRole('radio', { name: 'Siste 3 måneder' }).waitFor();
  assert.equal(
    await page.getByRole('dialog', { name: 'Tidsrom' }).getByRole('radio', { name: 'Siste 3 måneder' }).getAttribute('aria-checked'),
    'true',
    'valgt tidsrom har hake',
  );
  await shot('tidsrom-ark');
  await page.getByRole('dialog', { name: 'Tidsrom' }).locator('[data-range="4w"]').click();
  await page.getByRole('dialog', { name: 'Tidsrom' }).waitFor({ state: 'detached' });
  await page
    .getByRole('status')
    .filter({ hasText: /siste 4 uker/ })
    .waitFor();
  await pickRange('12m');
  await page
    .getByRole('status')
    .filter({ hasText: /siste 12 måneder/ })
    .waitFor();
  await pickRange(`y${new Date().getFullYear()}`);
  await page
    .getByRole('status')
    .filter({ hasText: new RegExp(`Bein · .* i ${new Date().getFullYear()}`) })
    .waitFor();
  await pickRange('3m');

  // 6. Historikk og kalender
  await page.getByRole('navigation').getByRole('link', { name: 'Historikk' }).click();
  await btn(/1 øvelse/)
    .first()
    .waitFor();
  assert.equal(await btn(/1 øvelse/).count(), 2, 'to økter i historikken');
  // Søk i historikken: på øvelse (også engelsk/norsk navn) og uten treff
  await page.getByLabel('Søk i historikken').fill('kneboy');
  await btn(/1 øvelse/)
    .first()
    .waitFor();
  await page.getByLabel('Søk i historikken').fill('finnes-ikke-xyz');
  await page.getByText('Ingen økter passer søket.').waitFor();
  await page.getByLabel('Søk i historikken').fill('');
  await btn('Kalender').click();
  await shot('kalender');

  // 6a. Kontotype: sosial konto bytter Historikk-fanen med Sosialt, og Historikk ligger under Fremgang
  {
    const nav = () => page.getByRole('navigation', { name: 'Hovedmeny' });
    // Lokal konto: «Sosial» kan ikke velges i Profil.
    await openSettings();
    await page.getByRole('radiogroup', { name: 'Kontotype' }).waitFor();
    await page.getByRole('radiogroup', { name: 'Kontotype' }).scrollIntoViewIfNeeded();
    await shot('kontotype');
    assert.equal(await page.getByRole('radio', { name: /Trening/ }).getAttribute('aria-checked'), 'true', 'trening er standard');
    assert.ok(await page.getByRole('radio', { name: /Sosial/ }).isDisabled(), 'sosial krever konto på nett');
    // Med den falske Sosialt-varianten (alt på enheten) kan en lokal konto velge Sosial.
    await page.evaluate(() => localStorage.setItem('repgrade-social-fake', '1'));
    await page.reload();
    // Én gang per konto: velg kontotype. Ola velger Trening (appen som før).
    const prompt = page.getByRole('dialog', { name: 'Velg kontotype' });
    await prompt.waitFor();
    await shot('velg-kontotype');
    await prompt.getByRole('button', { name: /^Trening/ }).click();
    await prompt.waitFor({ state: 'detached' });
    await page.reload();
    await page.waitForTimeout(800);
    assert.equal(await page.getByRole('dialog', { name: 'Velg kontotype' }).count(), 0, 'spør bare én gang');
    // Hjem viser ikke lenger «Sosialt er her»-banneret (filmen finnes i «Nytt i denne versjonen» og i kontotype-valget)
    await nav().getByRole('link', { name: 'Hjem' }).click();
    await page.getByText('Denne uka').waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Sosialt er her' }).count(), 0, 'ingen Sosialt-banner på Hjem');
    await openSettings();
    // En annen bruker (Zara, åpen konto) finnes allerede i den falske Sosialt-lagringen.
    const fakeStore = () => page.evaluate(() => JSON.parse(localStorage.getItem('repgrade-fake-social') ?? 'null'));
    const putFake = (store) => page.evaluate((s) => localStorage.setItem('repgrade-fake-social', JSON.stringify(s)), store);
    const zara = {
      user_id: 'zara-id',
      handle: 'zara_test',
      display_name: 'Zara',
      color: '#4d9bf0',
      visibility: 3,
      is_16_plus: true,
      active: true,
      tier_index: 4,
      score: 45,
      lift_scores: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await putFake({
      profiles: [zara],
      follows: [],
      blocks: [],
      reports: [],
      activities: [],
      reactions: [],
      challenges: [],
      members: [],
      notifications: [],
    });
    // Velg Sosial: appen går til Sosialt og ber deg lage en sosial profil
    await page.getByRole('radio', { name: /Sosial/ }).click();
    await page.getByRole('heading', { name: 'Lag sosial profil' }).waitFor();
    const handle = page.getByLabel('Brukernavn');
    await page.getByRole('status').filter({ hasText: 'Ledig' }).waitFor();
    assert.equal(await handle.inputValue(), 'ola', 'brukernavn foreslås fra navnet');
    assert.equal(await page.getByLabel('Navn som vises').inputValue(), 'Ola', 'navnet fra profilen');
    // Opptatt brukernavn, og rydding av det du skriver
    await handle.fill('Zara_Test');
    assert.equal(await handle.inputValue(), 'zara_test', 'små bokstaver');
    await page.getByRole('status').filter({ hasText: 'Opptatt' }).waitFor();
    await handle.fill('ola.løfter');
    assert.equal(await handle.inputValue(), 'ola.lofter', 'ø blir o');
    await page.getByRole('status').filter({ hasText: 'Ledig' }).waitFor();
    // Uten svar på alder kan profilen ikke lagres; Åpen og Ledertavler krever 16+
    assert.ok(await btn('Lag sosial profil').isDisabled(), 'må svare på alder');
    assert.ok(await page.getByRole('radio', { name: /^3\. Åpen/ }).isDisabled(), 'åpen krever 16+');
    await btn('Ja', { exact: true }).click();
    await page.getByRole('radio', { name: /^3\. Åpen/ }).click();
    assert.ok(await btn('Lag sosial profil').isDisabled(), 'må velge om gamle økter skal deles');
    await page.getByRole('radio', { name: /^Start fra null/ }).click();
    await shot('sosial-oppsett');
    await btn('Lag sosial profil').click();
    await page.getByRole('link', { name: 'Din profil' }).waitFor();
    assert.equal((await fakeStore()).profiles.find((p) => p.handle === 'ola.lofter')?.visibility, 3, 'profilen er lagret som åpen');
    await nav().getByRole('link', { name: 'Sosialt' }).waitFor();
    assert.equal(await nav().getByRole('link', { name: 'Historikk' }).count(), 0, 'Historikk er ikke i bunnmenyen');
    // Styrkenivået regnes ut på telefonen og publiseres i den sosiale profilen (aldri kroppsvekten)
    const olaTier = async () => (await fakeStore()).profiles.find((p) => p.handle === 'ola.lofter')?.tier_index;
    for (let i = 0; i < 32 && (await olaTier()) == null; i++) await page.waitForTimeout(250);
    const published = (await fakeStore()).profiles.find((p) => p.handle === 'ola.lofter');
    assert.ok(published.tier_index !== null && published.score > 0 && published.lift_scores['ex-kneboy'] > 0, 'nivå og knebøy publisert');
    assert.deepEqual(
      Object.keys(published).sort(),
      [
        'active',
        'color',
        'created_at',
        'display_name',
        'handle',
        'is_16_plus',
        'lift_scores',
        'score',
        'share_from',
        'tier_index',
        'updated_at',
        'user_id',
        'visibility',
      ],
      'bare disse feltene deles (ingen kroppsvekt)',
    );
    await shot('sosialt');
    // Profil → Endre sosial profil: under 16 gir bare privat. Zara følger deg uten at du følger tilbake → «Behold følgerne?»
    const store = await fakeStore();
    const me = store.profiles.find((p) => p.handle === 'ola.lofter').user_id;
    store.follows.push({
      follower: 'zara-id',
      followee: me,
      status: 'accepted',
      created_at: new Date().toISOString(),
      accepted_at: new Date().toISOString(),
    });
    await putFake(store);
    await nav().getByRole('link', { name: 'Profil' }).click();
    await btn('Endre sosial profil').click();
    await btn('Nei', { exact: true }).click();
    assert.equal(
      await page
        .getByRole('dialog')
        .getByRole('radio', { name: /^1\. Privat/ })
        .getAttribute('aria-checked'),
      'true',
      'under 16 blir privat',
    );
    assert.ok(await page.getByRole('radio', { name: /^3\. Åpen/ }).isDisabled(), 'åpen er låst under 16');
    await btn('Lagre', { exact: true }).click();
    await page.getByText('1 person følger deg som du ikke følger tilbake', { exact: false }).waitFor();
    await shot('behold-folgere');
    await btn('Velg selv').click();
    await page.getByLabel('Fjern Zara').check();
    await btn('Fjern 1 valgte').click();
    await page.getByText('1 følger fjernet').waitFor();
    assert.equal((await fakeStore()).follows.length, 0, 'Zara er fjernet som følger');
    assert.equal((await fakeStore()).profiles.find((p) => p.user_id === me).visibility, 1, 'nå privat');

    // ===== Steg 5: følge folk =====
    {
      const now = new Date().toISOString();
      const fake = (id, handle, name, visibility) => ({
        ...zara,
        user_id: id,
        handle,
        display_name: name,
        visibility,
        is_16_plus: true,
        tier_index: 2,
        score: 25,
      });
      const st = await fakeStore();
      st.profiles.push(fake('per-id', 'per_test', 'Per', 1), fake('liv-id', 'liv_test', 'Liv', 1));
      st.follows.push({ follower: 'per-id', followee: me, status: 'pending', created_at: now, accepted_at: null });
      await putFake(st);
      await nav().getByRole('link', { name: 'Sosialt' }).click();
      await page.getByRole('tab', { name: /Folk/ }).click();
      // Forespørsel fra Per: godta
      await page.getByLabel('1 forespørsler').waitFor();
      const perRow = page.locator('[data-person="per_test"]');
      await perRow.getByRole('button', { name: 'Godta' }).click();
      await page.getByText('Godtatt', { exact: true }).waitFor();
      await perRow.getByRole('button', { name: 'Følg tilbake' }).waitFor();
      assert.equal((await fakeStore()).follows.find((f) => f.follower === 'per-id').status, 'accepted', 'Per er godtatt');
      // Søk: @zara_test (åpen) følges med en gang
      const find = page.getByLabel('Søk etter folk');
      const results = page.getByRole('list', { name: 'Treff' });
      await find.fill('@Zara_Test');
      await results.locator('[data-person="zara_test"]').getByRole('button', { name: 'Følg' }).click();
      await results.locator('[data-person="zara_test"]').getByRole('button', { name: 'Følger' }).waitFor();
      // Privat konto: finnes bare på hele brukernavnet, og gir forespørsel
      await find.fill('liv_test');
      await results.locator('[data-person="liv_test"]').getByRole('button', { name: 'Følg' }).click();
      await page.getByText('Forespørsel sendt til Liv').waitFor();
      await results.locator('[data-person="liv_test"]').getByRole('button', { name: 'Forespurt' }).waitFor();
      // Ingen treff
      await find.fill('finnes_ikke');
      await page.getByText('Fant ingen som heter «finnes_ikke».', { exact: false }).waitFor();
      await find.fill('');
      await shot('folk');
      // Zaras profil: nivå vises (åpen konto), rapporter og blokker
      await page.locator('[data-person="zara_test"]').first().getByRole('link').click();
      await page.getByRole('heading', { name: 'Zara', level: 2 }).waitFor();
      await page.getByText('Styrkenivå').waitFor();
      await shot('person');
      await btn('Valg').click();
      await btn('Rapporter').click();
      await btn('Spam', { exact: true }).click();
      await btn('Send rapport').click();
      await page.getByText('Takk. Rapporten er sendt.').waitFor();
      assert.equal((await fakeStore()).reports[0]?.target, 'zara-id', 'rapporten er lagret');
      await btn('Valg').click();
      await page.getByRole('dialog').getByRole('button', { name: 'Blokker' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Blokker' }).click();
      await page.getByText('Zara er blokkert').waitFor();
      const after = await fakeStore();
      assert.ok(!after.follows.some((f) => f.follower === 'zara-id' || f.followee === 'zara-id'), 'blokkering fjerner følging');
      await page.getByRole('tab', { name: /Folk/ }).click();
      await btn('Blokkerte (1)').click();
      await btn('Opphev').click();
      await page.getByText('Blokkering opphevet').waitFor();
      assert.equal((await fakeStore()).blocks.length, 0, 'blokkering opphevet');
      // Invitasjonslenke (#/u/brukernavn) åpner profilen
      await page.goto(page.url().replace(/#.*$/, '#/u/per_test'));
      await page.getByRole('heading', { name: 'Per', level: 2 }).waitFor();
      await page.getByText('Følger deg').waitFor();
    }

    // ===== Steg 6: feed =====
    {
      const ago = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
      const st = await fakeStore();
      st.activities.push({
        user_id: 'zara-id',
        id: 'z1',
        name: 'Zara push',
        started_at: ago(5),
        ended_at: ago(4),
        created_at: ago(4),
        updated_at: ago(4),
        data: {
          version: 1,
          duration_s: 3600,
          sets: 3,
          reps: 24,
          volume_kg: 1440,
          records: [],
          muscles: { Bryst: 3 },
          lifts: {},
          tier: { index: 4, score: 45 },
          exercises: [
            {
              exercise_id: 'ex-benkpress',
              name: 'Benkpress',
              kind: 'weight',
              muscle_group: 'Bryst',
              sets: [
                { weight: 50, reps: 10, set_type: 'warmup' },
                { weight: 60, reps: 8, set_type: 'normal' },
                { weight: 62.5, reps: 8, set_type: 'normal', pr: true },
              ],
            },
          ],
        },
      });
      await putFake(st);
      // Logg en økt som sosial konto: den publiseres av seg selv
      await btn('Start økt').click();
      await btn(/Gjenta forrige/).click();
      await page.getByText('Knebøy').first().waitFor();
      await logSet(1, 110, 5);
      await btn('Avslutt', { exact: true }).click();
      await btn('Lagre økt').click();
      await btn('Bare denne gangen').click();
      await page.getByText('Økt fullført').waitFor();
      const shareSwitch = page.getByRole('switch', { name: 'Del i feeden' });
      assert.ok(await shareSwitch.isChecked(), 'økta deles som standard');
      // Forsidebilde: velg et bilde (tegnet i nettleseren her). Vises på oppsummeringen og i feeden
      const photo = await page.evaluate(async () => {
        const c = document.createElement('canvas');
        c.width = 2400;
        c.height = 1800;
        const g = c.getContext('2d');
        const grd = g.createLinearGradient(0, 0, 2400, 1800);
        grd.addColorStop(0, '#4a5058');
        grd.addColorStop(1, '#16181c');
        g.fillStyle = grd;
        g.fillRect(0, 0, 2400, 1800);
        g.fillStyle = '#a7afb8';
        g.fillRect(400, 860, 1600, 70);
        g.fillRect(300, 640, 120, 510);
        g.fillRect(1980, 640, 120, 510);
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
        return [...new Uint8Array(await blob.arrayBuffer())];
      });
      await page.getByTestId('cover-input').setInputFiles({ name: 'okt.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo) });
      await btn(/^Forsidebilde/).waitFor();
      await shot('oppsummering-deling');
      await btn('Ferdig').click();
      const mine = async () => (await fakeStore()).activities.filter((a) => a.user_id === me);
      for (let i = 0; i < 40 && (await mine()).length === 0; i++) await page.waitForTimeout(250);
      const [act] = await mine();
      assert.ok(act, 'økta er publisert');
      assert.equal(act.data.exercises[0].exercise_id, 'ex-kneboy', 'hele økta er med');
      assert.equal(act.data.exercises[0].sets[0].weight, 110, 'settene er med');
      for (let i = 0; i < 40 && !(await mine())[0].data.photo; i++) await page.waitForTimeout(250);
      const photoPath = (await mine())[0].data.photo;
      assert.match(photoPath ?? '', /\.jpg$/, 'forsidebildet er lastet opp');
      assert.ok((await fakeStore()).photos[photoPath], 'bildet ligger i lagringen');
      // Feeden viser din og Zaras økt; Zaras viser alle sets med oppvarming (W) og rekord
      await nav().getByRole('link', { name: 'Sosialt' }).click();
      await page.getByRole('tab', { name: 'Feed' }).click();
      await page.locator(`[data-activity="${act.id}"]`).waitFor();
      await page.locator(`[data-activity="${act.id}"] img[data-cover]`).waitFor();
      const z = page.locator('[data-activity="z1"]');
      await z.getByText('Zara push').waitFor();
      // Kort visning: én linje per øvelse; alle sett (med oppvarming W) bak «Se alle settene»
      await z
        .locator('[data-compact-workout]')
        .getByText(/sett · 62,5 × 8/)
        .waitFor();
      assert.equal(await z.getByText('W', { exact: true }).count(), 0, 'settene er skjult i kort visning');
      assert.ok(
        (await page
          .locator(`[data-activity="${act.id}"]`)
          .boundingBox()
          .then((b) => b.y)) < (await z.boundingBox()).y,
        'nyeste øverst',
      );
      await shot('feed');
      // Bildekarusell (som Hevy): sveip til venstre for øvelsene. Photo carousel: swipe left for the exercises.
      const mineCard = page.locator(`[data-activity="${act.id}"]`);
      const strip = mineCard.locator('[data-carousel] > div').first();
      await strip.evaluate((el) => el.scrollTo({ left: el.clientWidth, behavior: 'instant' }));
      await mineCard.locator('[data-carousel-exercises]').getByText('Knebøy').waitFor();
      await page.waitForTimeout(200);
      await mineCard.screenshot({ path: `tests/screens/${String(++n).padStart(2, '0')}-feed-karusell.png` });
      // Trykk på øvelsene åpner økta (din egen: i historikken). Tapping opens the workout (yours: in history).
      await mineCard.locator('[data-carousel-exercises]').click();
      await page.waitForURL(new RegExp(`/history/${act.id}`));
      await page.goBack();
      await z.waitFor();
      // Andres økt åpnes på øktsiden med alle sett (oppvarming W). Others' workouts open on the workout page.
      await z.getByRole('button', { name: /^Se hele økta/ }).click();
      const workoutPage = page.locator('[data-activity-page="z1"]');
      await workoutPage.getByText('W', { exact: true }).first().waitFor();
      await shot('okt-fra-feeden');
      // Direkte adresse (f.eks. etter omlasting) henter økta selv. A direct open fetches the workout itself.
      await page.reload();
      await workoutPage.getByText('W', { exact: true }).first().waitFor();
      await page.goBack();
      await z.waitFor();
      // Utestengt fra Sosialt: advarsel med grunn og tid igjen, «Forstått», så bare trening; sosiale sider er låst.
      // Banned from Social: warning with reason and time left, then only training; social pages are locked.
      const meId = (await fakeStore()).profiles.find((p) => p.handle === 'ola.lofter').user_id;
      const banned = await fakeStore();
      banned.bans = [
        {
          user_id: meId,
          reason: 'Trakassering i kommentarer',
          until: new Date(Date.now() + (7 * 24 + 1) * 3600e3).toISOString(),
          created_at: new Date().toISOString(),
        },
      ];
      await putFake(banned);
      await page.reload();
      const banScreen = page.locator('[data-ban-screen="warning"]');
      await banScreen.getByText('Trakassering i kommentarer').waitFor();
      assert.match(await banScreen.locator('[data-ban-left]').innerText(), /^7 dager/, 'viser tiden som er igjen');
      await shot('utestengt');
      await btn('Forstått').click();
      await page.getByRole('heading', { name: 'Bare trening er tilgjengelig nå' }).waitFor();
      await page.locator('[data-ban-screen]').getByRole('button', { name: 'Til treningen' }).click();
      await page.locator('[data-ban-screen]').waitFor({ state: 'detached' });
      await nav().getByRole('link', { name: 'Sosialt' }).click();
      await page.locator('[data-social-locked]').waitFor();
      assert.equal(await page.locator('[data-activity]').count(), 0, 'ingen feed mens du er utestengt');
      await shot('sosialt-stengt');
      // Advarselen vises bare én gang per utestenging. The warning shows once per ban.
      await page.reload();
      await page.locator('[data-social-locked]').waitFor();
      assert.equal(await page.locator('[data-ban-screen]').count(), 0, 'advarselen vises ikke på nytt');
      // Opphevet: Sosialt virker igjen. Lifted: Social works again.
      const lifted = await fakeStore();
      lifted.bans = [];
      await putFake(lifted);
      await page.reload();
      await page.getByRole('tab', { name: 'Feed' }).click();
      await z.getByText('Zara push').waitFor();
      // Kudos: «Reager» åpner valgene; trykk 🔥, så igjen for å fjerne
      await z.getByRole('button', { name: 'Reager' }).click();
      await z.getByRole('button', { name: '🔥 0' }).click();
      await z.getByRole('button', { name: 'Reagert' }).waitFor();
      assert.equal((await fakeStore()).reactions.length, 1, 'reaksjonen er lagret');
      // Se hvem som reagerte
      await z.getByRole('button', { name: /reaksjoner, se hvem/ }).click();
      const who = page.getByRole('list', { name: 'Hvem som reagerte' });
      await who.locator('[data-person="ola.lofter"]').waitFor();
      await who.getByLabel('🔥').waitFor();
      await page.getByRole('dialog').getByRole('button', { name: 'Lukk' }).last().click();
      await who.waitFor({ state: 'detached' });
      assert.ok(
        (await fakeStore()).notifications.some((n) => n.user_id === 'zara-id' && n.kind === 'reaction'),
        'Zara får varsel',
      );
      await z.getByRole('button', { name: 'Reagert' }).click();
      await z.getByRole('button', { name: '💪 0' }).click();
      await z.getByRole('button', { name: 'Reagert' }).click();
      await z.getByRole('button', { name: '💪 1', pressed: true }).waitFor();
      assert.equal((await fakeStore()).reactions[0].emoji, '💪', 'bytter reaksjon');
      await z.getByRole('button', { name: '💪 1' }).click();
      await z.getByRole('button', { name: 'Reager' }).waitFor();
      for (let i = 0; i < 20 && (await fakeStore()).reactions.length > 0; i++) await page.waitForTimeout(150);
      assert.equal((await fakeStore()).reactions.length, 0, 'reaksjonen er fjernet');
      // Egen økt: fjern fra feeden
      await page.locator(`[data-activity="${act.id}"]`).getByRole('button', { name: 'Valg for økta' }).click();
      await btn('Fjern fra feeden').click();
      await page.getByText('Økta er fjernet fra feeden').waitFor();
      for (let i = 0; i < 40 && (await mine()).length > 0; i++) await page.waitForTimeout(250);
      assert.equal((await mine()).length, 0, 'fjernet fra serveren');
      // Fra historikken: del igjen, så slett økta → borte fra feeden
      await nav().getByRole('link', { name: 'Fremgang' }).click();
      await page.getByRole('navigation', { name: 'Fremgang og historikk' }).getByRole('link', { name: 'Historikk' }).click();
      await btn(/1 øvelse/)
        .first()
        .click();
      // Vent til bryteren har lest om økta er delt. Wait for the switch to load its state.
      for (let i = 0; i < 20 && (await shareSwitch.isChecked()); i++) await page.waitForTimeout(150);
      assert.equal(await shareSwitch.isChecked(), false, 'viser at den ikke er delt');
      await page.getByRole('switch', { name: 'Del i feeden' }).check();
      for (let i = 0; i < 40 && (await mine()).length === 0; i++) await page.waitForTimeout(250);
      assert.equal((await mine()).length, 1, 'delt igjen');
      await btn('Valg').click();
      await btn('Slett økt').click();
      for (let i = 0; i < 40 && (await mine()).length > 0; i++) await page.waitForTimeout(250);
      assert.equal((await mine()).length, 0, 'slettet økt er borte fra feeden');
    }

    // ===== Steg 7: ledertavler =====
    {
      const st = await fakeStore();
      const old = new Date(Date.now() - 40 * 86_400_000).toISOString();
      st.activities.push({
        user_id: 'zara-id',
        id: 'z0',
        name: 'Gammel',
        started_at: old,
        ended_at: old,
        created_at: old,
        updated_at: old,
        data: {
          version: 1,
          duration_s: 60,
          sets: 1,
          reps: 1,
          volume_kg: 1,
          exercises: [],
          records: [],
          muscles: {},
          lifts: {},
          tier: { index: 4, score: 40 },
        },
      });
      await putFake(st);
      // Ola er under 16 (valgt tidligere): tavlene er låst
      await nav().getByRole('link', { name: 'Sosialt' }).click();
      await page.getByRole('tab', { name: 'Topp' }).click();
      await page.getByText('Ledertavlene er for deg som er 16 år eller eldre.').waitFor();
      // 16+ og synlighet «Ledertavler»
      await nav().getByRole('link', { name: 'Profil' }).click();
      await btn('Endre sosial profil').click();
      await btn('Ja', { exact: true }).click();
      await page
        .getByRole('dialog')
        .getByRole('radio', { name: /^2\. Ledertavler/ })
        .click();
      await btn('Lagre', { exact: true }).click();
      await page.getByText('Sosial profil lagret').waitFor();
      await nav().getByRole('link', { name: 'Sosialt' }).click();
      await page.getByRole('tab', { name: 'Topp' }).click();
      // Sterkest: Zara (åpen) og Ola (deg). Per og Liv er private og vises ikke.
      const board = page.getByRole('list', { name: 'Sterkest' });
      await board.getByText('Zara', { exact: true }).waitFor();
      await board.getByText('(deg)').waitFor();
      assert.equal(await board.getByText('Per', { exact: true }).count(), 0, 'private kontoer er ikke på tavla');
      await shot('ledertavle');
      // Fremgang: Zara 40 → 45 = +5
      await btn('Fremgang').click();
      await page.getByRole('list', { name: 'Fremgang' }).getByText('+5 p', { exact: true }).waitFor();
      // Flest økter denne måneden
      await btn('Flest økter').click();
      await page.getByRole('list', { name: 'Flest økter' }).or(page.getByText('Ingen på denne tavla ennå.')).first().waitFor();
      // Mitt nivå: Ola er Rookie, Zara er Løfter → bare Ola
      await btn('Sterkest').click();
      await btn('Mitt nivå').click();
      await page.getByText('Bare de på ditt nivå: Rookie.').waitFor();
      await page.getByRole('list', { name: 'Sterkest' }).getByText('(deg)').waitFor();
      assert.equal(
        await page.getByRole('list', { name: 'Sterkest' }).getByText('Zara', { exact: true }).count(),
        0,
        'andre nivåer er ikke med',
      );
      // Bare de du følger: Ola følger ikke Zara lenger (blokkert og opphevet tidligere)
      await btn('Følger', { exact: true }).click();
      await page.getByRole('list', { name: 'Sterkest' }).getByText('(deg)').waitFor();
      assert.equal(
        await page.getByRole('list', { name: 'Sterkest' }).getByText('Zara', { exact: true }).count(),
        0,
        'bare deg og dem du følger',
      );
    }

    // ===== Steg 8: Folk du kanskje kjenner (forslag), søk, «Oppdag folk» i feeden og varselet om forslag =====
    {
      const ago = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
      const st = await fakeStore();
      for (let i = 1; i <= 6; i++)
        st.profiles.push({ ...zara, user_id: `open-${i}`, handle: `aapen_${i}`, display_name: `Åpen ${i}`, visibility: 3 });
      // Mia: privat, 16+ (foreslås, uten nivå). Ung: under 16 (foreslås aldri).
      st.profiles.push(
        { ...zara, user_id: 'mia-id', handle: 'mia_test', display_name: 'Mia', visibility: 1 },
        { ...zara, user_id: 'ung-id', handle: 'ung_test', display_name: 'Ung', visibility: 1, is_16_plus: false },
      );
      // Du følger Per; Per følger Åpen 3 og Mia → felles venn
      const acc = (a, b) => ({ follower: a, followee: b, status: 'accepted', created_at: ago(30), accepted_at: ago(30) });
      st.follows = st.follows.filter((f) => !(f.follower === me && f.followee === 'per-id'));
      st.follows.push(acc(me, 'per-id'), acc('per-id', 'open-3'), acc('per-id', 'mia-id'));
      for (let i = 0; i < 5; i++) {
        st.activities.push({
          user_id: 'per-id',
          id: `p${i}`,
          name: `Per økt ${i + 1}`,
          started_at: ago(10 + i),
          ended_at: ago(9 + i),
          created_at: ago(9 + i),
          updated_at: ago(9 + i),
          data: {
            version: 1,
            duration_s: 3600,
            sets: 1,
            reps: 8,
            volume_kg: 480,
            records: [],
            muscles: {},
            lifts: {},
            tier: null,
            exercises: [
              {
                exercise_id: 'ex-benkpress',
                name: 'Benkpress',
                kind: 'weight',
                muscle_group: 'Bryst',
                sets: [{ weight: 60, reps: 8, set_type: 'normal' }],
              },
            ],
          },
        });
      }
      await putFake(st);
      await page.reload();
      await nav().getByRole('link', { name: 'Sosialt' }).click();
      await page.getByRole('tab', { name: /Folk/ }).click();
      const sugg = page.getByRole('list', { name: 'Folk du kanskje kjenner' });
      await sugg.locator('[data-person]').first().waitFor();
      const handles = async () => sugg.locator('[data-person]').evaluateAll((els) => els.map((e) => e.getAttribute('data-person')));
      // Felles venner først: Mia og Åpen 3 (følges av Per)
      assert.deepEqual((await handles()).slice(0, 2).sort(), ['aapen_3', 'mia_test'], 'felles venner først');
      await sugg.locator('[data-person="mia_test"]').getByText('Følges av Per').waitFor();
      assert.equal((await handles()).length, 5, '5 vises først');
      await btn(/^Vis \d+ til$/).click();
      const all = await handles();
      for (const h of ['ung_test', 'liv_test', 'per_test', 'ola.lofter']) assert.ok(!all.includes(h), `${h} er ikke foreslått`);
      await shot('folk-forslag');
      // Søk på navn finner også private 16+, ikke under 16
      const find = page.getByLabel('Søk etter folk');
      await find.fill('åpen 3');
      await page.getByRole('list', { name: 'Treff' }).locator('[data-person="aapen_3"]').waitFor();
      assert.equal(await page.getByRole('list', { name: 'Treff' }).locator('[data-person]').count(), 1, 'ett treff');
      await find.fill('Mia');
      await page.getByRole('list', { name: 'Treff' }).locator('[data-person="mia_test"]').waitFor();
      await find.fill('Ung');
      await page.getByText('Fant ingen som heter «Ung».', { exact: false }).waitFor();
      await find.fill('');
      // Følg rett fra forslagene
      await sugg.locator('[data-person="aapen_1"]').getByRole('button', { name: 'Følg' }).click();
      await sugg.locator('[data-person="aapen_1"]').getByRole('button', { name: 'Følger' }).waitFor();
      // Antall følgere på egen profil (bildet øverst på Sosialt). Per følger deg; du følger Per og Åpen 1, Liv venter
      await page.getByRole('link', { name: 'Din profil' }).click();
      await page.locator('[data-follow-counts]').filter({ hasText: '1 Følgere' }).filter({ hasText: '2 Følger' }).waitFor();
      // Trykk på tallene åpner Folk
      await page.locator('[data-follow-counts]').first().click();
      await page.getByRole('tab', { name: /Folk/, selected: true }).waitFor();
      // Feeden: «Oppdag folk» etter 4 økter, med nye folk; × skjuler
      await page.getByRole('tab', { name: 'Feed' }).click();
      const card = page.getByRole('region', { name: 'Oppdag folk' }).first();
      await card.waitFor();
      const before = await card.evaluate(
        (el) =>
          [...document.querySelectorAll('[data-activity]')].filter((a) => a.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
            .length,
      );
      assert.equal(before, 4, 'kortet kommer etter 4 økter');
      const first = await card.locator('[data-person]').first().getAttribute('data-person');
      await card
        .getByRole('button', { name: /^Skjul / })
        .first()
        .click();
      assert.notEqual(await card.locator('[data-person]').first().getAttribute('data-person'), first, 'skjult person er borte');
      await card.scrollIntoViewIfNeeded();
      await shot('feed-oppdag');
      // Varselet om forslag (vises én gang for private 16+; ny profil har allerede fått forklaringen)
      await page.evaluate(async (name) => {
        const db = await new Promise((res, rej) => {
          const r = indexedDB.open(name);
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').delete('notice:suggestions-1.4');
        await new Promise((res) => (tx.oncomplete = res));
        db.close();
      }, `gym-${me}`);
      await page.reload();
      const notice = page.getByRole('dialog', { name: 'Nytt: Folk du kanskje kjenner' });
      await notice.waitFor();
      await shot('varsel-forslag');
      await notice.getByRole('button', { name: 'Ikke vis meg i forslag' }).click();
      await notice.waitFor({ state: 'detached' });
      assert.equal((await fakeStore()).profiles.find((p) => p.user_id === me).suggestable, false, 'slått av fra varselet');
      // … og på igjen under Profil
      await nav().getByRole('link', { name: 'Profil' }).click();
      const sw = page.getByRole('switch', { name: 'Vis meg i forslag' });
      assert.equal(await sw.getAttribute('aria-checked'), 'false', 'bryteren er av');
      await sw.click();
      await page.getByText('Du kan foreslås for andre').waitFor();
      assert.equal((await fakeStore()).profiles.find((p) => p.user_id === me).suggestable, true, 'slått på igjen');
      await page.reload();
      assert.equal(await notice.count(), 0, 'varselet vises bare én gang');
      // Blokkerte vises ikke i forslag
      const st2 = await fakeStore();
      st2.blocks.push({ blocker: 'open-2', blocked: me });
      // Steg 9 forventer at du ikke følger Per tilbake
      st2.follows = st2.follows.filter((f) => !(f.follower === me && f.followee === 'per-id'));
      await putFake(st2);
      await page.reload();
      await nav().getByRole('link', { name: 'Sosialt' }).click();
      await page.getByRole('tab', { name: /Folk/ }).click();
      await sugg.locator('[data-person]').first().waitFor();
      assert.equal(await sugg.locator('[data-person="aapen_2"]').count(), 0, 'den som blokkerte deg er borte');
      await nav().getByRole('link', { name: 'Sosialt' }).click();
      await page.getByRole('tab', { name: 'Feed' }).waitFor();
    }

    // ===== Steg 9: utfordringer =====
    {
      const iso = (msFromNow) => new Date(Date.now() + msFromNow).toISOString();
      const DAY = 86_400_000;
      const act = (user, id, at) => ({
        user_id: user,
        id,
        name: id,
        started_at: at,
        ended_at: at,
        created_at: at,
        updated_at: at,
        data: {
          version: 1,
          duration_s: 60,
          sets: 1,
          reps: 5,
          volume_kg: 500,
          exercises: [],
          records: [],
          muscles: {},
          lifts: {},
          tier: null,
        },
      });
      await page.getByRole('tab', { name: 'Utfordringer' }).click();
      await page.getByText('Ingen utfordringer ennå').waitFor();
      await btn('Ny utfordring').click();
      // Hvem kan utfordres: Åpen 1 (åpen, du følger). Per følger deg, men du følger ikke Per tilbake.
      await page.getByLabel('Inviter Åpen 1').waitFor();
      assert.equal(await page.getByLabel('Inviter Per').count(), 0, 'kan ikke utfordre en du ikke følger gjensidig');
      assert.ok(await btn('Send utfordring').isDisabled(), 'må invitere noen');
      // Standard: «Først til målet» med løft og målvekt. Pull-ups kan ikke velges (kroppsvekten ville blitt synlig)
      const lifts = await page.getByRole('combobox').locator('option').allTextContents();
      assert.ok(lifts.includes('Knebøy') && !lifts.some((l) => /pull-ups/i.test(l)), 'løft uten pull-ups');
      await page.getByRole('combobox').selectOption({ label: 'Knebøy' });
      await btn('Målvekt pluss').click();
      assert.equal(await page.getByLabel('Navn', { exact: true }).inputValue(), 'Først til 102,5 kg knebøy', 'navn foreslås med målvekt');
      await page.getByText('Den som først løfter 102,5 kg i Knebøy (minst 1 rep), vinner.').waitFor();
      await btn('Størst fremgang', { exact: true }).click();
      assert.equal(await page.getByLabel('Navn', { exact: true }).inputValue(), 'Knebøy – 1 uke', 'navn foreslås');
      // Flest økter, 2 uker
      await btn('Flest økter', { exact: true }).click();
      await btn('2 uker', { exact: true }).click();
      assert.equal(await page.getByLabel('Navn', { exact: true }).inputValue(), 'Flest økter – 2 uker');
      await page.getByLabel('Inviter Åpen 1').check();
      await shot('utfordring-ny');
      await btn('Send utfordring').click();
      await page.getByRole('heading', { name: 'Flest økter – 2 uker' }).waitFor();
      await page.getByText('Venter på svar').waitFor();
      const standings = page.getByRole('list', { name: 'Stilling' });
      await standings.getByText('(deg)').waitFor();
      // Åpen 1 blir med og trener: stillingen regnes fra delte økter
      const st = await fakeStore();
      const ch = st.challenges.find((c) => c.title === 'Flest økter – 2 uker');
      assert.equal(ch.creator, me, 'du laget utfordringen');
      st.members.find((m) => m.challenge_id === ch.id && m.user_id === 'open-1').status = 'joined';
      st.activities.push(act('open-1', 'o1', iso(60_000)));
      // Invitasjon til deg fra Åpen 1, og en ferdig utfordring som Åpen 1 vant
      st.challenges.push({
        id: 'inv-1',
        creator: 'open-1',
        kind: 'weekly',
        exercise_id: null,
        target: 2,
        title: 'Uka',
        starts_at: iso(-DAY),
        ends_at: iso(6 * DAY),
        created_at: iso(-DAY),
      });
      st.members.push(
        { challenge_id: 'inv-1', user_id: 'open-1', status: 'joined', invited_at: iso(-DAY), joined_at: iso(-DAY) },
        { challenge_id: 'inv-1', user_id: me, status: 'invited', invited_at: iso(-DAY), joined_at: null },
      );
      st.challenges.push({
        id: 'done-1',
        creator: 'open-1',
        kind: 'workouts',
        exercise_id: null,
        target: null,
        title: 'Forrige uke',
        starts_at: iso(-10 * DAY),
        ends_at: iso(-DAY),
        created_at: iso(-10 * DAY),
      });
      st.members.push(
        { challenge_id: 'done-1', user_id: 'open-1', status: 'joined', invited_at: iso(-10 * DAY), joined_at: iso(-10 * DAY) },
        { challenge_id: 'done-1', user_id: me, status: 'joined', invited_at: iso(-10 * DAY), joined_at: iso(-10 * DAY) },
      );
      st.activities.push(act('open-1', 'o0', iso(-5 * DAY)));
      await putFake(st);
      await page.reload();
      await standings.locator('[data-standing="aapen_1"]').getByText('1 økt').waitFor();
      assert.equal(await standings.locator('li').first().getAttribute('data-standing'), 'aapen_1', 'Åpen 1 leder');
      await shot('utfordring');
      // Invitasjon: bli med
      await page.goBack();
      await page.getByRole('tab', { name: 'Utfordringer' }).click();
      const invite = page.locator('[data-challenge="Uka"]');
      await invite.getByText('Fra Åpen 1', { exact: false }).waitFor();
      await shot('utfordringer');
      await invite.getByRole('button', { name: 'Bli med' }).click();
      await page.getByText('Du er med!').waitFor();
      assert.equal((await fakeStore()).members.find((m) => m.challenge_id === 'inv-1' && m.user_id === me).status, 'joined', 'med i Uka');
      // Ferdig utfordring: vinneren vises
      await page.locator('[data-challenge="Forrige uke"]').getByRole('link').click();
      await page.getByText('🏆 Åpen 1 vant').waitFor();
      await page.goBack();
      // Avlys din egen utfordring
      await page.locator('[data-challenge="Flest økter – 2 uker"]').getByRole('link').click();
      await btn('Avlys utfordringen').click();
      await page.getByRole('dialog').getByRole('button', { name: 'Avlys' }).click();
      await page.getByRole('tab', { name: 'Utfordringer' }).waitFor();
      assert.ok(!(await fakeStore()).challenges.some((c) => c.title === 'Flest økter – 2 uker'), 'utfordringen er avlyst');
    }

    // ===== Steg 10: innboks =====
    {
      const iso = (ms) => new Date(Date.now() + ms).toISOString();
      const st = await fakeStore();
      // Gamle varsler fra stegene over regnes som lest, så vi ser bare de nye.
      for (const n of st.notifications) n.read_at ??= iso(-1000);
      st.profiles.push({ ...zara, user_id: 'kim-id', handle: 'kim_test', display_name: 'Kim', visibility: 1 });
      st.follows.push({ follower: 'kim-id', followee: me, status: 'pending', created_at: iso(-60_000), accepted_at: null });
      st.challenges.push({
        id: 'duell-1',
        creator: 'open-1',
        kind: 'volume',
        exercise_id: null,
        target: null,
        title: 'Ny duell',
        starts_at: iso(-1000),
        ends_at: iso(7 * 86_400_000),
        created_at: iso(-1000),
      });
      st.members.push(
        { challenge_id: 'duell-1', user_id: 'open-1', status: 'joined', invited_at: iso(-1000), joined_at: iso(-1000) },
        { challenge_id: 'duell-1', user_id: me, status: 'invited', invited_at: iso(-1000), joined_at: null },
      );
      const note = (kind, actor, payload, ago) => ({
        id: `n-${kind}`,
        user_id: me,
        kind,
        actor,
        payload,
        read_at: null,
        created_at: iso(-ago),
      });
      st.notifications.push(
        note('follow_request', 'kim-id', {}, 60_000),
        note('reaction', 'open-1', { activity_id: 'x', emoji: '🔥' }, 120_000),
        note('challenge_invite', 'open-1', { challenge_id: 'duell-1', title: 'Ny duell' }, 30_000),
      );
      await putFake(st);
      await page.reload();
      // Merke på Sosialt i bunnmenyen og på bjella
      await nav().getByLabel('3 nye varsler').waitFor();
      await nav()
        .getByRole('link', { name: /Sosialt/ })
        .click();
      await btn('Varsler, 3 nye').click();
      await page.getByRole('heading', { name: 'Varsler' }).waitFor();
      // Varslene er gruppert: «I dag», «Denne uka», «Tidligere». Grouped by when.
      const list = page.getByRole('list', { name: 'I dag' });
      await page.getByRole('heading', { name: 'I dag' }).waitFor();
      await list.getByText('Åpen 1 utfordret deg: «Ny duell»').waitFor();
      await list.getByText('Åpen 1 ga 🔥 på økta di').waitFor();
      await shot('varsler');
      // Godta forespørselen rett i innboksen
      await list.locator('[data-notification="follow_request"]').getByRole('button', { name: 'Godta' }).click();
      await page.getByText('Godtatt', { exact: true }).waitFor();
      assert.equal((await fakeStore()).follows.find((f) => f.follower === 'kim-id').status, 'accepted', 'Kim er godtatt');
      // Åpnet = lest: merkene er borte
      for (let i = 0; i < 20 && (await fakeStore()).notifications.some((n) => n.user_id === me && !n.read_at); i++)
        await page.waitForTimeout(100);
      assert.ok(!(await fakeStore()).notifications.some((n) => n.user_id === me && !n.read_at), 'alt er lest');
      assert.equal(
        await nav()
          .getByLabel(/nye varsler/)
          .count(),
        0,
        'ingen merke i bunnmenyen',
      );
      // Trykk på invitasjonen: åpner utfordringen
      await list.getByText('Åpen 1 utfordret deg: «Ny duell»').click();
      await page.getByRole('heading', { name: 'Ny duell' }).waitFor();
      await btn('Bli med').waitFor();
      // Kudos-varselet åpner feeden
      await page.goBack();
      await list.getByText('Åpen 1 ga 🔥 på økta di').click();
      await page.getByRole('tab', { name: 'Feed', selected: true }).waitFor();
      assert.equal(await btn('Varsler', { exact: true }).count(), 1, 'bjella uten nye');

      // Merker (deles ut av databasen): vises på egen profil og på andres
      const st2 = await fakeStore();
      const badge = (user, id, extra) => ({
        id,
        user_id: user,
        ref: id,
        title: null,
        board: null,
        tier_index: null,
        period: null,
        awarded_at: iso(-1000),
        ...extra,
      });
      st2.badges = [
        badge(me, 'b1', { kind: 'challenge', title: 'Uka' }),
        badge(me, 'b2', { kind: 'board', board: 'gain', tier_index: 1, period: '2026-10-01' }),
        badge('open-1', 'b3', { kind: 'board', board: 'level', tier_index: 4, period: '2026-10-01' }),
      ];
      await putFake(st2);
      await page.reload();
      await page.getByRole('link', { name: 'Din profil' }).click();
      const mineBadges = page.getByRole('list', { name: 'Merker' });
      await mineBadges.getByText('Vant «Uka»').waitFor();
      await mineBadges.getByText('#1 Fremgang · Rookie · okt 2026').waitFor();
      await shot('merker');
      await page.goto(page.url().replace(/#.*$/, '#/u/aapen_1'));
      await page.getByRole('list', { name: 'Merker' }).getByText('#1 Sterkest · Løfter · okt 2026').waitFor();
    }
    await nav().getByRole('link', { name: 'Fremgang' }).click();
    const tabs = page.getByRole('navigation', { name: 'Fremgang og historikk' });
    await expectSlide(tabs, () => tabs.getByRole('link', { name: 'Historikk' }).click(), 'fremgang-historikk');
    await btn(/1 øvelse/)
      .first()
      .waitFor();
    assert.match(
      await nav().getByRole('link', { name: 'Fremgang' }).getAttribute('class'),
      /text-accent/,
      'Fremgang er aktiv på Historikk',
    );
    await shot('historikk-under-fremgang');
    // Åpne en økt og gå tilbake: fortsatt under Fremgang
    await btn(/1 øvelse/)
      .first()
      .click();
    await page.goBack();
    await tabs.getByRole('link', { name: 'Fremgang' }).click();
    await page.getByRole('heading', { name: 'Fremgang', exact: true }).waitFor();
    // Kontotypen ligger i profilen og overlever omlasting
    await page.reload();
    await nav().getByRole('link', { name: 'Sosialt' }).waitFor();
    // Tilbake til treningskonto: appen er som før
    await openSettings();
    await page.getByRole('radio', { name: /Trening/ }).click();
    await page.evaluate(() => localStorage.removeItem('repgrade-social-fake'));
    await nav().getByRole('link', { name: 'Historikk' }).waitFor();
    assert.equal(await nav().getByRole('link', { name: 'Sosialt' }).count(), 0, 'ingen Sosialt-fane på treningskonto');
    await nav().getByRole('link', { name: 'Fremgang' }).click();
    await page.getByRole('heading', { name: 'Fremgang', exact: true }).waitFor();
    assert.equal(await page.getByRole('navigation', { name: 'Fremgang og historikk' }).count(), 0, 'ingen faner på Fremgang');
    await nav().getByRole('link', { name: 'Historikk' }).click();
    await btn(/1 øvelse/)
      .first()
      .waitFor();
  }

  // 6b. Etter en oppdatering fra 1.0 (uten nyhetsskjerm): «Nytt i denne versjonen» vises én gang
  // Ny telefon (ingen kjent versjon): ingen nyheter
  await page.evaluate(() => localStorage.removeItem('repgrade-seen-version'));
  await page.reload();
  await page.getByRole('navigation').first().waitFor();
  await page.waitForTimeout(800);
  assert.equal(
    await page.getByRole('dialog').getByRole('heading', { name: 'RepGrade utvikles ikke lenger' }).count(),
    0,
    'ingen nyheter på ny telefon',
  );
  // Oppdatert fra 1.3.0: nyhetene for de siste versjonene (opptil 3) vises, gruppert per versjon, med den nyeste som overskrift
  await page.evaluate(() => localStorage.setItem('repgrade-seen-version', '1.3.0'));
  await page.reload();
  await page.getByRole('dialog').getByRole('heading', { name: 'RepGrade utvikles ikke lenger' }).waitFor();
  await page.getByText('Versjon 2.16.1').waitFor();
  await page.getByText('Versjon 2.16.0').waitFor();
  assert.equal(await page.getByText('Versjon 2.15.1').count(), 0, 'høyst tre versjoner vises');
  await page
    .getByRole('dialog')
    .getByText(/Dra et ark ned for å lukke det/)
    .first()
    .waitFor();
  await shot('nytt-etter-oppdatering');
  await page.getByRole('dialog').getByRole('button', { name: 'Fortsett' }).click();
  await page.reload();
  await page.getByRole('navigation').first().waitFor();
  await page.waitForTimeout(800);
  assert.equal(
    await page.getByRole('dialog').getByRole('heading', { name: 'RepGrade utvikles ikke lenger' }).count(),
    0,
    'nyhetene vises bare én gang',
  );

  // 6c. Avvikling: popup én gang per enhet, og en fast beskjed på Hjem som ikke kan lukkes.
  // Wind-down: one-time popup per device, and a permanent Home banner without a close button.
  await page.evaluate(() => localStorage.removeItem('repgrade-wind-down-seen'));
  await page.reload();
  await page.getByRole('dialog', { name: 'RepGrade utvikles ikke lenger' }).waitFor();
  await shot('avvikling-popup');
  await page.getByRole('dialog').getByRole('button', { name: 'Skjønner' }).click();
  await page.reload();
  await page.getByRole('navigation').first().waitFor();
  await page.waitForTimeout(800);
  assert.equal(await page.getByRole('dialog').count(), 0, 'avviklingspopupen vises bare én gang');
  await page.getByRole('navigation').getByRole('link', { name: 'Hjem' }).click();
  const windDown = page.locator('[data-wind-down]');
  await windDown.getByRole('heading', { name: 'RepGrade utvikles ikke lenger' }).waitFor();
  assert.equal(await windDown.getByRole('button', { name: /Lukk/ }).count(), 0, 'beskjeden på Hjem kan ikke lukkes');
  await shot('avvikling-hjem');

  // 7. Fremgang og øvelse
  await page.getByRole('navigation').getByRole('link', { name: 'Fremgang' }).click();
  // Hevy-mønsteret: ett tall for denne uka, nedtrekksliste for tidsrom, piller under grafen
  await page.locator('[data-stat-card]').getByText('denne uka').waitFor();
  await pickRange('12m');
  await page.waitForFunction(() => document.querySelector('[data-range-value]')?.getAttribute('data-range-value') === '12m');
  await btn('Volum', { exact: true }).click();
  await page.getByRole('img', { name: /^Graf: Volum per (uke|måned)/ }).waitFor();
  await btn('Tid', { exact: true }).click();
  await shot('fremgang');
  // Trykk på en stolpe: overskriften viser den uka, de andre stolpene dempes; trykk igjen for denne uka.
  // Tap a bar: the headline shows that week; tap again to go back to this week.
  const bars = await page.locator('[data-bar-trend]').first().boundingBox();
  await page.mouse.click(bars.x + 60, bars.y + bars.height - 40);
  await page.locator('[data-bar-trend][data-picked]').first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('[data-stat-card]').first().getByText('denne uka').count(), 0, 'overskriften viser valgt stolpe');
  await shot('fremgang-valgt-stolpe');
  await page.mouse.click(bars.x + 60, bars.y + bars.height - 40);
  await page.locator('[data-stat-card]').first().getByText('denne uka').waitFor();
  await pickRange('3m');
  // Hovedløft og alle øvelser er egne faner
  await expectSlide(page.locator('[data-progress-tabs]'), () => page.getByRole('tab', { name: 'Hovedløft' }).click(), 'faner');
  await page.getByText('Teller i styrkenivået · beste 1RM').waitFor();
  await btn(/Knebøy/).waitFor();
  assert.equal(await btn(/Lateral raise|Sidehev/).count(), 0, 'bare hovedløft under Hovedløft');
  await shot('fremgang-hovedloft');
  await page.getByRole('tab', { name: 'Alle øvelser' }).click();
  await btn(/Knebøy/).click();
  await page.getByRole('img', { name: /Graf/ }).waitFor();
  await page.getByText('Prosent av 1RM').waitFor();
  await shot('ovelse');
  // Historikk-fanen viser alle økter med settene. The History tab lists every workout with its sets.
  await page.getByRole('tab', { name: 'Historikk' }).click();
  await page.locator('[data-exercise-history] li').first().waitFor();
  await shot('ovelse-historikk');

  // 7b. 3D-demo for et stort løft: lerretet tegnes, pause og sakte film virker, og figuren kan snus
  await page.getByRole('tab', { name: 'Slik gjør du' }).click();
  // Demoen viser først et stillbilde; 3D lastes først ved trykk.
  await page.locator('[data-demo-poster="kneboy"]').waitFor();
  assert.equal(await page.locator('[data-demo3d]').count(), 0, '3D lastes ikke før man trykker');
  await btn('Vis 3D-demo av Knebøy').click();
  const demo = page.locator('[data-demo3d="kneboy"]');
  await demo.locator('canvas').waitFor();
  await demo.getByText(/Ned: hofta bak|Opp: press gjennom/).waitFor();
  await page.waitForTimeout(600);
  const pixels = async () => (await demo.locator('canvas').screenshot({ animations: 'allow' })).toString('base64');
  const a = await pixels();
  await page.waitForTimeout(500);
  assert.notEqual(await pixels(), a, '3D-figuren beveger seg');
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('3d-demo');
  await demo.getByRole('button', { name: 'Pause' }).click();
  await demo.getByRole('button', { name: 'Spill av' }).waitFor();
  await page.waitForTimeout(200);
  const still = await pixels();
  await page.waitForTimeout(400);
  assert.equal(await pixels(), still, 'står stille på pause');
  const box = await demo.locator('canvas').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  assert.notEqual(await pixels(), still, 'figuren snus når man drar');
  await demo.getByRole('button', { name: '0,5×' }).click();
  assert.equal(await demo.getByRole('button', { name: '0,5×' }).getAttribute('aria-pressed'), 'true');
  await demo.getByRole('button', { name: 'Spill av' }).click();

  // 8. Kroppsvekt
  await page.goBack();
  // Tilbake på samme fane (Alle øvelser); kroppsvekt ligger under Oversikt
  await page.getByRole('tab', { name: 'Alle øvelser', selected: true }).waitFor();
  await page.getByRole('tab', { name: 'Oversikt' }).click();
  await page.getByRole('link', { name: /Kroppsvekt/ }).click();
  await page.getByPlaceholder('Vekt i dag (kg)').fill('82,5');
  await btn('Logg').click();
  await page.getByText('82,5 kg').first().waitFor();

  // 8b. Etterregistrert økt fra forrige uke (påvirker ikke ukemålet), så endre den i historikken
  await btn('Start økt').click();
  await btn(/Logg tidligere økt/).click();
  await page.locator('#past-date').fill(isoDay(8));
  await btn('Start registrering').click();
  await btn('Legg til øvelse').click();
  await page.getByPlaceholder('Søk blant øvelser').fill('benk');
  await page.getByRole('checkbox', { name: /^Benkpress Bryst/ }).click();
  await btn('Legg til (1)').click();
  await logSet(1, 60, 10);
  await btn('Avslutt', { exact: true }).click();
  await page.getByRole('group', { name: 'Varighet' }).waitFor();
  await shot('etterregistrert');
  await btn('Lagre økt').click();
  await page.getByText('Økt fullført').waitFor();
  await btn('Ferdig').click();
  await page.getByRole('img', { name: '2 av 3 økter denne uka' }).waitFor();

  await page.getByRole('navigation').getByRole('link', { name: 'Historikk' }).click();
  await btn(/1 øvelse/)
    .nth(2)
    .waitFor();
  await btn(/1 øvelse/)
    .last()
    .click();
  await btn('Valg').click();
  await btn('Endre navn, dato og varighet').click();
  await page.locator('#edit-workout-name').fill('Bryst');
  await btn('Lagre endringer').click();
  await page.getByRole('heading', { name: 'Bryst' }).waitFor();

  // 9. Profil → logg ut
  await page.getByRole('navigation').getByRole('link', { name: 'Profil' }).click();
  await page.getByText('Medlem siden').waitFor();
  await shot('profil');
  await openSettings();
  await shot('innstillinger');
  await page.getByRole('navigation').getByRole('link', { name: 'Profil' }).click();
  await page.getByText('Medlem siden').waitFor();

  // 9-0. Treningen din: endre mål og dager direkte, og bytt program fra Profil
  await btn(/^Mål: Bli sterkere/).click();
  await dialog()
    .getByRole('button', { name: /Min egen vei/ })
    .click();
  await btn(/^Mål: Min egen vei/).waitFor();
  await btn(/^Økter per uke: 3/).click();
  await dialog().getByRole('button', { name: '5', exact: true }).click();
  await btn(/^Økter per uke: 5/).waitFor();
  await shot('profil-treningen-din');
  await page.getByRole('link', { name: /Program.*Bytt/ }).click();
  await page.getByRole('radio', { name: /^PPL \+ Overkropp \/ Underkropp.*Anbefalt/ }).waitFor();
  await page.getByRole('button', { name: '6 dager' }).click();
  await page.getByRole('radio', { name: /^Push \/ Pull \/ Bein ×2.*Anbefalt/ }).waitFor();
  await shot('programmer');
  await btn('Bruk dette programmet').click();
  await dialog()
    .getByText(/Du har 2 startrutiner fra et tidligere program/)
    .waitFor();
  await btn('Erstatt startrutinene').click();
  await page.getByRole('heading', { name: 'Rutiner', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Push B', exact: true }).waitFor();
  // Rekkefølgen bestemmer hva som står for tur: flytt Pull øverst
  const firstRoutine = () =>
    page
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { level: 2 }) })
      .first()
      .getByRole('heading', { level: 2 })
      .innerText();
  assert.equal(await firstRoutine(), 'Push');
  // 2.15: flytt, mappe og slett ligger bak «…» på hver rutine. Move, folder and delete sit behind "…".
  await btn('Valg: Pull', { exact: true }).click();
  await dialog().getByRole('button', { name: 'Flytt opp', exact: true }).click();
  await page.waitForTimeout(300);
  assert.equal(await firstRoutine(), 'Pull');
  await page.getByRole('listitem').first().getByText('Står for tur').waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Fullkropp A', exact: true }).count(), 0, 'gamle startrutiner er erstattet');
  // 8b. Mapper: programmet havner i en mappe; flytt en rutine til en ny mappe, fold sammen, gi nytt navn og fjern
  const ppl = page.locator('section[data-folder="Push / Pull / Bein ×2"]');
  await ppl.getByRole('heading', { name: 'Push B', exact: true }).waitFor();
  await btn('Valg: Bein B', { exact: true }).click();
  await dialog().getByRole('button', { name: 'Flytt til mappe', exact: true }).click();
  await btn('Ny mappe …').click();
  await page.getByLabel('Navn på mappen').fill('Beindager');
  await btn('Lagre').click();
  const legs = page.locator('section[data-folder="Beindager"]');
  await legs.getByRole('heading', { name: 'Bein B', exact: true }).waitFor();
  assert.equal(await ppl.getByRole('heading', { name: 'Bein B', exact: true }).count(), 0, 'Bein B er flyttet ut av programmappen');
  await shot('rutiner-mapper');
  await ppl.getByRole('button', { name: /^Push \/ Pull \/ Bein ×2/ }).click();
  await ppl.getByRole('heading', { name: 'Push B', exact: true }).waitFor({ state: 'detached' });
  await page.reload();
  await page.locator('section[data-folder="Beindager"]').waitFor();
  assert.equal(await ppl.getByRole('heading', { name: 'Push B', exact: true }).count(), 0, 'sammenfoldet mappe huskes');
  await ppl.getByRole('button', { name: /^Push \/ Pull \/ Bein ×2/ }).click();
  await ppl.getByRole('heading', { name: 'Push B', exact: true }).waitFor();
  await btn('Mappevalg: Beindager', { exact: true }).click();
  await shot('rutiner-mappevalg');
  await btn('Gi nytt navn').click();
  await page.getByLabel('Navn på mappen').fill('Bein');
  await btn('Lagre').click();
  await page.locator('section[data-folder="Bein"]').getByRole('heading', { name: 'Bein B', exact: true }).waitFor();
  await btn('Mappevalg: Bein', { exact: true }).click();
  await btn('Fjern mappen').click();
  await dialog().getByText('Mappen har 1 rutine. Vil du slette dem også?').waitFor();
  await dialog().getByRole('button', { name: 'Fjern mappen, behold rutinene' }).click();
  await page
    .getByRole('heading', { name: 'Uten mappe' })
    .or(page.getByText('Uten mappe', { exact: true }))
    .waitFor();
  await page.getByRole('heading', { name: 'Bein B', exact: true }).waitFor();
  assert.equal(await page.locator('section[data-folder="Bein"]').count(), 0, 'mappen er fjernet, rutinen beholdt');
  // Slett mappen med rutinene: rutinen forsvinner, og «Angre» henter alt tilbake
  await btn('Valg: Bein B', { exact: true }).click();
  await dialog().getByRole('button', { name: 'Flytt til mappe', exact: true }).click();
  await btn('Ny mappe …').click();
  await page.getByLabel('Navn på mappen').fill('Slett meg');
  await btn('Lagre').click();
  await page.locator('section[data-folder="Slett meg"]').getByRole('heading', { name: 'Bein B', exact: true }).waitFor();
  await btn('Mappevalg: Slett meg', { exact: true }).click();
  await btn('Fjern mappen').click();
  await dialog().getByRole('button', { name: 'Slett mappen og 1 rutine' }).click();
  await page.getByRole('heading', { name: 'Bein B', exact: true }).waitFor({ state: 'detached' });
  assert.equal(await page.locator('section[data-folder="Slett meg"]').count(), 0, 'mappen og rutinen er slettet');
  await btn('Angre').click();
  await page.locator('section[data-folder="Slett meg"]').getByRole('heading', { name: 'Bein B', exact: true }).waitFor();
  await btn('Mappevalg: Slett meg', { exact: true }).click();
  await btn('Fjern mappen').click();
  await dialog().getByRole('button', { name: 'Fjern mappen, behold rutinene' }).click();
  await page.getByRole('heading', { name: 'Bein B', exact: true }).waitFor();
  // Slett én rutine fra lista, og angre
  await btn('Valg: Bein B', { exact: true }).click();
  await dialog().getByRole('button', { name: 'Slett rutine', exact: true }).click();
  await page.getByRole('heading', { name: 'Bein B', exact: true }).waitFor({ state: 'detached' });
  await btn('Angre').click();
  await page.getByRole('heading', { name: 'Bein B', exact: true }).waitFor();
  // Egen rutine rett i en mappe: velg mappen med knappene i redigeringen
  await btn('Ny rutine', { exact: true }).click();
  await page.getByRole('group', { name: 'Velg en mappe du har' }).getByRole('button', { name: 'Push / Pull / Bein ×2' }).click();
  assert.equal(await page.locator('#routine-folder').inputValue(), 'Push / Pull / Bein ×2', 'mappen er fylt inn');
  // Mappene du har, som knapper: «Ingen mappe» tømmer feltet, en mappe fyller det inn
  await btn('Ingen mappe', { exact: true }).click();
  assert.equal(await page.locator('#routine-folder').inputValue(), '', 'ingen mappe');
  await page.getByRole('group', { name: 'Velg en mappe du har' }).getByRole('button', { name: 'Push / Pull / Bein ×2' }).click();
  assert.equal(await page.locator('#routine-folder').inputValue(), 'Push / Pull / Bein ×2', 'mappen er valgt med knappen');
  await page.getByPlaceholder('F.eks. Push, Overkropp A').fill('Mitt eget push');
  // Øvelse med notat i rutinen (f.eks. «8–12 reps»)
  await btn('Legg til øvelse').click();
  await page.getByPlaceholder('Søk blant øvelser').fill('skråbenk');
  await page.getByRole('checkbox', { name: /^Skråbenk Bryst/ }).click();
  await btn('Legg til (1)').click();
  await page.getByLabel('Notat: Skråbenk', { exact: true }).fill('8–12 reps');
  await btn('Lagre').click();
  await ppl.getByRole('heading', { name: 'Mitt eget push', exact: true }).waitFor();
  await page.getByRole('navigation').getByRole('link', { name: 'Hjem' }).click();
  await page.getByRole('heading', { name: 'Dine rutiner' }).waitFor();
  // Hjem grupperer rutinene på mappe
  await page.locator('[data-folder="Push / Pull / Bein ×2"]').getByText('Mitt eget push').waitFor();
  await page.locator('section[aria-labelledby="routines-title"]').scrollIntoViewIfNeeded();
  await shot('hjem-rutiner-mapper');
  // Mappen kan lukkes og åpnes på Hjem
  const homePpl = page.locator('[data-folder="Push / Pull / Bein ×2"]');
  await homePpl.getByRole('button', { name: /^Push \/ Pull \/ Bein ×2/ }).click();
  await homePpl.getByText('Mitt eget push').waitFor({ state: 'detached' });
  assert.equal(await homePpl.getByRole('button', { name: /^Push \/ Pull \/ Bein ×2/ }).getAttribute('aria-expanded'), 'false');
  await homePpl.getByRole('button', { name: /^Push \/ Pull \/ Bein ×2/ }).click();
  await homePpl.getByText('Mitt eget push').waitFor();
  // Dra en rutine øverst i mappen med ≡; rekkefølgen lagres og står seg etter omlasting
  const pplItems = page.locator('[data-routine-item][data-folder="Push / Pull / Bein ×2"]');
  const firstInFolder = () => pplItems.first().innerText();
  assert.ok(!(await firstInFolder()).includes('Mitt eget push'), 'rutinen står ikke øverst fra før');
  const dragTo = async (from, toY, hold = 0) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    if (hold) await page.waitForTimeout(hold);
    for (let i = 1; i <= 10; i++) await page.mouse.move(from.x, from.y + ((toY - from.y) * i) / 10);
    await page.mouse.up();
    await page.waitForTimeout(400);
  };
  const center = async (loc) => {
    const b = await loc.boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  // Hele mappen synlig: rutinekortene viser øvelsene (to linjer), så mappen trenger en høyere skjerm enn iPhone 13.
  // The whole folder on screen: routine rows show their exercises, so use a taller screen for the drag.
  const phone = page.viewportSize();
  await page.setViewportSize({ width: phone.width, height: 1000 });
  await page.locator('li[data-folder="Push / Pull / Bein ×2"]:not([data-routine-item])').evaluate((el) => {
    el.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -90);
  });
  await page.waitForTimeout(200);
  const topOfFirst = (await pplItems.first().boundingBox()).y;
  await dragTo(await center(btn('Dra Mitt eget push')), topOfFirst + 8);
  assert.ok((await firstInFolder()).includes('Mitt eget push'), 'rutinen er dratt øverst');
  await shot('hjem-dra-rutiner');
  await page.reload();
  await page.getByText('Mitt eget push').waitFor();
  assert.ok((await firstInFolder()).includes('Mitt eget push'), 'ny rekkefølge er lagret');
  // Hold inne hvor som helst på boksen og dra den inn i en annen mappe
  const looseBein = page.locator('[data-routine-item]:not([data-folder])').filter({ hasText: 'Bein B' });
  await looseBein.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  const header = await page.locator('li[data-folder="Push / Pull / Bein ×2"]:not([data-routine-item])').boundingBox();
  const grab = await center(looseBein.locator('[data-routine-exercises]'));
  await dragTo({ x: grab.x + 60, y: grab.y }, header.y + header.height + 6, 450);
  await pplItems.filter({ hasText: 'Bein B' }).waitFor();
  await page.reload();
  await pplItems.filter({ hasText: 'Bein B' }).waitFor();
  assert.equal(
    await page.locator('[data-routine-item]:not([data-folder])').filter({ hasText: 'Bein B' }).count(),
    0,
    'Bein B ligger nå i mappen',
  );
  await page.setViewportSize(phone);
  // Rutinesiden: fliser, øvelsene med notat, og «Endre øvelser» uten navn og mappe
  await page.getByRole('link', { name: /^Mitt eget push/ }).click();
  await page.getByRole('heading', { name: 'Mitt eget push' }).waitFor();
  await btn('Endre øvelser').waitFor();
  await btn('Flytt til mappe').waitFor();
  await page.getByRole('list', { name: 'Øvelser i rutinen' }).getByText('8–12 reps', { exact: false }).waitFor();
  await shot('rutineside');
  await btn('Endre øvelser').click();
  await page.getByRole('heading', { name: 'Endre øvelser' }).waitFor();
  assert.equal(await page.getByPlaceholder('F.eks. Push, Overkropp A').count(), 0, 'navnefeltet vises bare når rutinen lages');
  await page.goBack();
  await page.getByRole('heading', { name: 'Mitt eget push' }).waitFor();
  await page.goBack();
  await page.getByRole('heading', { name: 'Dine rutiner' }).waitFor();
  // Start rutinen: notatet vises på øvelsen, og skråbenken får benkevinkel som huskes
  await btn('Start rutinen Mitt eget push').click();
  await page.locator('[data-routine-note]').getByText('8–12 reps').waitFor();
  await btn('Sett benkevinkel').click();
  await dialog().getByRole('button', { name: 'Benkevinkel minus' }).click();
  await dialog().getByText('25°').waitFor();
  await dialog().getByRole('button', { name: 'Lagre' }).click();
  await btn('Benkevinkel 25 grader, endre').waitFor();
  await shot('benkevinkel-og-rutinenotat');
  // «Avbryt økt» nederst forkaster økta (ingen sett gjort: uten spørsmål), og kan angres
  await btn('Avbryt økt', { exact: true }).click();
  await page.getByRole('heading', { name: 'Dine rutiner' }).waitFor();
  await page.getByText('Økta er forkastet').waitFor();
  // Nytt domene: «Vi er live på repgrade.app» én gang; gammel github.io-adresse: «Vi har flyttet» med backup (lokal konto)
  await page.evaluate(() => localStorage.setItem('repgrade-test-host', 'repgrade.app'));
  await page.reload();
  await page.getByRole('heading', { name: 'Vi er live på repgrade.app 🎉' }).waitFor();
  await shot('hjem-nytt-domene');
  await page.locator('section[aria-labelledby="domain-live"]').getByRole('button', { name: 'Lukk' }).click();
  await page.getByRole('heading', { name: 'Vi er live på repgrade.app 🎉' }).waitFor({ state: 'detached' });
  await page.reload();
  await page.getByRole('heading', { name: 'Dine rutiner' }).waitFor();
  assert.equal(
    await page.getByRole('heading', { name: 'Vi er live på repgrade.app 🎉' }).count(),
    0,
    'live-banneret vises bare til det lukkes',
  );
  await page.evaluate(() => localStorage.setItem('repgrade-test-host', 'adamsommernes-pixel.github.io'));
  await page.reload();
  const moved = page.locator('section[aria-labelledby="domain-moved"]');
  await moved.getByRole('heading', { name: 'RepGrade har flyttet til repgrade.app' }).waitFor();
  assert.equal(
    await moved.getByRole('link', { name: 'Åpne repgrade.app' }).getAttribute('href'),
    'https://repgrade.app/app/',
    'lenker til ny adresse',
  );
  await moved.getByRole('button', { name: 'Last ned backup' }).waitFor();
  await shot('hjem-flyttet');
  await page.evaluate(() => localStorage.removeItem('repgrade-test-host'));
  await page.reload();
  await page.getByRole('heading', { name: 'Dine rutiner' }).waitFor();
  await shot('hjem-rutiner');
  // 8c. Kalorier er valgfritt. Hovedbrukeren sa nei i oppstarten: ingen kalorier under Start eller på Hjem.
  await page.getByRole('navigation').getByRole('button', { name: 'Start økt' }).click();
  await dialog().getByRole('button', { name: 'Tom økt' }).waitFor();
  assert.equal(await page.locator('[data-start-choice]').count(), 0, 'Start viser ikke kalorier når det er av');
  await dialog().getByRole('button', { name: 'Lukk' }).last().click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.equal(await page.locator('[data-home-food]').count(), 0, 'Hjem viser ikke kalorier når det er av');
  // Som en bruker fra før 2.0 (ikke spurt): spørsmålet kommer én gang. Like an existing user who was never asked.
  await page.evaluate(async () => {
    for (const d of await indexedDB.databases()) {
      if (!d.name?.startsWith('gym-')) continue;
      // Løses alltid (også for databaser uten kv), så testen aldri henger. Always settles, so the test never hangs.
      await new Promise((resolve) => {
        const req = indexedDB.open(d.name);
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
        req.onsuccess = () => {
          const conn = req.result;
          if (!conn.objectStoreNames.contains('kv')) {
            conn.close();
            return resolve();
          }
          const tx = conn.transaction('kv', 'readwrite');
          tx.objectStore('kv').delete('calories');
          tx.oncomplete =
            tx.onerror =
            tx.onabort =
              () => {
                conn.close();
                resolve();
              };
        };
      });
    }
  });
  await page.reload();
  await page.getByRole('heading', { name: 'Vil du telle kalorier?' }).waitFor();
  await shot('kalorier-sporsmal');
  await btn('Ja, bruk kaloridagbok').click();
  await page.getByRole('heading', { name: 'Kalorier', exact: true }).waitFor();
  // Rett inn i målet: smart mål ut fra kroppen og målet ditt. Straight into the goal: a smart goal.
  const goal = page.locator('[data-goal-sheet]');
  await goal.getByRole('radio', { name: 'Regn ut for meg', checked: true }).waitFor();
  await goal.getByRole('radio', { name: 'Bli slankere' }).click();
  await goal.getByLabel('Vekt (kg)').fill('80');
  await goal.getByLabel('Høyde (cm)').fill('180');
  await goal.getByLabel('Fødselsår').fill('1990');
  await goal.getByRole('button', { name: 'Mann', exact: true }).click();
  await goal
    .locator('[data-goal-result]')
    .getByText(/160\s*g protein/)
    .waitFor(); // 80 kg × 2,0 g/kg ved underskudd
  await shot('kalorier-smart-mal');
  await goal.getByRole('button', { name: 'Bruk dette målet' }).click();
  await page.getByRole('progressbar', { name: 'Kalorier i dag' }).waitFor();
  // Start har nå «Kalorier», som åpner kaloridagboka
  await page.getByRole('navigation').getByRole('link', { name: 'Hjem' }).click();
  await page.locator('[data-home-food]').waitFor();
  await page.getByRole('navigation').getByRole('button', { name: 'Start økt' }).click();
  await shot('start-kalorier');
  await dialog().locator('[data-start-choice]').getByRole('button', { name: 'Kalorier' }).click();
  await page.getByRole('heading', { name: 'Kalorier', exact: true }).waitFor();
  // Søk er hovedveien; «Egendefinert» for egen mat
  await btn('Legg til mat').click();
  await dialog().getByLabel('Søk etter mat').waitFor();
  assert.equal(await dialog().getByLabel('Hva spiste du?').count(), 0, 'feltene for egen mat er skjult bak «Egendefinert»');
  await dialog().getByRole('button', { name: 'Egendefinert' }).click();
  await dialog().getByLabel('Hva spiste du?').fill('Havregrøt');
  await dialog().getByLabel('kcal').fill('350');
  await dialog().getByLabel('Protein (g)').fill('12');
  await dialog().getByRole('radio', { name: 'Frokost' }).click();
  await shot('kalorier-egendefinert');
  await dialog().getByRole('button', { name: 'Legg til', exact: true }).click();
  // Måltidet du la til i, åpnes av seg selv; trykk lukker det. The meal you added to opens; tapping closes it.
  await page.getByRole('region', { name: 'Frokost' }).getByText('1 matvare').waitFor();
  await page.getByRole('region', { name: 'Frokost' }).getByText('Havregrøt').waitFor();
  await page
    .getByRole('region', { name: 'Frokost' })
    .getByRole('button', { name: /^Frokost/ })
    .click();
  assert.equal(await page.getByRole('region', { name: 'Frokost' }).getByText('Havregrøt').count(), 0, 'lukket måltid skjuler maten');
  // Mine egne mål i stedet. Own goals instead.
  await btn('Mål for kalorier').click();
  await dialog().getByRole('radio', { name: 'Mine egne mål' }).click();
  await dialog().getByLabel('kcal').fill('2500');
  await dialog().getByLabel('Protein (g)').fill('150');
  await shot('kalorier-mal');
  await btn('Lagre mål').click();
  await page.getByRole('progressbar', { name: 'Kalorier i dag' }).waitFor();
  await btn('Legg til mat').click();
  await dialog()
    .getByRole('button', { name: /^Havregrøt · 350/ })
    .click();
  assert.equal(await dialog().getByLabel('kcal').inputValue(), '350', 'tidligere mat fyller inn skjemaet');
  await dialog().getByRole('radio', { name: 'Middag' }).click();
  await dialog().getByRole('button', { name: 'Legg til', exact: true }).click();
  await page.getByRole('region', { name: 'Middag' }).getByText('Havregrøt').waitFor();
  await page
    .getByRole('region', { name: 'Frokost' })
    .getByRole('button', { name: /^Frokost/ })
    .click();
  await page.getByRole('region', { name: 'Frokost' }).getByText('Havregrøt').waitFor();
  // «Legg til i frokost» velger måltidet på forhånd. "Add to breakfast" picks the meal up front.
  await page.getByRole('region', { name: 'Frokost' }).getByRole('button', { name: 'Legg til i frokost' }).click();
  await dialog().getByRole('button', { name: 'Egendefinert' }).click();
  assert.equal(await dialog().getByRole('radio', { name: 'Frokost' }).getAttribute('aria-checked'), 'true', 'frokost er valgt');
  await dialog().getByRole('button', { name: 'Lukk' }).last().click();
  await page.locator('[data-food-summary]').getByText(/^700/).waitFor();
  await page
    .locator('[data-food-summary]')
    .getByText(/1\s?800 igjen/)
    .waitFor();
  await shot('kaloridagbok');
  // Slett og angre (Middag er åpen fordi du nettopp la til i den)
  await page
    .getByRole('region', { name: 'Middag' })
    .getByRole('button', { name: /Havregrøt/ })
    .click();
  await dialog().getByRole('button', { name: 'Slett' }).click();
  await page.getByRole('region', { name: 'Middag' }).waitFor({ state: 'detached' });
  await btn('Angre').click();
  await page.getByRole('region', { name: 'Middag' }).getByText('Havregrøt').waitFor();
  // Forrige dag er tom
  await btn('Forrige dag').click();
  await page.getByText('Ingenting logget denne dagen ennå.').waitFor();
  await btn('Neste dag').click();
  // Søk: Matvaretabellen på telefonen, Open Food Facts (her falsk) bare når du ber om det
  let offCalls = 0;
  await page.route('https://search.openfoodfacts.org/**', (route) => {
    offCalls++;
    return route.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        hits: [
          {
            code: '7039010019804',
            product_name: 'Grandiosa Original',
            brands: ['xx:orkla'],
            serving_quantity: 300,
            nutriments: { 'energy-kcal_100g': 239, proteins_100g: 9 },
          },
        ],
      }),
    });
  });
  await btn('Legg til mat').click();
  await dialog().getByLabel('Søk etter mat').fill('havregryn');
  await dialog().getByRole('list', { name: 'Matvaretabellen' }).waitFor();
  await shot('kalorier-matvaretabellen');
  await dialog()
    .getByRole('list', { name: 'Matvaretabellen' })
    .getByRole('button', { name: /^Havregryn\s*369 kcal/ })
    .click();
  await dialog().getByRole('button', { name: '1 desiliter (40 g)' }).click();
  // Valgt matvare: mengden regner ut kalorier (feltene for egen mat er skjult). Picked food: the amount sets the calories.
  await dialog()
    .locator('[data-food-picked]')
    .getByText(/^148 kcal$/)
    .waitFor(); // 40 g havregryn
  assert.equal(await dialog().getByLabel('Hva spiste du?').count(), 0, 'feltene for egen mat er skjult når en matvare er valgt');
  await shot('kalorier-sok');
  await dialog().getByRole('button', { name: 'Fjern valgt matvare' }).click();
  await dialog().getByLabel('Søk etter mat').fill('grandiosa');
  assert.equal(offCalls, 0, 'ingenting sendes til Open Food Facts før du ber om det');
  await dialog().getByRole('button', { name: 'Søk i Open Food Facts (ferdigvarer)' }).click();
  await dialog().getByRole('list', { name: 'Open Food Facts' }).waitFor();
  await shot('kalorier-open-food-facts');
  await dialog()
    .getByRole('list', { name: 'Open Food Facts' })
    .getByRole('button', { name: /Grandiosa Original/ })
    .click();
  await dialog()
    .locator('[data-food-picked]')
    .getByText(/^717 kcal$/)
    .waitFor(); // én porsjon (300 g) Grandiosa
  assert.equal(offCalls, 1);
  await dialog().getByRole('button', { name: 'Fjern valgt matvare' }).click();
  await dialog().getByLabel('Søk etter mat').fill('havregryn');
  await dialog()
    .getByRole('list', { name: 'Matvaretabellen' })
    .getByRole('button', { name: /^Havregryn\s*369 kcal/ })
    .click();
  await dialog().getByLabel('Mengde i gram').fill('60');
  // Velg måltid selv, så testen ikke avhenger av klokka (måltidet foreslås etter tid på døgnet).
  await dialog().getByRole('radio', { name: 'Frokost', exact: true }).click();
  await dialog().getByRole('button', { name: 'Legg til', exact: true }).click();
  await page
    .locator('main section')
    .getByRole('button', { name: /^Havregryn, 60 g/ })
    .waitFor();
  // Strekkodeskanner: falskt kamera og falsk strekkodeleser (som i Chrome på Android), og falskt oppslag i Open Food Facts
  await page.route('https://world.openfoodfacts.org/api/v2/product/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        code: '7039010019804',
        product: {
          product_name: 'Grandiosa Original',
          brands: ['xx:orkla'],
          serving_quantity: 300,
          nutriments: { 'energy-kcal_100g': 239 },
        },
      }),
    }),
  );
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    // Et lerret som tegnes hele tiden, så «kameraet» sender bilder. A canvas redrawn constantly, so the fake camera sends frames.
    let x = 0;
    setInterval(() => {
      ctx.fillStyle = `rgb(${(x += 7) % 255}, 40, 40)`;
      ctx.fillRect(0, 0, 320, 240);
    }, 50);
    navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(10);
    let calls = 0;
    window.BarcodeDetector = class {
      static async getSupportedFormats() {
        return ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
      }
      async detect() {
        // Først en feillest kode (feil kontrollsiffer, skal ignoreres), så den riktige
        calls++;
        return calls < 3 ? [] : calls === 3 ? [{ rawValue: '7039010019805' }] : [{ rawValue: '7039010019804' }];
      }
    };
  });
  await btn('Legg til mat').click();
  await dialog().getByRole('button', { name: 'Skann strekkode' }).click();
  await page.locator('[data-barcode-scanner]').waitFor();
  await page.locator('[data-barcode-scanner]').waitFor({ state: 'detached' });
  assert.equal(await dialog().getByLabel('Søk etter mat').inputValue(), '7039010019804', 'koden fra kameraet står i søket');
  await dialog()
    .getByRole('list', { name: 'Open Food Facts' })
    .getByRole('button', { name: /Grandiosa Original/ })
    .click();
  await dialog()
    .locator('[data-food-picked]')
    .getByText(/^717 kcal$/)
    .waitFor();
  await shot('kalorier-strekkode');
  await dialog().getByRole('button', { name: 'Lukk' }).last().click();
  await page.unroute('https://world.openfoodfacts.org/api/v2/product/**');
  await page.unroute('https://search.openfoodfacts.org/**');
  await page.getByRole('navigation').getByRole('link', { name: 'Hjem' }).click();
  await page.locator('[data-home-food]').getByText(/^921/).waitFor(); // 700 + 221
  await page.locator('[data-home-food]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot('hjem-kalorier');
  await page.getByRole('navigation').getByRole('link', { name: 'Profil' }).click();
  await page.getByText('Medlem siden').waitFor();
  // Tilbake til 3 økter i uka, som resten av testen forventer.
  await btn(/^Økter per uke: 5/).click();
  await dialog().getByRole('button', { name: '3', exact: true }).click();
  await btn(/^Økter per uke: 3/).waitFor();

  // 9-1. Appfarge: velg blå, se at knapper og grafer følger, og at valget huskes
  await page.getByRole('button', { name: 'Innstillinger', exact: true }).click();
  await btn(/^Design/).click(); // innstillingene er gruppert og foldet sammen
  await page.getByRole('radiogroup', { name: 'Appfarge' }).getByRole('radio', { name: 'Blå' }).click();
  // Brukerens farge er appens ene aksentfarge: hovedknapper, valgt tilstand og nøkkeltall (--color-accent og --color-mark).
  const accentNow = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-mark').trim());
  assert.equal(await accentNow(), '#4d9bf0');
  await page.getByRole('navigation').getByRole('link', { name: 'Hjem' }).click();
  await page.getByRole('heading', { name: 'Dine rutiner' }).waitFor();
  // 2.14: hovedknappen er farget glass (glass-tint). The main button is tinted glass.
  const primary = page.locator('main button.glass-tint').first();
  await primary.waitFor();
  const startBg = await primary.evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.equal(startBg, 'rgb(77, 155, 240)', 'hovedknappen har brukerens farge');
  await page.reload();
  await page.getByText('Dine rutiner').first().waitFor();
  assert.equal(await accentNow(), '#4d9bf0', 'fargen huskes etter omlasting');
  await shot('hjem-blaa');
  await openSettings();
  // Lys modus: Utseende → Lys bytter fargene, huskes etter omlasting, og Mørk setter dem tilbake
  await btn(/^Design/).click();
  await page.getByRole('radiogroup', { name: 'Utseende' }).getByRole('radio', { name: 'Lys' }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), 'rgb(242, 242, 247)');
  // «Hvit» er svart i lys modus (hvitt syns ikke på lys bakgrunn), og hvit igjen i mørk
  await page.getByRole('radiogroup', { name: 'Appfarge' }).getByRole('radio', { name: 'Svart' }).click();
  const cssAccent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim());
  assert.equal(await cssAccent(), '#1c1c1e', 'hvit vises som svart i lys modus');
  await shot('lys-profil');
  await page.reload();
  await page.getByRole('heading', { name: 'Innstillinger', exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light', 'lys modus huskes');
  await page.getByRole('navigation').getByRole('link', { name: 'Hjem' }).click();
  await page.getByRole('heading', { name: 'Dine rutiner' }).waitFor();
  await shot('lys-hjem');
  await page.getByRole('navigation').getByRole('link', { name: 'Fremgang' }).click();
  await page.waitForTimeout(600);
  await shot('lys-fremgang');
  await page.getByRole('navigation').getByRole('button', { name: 'Start økt' }).click();
  await dialog().getByRole('button', { name: 'Tom økt' }).waitFor();
  await shot('lys-start');
  await dialog().getByRole('button', { name: 'Lukk' }).last().click();
  await openSettings();
  await btn(/^Design/).click();
  await page.getByRole('radiogroup', { name: 'Utseende' }).getByRole('radio', { name: 'Mørk' }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.equal(await cssAccent(), '#e8e8e8', 'hvit er hvit igjen i mørk modus');
  await page.getByRole('radiogroup', { name: 'Appfarge' }).getByRole('radio', { name: 'Blå' }).click();

  // 9a. Data og backup: JSON og CSV lastes ned, og backupen kan leses inn igjen
  const { readFile } = await import('node:fs/promises');
  await btn(/^Data og backup/).click();
  await page.waitForTimeout(250);
  await btn('Last ned backup (JSON)').scrollIntoViewIfNeeded();
  await shot('innstillinger-data');
  const [jsonDl] = await Promise.all([page.waitForEvent('download'), btn('Last ned backup (JSON)').click()]);
  const backup = JSON.parse(await readFile(await jsonDl.path(), 'utf8'));
  assert.equal(backup.version, 2);
  assert.ok(backup.tables.sets.length >= 2, `backupen har sets (${backup.tables.sets.length})`);
  await page.getByText(/Siste backup:/).waitFor();
  const [csvDl] = await Promise.all([page.waitForEvent('download'), btn('Eksporter sets til regneark (CSV)').click()]);
  const csv = await readFile(await csvDl.path(), 'utf8');
  assert.match(csv, /date,workout,exercise,set,type,weight_kg,reps,distance_km,pr/);
  assert.match(csv, /Knebøy,1,normal,100,5/);
  await page.getByLabel('Velg fil å importere').setInputFiles(await jsonDl.path());
  await page.getByText(/Backup fra .* økter? og .* sett/).waitFor();
  await shot('gjenopprett-backup');
  await btn('Importer', { exact: true }).click();
  await page.getByText(/Ferdig!/).waitFor();
  // Import fra Hevy (oppdiktet eksempelfil): to økter med sine egne navn havner i historikken
  await page.getByLabel('Velg fil å importere').setInputFiles(new globalThis.URL('./fixtures/hevy-sample.csv', import.meta.url).pathname);
  await page.getByText(/Eksport fra Hevy: 2 økter og 6 sett/).waitFor();
  await btn('Importer', { exact: true }).click();
  await page.getByText(/Ferdig! 2 økter/).waitFor();
  await btn('Logg ut').click();
  await dialog().getByRole('button', { name: 'Logg ut' }).click();
  await btn('Jeg har konto').waitFor();

  // 10. Feil passord, så riktig – dataene er der
  await btn('Jeg har konto').click();
  await page.getByLabel('E-post').fill('ola@eksempel.no');
  await page.getByLabel('Passord').fill('feil-passord');
  await page.locator('form').getByRole('button', { name: 'Logg inn' }).click();
  await page.getByRole('alert').filter({ hasText: 'Feil e-post eller passord' }).waitFor();
  await shot('feil-passord');
  await page.getByLabel('Passord').fill('Sterkt-passord-2026');
  await page.locator('form').getByRole('button', { name: 'Logg inn' }).click();
  await page.getByRole('img', { name: '2 av 3 økter denne uka' }).waitFor();

  // 10b. Fremgangsmåte, favoritt, tid og kondisjon, bytt øvelse
  await btn('Start økt').click();
  await btn(/^Tom økt/).click();
  await btn('Legg til øvelse').click();
  await page.getByPlaceholder('Søk blant øvelser').fill('planke');
  await page.getByRole('checkbox', { name: /^Plank Mage/ }).click();
  await btn('Slik gjør du: Plank').click();
  await page.getByText('Støtt deg på underarmene og tærne.').waitFor();
  await btn('Legg til i favoritter').click();
  await btn('Fjern fra favoritter').waitFor();
  await shot('fremgangsmate');
  assert.equal(await page.locator('[data-demo3d]').count(), 0, 'ingen 3D-demo for andre øvelser');
  await dialog().last().getByRole('button', { name: 'Lukk' }).last().click();
  await page.getByPlaceholder('Søk blant øvelser').fill('tredem');
  await page.getByRole('checkbox', { name: /^Tredemølle Kondisjon/ }).click();
  await btn('Legg til (2)').click();
  await page.getByRole('heading', { name: 'Tredemølle' }).waitFor();
  await page.getByText('Sek', { exact: true }).waitFor();
  await page.getByText('Km', { exact: true }).waitFor();

  // Planke med stoppeklokke: start, vent, stopp → settet er fullført med sekundene fylt inn
  await btn('Start tidtaking set 1').click();
  await page.waitForTimeout(1300);
  await btn('Stopp tidtaking set 1').click();
  await btn('Angre set 1').first().waitFor();
  const secs = Number(await page.getByLabel('Sekunder set 1').inputValue());
  assert.ok(secs >= 1, `stoppeklokka fylte inn ${secs} sekunder`);

  // Tredemølle: km og minutter
  await page.getByLabel('Distanse set 1 (Km)').fill('5');
  await page.getByLabel('Minutter set 1').fill('30');
  await page.getByLabel('Minutter set 1').blur();
  await btn('Fullfør set 1').click();
  await shot('tid-og-kondisjon');

  // Bytt øvelse: Tredemølle har ett fullført set, så de uferdige flyttes til Romaskin
  await btn('Valg for øvelse').last().click();
  await btn('Bytt øvelse').click();
  await page.getByPlaceholder('Søk blant øvelser').fill('romask');
  await btn(/^Romaskin Kondisjon/).click();
  await page.getByRole('heading', { name: 'Romaskin' }).waitFor();
  await page.getByRole('heading', { name: 'Tredemølle' }).waitFor();

  // Ballsport: fotball med mål og minutter, og målgivende i set-redigeringen
  await btn('Legg til øvelse').click();
  await dialog().last().getByPlaceholder('Søk blant øvelser').fill('fotball');
  await page.getByRole('checkbox', { name: /^Fotball Sport/ }).click();
  await btn('Legg til (1)').click();
  await page.getByRole('heading', { name: 'Fotball' }).waitFor();
  await page.locator('[data-set-row]').last().getByLabel('Mål set 1').fill('2');
  await page.locator('[data-set-row]').last().getByLabel('Minutter set 1').fill('90');
  await page.locator('[data-set-row]').last().getByLabel('Minutter set 1').blur();
  await btn('Fullfør set 1').last().click();
  await page.locator('[data-set-row]').last().getByRole('button', { name: 'Set 1, rediger' }).click();
  await btn('Målgivende pluss').click();
  await dialog().last().getByRole('button', { name: 'Lukk' }).last().click();
  await page.getByText('1 målgivende').waitFor();
  assert.equal(await page.locator('[data-set-row]').last().getByLabel('Mål set 1').inputValue(), '2', 'målene står i set-raden');
  await page.getByRole('heading', { name: 'Fotball' }).scrollIntoViewIfNeeded();
  await shot('sport-fotball');

  // Favoritter står først i velgeren
  await btn('Legg til øvelse').click();
  await page.getByText('★ Favoritter').waitFor();
  await shot('velger-favoritter');
  // Muskelfilteret viser bare den gruppens øvelser
  await btn('Bryst', { exact: true }).click();
  await page.getByRole('checkbox', { name: /^Benkpress Bryst/ }).waitFor();
  await shot('velger-muskelgruppe');
  await btn('Alle', { exact: true }).click();

  // Egen øvelse: lag, rediger og slett med angre
  await btn(/^Lag ny øvelse/).click();
  await page.locator('#new-exercise-name').fill('Sledgehammer');
  await btn('Kondisjon', { exact: true }).first().click();
  await btn('Lagre og velg').click();
  await btn('Legg til (1)').click();
  await page.getByRole('heading', { name: 'Sledgehammer' }).waitFor();
  await btn('Valg for øvelse').last().click();
  await btn('Slik gjør du').last().click();
  await page.getByText('Dette er en egen øvelse').waitFor();
  await btn('Rekorder og grafer').click();
  await btn('Rediger øvelse').click();
  await page.locator('#new-exercise-name').fill('Slegge');
  await btn('Lagre endringer').click();
  await page.getByRole('heading', { name: 'Slegge', level: 1 }).waitFor();
  await btn('Rediger øvelse').click();
  await btn('Slett øvelse').click();
  await page.getByText('Slegge er slettet').waitFor();
  await btn('Angre', { exact: true }).click();
  await page.waitForTimeout(300);

  // Avslutt økta. Et sett med tall som ikke er huket av: «Avslutt» tilbyr å hake det av i stedet for å miste det
  await page.getByRole('navigation').getByRole('button', { name: 'Fortsett økt' }).click();
  await page.getByLabel('Sekunder set 2').first().fill('45');
  await page.getByLabel('Sekunder set 2').first().blur();
  await btn('Avslutt', { exact: true }).click();
  await page.locator('[data-forgotten-sets]').getByText('1 sett har tall, men er ikke huket av.').waitFor();
  await page.waitForTimeout(300);
  await shot('glemte-sett');
  await btn('Hak av 1 og lagre').click();
  await page.getByText('Økt fullført').waitFor();
  await btn('Ferdig').click();

  // 10b. RepGrade Coach: slås på under Profil, lager dagens økt øverst på Hjem og starter den med vekter
  await openSettings();
  await page.getByRole('switch', { name: 'Bruk RepGrade Coach' }).click();
  await page.getByRole('switch', { name: 'Bruk RepGrade Coach', checked: true }).waitFor();
  await page.getByRole('navigation').getByRole('link', { name: 'Hjem' }).click();
  await page.locator('[data-coach]').waitFor();
  await shot('coach-hjem');
  // Coach-siden: hele planen, endre rekkefølgen og velg neste dag
  const coachDay = (await page.locator('[data-coach] h2').innerText()).trim();
  await btn('Se hele planen').click();
  await page.getByRole('heading', { name: 'RepGrade Coach' }).waitFor();
  const days = page.locator('[data-coach-day]');
  await days.first().waitFor();
  assert.ok((await days.count()) >= 2, 'alle dagene i programmet vises');
  const dayNames = async () => days.evaluateAll((els) => els.map((e) => e.getAttribute('data-coach-day')));
  const coachDays = await dayNames();
  // Dagen på Hjem er merket «Står for tur» her også
  await page.locator(`[data-coach-day="${coachDay}"]`).getByText('Står for tur').waitFor();
  await btn(`Flytt ned: ${coachDays[0]}`).click();
  await page.waitForFunction((n) => document.querySelector('[data-coach-day]')?.getAttribute('data-coach-day') === n, coachDays[1]);
  assert.deepEqual((await dayNames()).slice(0, 2), [coachDays[1], coachDays[0]], 'rekkefølgen er endret');
  await shot('coach-plan');
  const other = coachDays.find((d) => d !== coachDay);
  await page.locator(`[data-coach-day="${other}"]`).getByRole('button', { name: 'Gjør til neste' }).click();
  await page.locator(`[data-coach-day="${other}"]`).getByText('Står for tur').waitFor();
  await btn('Tilbakestill rekkefølgen').click();
  await page.waitForFunction((n) => document.querySelector('[data-coach-day]')?.getAttribute('data-coach-day') === n, coachDays[0]);
  await btn('Tilbake').click();
  await page.locator('[data-coach] h2').getByText(other, { exact: true }).waitFor(); // valgt neste dag vises på Hjem
  await btn('Start med Coach').click();
  await page.locator('[data-set-row]').nth(3).waitFor(); // Coach-økta har sett fra programmet
  await btn('Avslutt').click();
  await btn('Forkast økt').click();
  await openSettings();
  await page.getByRole('switch', { name: 'Bruk RepGrade Coach' }).click();

  // 11. Konto nr. 2 ser ingen data fra konto 1
  await openSettings();
  await btn('Logg ut').click();
  await dialog().getByRole('button', { name: 'Logg ut' }).click();
  await signUp('Kari', 'kari@eksempel.no', 'Kari-passord-99');
  await onboard({ goal: 'Bygge muskler', perWeek: 4 });
  await page.getByRole('img', { name: '0 av 4 økter denne uka' }).waitFor();
  assert.equal(await page.getByText('Siste rekorder').count(), 0, 'Kari ser ikke Olas rekorder');
  await page.getByText('Overkropp').first().waitFor();

  // 12. Offline: appen laster fra service worker, fortsatt innlogget
  await page.waitForTimeout(800);
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole('img', { name: '0 av 4 økter denne uka' }).waitFor({ timeout: 8000 });
  await ctx.setOffline(false);

  // 13. Engelsk: velg English på velkomstsiden, lag konto, logg knebøy, bytt tilbake til norsk
  const en = await browser.newContext({ ...devices['iPhone 13'], locale: 'nb-NO' });
  await en.addInitScript(() => localStorage.setItem('repgrade-wind-down-seen', 'e2e'));
  const ep = await en.newPage();
  ep.on('pageerror', (e) => errors.push(e.message));
  const ebtn = (name, opts = {}) => ep.getByRole('button', { name, ...opts });
  await ep.goto(URL);
  await ebtn('Lag konto').waitFor();
  await ep.getByRole('radio', { name: 'English' }).click();
  await ep.getByRole('link', { name: 'Privacy' }).click();
  await ep.getByRole('heading', { name: 'Body data gets extra protection' }).waitFor();
  await ep.getByRole('button', { name: 'Back' }).click();
  await ebtn('Create account').click();
  await ep.getByLabel('Name').fill('Sam');
  await ep.getByLabel('Email').fill('sam@example.com');
  await ep.getByLabel('Password (at least 8 characters)').fill('Strong-password-26');
  await ep.getByLabel('I am 13 or older').check();
  await ep.locator('form').getByRole('button', { name: 'Create account' }).click();
  await ep.getByText(/^Hi, Sam$/).waitFor();
  await ebtn('Continue').click();
  await ep.getByRole('radio', { name: /Get stronger/ }).click();
  await ebtn('Continue').click();
  await ep.getByRole('radio', { name: /^3/ }).click();
  await ebtn('Continue').click();
  await ebtn('No, just training').click();
  await ebtn('Continue').click();
  await ep.getByRole('radio', { name: /^Full body A\/B / }).click();
  await ebtn('Start training').click();
  await ep.getByText('This week').waitFor();
  await ebtn('Start Full body A').click();
  await ep.getByText('Squat').first().waitFor();
  await ep.getByLabel('Weight set 1 (kg)').first().fill('80');
  await ep.getByLabel('Reps set 1').first().fill('5');
  await ep.getByLabel('Reps set 1').first().blur();
  await ebtn('Complete set 1').first().click();
  const enLevel = ep.getByRole('dialog').filter({ has: ep.getByText('New level', { exact: true }) });
  await enLevel.waitFor();
  await enLevel.getByRole('button', { name: 'Continue' }).click();
  await ebtn('Finish', { exact: true }).click();
  await ebtn('Save workout').click();
  await ep.getByText('Workout complete').waitFor();
  await ebtn('Share workout').click();
  await ep
    .getByRole('dialog', { name: 'Share workout' })
    .getByRole('img', { name: /Share card/ })
    .waitFor();
  await ep.getByRole('dialog', { name: 'Share workout' }).getByRole('button', { name: 'Close' }).last().click();
  await ebtn('Done').click();
  // Kroppskartet ligger under Progress
  await ep.getByRole('navigation').getByRole('link', { name: 'Progress' }).click();
  await ep.getByRole('img', { name: /^Trained: .*legs/ }).waitFor();
  await ep.waitForTimeout(350);
  await ep
    .getByRole('region', { name: 'Muscles trained' })
    .screenshot({ path: `tests/screens/${String(++n).padStart(2, '0')}-body-map-en.png` });
  // Sosialt på engelsk: oppsett, alle fire faner, varsler og personvern
  await ep.evaluate(() => localStorage.setItem('repgrade-social-fake', '1'));
  await ep.reload();
  // Kontotype-valget dukker opp: Sam velger Sosial og kommer rett til oppsettet
  await ep
    .getByRole('dialog', { name: 'Choose your account type' })
    .getByRole('button', { name: /^Social/ })
    .click();
  await ep.getByRole('heading', { name: 'Create social profile' }).waitFor();
  await ep.getByRole('status').filter({ hasText: 'Available' }).waitFor();
  assert.equal(await ep.getByLabel('Username').inputValue(), 'sam', 'username suggested from the name');
  await ep.getByLabel('Username').fill('admin');
  await ep.getByText("That username can't be used. Try another.").waitFor();
  await ep.getByLabel('Username').fill('sam_lifts');
  await ep.getByRole('status').filter({ hasText: 'Available' }).waitFor();
  await ebtn('Yes', { exact: true }).click();
  await ep.getByRole('radio', { name: /^2\. Leaderboards/ }).click();
  await ep.getByRole('radio', { name: /^Start from scratch/ }).click();
  await ebtn('Create social profile').click();
  await ep.getByRole('link', { name: 'Your profile' }).waitFor();
  const enNav = ep.getByRole('navigation', { name: 'Main menu' });
  await enNav.getByRole('link', { name: 'Social' }).waitFor();
  assert.equal(await enNav.getByRole('link', { name: 'History' }).count(), 0, 'History moved into Progress');
  await ep.getByText('No workouts yet').waitFor();
  await ep.getByRole('tab', { name: 'People' }).click();
  await ep.getByLabel('Search for people').waitFor();
  await ep.getByText('People you may know').waitFor();
  await ep.getByRole('tab', { name: 'Top' }).click();
  await ebtn('Strongest').waitFor();
  await ebtn('Most improved').waitFor();
  await ep.getByRole('tab', { name: 'Challenges' }).click();
  await ep.getByText('No challenges yet').waitFor();
  await ebtn('New challenge').click();
  await ep.getByText('What are you competing in?').waitFor();
  await ebtn('Weekly goal').click();
  await ep.getByText('Most weeks with at least 3 workouts.').waitFor();
  await ep.screenshot({ path: `tests/screens/${String(++n).padStart(2, '0')}-challenge-new-en.png` });
  await ep.getByRole('dialog').getByRole('button', { name: 'Close' }).last().click();
  await ebtn('Notifications').click();
  await ep.getByText('No notifications yet').waitFor();
  await ep.getByRole('button', { name: 'Back' }).click();
  await enNav.getByRole('link', { name: 'Progress' }).click();
  await ep.getByRole('navigation', { name: 'Progress and history' }).getByRole('link', { name: 'History' }).click();
  await ep.getByRole('switch', { name: 'Share to the feed' }).count();
  await ep.goto(ep.url().replace(/#.*$/, '#/privacy'));
  await ep.getByRole('heading', { name: 'Social: what others see' }).waitFor();
  await ep.getByText('Your bodyweight is never shared', { exact: false }).first().waitFor();
  await ep.getByRole('button', { name: 'Back' }).click();
  await ep.getByRole('navigation').getByRole('link', { name: 'Profile' }).click();
  await ep.getByRole('button', { name: 'Settings', exact: true }).click();
  await ep.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  await ep.getByRole('button', { name: /^Design/ }).click();
  await ep.getByRole('radio', { name: 'Norsk' }).click();
  await ep.getByRole('navigation').getByRole('link', { name: 'Hjem' }).click();
  await ep.getByText('Denne uka').waitFor();
  await en.close();

  assert.deepEqual(errors, [], 'ingen JS-feil');
  console.log(`✓ Alle e2e-sjekker bestått. ${n} skjermbilder i tests/screens/`);
} catch (e) {
  await page.screenshot({ path: 'tests/screens/FEIL.png' }).catch(() => {});
  if (errors.length) console.error('JS-feil:', errors);
  throw e;
} finally {
  await browser.close();
  server.kill();
}
