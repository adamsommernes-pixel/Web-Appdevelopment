// Fargeregelen: appen er svart/hvit med én farge (brukerens), via tokenene i index.css.
// Komponenter skal ikke ha egne hex-farger eller Tailwind-paletter, utenom unntakene under.
// Colour rule: components use theme tokens, not their own hex colours or Tailwind palette colours.
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(['/src/**/*.tsx', '!/src/**/*.test.tsx'], { query: '?raw', import: 'default', eager: true });

/** Filer der faste farger er med vilje. Files where fixed colours are intentional. */
const ALLOWED: Record<string, string> = {
  '/src/components/PlateCalculator.tsx': 'skivene i sine ekte konkurransefarger',
  '/src/components/TierBadge.tsx': 'gull for toppnivået og tegningen av emblemet',
  '/src/components/ErrorScreen.tsx': 'må virke selv om CSS-en ikke lastet',
  '/src/components/ColorPicker.tsx': 'fargevelgeren viser fargene',
  '/src/components/BodyMap.tsx': 'hud og muskler i kroppskartet',
  '/src/components/widgets.tsx': 'konfetti',
  '/src/features/social/ActivityCard.tsx': 'grå reserve for avatar',
  '/src/features/social/ActivityPage.tsx': 'grå reserve for avatar',
  '/src/features/social/ChallengePage.tsx': 'grå reserve for avatar',
  '/src/features/social/InboxPage.tsx': 'grå reserve for avatar',
  '/src/features/social/PeopleTab.tsx': 'grå reserve for avatar',
  '/src/features/social/SocialSetup.tsx': 'standardfargen for en ny profil',
  '/src/features/home/Home.tsx': 'standardfargen i hilsenen',
  '/src/features/profile/ProfilePage.tsx': 'standardfargen',
};

const PALETTE =
  /\b(?:bg|text|border|from|to|fill|stroke|ring)-(?:red|blue|green|emerald|amber|yellow|orange|teal|sky|indigo|violet|purple|pink|rose|lime|cyan|fuchsia)-\d{2,3}\b/;
const HEX = /#[0-9a-fA-F]{6}\b/;

describe('fargeregelen', () => {
  it('ingen egne farger i komponentene (bruk tokenene)', () => {
    const offenders = Object.entries(sources)
      .filter(([f]) => !(f in ALLOWED))
      .flatMap(([f, code]) =>
        code
          .split('\n')
          .map((line, i) => ({ line, n: i + 1 }))
          .filter(({ line }) => !line.trim().startsWith('//') && (HEX.test(line) || PALETTE.test(line)))
          .map(({ n, line }) => `${f}:${n}: ${line.trim().slice(0, 80)}`),
      );
    expect(offenders).toEqual([]);
  });
});
