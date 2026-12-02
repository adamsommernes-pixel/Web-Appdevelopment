import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, IconButton, PRBadge, Sheet, ActionList } from '../../components/ui';
import { Avatar } from '../../components/widgets';
import { Icon } from '../../components/Icon';
import { MuscleDot } from '../../components/MuscleTag';
import { TierEmblem } from '../../components/TierBadge';
import { showToast } from '../../components/toast';
import { MUSCLE_GROUPS, SET_TYPE_SHORT, type MuscleGroup } from '../../db/types';
import { BUILTIN_EXERCISES } from '../../db/exercises';
import { exerciseName } from '../../lib/exerciseName';
import { formatSetShort } from '../../lib/kinds';
import { durationShort, num, toDisplay } from '../../lib/format';
import { useSetting } from '../../lib/settings';
import { EMOJIS, type Emoji } from '../../social';
import type { FeedItem } from '../../social/feed';
import { errorText } from '../../social/store';
import { setShared } from '../../social/publish';
import { ReactionsSheet } from './ReactionsSheet';
import { locale, t } from '../../i18n';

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
  return new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}

const SHOWN = 3;

/** Én økt i feeden: hvem, når, tall, alle øvelser med sets (som Hevy) og reaksjoner. */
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
  // Kort visning som standard: én linje per øvelse. «Se hele økta» viser alle sett. Compact by default.
  const [all, setAll] = useState(false);
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState(false);
  const [who, setWho] = useState(false);
  const own = me === a.user_id;
  const shown = all ? d.exercises : d.exercises.slice(0, SHOWN);
  const prs = d.exercises.reduce((n, e) => n + e.sets.filter((s) => s.pr).length, 0);
  const counts = new Map<Emoji, number>();
  for (const r of item.reactions) counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1);
  const used = EMOJIS.filter((e) => counts.get(e));
  const mine = item.reactions.find((r) => r.user_id === me)?.emoji;
  const name = author?.display_name ?? t('Ukjent', 'Unknown');

  return (
    <div data-activity={a.id}>
      <Card className="p-3.5">
        <div className="flex items-center gap-3">
          <Link to={author ? `/u/${author.handle}` : '#'} className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar name={name} color={author?.color ?? '#6c6c72'} size={40} />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{name}</span>
              <span className="block truncate text-[13px] text-faint">
                {author ? `@${author.handle} · ` : ''}
                {timeAgo(a.started_at)}
              </span>
            </span>
          </Link>
          {d.tier && <TierEmblem index={d.tier.index} size={26} />}
          {own && <IconButton icon="more" label={t('Valg for økta', 'Workout options')} onClick={() => setMenu(true)} />}
        </div>

        <h3 className="mt-3 text-lg font-bold">{a.name}</h3>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          <span>
            <Icon name="timer" size={14} className="mr-1 inline -translate-y-px" />
            {durationShort(d.duration_s * 1000)}
          </span>
          {d.volume_kg > 0 && (
            <span>
              <span className="font-num font-semibold text-ink">{num(toDisplay(d.volume_kg, unit), 0)}</span> {unit}
            </span>
          )}
          <span>
            <span className="font-num font-semibold text-ink">{d.sets}</span> {d.sets === 1 ? 'set' : 'sets'}
          </span>
          {prs > 0 && (
            <span className="text-accent">
              <Icon name="trophy" size={14} className="mr-1 inline -translate-y-px" />
              {t(`${prs} ${prs === 1 ? 'rekord' : 'rekorder'}`, `${prs} ${prs === 1 ? 'record' : 'records'}`)}
            </span>
          )}
        </div>

        {all ? (
          <ul className="mt-3 flex flex-col gap-3" data-full-workout>
            {shown.map((e, i) => {
              let n = 0;
              return (
                <li key={`${e.exercise_id}-${i}`}>
                  <div className="flex items-center gap-2 font-medium">
                    <MuscleDot group={group(e.muscle_group)} />
                    <span className="truncate">{nameOf(e.exercise_id, e.name)}</span>
                  </div>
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
        ) : (
          <ul className="mt-2 divide-y divide-rule" data-compact-workout>
            {shown.map((e, i) => {
              const work = e.sets.filter((x) => x.set_type !== 'warmup');
              const top = work.reduce<(typeof work)[number] | null>((m, x) => (!m || x.weight > m.weight ? x : m), null);
              return (
                <li key={`${e.exercise_id}-${i}`} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
                  <span className="min-w-0 truncate">
                    {nameOf(e.exercise_id, e.name)}
                    {e.sets.some((x) => x.pr) && <Icon name="trophy" size={13} className="ml-1.5 inline -translate-y-px text-mark" />}
                  </span>
                  <span className="font-num shrink-0 text-pencil">
                    {work.length} {t('sett', work.length === 1 ? 'set' : 'sets')}
                    {top ? ` · ${formatSetShort(top, e.kind, unit)}` : ''}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" className="mt-2 text-sm font-medium text-accent" onClick={() => setAll((v) => !v)}>
          {all
            ? t('Vis kort', 'Show less')
            : d.exercises.length > SHOWN
              ? t(`Se hele økta (${d.exercises.length} øvelser)`, `See the whole workout (${d.exercises.length} exercises)`)
              : t('Se alle settene', 'See all sets')}
        </button>

        <div className="mt-3 flex items-center gap-2 border-t border-line pt-3" role="group" aria-label={t('Reaksjoner', 'Reactions')}>
          {!own && (
            <button
              type="button"
              aria-expanded={picking}
              onClick={() => setPicking((v) => !v)}
              className={`flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm ${mine ? 'border-accent bg-accent-soft' : 'border-transparent bg-raised'}`}
            >
              <span aria-hidden="true">{mine ?? '👏'}</span>
              {mine ? t('Reagert', 'Reacted') : t('Reager', 'React')}
            </button>
          )}
          {item.reactions.length > 0 && (
            <button type="button" className="flex min-h-9 items-center gap-1 text-sm text-muted" onClick={() => setWho(true)}>
              <span aria-hidden="true">{used.join('')}</span>
              <span className="font-num">{item.reactions.length}</span>
              <span className="sr-only">{t('reaksjoner, se hvem', 'reactions, see who')}</span>
            </button>
          )}
        </div>
        {picking && !own && (
          <div className="mt-2 flex gap-1.5" data-emoji-picker>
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
                  className={`flex min-h-9 items-center gap-1 rounded-full border px-2.5 text-sm ${on ? 'border-accent bg-accent-soft' : 'border-transparent bg-raised'}`}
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
