// Skjermbilde-baselines for redesignet: tar bilder av hovedskjermene med en demokonto og fast klokke,
// og sammenligner med tests/visual/baseline/. Kjør etter `npm run build`:
//   npm run visual            sammenlign (feiler om noe er endret mer enn terskelen)
//   npm run visual -- --update  lagre nye baselines (gjør det med vilje, og se over bildene)
// Visual baselines for the redesign: fixed clock, seeded demo data, 390 px wide, animations off.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const UPDATE = process.argv.includes('--update');
const THRESHOLD = 0.02; // andel piksler som får være ulike (2 %; diagrammer kan tegnes litt ulikt)
const PORT = 4192;
const BASE = `http://localhost:${PORT}/`;
const FIXED = new Date('2026-03-02T16:00:00Z').getTime(); // fast «nå» for dato-tekster og demodata
const DAY = 86_400_000;
const BASELINE = 'tests/visual/baseline';
const CURRENT = 'tests/visual/current';

const server = spawn('node_modules/.bin/vite', ['preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((res, rej) => {
  server.stdout.on('data', (d) => d.toString().includes('Local') && res());
  server.on('exit', (c) => rej(new Error(`preview avsluttet ${c}`)));
});

// ---------- Demodata (samme form som scripts/screenshots.mjs, men med fast tid og faste id-er) ----------
function demoBackup() {
  const iso = (t) => new Date(t).toISOString();
  let n = 0;
  const id = (p) => `${p}-vis-${++n}`;
  const tables = { workouts: [], workout_exercises: [], sets: [], bodyweights: [] };
  const A = [
    ['ex-kneboy', 90, 5],
    ['ex-benkpress', 72.5, 5],
    ['ex-stangroing', 65, 8],
  ];
  const B = [
    ['ex-markloft', 120, 5],
    ['ex-militaerpress', 45, 6],
    ['ex-pull-ups', 0, 8],
  ];
  for (let i = 0; i < 8; i++) {
    const start = FIXED - (8 - i) * 3 * DAY + 3600_000;
    const plan = i % 2 ? B : A;
    const w = {
      id: id('w'),
      routine_id: null,
      name: i % 2 ? 'Fullkropp B' : 'Fullkropp A',
      started_at: iso(start),
      ended_at: iso(start + 55 * 60_000),
      notes: '',
      updated_at: iso(start + 55 * 60_000),
      deleted: 0,
    };
    tables.workouts.push(w);
    plan.forEach(([ex, kg, reps], pos) => {
      const we = {
        id: id('we'),
        workout_id: w.id,
        exercise_id: ex,
        position: pos,
        rest_seconds: 120,
        notes: '',
        target_reps: reps,
        updated_at: w.updated_at,
        deleted: 0,
      };
      tables.workout_exercises.push(we);
      const weight = kg ? kg + Math.floor(i / 2) * 2.5 : 0;
      for (let s = 0; s < 3; s++) {
        const done = start + (pos * 3 + s + 1) * 4 * 60_000;
        tables.sets.push({
          id: id('s'),
          workout_exercise_id: we.id,
          workout_id: w.id,
          exercise_id: ex,
          position: s,
          weight,
          reps,
          set_type: 'normal',
          completed_at: iso(done),
          updated_at: iso(done),
          deleted: 0,
        });
      }
    });
  }
  for (let d = 21; d >= 0; d -= 7)
    tables.bodyweights.push({
      id: id('bw'),
      date: iso(FIXED - d * DAY),
      weight_kg: 81.5 - (21 - d) * 0.05,
      updated_at: iso(FIXED - d * DAY),
      deleted: 0,
    });
  return { app: 'repgrade', version: 2, exported_at: iso(FIXED), tables, kv: [{ key: 'calories', value: false }] };
}

const browser = await chromium.launch();
const tmp = await mkdtemp(join(tmpdir(), 'visual-'));
const backupPath = join(tmp, 'demo.json');
await writeFile(backupPath, JSON.stringify(demoBackup()));
await mkdir(CURRENT, { recursive: true });
const shots = [];
try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    locale: 'nb-NO',
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  await ctx.addInitScript(() => {
    localStorage.setItem('gym-lang', 'nb');
    localStorage.setItem('gym-install-hint-dismissed', '1');
    localStorage.setItem('repgrade-skip-intro', '1');
    // Ingen animasjoner, blinkende markør eller rullefelt i bildene
    addEventListener('DOMContentLoaded', () => {
      const s = document.createElement('style');
      s.textContent =
        '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scrollbar-width:none!important}';
      document.head.append(s);
    });
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(FIXED);
  const btn = (name, o = {}) => page.getByRole('button', { name, ...o });
  const nav = (name) => page.getByRole('navigation').getByRole('link', { name });
  async function shot(name) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      // Alltid fra toppen, så bildene ikke avhenger av hvor siden tilfeldigvis var rullet
      document.activeElement instanceof HTMLElement && document.activeElement.blur();
      for (const el of [document.scrollingElement, ...document.querySelectorAll('*')]) if (el && el.scrollTop) el.scrollTop = 0;
    });
    await page.waitForTimeout(1200);
    const path = join(CURRENT, `${name}.png`);
    await page.screenshot({ path, fullPage: false });
    shots.push(name);
  }

  // Demokonto og onboarding
  await page.goto(BASE);
  await btn('Lag konto').click();
  await page.getByLabel('Navn').fill('Ola');
  await page.getByLabel('E-post').fill('visual@example.com');
  await page.getByLabel('Passord (minst 8 tegn)').fill('Demo-passord-2026');
  await page.getByLabel('Jeg er 13 år eller eldre').check();
  await page.locator('form').getByRole('button', { name: 'Lag konto' }).click();
  await btn('Fortsett').click();
  await page.getByRole('radio', { name: /Bli sterkere/ }).click();
  await btn('Fortsett').click();
  await page.getByRole('radio', { name: /^3/ }).click();
  await btn('Fortsett').click();
  await page.locator('#ob-bodyweight').fill('80');
  await btn('Mann', { exact: true }).click();
  await btn('Nei, bare trening').click();
  await btn('Fortsett').click();
  await page.getByRole('radio', { name: /^Fullkropp A\/B / }).click();
  await btn('Start å trene').click();
  await nav('Profil').click();
  await btn(/^Data og backup/).click();
  await page.getByLabel('Velg fil å importere').setInputFiles(backupPath);
  await page.getByText(/Backup fra .* økter? og .* sett/).waitFor();
  await btn('Importer', { exact: true }).click();
  await page.getByText(/Ferdig!/).waitFor();
  // Lukk eventuelle spørsmål (varsler, nyheter) som ellers kan dukke opp i bildene
  const dismiss = async () => {
    for (const name of ['Senere', 'Ikke nå', 'Lukk', 'Fortsett']) {
      const b = page.getByRole('dialog').getByRole('button', { name, exact: true });
      if (await b.count())
        await b
          .first()
          .click()
          .catch(() => {});
    }
  };

  await nav('Hjem').click();
  await page.getByText('Denne uka').waitFor();
  await dismiss();
  await shot('home');

  await nav('Fremgang').click();
  await page.waitForLoadState('networkidle');
  await dismiss();
  await shot('progress');

  await nav('Profil').click();
  await dismiss();
  await shot('profile');

  // RepGrade Coach på Hjem (slås av igjen etterpå, så resten av bildene er som før)
  await page.getByRole('switch', { name: 'Bruk RepGrade Coach' }).click();
  await page.getByRole('switch', { name: 'Bruk RepGrade Coach', checked: true }).waitFor();
  await nav('Hjem').click();
  await page.locator('[data-coach]').waitFor();
  await page.locator('[data-coach]').scrollIntoViewIfNeeded();
  await shot('home-coach');
  await nav('Profil').click();
  // Vent til bryteren viser «på» (innstillingen er lest) før den slås av. Wait until the setting has loaded.
  await page.getByRole('switch', { name: 'Bruk RepGrade Coach', checked: true }).click();
  await page.getByRole('switch', { name: 'Bruk RepGrade Coach', checked: false }).waitFor();

  await nav('Hjem').click();
  await page.getByRole('link', { name: /^Styrkenivå:/ }).click();
  await shot('level');
  await btn('Tilbake').click();

  // Økt i gang med en pause som går
  await dismiss();
  await btn('Start Fullkropp A').first().click();
  await page
    .getByLabel(/Vekt set 1/)
    .first()
    .waitFor();
  await page
    .getByLabel(/Vekt set 1/)
    .first()
    .fill('95');
  await page
    .getByLabel(/Reps set 1/)
    .first()
    .fill('5');
  await page
    .getByLabel(/Reps set 1/)
    .first()
    .blur();
  await shot('workout');
  await btn('Fullfør set 1').first().click();
  await page.waitForTimeout(800);
  await dismiss();
  await shot('workout-rest');

  // Økta som «spiller» over menyen når du er på en annen side
  await btn('Hopp over').click();
  await nav('Fremgang').click();
  await page.locator('[data-session-bar]').waitFor();
  await shot('progress-live');

  // Historikk vises fra Fremgang for treningskontoer; bruk ruten direkte så den er med uansett meny
  await page.goto(`${BASE}#/history`);
  await page.locator('main').waitFor();
  await dismiss();
  await shot('history');

  // Delekort 5, «Stanga»: lagres som bildet kortet faktisk lager
  await page.locator('main button').first().click();
  await btn('Del økta').click();
  const sheet = page.getByRole('dialog', { name: 'Del økta' });
  await sheet.getByRole('tab', { name: /Stanga/ }).click();
  await page.waitForTimeout(900);
  const src = await sheet.getByRole('img', { name: /Delekort: Stanga/ }).getAttribute('src');
  await writeFile(join(CURRENT, 'share-spine.png'), Buffer.from(src.split(',')[1], 'base64'));
  shots.push('share-spine');

  // Oppsummering med stempelet (første demoøkt)
  await page.goto(`${BASE}#/summary/w-vis-1`);
  await page.locator('[data-stamp]').waitFor();
  await page.waitForTimeout(600);
  await shot('summary');
  await ctx.close();

  // ---------- Sammenlign med baseline ----------
  const cmp = await (await browser.newContext()).newPage();
  const results = [];
  for (const name of shots) {
    const cur = join(CURRENT, `${name}.png`);
    const base = join(BASELINE, `${name}.png`);
    if (UPDATE) {
      await mkdir(BASELINE, { recursive: true });
      await writeFile(base, await readFile(cur));
      results.push({ name, status: 'oppdatert' });
      continue;
    }
    if (
      !(await access(base).then(
        () => true,
        () => false,
      ))
    ) {
      results.push({ name, status: 'mangler baseline', fail: true });
      continue;
    }
    const diff = await cmp.evaluate(
      async ({ a, b }) => {
        const load = async (src) => {
          const i = new Image();
          i.src = `data:image/png;base64,${src}`;
          await i.decode();
          return i;
        };
        const [x, y] = await Promise.all([load(a), load(b)]);
        if (x.width !== y.width || x.height !== y.height) return 1;
        const c = document.createElement('canvas');
        c.width = x.width;
        c.height = x.height;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(x, 0, 0);
        const p = g.getImageData(0, 0, c.width, c.height).data;
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(y, 0, 0);
        const q = g.getImageData(0, 0, c.width, c.height).data;
        let changed = 0;
        for (let k = 0; k < p.length; k += 4) {
          if (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 24) changed++;
        }
        return changed / (p.length / 4);
      },
      { a: (await readFile(cur)).toString('base64'), b: (await readFile(base)).toString('base64') },
    );
    results.push({ name, status: `${(diff * 100).toFixed(2)} % endret`, fail: diff > THRESHOLD });
  }
  for (const r of results) console.log(`${r.fail ? '✗' : '✓'} ${r.name}: ${r.status}`);
  if (results.some((r) => r.fail)) {
    console.log(`\nBildene ligger i ${CURRENT}/. Er endringen ønsket: npm run visual -- --update`);
    process.exitCode = 1;
  } else console.log(UPDATE ? `✓ Baselines lagret i ${BASELINE}/` : '✓ Ingen visuelle endringer');
} finally {
  await browser.close();
  server.kill();
}
