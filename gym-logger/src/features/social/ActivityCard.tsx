import { useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, IconButton, PRBadge, Sheet, ActionList } from '../../components/ui';
import { Avatar } from '../../components/widgets';
import { Icon } from '../../components/Icon';
import { MuscleDot } from '../../components/MuscleTag';
import { showToast } from '../../components/toast';
import { MUSCLE_GROUPS, SET_TYPE_SHORT, type MuscleGroup } from '../../db/types';
import { BUILTIN_EXERCISES } from '../../db/exercises';
import { exerciseName } from '../../lib/exerciseName';
import { formatSetShort } from '../../lib/kinds';
import { durationShort, num, toDisplay, plural } from '../../lib/format';
import { useSetting } from '../../lib/settings';
import { EMOJIS, type Emoji } from '../../social';
import type { FeedItem } from '../../social/feed';
import { errorText } from '../../social/store';
import { setShared } from '../../social/publish';
import { useGraph } from '../../social/graph';
import { ReactionsSheet } from './ReactionsSheet';
import { useExerciseMap } from '../workout/ExercisePicker';
import { t } from '../../i18n';
import { formatDate } from '../../lib/intl';

const BUILTIN = new Set(BUILTIN_EXERCISES.map((e) => e.id));
/** Innebygde øvelser vises på seerens språk; egne øvelser med navnet eieren ga dem. */
const nameOf = (id: string, name: string) => (BUILTIN.has(id) ? exerciseName({ id, name, custom: 0 }) : name);
const group = (g: string): MuscleGroup => ((MUSCLE_GROUPS as readonly string[]).includes(g) ? (g as MuscleGroup) : 'Annet');

export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 1) return t('nå', 'now');
  if (min < 60) return t(`${min} min siden`, `${min} min ago`);
  const h = Math.round(min / 60);
  if (h < 24) return t(`${h} t siden`, `${h} h ago`);
  const d = Math.round(h / 24);
  if (d < 7) return t(`${d} ${d === 1 ? 'dag' : 'dager'} siden`, `${d} ${d === 1 ? 'day' : 'days'} ago`);
  return formatDate(new Date(iso), { day: 'numeric', month: 'short' });
}

const SHOWN = 3;

/** Én økt i feeden: hvem, når, tall, bilde eller øvelser, og reaksjoner. Trykk åpner økta. */
export function ActivityCard({
  item,
  me,
  onReact,
  onRemoved,
}: {
  item: FeedItem;
  me: string | null;
  onReact: (emoji: Emoji) => Promise<void>;
  onRemoved?: () => void;
}) {
  const unit = useSetting('unit');
  const { activity: a, author } = item;
  const d = a.data;
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState(false);
  const [who, setWho] = useState(false);
  const own = me === a.user_id;
  const navigate = useNavigate();
  // Egne økter åpnes i historikken; andres på øktsiden, med økta i hånden så den vises med en gang.
  // Own workouts open in your history; others' on the workout page, passing the item so it shows at once.
  const open = () => navigate(own ? `/history/${a.id}` : `/activity/${a.user_id}/${a.id}`, { state: { item } });
  const prs = d.exercises.reduce((n, e) => n + e.sets.filter((s) => s.pr).length, 0);
  const counts = new Map<Emoji, number>();
  for (const r of item.reactions) counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1);
  const used = EMOJIS.filter((e) => counts.get(e));
  const mine = item.reactions.find((r) => r.user_id === me)?.emoji;
  const name = author?.display_name ?? t('Ukjent', 'Unknown');
  // «Likt av Ola og 2 andre»: navn vi allerede kjenner (folk du følger først). Names we already know, people you follow first.
  const g = useGraph();
  const reactorNames = [...item.reactions]
    .sort((x, y) => Number(g.rel.following.includes(y.user_id)) - Number(g.rel.following.includes(x.user_id)))
    .map((r) => (r.user_id === me ? t('deg', 'you') : g.people.get(r.user_id)?.display_name))
    .filter((n): n is string => !!n);
  const likedBy = reactorNames.length
    ? item.reactions.length === 1
      ? reactorNames[0]
      : t(
          `${reactorNames[0]} og ${item.reactions.length - 1} ${item.reactions.length === 2 ? 'annen' : 'andre'}`,
          `${reactorNames[0]} and ${item.reactions.length - 1} ${item.reactions.length === 2 ? 'other' : 'others'}`,
        )
    : null;

  const stats: [string, string][] = [
    [t('Tid', 'Time'), durationShort(d.duration_s * 1000)],
    ...(d.volume_kg > 0 ? [[t('Volum', 'Volume'), `${num(toDisplay(d.volume_kg, unit), 0)} ${unit}`] as [string, string]] : []),
    [t('Sett', 'Sets'), String(d.sets)],
    ...(prs > 0 ? [[t('Rekorder', 'Records'), String(prs)] as [string, string]] : []),
  ];

  return (
    <div data-activity={a.id}>
      <Card className="overflow-hidden px-0">
        <div className="flex items-center gap-3 px-4 pt-3.5">
          <Link to={author ? `/u/${author.handle}` : '#'} className="flex min-w-0 flex-1 items-center gap-2.5">
            <Avatar name={name} color={author?.color ?? '#6c6c72'} size={36} />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold">{name}</span>
              <span className="block truncate text-[13px] text-faint">{timeAgo(a.started_at)}</span>
            </span>
          </Link>
          {own && <IconButton icon="more" label={t('Valg for økta', 'Workout options')} onClick={() => setMenu(true)} />}
        </div>

        {/* Tittel og tall åpner økta. The title and stats open the workout. */}
        <button type="button" onClick={open} className={`block w-full px-4 text-left ${item.photoUrl ? 'pb-3.5' : 'pb-1'}`}>
          {d.milestone && (
            <span
              className="mt-3 inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[12px] font-semibold text-accent-strong"
              data-milestone={d.milestone}
            >
              <Icon name="trophy" size={13} />
              {d.milestone === 1 ? t('Første økt', 'First workout') : t(`${d.milestone}. økt`, `${d.milestone}th workout`)}
            </span>
          )}
          <h3 className={`${d.milestone ? 'mt-1.5' : 'mt-3'} text-[17px] leading-snug font-semibold`}>{a.name}</h3>
          <dl className="mt-2.5 flex gap-6">
            {stats.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-[12px] text-faint">{label}</dt>
                <dd className="font-num text-[15px] text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </button>

        {item.photoUrl ? (
          // Som Hevy: bildet først, sveip til venstre for øvelsene. Begge åpner økta.
          <PhotoCarousel photoUrl={item.photoUrl} exercises={d.exercises} onOpen={open} />
        ) : (
          // Hver øvelse åpner din egen side for den øvelsen. Each exercise opens your own page for it.
          <div className="px-4 pb-1">
            <ExerciseLines exercises={d.exercises.slice(0, SHOWN)} unit={unit} />
          </div>
        )}
        <div className="px-4 pb-3">
          <button type="button" className="mt-1 text-sm text-muted" onClick={open}>
            {t(
              `Se hele økta (${d.exercises.length} ${d.exercises.length === 1 ? 'øvelse' : 'øvelser'})`,
              `See the whole workout (${d.exercises.length} ${d.exercises.length === 1 ? 'exercise' : 'exercises'})`,
            )}
          </button>
        </div>

        <div className="flex items-center gap-3 border-t border-line px-2 py-1" role="group" aria-label={t('Reaksjoner', 'Reactions')}>
          {!own && (
            <button
              type="button"
              aria-expanded={picking}
              onClick={() => setPicking((v) => !v)}
              className={`flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium active:bg-raised ${mine ? 'text-ink' : 'text-muted'}`}
            >
              <span aria-hidden="true" className={mine ? '' : 'grayscale'}>
                {mine ?? '👏'}
              </span>
              {mine ? t('Reagert', 'Reacted') : t('Reager', 'React')}
            </button>
          )}
          {item.reactions.length > 0 && (
            <button type="button" className="ml-auto flex min-h-10 items-center gap-1 px-2 text-sm text-muted" onClick={() => setWho(true)}>
              <span aria-hidden="true">{used.join('')}</span>
              {likedBy ? (
                <span className="max-w-[14rem] truncate" data-liked-by>
                  {likedBy}
                </span>
              ) : (
                <span className="font-num">{item.reactions.length}</span>
              )}
              <span className="sr-only">{t('reaksjoner, se hvem', 'reactions, see who')}</span>
            </button>
          )}
        </div>
        {picking && !own && (
          <div className="flex gap-1.5 px-4 pb-3" data-emoji-picker>
            {EMOJIS.map((emoji) => {
              const c = counts.get(emoji) ?? 0;
              const on = mine === emoji;
              return (
                <button
                  key={emoji}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${emoji} ${c}`}
                  onClick={() => {
                    setPicking(false);
                    void onReact(emoji).catch((e) => showToast(errorText(e)));
                  }}
                  className={`flex min-h-9 items-center gap-1 rounded-full border px-2.5 text-sm ${on ? 'border-ink/40 bg-raised' : 'border-transparent bg-raised'}`}
                >
                  <span aria-hidden="true">{emoji}</span>
                  {c > 0 && <span className="font-num text-[13px] text-muted">{c}</span>}
                </button>
              );
            })}
          </div>
        )}
        <ReactionsSheet open={who} onClose={() => setWho(false)} reactions={item.reactions} />

        {own && (
          <Sheet open={menu} onClose={() => setMenu(false)} title={a.name}>
            <ActionList
              actions={[
                {
                  label: t('Fjern fra feeden', 'Remove from the feed'),
                  icon: 'trash',
                  danger: true,
                  onClick: async () => {
                    setMenu(false);
                    await setShared(a.id, false);
                    onRemoved?.();
                    showToast(
                      t(
                        'Økta er fjernet fra feeden. Den ligger fortsatt i historikken din.',
                        'The workout is removed from the feed. It is still in your history.',
                      ),
                    );
                  },
                },
              ]}
            />
          </Sheet>
        )}
      </Card>
    </div>
  );
}

type Exercises = FeedItem['activity']['data']['exercises'];

/**
 * Lenke til din egen side for øvelsen, når du har den (innebygde øvelser, og egne med samme id).
 * Andres egne øvelser finnes ikke hos deg, og blir vanlig tekst. Links to your own page for the exercise when you have it.
 */
function ExerciseLink({ id, mine, className, children }: { id: string; mine: boolean; className: string; children: ReactNode }) {
  if (!mine) return <span className={className}>{children}</span>;
  return (
    <Link to={`/exercise/${id}`} className={`press-row -mx-2 rounded-lg px-2 active:bg-raised ${className}`} data-exercise-link={id}>
      {children}
    </Link>
  );
}

/** Én linje per øvelse: navn, antall sett og beste sett. Trykk åpner øvelsen. One line per exercise; tap opens it. */
export function ExerciseLines({ exercises, unit }: { exercises: Exercises; unit: 'kg' | 'lbs' }) {
  const exMap = useExerciseMap();
  return (
    <ul className="mt-2 divide-y divide-rule" data-compact-workout>
      {exercises.map((e, i) => {
        const work = e.sets.filter((x) => x.set_type !== 'warmup');
        const top = work.reduce<(typeof work)[number] | null>((m, x) => (!m || x.weight > m.weight ? x : m), null);
        return (
          <li key={`${e.exercise_id}-${i}`}>
            <ExerciseLink
              id={e.exercise_id}
              mine={exMap.has(e.exercise_id)}
              className="flex items-baseline justify-between gap-3 py-1.5 text-sm"
            >
              <span className="min-w-0 truncate">
                {nameOf(e.exercise_id, e.name)}
                {e.sets.some((x) => x.pr) && <Icon name="trophy" size={13} className="ml-1.5 inline -translate-y-px text-mark" />}
              </span>
              <span className="font-num shrink-0 text-pencil">
                {work.length} {t('sett', work.length === 1 ? 'set' : 'sets')}
                {top ? ` · ${formatSetShort(top, e.kind, unit)}` : ''}
              </span>
            </ExerciseLink>
          </li>
        );
      })}
    </ul>
  );
}

/** Alle øvelser med alle sett, oppvarming (W) og rekorder. Every exercise with every set. */
export function WorkoutSets({ exercises, unit }: { exercises: Exercises; unit: 'kg' | 'lbs' }) {
  const exMap = useExerciseMap();
  return (
    <ul className="flex flex-col gap-4" data-full-workout>
      {exercises.map((e, i) => {
        let n = 0;
        const mine = exMap.has(e.exercise_id);
        return (
          <li key={`${e.exercise_id}-${i}`}>
            <ExerciseLink id={e.exercise_id} mine={mine} className="flex min-h-9 items-center gap-2 font-medium">
              <MuscleDot group={group(e.muscle_group)} />
              <span className="min-w-0 flex-1 truncate">{nameOf(e.exercise_id, e.name)}</span>
              {mine && <Icon name="chevron" size={16} className="shrink-0 text-faint" />}
            </ExerciseLink>
            <ol className="mt-1 flex flex-col gap-0.5 pl-4">
              {e.sets.map((s, j) => {
                const label = SET_TYPE_SHORT[s.set_type] || String(++n);
                return (
                  <li key={j} className="flex items-center gap-2 text-sm">
                    <span className={`font-num w-5 text-center text-[13px] ${s.set_type === 'normal' ? 'text-faint' : 'text-warn'}`}>
                      {label}
                    </span>
                    <span className="font-num">{formatSetShort(s, e.kind, unit)}</span>
                    {s.pr && <PRBadge />}
                  </li>
                );
              })}
            </ol>
          </li>
        );
      })}
    </ul>
  );
}

const SLIDE_MAX = 6;

/**
 * Bildet og en side med øvelsene, side om side: sveip til venstre for øvelsene. Prikkene viser hvor du er.
 * Begge sidene åpner økta. The photo, then a slide with the exercises; both open the workout.
 */
function PhotoCarousel({ photoUrl, exercises, onOpen }: { photoUrl: string; exercises: Exercises; onOpen: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [slide, setSlide] = useState(0);
  const rest = exercises.length - SLIDE_MAX;
  return (
    <div className="relative" data-carousel>
      <div
        ref={ref}
        onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <button type="button" onClick={onOpen} className="w-full shrink-0 snap-start" aria-label={t('Åpne økta', 'Open the workout')}>
          <img src={photoUrl} alt="" loading="lazy" className="aspect-[4/3] w-full bg-raised object-cover" data-cover />
        </button>
        <button
          type="button"
          onClick={onOpen}
          className="flex aspect-[4/3] w-full shrink-0 snap-start flex-col justify-center gap-2.5 bg-raised px-5 text-left"
          aria-label={t('Øvelsene, åpne økta', 'The exercises, open the workout')}
          data-carousel-exercises
        >
          {exercises.slice(0, SLIDE_MAX).map((e, i) => {
            const work = e.sets.filter((x) => x.set_type !== 'warmup').length;
            return (
              <span key={`${e.exercise_id}-${i}`} className="flex items-center gap-2.5">
                <MuscleDot group={group(e.muscle_group)} />
                <span className="min-w-0 flex-1 truncate font-medium">{nameOf(e.exercise_id, e.name)}</span>
                <span className="font-num shrink-0 text-sm text-pencil">
                  {work} {t('sett', work === 1 ? 'set' : 'sets')}
                </span>
              </span>
            );
          })}
          {rest > 0 && (
            <span className="text-sm text-muted">
              {t(`+ ${plural(rest, 'øvelse', 'øvelser')} til`, `+ ${plural(rest, 'more exercise', 'more exercises')}`)}
            </span>
          )}
        </button>
      </div>
      {/* Prikkene i en liten røykglass-kapsel, så de syns på alle bilder (som på iPhone). Dots in a small smoked-glass pill. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center" aria-hidden="true">
        <span className="flex gap-1.5 rounded-full bg-black/25 px-2 py-1.5 shadow-[inset_0_0_0_0.5px_rgb(255_255_255/0.2)] backdrop-blur-md">
          {[0, 1].map((i) => (
            <span key={i} className={`size-1.5 rounded-full transition-colors ${slide === i ? 'bg-white' : 'bg-white/45'}`} />
          ))}
        </span>
      </div>
    </div>
  );
}
