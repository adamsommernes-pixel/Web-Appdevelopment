// Sjekker nettstedet (landingsside + app under /app/) slik det publiseres på GitHub Pages.
//   npm run build:site && npm run site:check
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = 'dist-site';
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json',
};

const server = createServer(async (req, res) => {
  let path = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try {
    if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
    res.end(await readFile(path));
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(4190);
const BASE = 'http://localhost:4190/';

await mkdir('tests/screens', { recursive: true });
const browser = await chromium.launch();
const errors = [];
try {
  // Mobil: landingssiden på norsk, språkbytte, lenker til appen og personvern
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'nb-NO' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE);
  await page.getByRole('heading', { name: /Se hvor sterk du faktisk er/ }).waitFor();
  await page.screenshot({ path: 'tests/screens/site-mobil.png', fullPage: true });
  // Norsk nettleser på den norske siden: intet språkhint
  assert.equal(await page.locator('[data-lang-hint]').isVisible(), false, 'intet hint på eget språk');
  assert.equal(await page.locator('html').getAttribute('lang'), 'nb');
  assert.equal(await page.getByText('See how strong you really are').count(), 0, 'ingen engelsk tekst på den norske siden');
  // Språkbytte er en lenke til /en/ (egen side), og valget følger med inn i appen
  await page.getByRole('link', { name: 'EN', exact: true }).click();
  await page.waitForURL(BASE + 'en/');
  await page.getByRole('heading', { name: /See how strong you really are/ }).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await page.evaluate(() => localStorage.getItem('gym-lang')), 'en');
  for (const img of await page.locator('img').all()) {
    assert.ok((await img.getAttribute('src')).startsWith('/app/'), 'bilder fra /en/ peker til roten');
  }
  await page.getByRole('link', { name: 'NO', exact: true }).click();
  await page.waitForURL(BASE);
  await page.getByRole('heading', { name: /Se hvor sterk du faktisk er/ }).waitFor();
  // Rull gjennom siden så lazy-bilder lastes, og sjekk alle synlige bilder.
  for (let y = 0; y < 8000; y += 600) {
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(500);
  for (const img of await page.locator('img:visible').all()) {
    assert.ok(await img.evaluate((i) => i.complete && i.naturalWidth > 0), `bildet lastet: ${await img.getAttribute('src')}`);
  }
  assert.equal(await page.getByText(/Gratis · ingen reklame/).count(), 0, 'ingen salgspunkt-linje');
  assert.equal(await page.locator('.ladder li').count(), 10, 'alle ti nivåene står i stigen');
  assert.equal(await page.locator('.trust, ul svg').count(), 0, 'ingen avhakingsliste med salgspunkter');
  await page.getByRole('heading', { name: 'Dette gjør vi aldri' }).waitFor();
  // Nettsiden er svart-hvit: ingen farger i CSS-en (skjermbildene er bilder og teller ikke).
  const css = await page.evaluate(() => [...document.styleSheets].flatMap((sh) => [...sh.cssRules].map((r) => r.cssText)).join(' '));
  const colours = [...css.matchAll(/#([0-9a-f]{6})\b/gi)].map((m) => m[1].toLowerCase());
  const grey = (h) => h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6);
  assert.deepEqual(
    colours.filter((h) => !grey(h)),
    [],
    'bare gråtoner i nettsidens CSS',
  );
  assert.ok(!/rgb\((?!(\d+), \1, \1)/.test(css), 'ingen fargede rgb()-verdier');
  await page.getByText('Hvor lagres dataene mine?').click();
  await page.getByRole('link', { name: 'Les personvernerklæringen' }).click();
  await page.getByRole('heading', { name: 'Kroppsdata er særlig beskyttet' }).waitFor();
  await page.goto(BASE);
  await page.getByRole('link', { name: 'Åpne appen' }).first().click();
  await page.getByRole('button', { name: 'Lag konto' }).waitFor();

  // Manifest og ikoner
  const manifest = await (await page.request.get(BASE + 'app/manifest.webmanifest')).json();
  assert.equal(manifest.name, 'RepGrade');
  assert.equal(manifest.start_url, '/app/');
  for (const src of [...manifest.icons, ...manifest.screenshots].map((i) => i.src)) {
    assert.equal((await page.request.get(BASE + 'app/' + src)).status(), 200, src);
  }

  // Offline: service workeren tar over, og appen åpner uten nett
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(800);
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Lag konto' }).waitFor({ timeout: 8000 });
  await ctx.setOffline(false);
  await ctx.close();

  // Desktop: engelsk landingsside
  const desk = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'en-GB' });
  const dp = await desk.newPage();
  dp.on('pageerror', (e) => errors.push(e.message));
  // Engelsk nettleser på den norske siden: ingen omdirigering, men et hint om den engelske
  await dp.goto(BASE);
  await dp.getByRole('heading', { name: /Se hvor sterk du faktisk er/ }).waitFor();
  await dp.getByRole('link', { name: 'This page is also in English →' }).click();
  await dp.waitForURL(BASE + 'en/');
  await dp.getByRole('heading', { name: /See how strong you really are/ }).waitFor();
  assert.equal(await dp.locator('[data-lang-hint]').isVisible(), false, 'intet hint når språket stemmer');
  assert.equal(
    await dp.locator('link[rel=canonical]').getAttribute('href'),
    await dp.evaluate(() => new URL('en/', document.querySelector('link[hreflang=nb]').href).href),
  );
  for (const img of await dp.locator('img:visible').all()) {
    assert.ok(await img.evaluate((i) => i.complete && i.naturalWidth > 0), `bildet lastet: ${await img.getAttribute('src')}`);
  }
  await dp.getByRole('link', { name: 'Open the app' }).first().click();
  await dp.getByRole('button', { name: 'Create account' }).waitFor();
  await dp.goto(BASE + 'en/');
  await dp.screenshot({ path: 'tests/screens/site-desktop.png', fullPage: true });
  // Sitemap med begge språkene
  const sitemap = await (await dp.request.get(BASE + 'sitemap.xml')).text();
  assert.equal((sitemap.match(/<loc>/g) ?? []).length, 2, 'begge sidene i sitemap');
  assert.ok(sitemap.includes('hreflang="en"'), 'hreflang i sitemap');
  await desk.close();

  // Ikon på Hjem-skjermen lagt til fra nettsiden (iOS åpner det som webapp): rett inn i appen, både norsk og engelsk.
  // Home screen icon added from the website: opens the app, not the landing page.
  const home = await browser.newContext({ ...devices['iPhone 13'], locale: 'nb-NO' });
  await home.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
  const hp = await home.newPage();
  hp.on('pageerror', (e) => errors.push(e.message));
  for (const path of ['', 'en/']) {
    await hp.goto(BASE + path);
    await hp.waitForURL(BASE + 'app/');
    await hp.getByRole('button', { name: 'Lag konto' }).waitFor();
  }
  await home.close();

  assert.deepEqual(errors, [], 'ingen JS-feil');
  console.log('✓ Nettstedet virker: landingsside på norsk og engelsk, språk, lenker, manifest, ikoner og offline.');
} finally {
  await browser.close();
  server.close();
}
