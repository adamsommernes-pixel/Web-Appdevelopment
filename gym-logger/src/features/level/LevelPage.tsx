import { Link } from 'react-router-dom';
import { Card, Page, SectionTitle } from '../../components/ui';
import { TierEmblem, tierAccent } from '../../components/TierBadge';
import { useStrength } from '../../lib/strengthLive';
import {
  ACTIVE_DAYS,
  CATEGORIES,
  type StrengthProfile,
  CATEGORY_LABEL,
  TIER_COUNT,
  tierAt,
  tierFor,
  type Category,
} from '../../lib/strength';
import { useExerciseMap } from '../workout/ExercisePicker';
import { exerciseName } from '../../lib/exerciseName';
import { setSetting, useSetting } from '../../lib/settings';
import { DumbbellCheck } from './DumbbellCheck';
import { num, toDisplay } from '../../lib/format';
import { t } from '../../i18n';
import { TermInfo } from '../../components/TermInfo';

/** Styrkenivå: nåværende nivå, stigen, kategoriene og hvert rangert løft. */
export function LevelPage() {
  const data = useStrength();
  const exMap = useExerciseMap();
  const unit = useSetting('unit');
  if (!data)
    return (
      <Page title={t('Styrkenivå', 'Strength level')} back>
        {null}
      </Page>
    );
  const { profile: s, bwKnown, sex, bw } = data;
  const next = s.tier.index < TIER_COUNT - 1 ? tierAt(s.tier.index + 1) : null;
  const accent = tierAccent(s.tier.index);
  const kg = (v: number) => `${num(toDisplay(v, unit), 1)} ${unit}`;

  return (
    <Page title={t('Styrkenivå', 'Strength level')} back>
      <div className="flex flex-col items-center pt-1 pb-2 text-center">
        <div className="relative grid place-items-center">
          <span className="relative">
            <TierEmblem index={s.tier.index} size={96} />
          </span>
        </div>
        <h2 className="mt-3 text-2xl font-bold" style={{ color: accent }}>
          {s.tier.name}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {t('Nivå', 'Level')} {s.tier.index + 1} / {TIER_COUNT} · <span className="font-num">{num(s.score, 1)}</span>{' '}
          {t('poeng', 'points')}
        </p>
        {next && (
          <div className="mt-4 w-full max-w-xs">
            <div className="h-2 overflow-hidden rounded-full bg-raised">
              <div className="bar-grow h-full rounded-full" style={{ width: `${s.progress * 100}%`, background: accent }} />
            </div>
            <p className="mt-1.5 text-[13px] text-muted">
              {t(`${num(next.min - s.score, 1)} poeng til ${next.name}`, `${num(next.min - s.score, 1)} points to ${next.name}`)}
            </p>
          </div>
        )}
        <p className="mt-3 max-w-xs text-sm text-pencil" data-level-explain>
          {t('Snittet av ditt beste press-, trekk- og beinløft.', 'The average of your best push, pull and leg lift.')}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2" data-categories>
        {CATEGORIES.map((c) => {
          const score = s.categories[c];
          const tier = tierFor(score);
          const none = s.missing.includes(c);
          return (
            <div key={c} className="bg-raised rounded-xl p-2.5 text-center">
              <div className="text-[15px] font-semibold text-muted">{CATEGORY_LABEL[c]}</div>
              <div className="mt-1 truncate text-sm font-semibold" style={none ? undefined : { color: tierAccent(tier.index) }}>
                {none ? t('Ikke logget', 'Not logged') : tier.name}
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-raised">
                <div
                  className="bar-grow h-full rounded-full"
                  style={{ width: `${none ? 0 : score}%`, background: tierAccent(tier.index) }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-4">
        <DumbbellCheck />
      </div>
      <LiftSections lifts={s.lifts} bw={bw} unit={unit} names={(id) => exerciseName(exMap.get(id))} />

      <div className="mt-4 flex flex-col gap-2">
        {s.missing.length > 0 && (
          <Note>
            {t(
              `Tren ${s.missing.map((c) => CATEGORY_LABEL[c].toLowerCase()).join(' og ')}-løft for fullt nivå.`,
              `Train ${s.missing.map((c) => CATEGORY_LABEL[c].toLowerCase()).join(' and ')} lifts for your full level.`,
            )}
          </Note>
        )}
        {!bwKnown && (
          <Note>
            {t('Antatt kroppsvekt', 'Assumed bodyweight')} {kg(bw)}.{' '}
            <Link to="/bodyweight" className="font-semibold text-accent-ink underline">
              {t('Logg kroppsvekt', 'Log bodyweight')}
            </Link>
          </Note>
        )}
        {sex === null && (
          <Note>
            {t(
              'Standardene er et snitt av menn og kvinner fordi kjønn ikke er valgt.',
              'The standards are an average of men and women because no sex is set.',
            )}{' '}
            <Link to="/profile/edit" className="font-semibold text-accent-ink underline">
              {t('Rediger profil', 'Edit profile')}
            </Link>
          </Note>
        )}
      </div>

      <Fold title={t('Alle nivåene', 'All the levels')}>
        <Card className="divide-y divide-line">
          {Array.from({ length: TIER_COUNT }, (_, i) => TIER_COUNT - 1 - i).map((i) => {
            const tier = tierAt(i);
            const current = i === s.tier.index;
            const reached = i <= s.tier.index;
            return (
              <div
                key={i}
                aria-current={current ? 'true' : undefined}
                className={`flex items-center gap-3 px-4 py-2.5 ${current ? 'bg-accent-soft/30' : ''} ${reached ? '' : 'opacity-45'}`}
              >
                <TierEmblem index={i} size={32} />
                <span className="flex-1 font-semibold" style={current ? { color: tierAccent(i) } : undefined}>
                  {tier.name}
                </span>
                <span className="font-num text-[13px] text-faint">
                  {i === TIER_COUNT - 1 ? `${tier.min}+` : `${tier.min}–${tier.min + 9}`}
                </span>
                {current && <span className="text-[13px] font-semibold text-accent-ink">{t('Du', 'You')}</span>}
              </div>
            );
          })}
        </Card>
      </Fold>
      <Fold title={t('Slik regnes det', 'How it works')}>
        <Card className="flex flex-col gap-2 p-3.5 text-sm text-muted">
          <p>
            {t(
              'Den tyngste vekten du faktisk har løftet (1–10 reps, ikke beregnet 1RM) delt på kroppsvekt gir 0–100 poeng per løft.',
              'The heaviest weight you actually lifted (1–10 reps, not an estimated 1RM) divided by bodyweight gives 0–100 points per lift.',
            )}
          </p>
          <p>
            {t(
              'Nivået er snittet av beste løft i press, trekk og bein.',
              'Your level is the average of your best push, pull and leg lift.',
            )}
          </p>
          <p>
            {t(
              `Bare løft merket «Nivå» teller, og bare om de er trent de siste ${ACTIVE_DAYS} dagene.`,
              `Only lifts marked “Level” count, and only if trained in the last ${ACTIVE_DAYS} days.`,
            )}
          </p>
          {CATEGORIES.map((c) => (
            <p key={c}>
              <span className="font-semibold text-ink">{CATEGORY_LABEL[c]}:</span> {CATEGORY_LIFTS[c]()}
            </p>
          ))}
        </Card>
      </Fold>
    </Page>
  );
}

/** Hvilke løft som teller i hver kategori. */
const CATEGORY_LIFTS: Record<Category, () => string> = {
  push: () =>
    t(
      'benk, skråbenk og smal benk (stang), benk og skråbenk med manualer, militærpress',
      'bench, incline and close-grip bench (barbell), dumbbell bench and incline, overhead press',
    ),
  pull: () => t('pull-ups, stangroing, nedtrekk, bicepscurl med manualer', 'pull-ups, barbell row, lat pulldown, dumbbell curl'),
  legs: () =>
    t(
      'knebøy, markløft, sumo- og trap bar-markløft, rumensk markløft, bulgarsk splittbøy, beinpress, hack squat, beinspark',
      'squat, deadlift, sumo and trap bar deadlift, Romanian deadlift, Bulgarian split squat, leg press, hack squat, leg extension',
    ),
};

/** Sammenfoldet seksjon. A folded section. */
function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group mt-5 border-t border-line pt-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-[15px] font-semibold text-muted">
        {title}
        <span aria-hidden="true" className="transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-raised px-4 py-3 text-sm text-muted">{children}</p>;
}

type Lift = StrengthProfile['lifts'][number];

/** Et løft er «lagt bort» hvis brukeren har sagt det, og ikke har trent det etterpå. */
export const isRetired = (l: Lift, retired: Record<string, string>) =>
  !!retired[l.exerciseId] && (!l.lastAt || l.lastAt <= retired[l.exerciseId]);

/** Løftene delt i seksjoner: hovedløft, maskinløft (maks Sterk), teller ikke nå, og trener ikke lenger. */
function LiftSections({ lifts, bw, unit, names }: { lifts: Lift[]; bw: number; unit: 'kg' | 'lbs'; names: (id: string) => string }) {
  const retired = useSetting('retiredLifts');
  const setRetired = (id: string, on: boolean) => {
    const next = { ...retired };
    if (on) next[id] = new Date().toISOString();
    else delete next[id];
    void setSetting('retiredLifts', next);
  };
  const live = lifts.filter((l) => !isRetired(l, retired));
  const main = live.filter((l) => !l.machine && l.active);
  const machines = live.filter((l) => l.machine);
  const inactive = live.filter((l) => !l.machine && !l.active);
  const gone = lifts.filter((l) => isRetired(l, retired));
  const row = (l: Lift, extra?: React.ReactNode) => (
    <LiftRow key={l.exerciseId} l={l} bw={bw} unit={unit} name={names(l.exerciseId)} extra={extra} />
  );

  if (lifts.length === 0) {
    return (
      <>
        <SectionTitle>{t('Dine løft', 'Your lifts')}</SectionTitle>
        <Card className="p-3.5 text-sm text-muted">
          {t(
            'Logg en av øvelsene merket «Nivå», f.eks. benkpress, knebøy, markløft, roing eller pull-ups, for å få et nivå.',
            'Log one of the exercises marked “Level”, e.g. bench press, squat, deadlift, rows or pull-ups, to get a level.',
          )}
        </Card>
      </>
    );
  }
  return (
    <>
      {main.length > 0 && (
        <>
          <SectionTitle>
            <span className="flex items-center gap-1">
              {t('Dine løft', 'Your lifts')}
              <TermInfo term="e1rm" />
            </span>
          </SectionTitle>
          <Card className="divide-y divide-line" data-lift-levels>
            {main.map((l) => row(l))}
          </Card>
        </>
      )}

      {machines.length + inactive.length + gone.length > 0 && (
        <Fold title={`${t('Flere løft', 'More lifts')} (${machines.length + inactive.length + gone.length})`}>
          {machines.length > 0 && (
            <>
              <SectionTitle>{t('Maskinløft · maks Sterk', 'Machine lifts · max Strong')}</SectionTitle>
              <p className="mb-2 text-[13px] text-muted" data-machine-note>
                {t('Maskiner gir høyst Sterk.', 'Machines give at most Strong.')}
              </p>
              <Card className="divide-y divide-line" data-machine-lifts>
                {machines.map((l) => row(l))}
              </Card>
            </>
          )}

          {inactive.length > 0 && (
            <>
              <SectionTitle>
                {t(`Teller ikke nå · ikke trent på ${ACTIVE_DAYS} dager`, `Not counting now · not trained in ${ACTIVE_DAYS} days`)}
              </SectionTitle>
              <Card className="divide-y divide-line" data-inactive-lifts>
                {inactive.map((l) =>
                  row(
                    l,
                    <button
                      type="button"
                      className="mt-1.5 text-[13px] font-semibold text-accent-ink"
                      onClick={(e) => {
                        e.preventDefault();
                        setRetired(l.exerciseId, true);
                      }}
                    >
                      {t('Jeg trener ikke dette lenger', 'I don’t train this anymore')}
                    </button>,
                  ),
                )}
              </Card>
            </>
          )}

          {gone.length > 0 && (
            <>
              <SectionTitle>{t('Trener ikke lenger', 'No longer training')}</SectionTitle>
              <p className="mb-2 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-[13px] text-ink" data-retired-note>
                {t('Teller ikke i nivået før du trener dem igjen.', 'Not counted in your level until you train them again.')}
              </p>
              <Card className="divide-y divide-line" data-retired-lifts>
                {gone.map((l) =>
                  row(
                    l,
                    <button
                      type="button"
                      className="mt-1.5 text-[13px] font-semibold text-accent-ink"
                      onClick={(e) => {
                        e.preventDefault();
                        setRetired(l.exerciseId, false);
                      }}
                    >
                      {t('Angre: jeg trener dette', 'Undo: I train this')}
                    </button>,
                  ),
                )}
              </Card>
            </>
          )}
        </Fold>
      )}
    </>
  );
}

function LiftRow({ l, bw, unit, name, extra }: { l: Lift; bw: number; unit: 'kg' | 'lbs'; name: string; extra?: React.ReactNode }) {
  const kg = (v: number) => `${num(toDisplay(v, unit), 1)} ${unit}`;
  const nextT = l.tier.index < TIER_COUNT - 1 ? tierAt(l.tier.index + 1) : null;
  const shown = (v: number) => (l.bodyweightLoad ? `+${kg(Math.max(0, v - bw))}` : kg(v));
  const color = tierAccent(l.tier.index);
  const progress = l.capped ? 1 : nextT ? Math.max(0, Math.min(1, (l.score - l.tier.min) / 10)) : 1;
  return (
    <div className={l.active ? '' : 'opacity-50 grayscale'} data-lift-active={l.active ? '1' : '0'}>
      <Link to={`/exercise/${l.exerciseId}`} className="flex items-center gap-3 py-3 active:bg-raised">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate">{name}</span>
            <span className="shrink-0 text-sm" style={{ color }}>
              {l.tier.name}
              {l.capped && <span className="ml-1 text-[11px] font-semibold text-faint">· {t('tak', 'cap')}</span>}
            </span>
          </div>
          {/* Streken er alltid fremgangen mot neste nivå, i aksentfargen (ikke nivåets farge). Always progress to the next tier. */}
          <div
            className="mt-1.5 h-0.5 rounded-full bg-line"
            role="progressbar"
            aria-label={t('Fremgang mot neste nivå', 'Progress to the next level')}
            aria-valuenow={Math.round(progress * 100)}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${progress * 100}%` }} />
          </div>
          <div className="mt-1 text-[13px] text-pencil">
            {!l.active
              ? t(`Ikke trent på ${ACTIVE_DAYS} dager`, `Not trained in ${ACTIVE_DAYS} days`)
              : l.capped
                ? t(`Tyngst ${shown(l.best)} · maks for maskin`, `Heaviest ${shown(l.best)} · machine max`)
                : nextT && l.nextTierKg
                  ? t(
                      `Tyngst ${shown(l.best)} · ${shown(l.nextTierKg)} til ${nextT.name}`,
                      `Heaviest ${shown(l.best)} · ${shown(l.nextTierKg)} for ${nextT.name}`,
                    )
                  : t(`Tyngst ${shown(l.best)} · toppnivået`, `Heaviest ${shown(l.best)} · top level`)}
          </div>
        </div>
      </Link>
      {extra && <div className="-mt-2 pb-2.5 pl-[4.25rem]">{extra}</div>}
    </div>
  );
}
