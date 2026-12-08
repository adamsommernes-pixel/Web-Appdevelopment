import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { db } from '../../db/dexie';
import { folderNames, routineItems, saveRoutine, sortedRoutines, type RoutineDraftItem } from '../../db/repo';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ExerciseKind } from '../../db/types';
import { exerciseName } from '../../lib/exerciseName';
import { Button, Card, Chip, IconButton, NumberStepper, Page, inputClass } from '../../components/ui';
import { ExercisePicker, useExerciseMap } from '../workout/ExercisePicker';
import { getSetting } from '../../lib/settings';
import { duration } from '../../lib/format';
import { t } from '../../i18n';

const targetLabel = (kind?: ExerciseKind) =>
  kind === 'time' ? t('Sekunder', 'Seconds') : kind === 'cardio' ? t('Minutter', 'Minutes') : 'Reps';

export function RoutineEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const exMap = useExerciseMap();
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  // Mappe kan settes allerede når rutinen lages (f.eks. «PPLPPL»). Folder can be set when the routine is made.
  const [folder, setFolder] = useState('');
  const folders = useLiveQuery(async () => folderNames(await sortedRoutines()), [], []);
  const [items, setItems] = useState<RoutineDraftItem[]>([]);
  const [loaded, setLoaded] = useState(!id);
  const [picker, setPicker] = useState(false);

  useEffect(() => {
    if (!id) return;
    void (async () => {
      const r = await db.routines.get(id);
      if (r) {
        setName(r.name);
        setNotes(r.notes);
        setFolder(r.folder ?? '');
        setItems(
          (await routineItems(id)).map(({ id, exercise_id, target_sets, target_reps, rest_seconds, notes }) => ({
            id,
            exercise_id,
            target_sets,
            target_reps,
            rest_seconds,
            notes: notes ?? '',
          })),
        );
      }
      setLoaded(true);
    })();
  }, [id]);

  const update = (i: number, patch: Partial<RoutineDraftItem>) =>
    setItems((list) => list.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const move = (i: number, dir: -1 | 1) =>
    setItems((list) => {
      const j = i + dir;
      if (j < 0 || j >= list.length) return list;
      const copy = [...list];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  const save = async () => {
    await saveRoutine({ id, name: name.trim() || t('Ny rutine', 'New routine'), notes, folder }, items);
    if (id) navigate(-1);
    else navigate('/routines', { replace: true });
  };

  if (!loaded)
    return (
      <Page title={t('Rutine', 'Routine')} back>
        {null}
      </Page>
    );

  return (
    <Page
      title={id ? t('Endre øvelser', 'Edit exercises') : t('Ny rutine', 'New routine')}
      back
      actions={
        <Button size="sm" onClick={() => void save()}>
          {t('Lagre', 'Save')}
        </Button>
      }
    >
      {/* Navn og mappe settes når rutinen lages; senere på rutinesiden. Name and folder: here when creating only. */}
      {!id && (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted">{t('Navn', 'Name')}</span>
            <input
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('F.eks. Push, Overkropp A', 'E.g. Push, Upper body A')}
            />
          </label>
          <label className="mt-3 flex flex-col gap-1">
            <span className="text-sm text-muted">{t('Mappe', 'Folder')}</span>
            <input
              id="routine-folder"
              className={inputClass}
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              maxLength={40}
              placeholder={t('Ny mappe, f.eks. PPLPPL', 'New folder, e.g. PPLPPL')}
            />
          </label>
          {/* Mapper du har fra før, som knapper (datalist virker dårlig på iPhone). Existing folders as buttons. */}
          {folders.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('Velg en mappe du har', 'Pick an existing folder')}>
              <Chip active={!folder.trim()} onClick={() => setFolder('')}>
                {t('Ingen mappe', 'No folder')}
              </Chip>
              {folders.map((f) => (
                <Chip key={f} active={folder.trim() === f} onClick={() => setFolder(f)}>
                  {f}
                </Chip>
              ))}
            </div>
          )}
        </>
      )}
      <label className="mt-3 flex flex-col gap-1">
        <span className="text-sm text-muted">{t('Notat', 'Note')}</span>
        <input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('Valgfritt', 'Optional')} />
      </label>

      <div className="mt-5 flex flex-col gap-3">
        {items.map((it, i) => (
          <Card key={it.id ?? `${it.exercise_id}-${i}`} className="p-3">
            <div className="mb-3 flex items-center gap-1">
              <h2 className="min-w-0 flex-1 truncate font-bold text-ink">{exerciseName(exMap.get(it.exercise_id))}</h2>
              <IconButton
                icon="up"
                label={t('Flytt opp', 'Move up')}
                disabled={i === 0}
                onClick={() => move(i, -1)}
                className="disabled:opacity-30"
              />
              <IconButton
                icon="down"
                label={t('Flytt ned', 'Move down')}
                disabled={i === items.length - 1}
                onClick={() => move(i, 1)}
                className="disabled:opacity-30"
              />
              <IconButton
                icon="trash"
                label={t('Fjern', 'Remove')}
                className="text-danger"
                onClick={() => setItems((l) => l.filter((_, j) => j !== i))}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <div className="mb-1 text-muted">Sets</div>
                <NumberStepper label="Sets" value={it.target_sets} min={1} max={20} onChange={(v) => update(i, { target_sets: v })} />
              </div>
              <div>
                <div className="mb-1 text-muted">{targetLabel(exMap.get(it.exercise_id)?.kind)}</div>
                <NumberStepper
                  label={targetLabel(exMap.get(it.exercise_id)?.kind)}
                  value={it.target_reps}
                  min={1}
                  max={exMap.get(it.exercise_id)?.kind === 'time' ? 600 : 100}
                  step={exMap.get(it.exercise_id)?.kind === 'time' ? 5 : 1}
                  onChange={(v) => update(i, { target_reps: v })}
                />
              </div>
              <div className="col-span-2">
                <div className="mb-1 text-muted">{t('Hvile', 'Rest')}</div>
                <NumberStepper
                  label={t('Hvile', 'Rest')}
                  value={it.rest_seconds}
                  step={15}
                  min={0}
                  max={600}
                  format={(v) => (v ? duration(v * 1000) : t('Av', 'Off'))}
                  onChange={(v) => update(i, { rest_seconds: v })}
                />
              </div>
              {/* Notat per øvelse, vises på øvelsen i økta. Note per exercise, shown in the workout. */}
              <label className="col-span-2 flex flex-col gap-1">
                <span className="text-muted">{t('Notat', 'Note')}</span>
                <input
                  className={inputClass}
                  value={it.notes ?? ''}
                  maxLength={200}
                  onChange={(e) => update(i, { notes: e.target.value })}
                  placeholder={t('F.eks. 8–12 reps, setehøyde 4', 'E.g. 8–12 reps, seat height 4')}
                  aria-label={`${t('Notat', 'Note')}: ${exerciseName(exMap.get(it.exercise_id))}`}
                />
              </label>
            </div>
          </Card>
        ))}
      </div>

      <Button full variant="secondary" icon="plus" className="mt-4 border-accent/50 text-accent-ink" onClick={() => setPicker(true)}>
        {t('Legg til øvelse', 'Add exercise')}
      </Button>

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        onPick={async (ids) => {
          const rest = await getSetting('defaultRest');
          setItems((l) => [...l, ...ids.map((exercise_id) => ({ exercise_id, target_sets: 3, target_reps: 10, rest_seconds: rest }))]);
        }}
      />
    </Page>
  );
}
