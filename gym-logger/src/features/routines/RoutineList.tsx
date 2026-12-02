import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import {
  FOLDER_MAX,
  deleteFolder,
  deleteRoutine,
  deleteFolderWithRoutines,
  folderNames,
  getActiveWorkout,
  moveRoutine,
  nextRoutine,
  renameFolder,
  restore,
  routineItems,
  setRoutineFolder,
  sortedRoutines,
  startWorkout,
} from '../../db/repo';
import type { Routine, RoutineExercise } from '../../db/types';
import { ActionList, Button, Card, EmptyState, IconButton, Page, Sheet } from '../../components/ui';
import { useExerciseMap } from '../workout/ExercisePicker';
import { exerciseName } from '../../lib/exerciseName';
import { showInfo } from '../../components/confirm';
import { t } from '../../i18n';
import { undoToast } from '../../components/toast';
import { useClosedFolders } from '../../lib/closedFolders';
import { Icon } from '../../components/Icon';

interface Entry {
  routine: Routine;
  items: RoutineExercise[];
  next: boolean;
}

const inputClass =
  'min-h-12 w-full rounded-xl bg-raised px-3.5 text-[17px] outline-none placeholder:text-faint focus:ring-2 focus:ring-accent/60';

export function RoutineList() {
  const navigate = useNavigate();
  const exMap = useExerciseMap();
  const routines = useLiveQuery(async () => {
    const list = await sortedRoutines();
    const next = await nextRoutine();
    return Promise.all(list.map(async (r) => ({ routine: r, items: await routineItems(r.id), next: r.id === next?.id })));
  }, []);
  const [closed, toggle] = useClosedFolders();
  const [moving, setMoving] = useState<Routine | null>(null);
  const [folderMenu, setFolderMenu] = useState<string | null>(null);
  const [removingFolder, setRemovingFolder] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  const start = async (routineId: string) => {
    if (await getActiveWorkout()) {
      await showInfo(
        t(
          'Du har allerede en økt i gang. Avslutt den før du starter en ny.',
          'You already have a workout in progress. Finish it before starting a new one.',
        ),
      );
      navigate('/workout');
      return;
    }
    await startWorkout({ routineId });
    navigate('/workout');
  };

  const folders = routines ? folderNames(routines.map((r) => r.routine)) : [];
  const loose = routines?.filter((r) => !r.routine.folder) ?? [];

  const card = (entry: Entry, i: number, group: Entry[]) => {
    const { routine, items, next } = entry;
    return (
      <li key={routine.id}>
        <Card className={`p-4 ${next ? 'border-accent/60' : ''}`}>
          <div className="flex items-start gap-2">
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => navigate(`/routines/${routine.id}`)}>
              {next && <span className="mb-0.5 block text-[11px] font-semibold text-muted">{t('Står for tur', 'Up next')}</span>}
              <h2 className="text-lg font-bold">{routine.name}</h2>
              <p className="mt-1 line-clamp-2 text-sm text-muted">
                {items.length ? items.map((i) => exerciseName(exMap.get(i.exercise_id))).join(', ') : t('Ingen øvelser', 'No exercises')}
              </p>
            </button>
            <div className="-mr-2 flex flex-col">
              <IconButton
                icon="up"
                label={`${t('Flytt opp', 'Move up')}: ${routine.name}`}
                disabled={i === 0}
                onClick={() => void moveRoutine(routine.id, -1)}
                className="disabled:opacity-25"
              />
              <IconButton
                icon="down"
                label={`${t('Flytt ned', 'Move down')}: ${routine.name}`}
                disabled={i === group.length - 1}
                onClick={() => void moveRoutine(routine.id, 1)}
                className="disabled:opacity-25"
              />
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <Button full icon="play" onClick={() => void start(routine.id)}>
              {t('Start økt', 'Start workout')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => setMoving(routine)}
              aria-label={`${t('Flytt til mappe', 'Move to folder')}: ${routine.name}`}
            >
              {t('Mappe', 'Folder')}
            </Button>
            {/* Slett én rutine rett fra lista; kan angres. Delete one routine from the list; can be undone. */}
            <IconButton
              icon="trash"
              label={`${t('Slett rutine', 'Delete routine')}: ${routine.name}`}
              className="min-h-11 rounded-xl bg-raised text-danger"
              onClick={async () => {
                const removed = await deleteRoutine(routine.id);
                undoToast(t(`«${routine.name}» er slettet`, `“${routine.name}” deleted`), () => restore(removed));
              }}
            />
          </div>
        </Card>
      </li>
    );
  };

  return (
    <Page
      title={t('Rutiner', 'Routines')}
      actions={
        <IconButton icon="plus" label={t('Ny rutine', 'New routine')} className="text-accent" onClick={() => navigate('/routines/new')} />
      }
    >
      <button
        type="button"
        onClick={() => navigate('/programs')}
        className="mb-4 flex w-full items-center gap-3 rounded-xl border border-accent/40 bg-accent-soft/20 p-4 text-left"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-on-accent">
          <Icon name="list" size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t('Programbibliotek', 'Program library')}</span>
          <span className="block text-sm text-muted">
            {t(
              'Ferdige splitter for 2–6 dager i uka: PPL, overkropp/underkropp, fullkropp og flere.',
              'Ready-made splits for 2–6 days a week: PPL, upper/lower, full body and more.',
            )}
          </span>
        </span>
        <Icon name="chevron" size={18} className="text-faint" />
      </button>
      {routines && routines.length > 0 && (
        <>
          <h2 className="mb-3 text-[15px] font-semibold text-ink">{t('Mine rutiner', 'My routines')}</h2>
        </>
      )}
      {routines && routines.length === 0 && (
        <EmptyState
          icon="list"
          title={t('Ingen rutiner', 'No routines')}
          text={t(
            'Lag faste økter, som Push, Pull og Bein, og start dem med ett trykk.',
            'Create fixed workouts like Push, Pull and Legs, and start them with one tap.',
          )}
        >
          <Button full icon="plus" onClick={() => navigate('/routines/new')}>
            {t('Lag rutine', 'Create routine')}
          </Button>
        </EmptyState>
      )}
      {folders.map((name) => {
        const group = routines!.filter((r) => r.routine.folder === name);
        const open = !closed.includes(name);
        const hasNext = group.some((r) => r.next);
        return (
          <section key={name} className="mb-4" data-folder={name}>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => toggle(name)}
                aria-expanded={open}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left"
              >
                <Icon name="chevron" size={16} className={`shrink-0 text-faint transition-transform ${open ? 'rotate-90' : ''}`} />
                <span className="truncate font-semibold">{name}</span>
                <span className="font-num shrink-0 text-sm text-pencil">{group.length}</span>
                {!open && hasNext && (
                  <span className="shrink-0 text-[11px] font-semibold text-muted">· {t('Står for tur', 'Up next')}</span>
                )}
              </button>
              <IconButton icon="more" label={`${t('Mappevalg', 'Folder options')}: ${name}`} onClick={() => setFolderMenu(name)} />
            </div>
            {open && <ul className="mt-1 flex flex-col gap-3">{group.map((e, i) => card(e, i, group))}</ul>}
          </section>
        );
      })}
      {loose.length > 0 && (
        <section>
          {folders.length > 0 && (
            <div className="mb-1">
              <span className="flex min-h-11 items-center font-semibold text-muted">{t('Uten mappe', 'No folder')}</span>
            </div>
          )}
          <ul className="flex flex-col gap-3">{loose.map((e, i) => card(e, i, loose))}</ul>
        </section>
      )}

      <MoveSheet routine={moving} folders={folders} onClose={() => setMoving(null)} />

      <Sheet open={!!folderMenu} onClose={() => setFolderMenu(null)} title={folderMenu ?? ''}>
        <ActionList
          actions={[
            {
              label: t('Gi nytt navn', 'Rename'),
              icon: 'edit',
              onClick: () => {
                setRenaming(folderMenu);
                setFolderMenu(null);
              },
            },
            {
              label: t('Fjern mappen', 'Remove folder'),
              icon: 'trash',
              danger: true,
              onClick: () => {
                setRemovingFolder(folderMenu);
                setFolderMenu(null);
              },
            },
          ]}
        />
      </Sheet>

      {/* Fjern mappe: behold rutinene, eller slett dem også (kan angres). Keep the routines, or delete them too. */}
      <Sheet
        open={!!removingFolder}
        onClose={() => setRemovingFolder(null)}
        title={t(`Fjerne «${removingFolder ?? ''}»?`, `Remove “${removingFolder ?? ''}”?`)}
      >
        {(() => {
          const name = removingFolder ?? '';
          const count = routines?.filter((r) => r.routine.folder === name).length ?? 0;
          return (
            <>
              <p className="mb-5 text-muted">
                {t(
                  `Mappen har ${count} ${count === 1 ? 'rutine' : 'rutiner'}. Vil du slette dem også?`,
                  `The folder has ${count} ${count === 1 ? 'routine' : 'routines'}. Do you want to delete them too?`,
                )}
              </p>
              <div className="flex flex-col gap-2">
                <Button
                  variant="danger"
                  icon="trash"
                  full
                  onClick={async () => {
                    setRemovingFolder(null);
                    const removed = await deleteFolderWithRoutines(name);
                    undoToast(t(`«${name}» og rutinene er slettet`, `“${name}” and its routines deleted`), () => restore(removed));
                  }}
                >
                  {t(
                    `Slett mappen og ${count} ${count === 1 ? 'rutine' : 'rutiner'}`,
                    `Delete folder and ${count} ${count === 1 ? 'routine' : 'routines'}`,
                  )}
                </Button>
                <Button
                  variant="secondary"
                  full
                  onClick={async () => {
                    setRemovingFolder(null);
                    await deleteFolder(name);
                  }}
                >
                  {t('Fjern mappen, behold rutinene', 'Remove folder, keep routines')}
                </Button>
                <Button variant="ghost" full onClick={() => setRemovingFolder(null)}>
                  {t('Avbryt', 'Cancel')}
                </Button>
              </div>
            </>
          );
        })()}
      </Sheet>

      <NameSheet
        open={!!renaming}
        title={t('Gi mappen nytt navn', 'Rename folder')}
        initial={renaming ?? ''}
        onClose={() => setRenaming(null)}
        onSave={async (v) => {
          if (renaming) await renameFolder(renaming, v);
          setRenaming(null);
        }}
      />
    </Page>
  );
}

/** Velg mappe for en rutine: en av de som finnes, en ny, eller ingen. */
export function MoveSheet({ routine, folders, onClose }: { routine: Routine | null; folders: string[]; onClose: () => void }) {
  const [creating, setCreating] = useState(false);
  const close = () => {
    setCreating(false);
    onClose();
  };
  const pick = async (folder: string | null) => {
    if (routine) await setRoutineFolder(routine.id, folder);
    close();
  };
  return (
    <>
      <Sheet open={!!routine && !creating} onClose={close} title={t('Flytt til mappe', 'Move to folder')}>
        <p className="mb-3 text-sm text-muted">{routine?.name}</p>
        <div className="flex flex-col gap-2">
          {folders.map((f) => (
            <Button key={f} variant="secondary" full className="justify-start" onClick={() => void pick(f)}>
              {routine?.folder === f && <Icon name="check" size={18} />}
              <span className="truncate">{f}</span>
            </Button>
          ))}
          <Button variant="secondary" full icon="plus" className="justify-start" onClick={() => setCreating(true)}>
            {t('Ny mappe …', 'New folder …')}
          </Button>
          {routine?.folder && (
            <Button variant="secondary" full className="justify-start" onClick={() => void pick(null)}>
              {t('Ta ut av mappen', 'Take out of folder')}
            </Button>
          )}
        </div>
      </Sheet>
      <NameSheet open={!!routine && creating} title={t('Ny mappe', 'New folder')} initial="" onClose={close} onSave={(v) => void pick(v)} />
    </>
  );
}

export function NameSheet({
  open,
  title,
  initial,
  onClose,
  onSave,
  label,
  max = FOLDER_MAX,
}: {
  open: boolean;
  title: string;
  initial: string;
  /** Tekst over feltet (standard: «Navn på mappen»). Label above the field. */
  label?: string;
  max?: number;
  onClose: () => void;
  onSave: (name: string) => void | Promise<void>;
}) {
  const [value, setValue] = useState(initial);
  const [lastOpen, setLastOpen] = useState(false);
  // Fyll inn startverdien hver gang arket åpnes. Reset the field each time the sheet opens.
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setValue(initial);
  }
  const ok = value.trim().length > 0;
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) void onSave(value);
        }}
      >
        <label className="mb-1 block text-sm text-muted" htmlFor="folder-name">
          {label ?? t('Navn på mappen', 'Folder name')}
        </label>
        <input
          id="folder-name"
          className={inputClass}
          value={value}
          maxLength={max}
          autoFocus
          onChange={(e) => setValue(e.target.value)}
          placeholder={t('F.eks. Vinter 2026', 'E.g. Winter 2026')}
        />
        <Button full type="submit" className="mt-3" disabled={!ok}>
          {t('Lagre', 'Save')}
        </Button>
      </form>
    </Sheet>
  );
}
