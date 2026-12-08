import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/dexie';
import { getActiveWorkout, nextPendingSet, setsForWorkout, workoutExercises } from '../../db/repo';
import { getSetting, setSetting, useSetting } from '../../lib/settings';
import { duration } from '../../lib/format';
import { formatSet } from '../../lib/kinds';
import { exerciseName } from '../../lib/exerciseName';
import { buzz } from '../../lib/haptics';
import { t } from '../../i18n';
import { cancelRestAlarm, scheduleRestAlarm } from '../../lib/push';

// Timeren lagrer sluttidspunktet, så den teller riktig selv om skjermen låses
// eller appen lukkes og åpnes igjen.

let audio: AudioContext | null = null;

type AudioSessionType = 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';
const audioSession = () =>
  typeof navigator !== 'undefined' ? (navigator as unknown as { audioSession?: { type: AudioSessionType } }).audioSession : undefined;

/**
 * Lydmodus på iPhone (Safari 16.4+): «ambient» blander seg med musikk, så Spotify o.l. fortsetter.
 * («playback» tok over lyden og stoppet musikken ved hvert trykk.) Bare mens pipet spilles brukes
 * «transient», som demper musikken et øyeblikk og slipper den fri igjen.
 */
export function setAudioMode(type: AudioSessionType) {
  try {
    const s = audioSession();
    if (s && s.type !== type) s.type = type;
  } catch {
    /* ikke støttet */
  }
}

/**
 * Må kalles fra et trykk (iOS krever det). Kalles ved hvert trykk, fordi iPhone setter lyden
 * på pause hver gang appen går i bakgrunnen.
 */
export function unlockAudio() {
  try {
    setAudioMode('ambient');
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audio ??= new Ctx();
    if (audio.state !== 'running') void audio.resume();
  } catch {
    /* lyd er ikke tilgjengelig */
  }
}

function beep() {
  if (!audio) return;
  try {
    setAudioMode('transient');
    setTimeout(() => setAudioMode('ambient'), 1200);
    if (audio.state !== 'running') void audio.resume();
    const t = audio.currentTime;
    for (const [i, freq] of [880, 880, 1320].entries()) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = freq;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.0001, t + i * 0.25);
      gain.gain.exponentialRampToValueAtTime(0.8, t + i * 0.25 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.25 + 0.2);
      osc.connect(gain).connect(audio.destination);
      osc.start(t + i * 0.25);
      osc.stop(t + i * 0.25 + 0.22);
    }
  } catch {
    /* ignorer */
  }
}

/** «Benkpress – neste set» til varselet. */
async function nextSetText(): Promise<string> {
  try {
    const w = await getActiveWorkout();
    if (!w) return '';
    const wes = await workoutExercises(w.id);
    const s = nextPendingSet(wes, await setsForWorkout(w.id));
    if (!s) return t('Økta er ferdig. Bra jobba!', 'Workout done. Nice work!');
    const ex = await db.exercises.get(s.exercise_id);
    return `${exerciseName(ex)} – ${t('neste sett', 'next set')}`;
  } catch {
    return '';
  }
}

export async function startRest(seconds: number) {
  if (seconds <= 0) return;
  const endAt = Date.now() + seconds * 1000;
  await setSetting('restTimer', { endAt, total: seconds });
  void nextSetText().then((body) => scheduleRestAlarm(endAt, body));
}

export async function adjustRest(delta: number) {
  const t = await getSetting('restTimer');
  if (!t) return;
  const endAt = t.endAt + delta * 1000;
  if (endAt <= Date.now()) {
    void cancelRestAlarm();
    return setSetting('restTimer', null);
  }
  await setSetting('restTimer', { endAt, total: Math.max(1, t.total + delta) });
  void nextSetText().then((body) => scheduleRestAlarm(endAt, body));
}

export const stopRest = () => {
  void cancelRestAlarm();
  return setSetting('restTimer', null);
};

export function useNow(intervalMs = 1000, active = true) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, active]);
  return now;
}

/** Linje over bunnmenyen som viser gjenstående hviletid. */
export function RestTimerBar() {
  const timer = useSetting('restTimer');
  const sound = useSetting('sound');
  const now = useNow(250, !!timer);
  const notified = useRef<number | null>(null);
  const remaining = timer ? timer.endAt - now : 0;
  const unit = useSetting('unit');
  // Hva som står for tur, så du kan gjøre klar vekten mens du hviler.
  const next = useLiveQuery(async () => {
    if (!timer) return null;
    const w = await getActiveWorkout();
    if (!w) return null;
    const s = nextPendingSet(await workoutExercises(w.id), await setsForWorkout(w.id));
    if (!s) return null;
    const ex = await db.exercises.get(s.exercise_id);
    const kind = ex?.kind ?? 'weight';
    const empty = s.reps === 0 && s.weight === 0 && !s.distance_km;
    // Vekt og reps først: det er det du trenger når du laster stanga. Load first: what you need at the bar.
    return { load: empty ? null : formatSet(s, kind, unit), name: exerciseName(ex) };
  }, [!!timer, unit]);

  useEffect(() => {
    if (!timer || remaining > 0 || notified.current === timer.endAt) return;
    notified.current = timer.endAt;
    if (sound) beep();
    void buzz([300, 150, 300]);
    const t = setTimeout(() => void stopRest(), 2500);
    return () => clearTimeout(t);
  }, [timer, remaining, sound]);

  if (!timer) return null;
  const done = remaining <= 0;
  const frac = done ? 1 : Math.min(1, 1 - remaining / (timer.total * 1000));

  return (
    // Del av dokken over menyen: flat stripe med en tynn fremdriftslinje øverst. Part of the dock above the menu.
    <div className="bg-bg" role="timer" aria-live="off" data-dock="rest">
      <div className="h-0.5 bg-line" aria-hidden="true">
        <div className="h-full bg-accent" style={{ width: `${frac * 100}%`, transition: 'width 250ms linear' }} />
      </div>
      <div className="mx-auto w-full max-w-xl px-3.5 py-2">
        <div className="flex items-center gap-2">
          <div className={`font-num min-w-0 flex-1 text-[28px] leading-tight font-bold ${done ? 'text-accent-ink' : ''}`}>
            {done ? t('Klar for neste sett', 'Ready for the next set') : duration(remaining)}
          </div>
          {!done && (
            <>
              <button
                type="button"
                className="font-num press min-h-11 rounded-full bg-raised px-3 text-[15px]"
                onClick={() => void adjustRest(-15)}
              >
                −15
              </button>
              <button
                type="button"
                className="font-num press min-h-11 rounded-full bg-raised px-3 text-[15px]"
                onClick={() => void adjustRest(15)}
              >
                +15
              </button>
            </>
          )}
          <button
            type="button"
            className="press min-h-11 rounded-full px-3 text-[15px] font-semibold text-accent-ink"
            onClick={() => void stopRest()}
          >
            {done ? 'OK' : t('Hopp over', 'Skip')}
          </button>
        </div>
        {/* Egen linje i full bredde, så vekten aldri kuttes av knappene. Own full-width line, never cut off. */}
        {next && (
          <div className="truncate text-[15px] text-muted" data-rest-next>
            {t('Neste', 'Next')}: {next.load && <span className="font-num font-semibold text-ink">{next.load}</span>}
            {next.load ? ' · ' : ''}
            {next.name}
          </div>
        )}
        {/* Skjermlesere får beskjed når hvilen er over. Screen readers hear when rest is over. */}
        <span className="sr-only" aria-live="polite">
          {done ? t('Hvilen er over', 'Rest is over') : ''}
        </span>
      </div>
    </div>
  );
}
