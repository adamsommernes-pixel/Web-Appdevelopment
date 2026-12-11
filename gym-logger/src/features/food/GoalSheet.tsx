import { useState } from 'react';
import { useUser } from '../../auth/AuthProvider';
import { logBodyweight, saveProfile } from '../../db/repo';
import type { Sex } from '../../db/types';
import { AIMS, EVERYDAY, canLean, missingFor, smartGoal, type Aim, type Everyday } from '../../lib/calorieGoal';
import { Button, SegmentThumb, Sheet, inputClass } from '../../components/ui';
import { SexPicker } from '../profile/SexPicker';
import { setSetting, useSetting } from '../../lib/settings';
import { fromDisplay, num, parseNum, toDisplay } from '../../lib/format';
import { t } from '../../i18n';
import { useBodyFacts } from './goal';

export const aimName = (a: Aim) =>
  ({ lean: t('Bli slankere', 'Get leaner'), maintain: t('Holde vekten', 'Maintain weight'), bulk: t('Bygge (bulk)', 'Bulk') })[a];
const aimText = (a: Aim) =>
  ({
    lean: t('20 % under forbruket, mer protein for å beholde musklene', '20% below your burn, more protein to keep your muscle'),
    maintain: t('Det du forbrenner', 'What you burn'),
    bulk: t('10 % over forbruket, for å bygge muskler', '10% above your burn, to build muscle'),
  })[a];
const everydayName = (e: Everyday) =>
  ({
    sitting: t('Mest sittende', 'Mostly sitting'),
    light: t('Litt aktiv', 'Somewhat active'),
    active: t('Aktiv (fysisk jobb)', 'Active (physical job)'),
  })[e];

const Pill = ({ on, children, onClick, disabled }: { on: boolean; children: React.ReactNode; onClick: () => void; disabled?: boolean }) => (
  <button
    type="button"
    role="radio"
    aria-checked={on}
    disabled={disabled}
    onClick={onClick}
    className={`min-h-9 rounded-full border px-3 text-sm disabled:opacity-40 ${on ? 'border-accent bg-accent text-on-accent' : 'border-transparent bg-raised text-ink'}`}
  >
    {children}
  </button>
);

/**
 * Mål for kaloridagboka: et smart mål regnet ut fra kroppen din og målet ditt (gå ned, holde, bygge),
 * eller dine egne tall. Mangler vekt, høyde eller fødselsår, spør arket om det og lagrer det i profilen.
 * Daily goal: a smart goal from your body and aim, or your own numbers.
 */
export function GoalSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const user = useUser();
  const goal = useSetting('foodGoal');
  const unit = useSetting('unit');
  const facts = useBodyFacts();
  const [mode, setMode] = useState<'smart' | 'own'>('smart');
  const [aim, setAim] = useState<Aim>('maintain');
  const [everyday, setEveryday] = useState<Everyday>('sitting');
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [birth, setBirth] = useState('');
  const [sex, setSex] = useState<Sex | null>(null);
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  // Fyll inn fra lagret mål og profil hver gang arket åpnes. Fill in from the saved goal and profile on open.
  if (open !== wasOpen && (facts || !open)) {
    setWasOpen(open);
    if (open && facts) {
      setMode(goal && !goal.smart ? 'own' : 'smart');
      setAim(goal?.smart?.aim ?? 'maintain');
      setEveryday(goal?.smart?.everyday ?? 'sitting');
      setWeight(facts.weightKg ? String(num(toDisplay(facts.weightKg, unit), 1)) : '');
      setHeight(facts.heightCm ? String(facts.heightCm) : '');
      setBirth(facts.birthYear ? String(facts.birthYear) : '');
      setSex(facts.sex);
      setKcal(goal ? String(goal.kcal) : '');
      setProtein(goal?.protein ? String(goal.protein) : '');
    }
  }

  const weightKg = parseNum(weight) > 0 ? fromDisplay(parseNum(weight), unit) : null;
  const heightCm = parseNum(height) > 0 ? Math.round(parseNum(height)) : null;
  const birthYear = parseNum(birth) > 0 ? Math.round(parseNum(birth)) : null;
  const leanOk = canLean(birthYear);
  const chosenAim: Aim = aim === 'lean' && !leanOk ? 'maintain' : aim;
  const body = { weightKg, heightCm, birthYear, sex, trainingDays: facts?.trainingDays ?? 3, everyday, aim: chosenAim };
  const result = smartGoal(body);
  const missing = missingFor(body);
  const ownKcal = parseNum(kcal);

  const save = async () => {
    if (mode === 'smart') {
      if (!result) return;
      // Det du skrev inn om deg selv lagres i profilen (og vekten i vektloggen), så målet følger med når det endres.
      if (facts && (heightCm !== facts.heightCm || birthYear !== facts.birthYear || sex !== facts.sex))
        await saveProfile(user.id, { height_cm: heightCm, birth_year: birthYear, sex });
      if (weightKg && (!facts?.weightKg || Math.abs(weightKg - facts.weightKg) > 0.05)) await logBodyweight(weightKg);
      await setSetting('foodGoal', { kcal: result.kcal, protein: result.protein, smart: { aim: chosenAim, everyday } });
    } else {
      const p = parseNum(protein);
      await setSetting(
        'foodGoal',
        ownKcal > 0 ? { kcal: Math.round(Math.min(ownKcal, 20000)), protein: p > 0 ? Math.round(Math.min(p, 2000)) : null } : null,
      );
    }
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('Mål per dag', 'Daily goal')} tall>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        data-goal-sheet
      >
        <div role="radiogroup" aria-label={t('Type mål', 'Kind of goal')} className="relative grid grid-cols-2 bg-raised rounded-full p-1">
          <SegmentThumb index={mode === 'own' ? 1 : 0} count={2} className="bg-accent" />
          {(
            [
              ['smart', t('Regn ut for meg', 'Work it out for me')],
              ['own', t('Mine egne mål', 'My own goals')],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={`relative z-10 min-h-10 rounded-full font-semibold transition-colors ${mode === m ? 'text-on-accent' : 'text-muted'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === 'smart' ? (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-muted">{t('Hva vil du?', 'What do you want?')}</legend>
              <div role="radiogroup" aria-label={t('Hva vil du?', 'What do you want?')} className="flex flex-wrap gap-2">
                {AIMS.map((a) => (
                  <Pill key={a} on={chosenAim === a} disabled={a === 'lean' && !leanOk && !!birthYear} onClick={() => setAim(a)}>
                    {aimName(a)}
                  </Pill>
                ))}
              </div>
              <p className="mt-1.5 text-[13px] text-pencil">{aimText(chosenAim)}</p>
              {birthYear && !leanOk && (
                <p className="mt-1.5 text-[13px] text-warn">
                  {t(
                    'Under 18 år regner vi ikke ut et underskudd: kroppen vokser fortsatt. Vil du gå ned i vekt, snakk med helsesykepleier eller lege først.',
                    'Under 18 we do not work out a deficit: your body is still growing. If you want to lose weight, talk to a school nurse or doctor first.',
                  )}
                </p>
              )}
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-muted">
                {t('Hverdagen din (utenom trening)', 'Your everyday life (outside training)')}
              </legend>
              <div role="radiogroup" aria-label={t('Hverdagen din', 'Your everyday life')} className="flex flex-wrap gap-2">
                {EVERYDAY.map((e) => (
                  <Pill key={e} on={everyday === e} onClick={() => setEveryday(e)}>
                    {everydayName(e)}
                  </Pill>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-muted">{t('Om deg', 'About you')}</legend>
              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-muted">
                    {t('Vekt', 'Weight')} ({unit})
                  </span>
                  <input
                    className={`${inputClass} font-num`}
                    inputMode="decimal"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-muted">{t('Høyde (cm)', 'Height (cm)')}</span>
                  <input
                    className={`${inputClass} font-num`}
                    inputMode="numeric"
                    value={height}
                    onChange={(e) => setHeight(e.target.value)}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-muted">{t('Fødselsår', 'Birth year')}</span>
                  <input
                    className={`${inputClass} font-num`}
                    inputMode="numeric"
                    value={birth}
                    placeholder="1995"
                    onChange={(e) => setBirth(e.target.value)}
                  />
                </label>
              </div>
              <SexPicker
                value={sex}
                onChange={setSex}
                className="mt-3"
                label={t('Kjønn', 'Sex')}
                hint={t(
                  'Brukes i formelen for forbrenning. Uten svar brukes et snitt.',
                  'Used in the burn formula. Without an answer, an average is used.',
                )}
              />
              <p className="mt-1 text-[13px] text-faint">
                {t(
                  `Treningsdager: ${body.trainingDays} i uka (fra profilen). Lagres i profilen din, og målet følger med når vekten endres.`,
                  `Training days: ${body.trainingDays} a week (from your profile). Saved to your profile, and the goal follows your weight.`,
                )}
              </p>
            </fieldset>

            {result ? (
              <div className="home-block" data-goal-result>
                <div className="font-num text-3xl">
                  {num(result.kcal, 0)} <span className="text-base text-muted">kcal</span>
                  <span className="ml-3 text-xl">{result.protein}</span>{' '}
                  <span className="text-base text-muted">{t('g protein', 'g protein')}</span>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-pencil">
                  {t(
                    `Hvileforbrenning ${num(result.bmr, 0)} kcal × ${num(result.factor, 2)} (hverdag og trening) = ${num(result.tdee, 0)} kcal i forbruk. ${aimName(chosenAim)}: ${chosenAim === 'lean' ? '−20 %' : chosenAim === 'bulk' ? '+10 %' : '±0'}.`,
                    `Resting burn ${num(result.bmr, 0)} kcal × ${num(result.factor, 2)} (everyday and training) = ${num(result.tdee, 0)} kcal burned. ${aimName(chosenAim)}: ${chosenAim === 'lean' ? '−20%' : chosenAim === 'bulk' ? '+10%' : '±0'}.`,
                  )}
                  {result.floored && t(' Løftet til en trygg nedre grense.', ' Raised to a safe lower limit.')}
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted">
                {t('Fyll inn ', 'Fill in ')}
                {missing
                  .map((m) => ({ weight: t('vekt', 'weight'), height: t('høyde', 'height'), age: t('fødselsår', 'birth year') })[m])
                  .join(t(' og ', ' and '))}
                {t(' for å regne ut målet.', ' to work out the goal.')}
              </p>
            )}
            <p className="text-[13px] text-faint">
              {t(
                'Et anslag fra Mifflin-St Jeor-formelen, regnet ut på telefonen. Følg med på vekten et par uker og juster. Ikke medisinske råd; har du en sykdom, spiseforstyrrelse eller er gravid, snakk med lege først.',
                'An estimate from the Mifflin-St Jeor formula, worked out on your phone. Watch your weight for a couple of weeks and adjust. Not medical advice; if you have an illness, an eating disorder or are pregnant, talk to a doctor first.',
              )}
            </p>
            <Button type="submit" full disabled={!result}>
              {t('Bruk dette målet', 'Use this goal')}
            </Button>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-sm text-muted">kcal</span>
                <input className={`${inputClass} font-num`} inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm text-muted">{t('Protein (g)', 'Protein (g)')}</span>
                <input
                  className={`${inputClass} font-num`}
                  inputMode="numeric"
                  value={protein}
                  onChange={(e) => setProtein(e.target.value)}
                />
              </label>
            </div>
            <p className="text-[13px] text-faint">
              {t('Dine egne tall. De endres ikke av seg selv.', 'Your own numbers. They do not change by themselves.')}
            </p>
            <Button type="submit" full>
              {kcal.trim() && ownKcal > 0 ? t('Lagre mål', 'Save goal') : t('Fjern mål', 'Remove goal')}
            </Button>
          </>
        )}
      </form>
    </Sheet>
  );
}
