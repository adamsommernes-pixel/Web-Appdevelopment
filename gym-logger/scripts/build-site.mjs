// Bygger nettstedet for GitHub Pages: landingssiden i roten og appen under app/.
//   SITE_BASE=/repo-navn/ node scripts/build-site.mjs   (standard: /)
//   SITE_DOMAIN=repgrade.no node scripts/build-site.mjs  (eget domene: skriver CNAME, bruk SITE_BASE=/)
// Resultat i dist-site/.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { LANDING_PAGES, renderLanding } from './landing.mjs';

const siteBase = (process.env.SITE_BASE ?? '/').replace(/\/?$/, '/');
const out = 'dist-site';
rmSync(out, { recursive: true, force: true });

const r = spawnSync('node_modules/.bin/vite', ['build', '--outDir', `${out}/app`, '--emptyOutDir'], {
  stdio: 'inherit',
  env: { ...process.env, BASE_PATH: `${siteBase}app/` },
});
if (r.status !== 0) process.exit(r.status ?? 1);

// Full adresse til nettstedet (for sitemap og canonical). Eget domene, ellers github.io-adressen.
const domainEnv = (process.env.SITE_DOMAIN ?? '').trim();
const origin = (process.env.SITE_ORIGIN ?? (domainEnv ? `https://${domainEnv}` : 'https://adamsommernes-pixel.github.io')).replace(
  /\/$/,
  '',
);
const siteUrl = `${origin}${siteBase}`;
// Landingssiden på to språk fra samme mal (landing/index.html): norsk i roten, engelsk under en/.
// I malen har hver tekst en <span data-nb> og en <span data-en> (og bilder et data-nb/data-en-attributt);
// hver side beholder bare sitt eget språk, så søkemotorer ser én ren side per språk.
const template = readFileSync('landing/index.html', 'utf8');
for (const page of LANDING_PAGES) {
  mkdirSync(`${out}/${page.dir}`, { recursive: true });
  writeFileSync(`${out}/${page.dir}index.html`, renderLanding(template, page, siteUrl, siteBase));
}
// RepGrade-404-side (GitHub Pages viser 404.html i roten for ukjente adresser). Branded 404 page.
writeFileSync(`${out}/404.html`, readFileSync('landing/404.html', 'utf8').replaceAll('%BASE%', siteBase));
// Bekreftelsesfil for Google Search Console (googleXXXX.html) ligger i landing/.
for (const f of readdirSync('landing')) if (/^google[0-9a-f]+\.html$/.test(f)) cpSync(`landing/${f}`, `${out}/${f}`);
// Sitemap og robots for søkemotorer. (robots.txt virker bare i roten av et domene, altså med eget domene.)
// Begge språkene, med hreflang-lenker til hverandre.
const alternates = LANDING_PAGES.map((p) => `    <xhtml:link rel="alternate" hreflang="${p.lang}" href="${siteUrl}${p.dir}"/>`).join('\n');
const urls = LANDING_PAGES.map(
  (p) =>
    `  <url>\n    <loc>${siteUrl}${p.dir}</loc>\n${alternates}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${siteUrl}"/>\n    <changefreq>weekly</changefreq>\n    <priority>${p.dir ? '0.9' : '1.0'}</priority>\n  </url>`,
).join('\n');
writeFileSync(
  `${out}/sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`,
);
writeFileSync(`${out}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${siteUrl}sitemap.xml\n`);
// Skjult mappe med reklamevideoer til sosiale medier (Buffer henter dem herfra). Ikke lenket, ikke i sitemap; siden har noindex.
// Hidden folder with promo videos for social media (Buffer fetches them from here). Not linked, not in the sitemap.
cpSync('landing/promo', `${out}/promo`, { recursive: true });
// Fontene ligger hos oss (ingen Google Fonts), så besøkende ikke sendes til tredjeparter.
const fonts = {
  'space-grotesk-700.woff2': '@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2',
  'space-grotesk-500.woff2': '@fontsource/space-grotesk/files/space-grotesk-latin-500-normal.woff2',
  'inter.woff2': '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  'plex-mono-500.woff2': '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2',
};
for (const [name, src] of Object.entries(fonts)) cpSync(`node_modules/${src}`, `${out}/fonts/${name}`);
// GitHub Pages: ikke kjør Jekyll (filer som starter med _ skal med).
writeFileSync(`${out}/.nojekyll`, '');
// Eget domene (f.eks. repgrade.no): GitHub Pages leser domenet fra CNAME-filen.
const domain = (process.env.SITE_DOMAIN ?? '').trim();
if (domain) writeFileSync(`${out}/CNAME`, `${domain}\n`);
console.log(`✓ Nettsted bygget i ${out}/ (landingsside på ${siteBase} og ${siteBase}en/, app på ${siteBase}app/)`);
