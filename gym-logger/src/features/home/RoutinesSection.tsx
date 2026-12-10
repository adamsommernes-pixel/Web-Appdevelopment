import { useLiveQuery } from 'dexie-react-hooks';
import { plural } from '../../lib/format';
import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  folderNames,
  getActiveWorkout,
  nextRoutine,
  reorderRoutines,
  routineItems,
  setRoutineFolder,
  sortedRoutines,
  startWorkout,
} from '../../db/repo';
import { buzz } from '../../lib/haptics';
import { db } from '../../db/dexie';
import { exerciseName } from '../../lib/exerciseName';
import type { Routine } from '../../db/types';
import { showInfo } from '../../components/confirm';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n';
import { useClosedFolders } from '../../lib/closedFolders';

/** «Dine rutiner» på Hjem: hver rutine med Start, gruppert på mappe, eller veier til egen rutine og programbiblioteket. */
export function RoutinesSection() {
  const navigate = useNavigate();
  const [closed, toggle] = useClosedFolders();
  const data = useLiveQuery(async () => {
    const list = await sortedRoutines();
    const next = await nextRoutine();
    const withItems = await Promise.all(
      list.map(async (r) => {
        const items = await routineItems(r.id);
        // Øvelsesnavnene under rutinenavnet, så du ser hva økta inneholder. The exercise names under the routine name.
        const exercises = await db.exercises.bulkGet(items.map((i) => i.exercise_id));
        return { r, count: items.length, names: exercises.map((e) => exerciseName(e)) };
      }),
    );
    // Brukerens egen rekkefølge (den som dras om), med «står for tur» på riktig rutine. The user's own order.
    return { routines: withItems, nextId: next?.id, folders: folderNames(list) };
  }, []);
  if (!data) return null;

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

  const routineRow = (r: Routine, count: number, names: string[]) => (
    <>
      <Link to={`/routines/${r.id}`} className="min-w-0 flex-1 py-2.5">
        <span className="block truncate text-[17px] font-semibold">
          {r.name}
          {r.id === data.nextId && <span className="ml-2 text-[13px] font-medium text-accent">{t('står for tur', 'up next')}</span>}
        </span>
        <span className="line-clamp-2 text-[13px] leading-snug text-muted" data-routine-exercises>
          {names.length ? names.join(', ') : t(plural(count, 'øvelse', 'øvelser'), plural(count, 'exercise', 'exercises'))}
        </span>
      </Link>
      <button
        type="button"
        onClick={() => void start(r.id)}
        aria-label={`${t('Start rutinen', 'Start the routine')} ${r.name}`}
        className="press min-h-9 shrink-0 rounded-full bg-accent-soft px-4 text-[15px] font-semibold text-accent-strong"
      >
        {t('Start', 'Start')}
      </button>
    </>
  );

  return (
    <section className="home-block" aria-labelledby="routines-title">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id="routines-title" className="text-[15px] font-semibold text-muted">
          {t('Dine rutiner', 'Your routines')}
        </h2>
        <div className="flex gap-4 text-[15px] font-medium text-accent">
          <Link to="/programs">{t('Finn et program', 'Find a program')}</Link>
        </div>
      </div>

      {data.routines.length === 0 ? (
        <div className="flex flex-col gap-2">
          <Link to="/routines/new" className="press card flex items-center gap-3 p-4">
            <span className="grid size-10 place-items-center rounded-xl bg-accent text-on-accent">
              <Icon name="plus" size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t('Lag din egen rutine', 'Make your own routine')}</span>
              <span className="block text-sm text-muted">
                {t('Gi den navn, velg øvelser og legg den i en mappe', 'Name it, pick exercises and put it in a folder')}
              </span>
            </span>
            <Icon name="chevron" size={18} className="text-faint" />
          </Link>
          <Link to="/programs" className="press card flex items-center gap-3 p-4">
            <span className="grid size-10 place-items-center rounded-xl bg-accent text-on-accent">
              <Icon name="list" size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t('Velg et program som passer uka di', 'Pick a program that fits your week')}</span>
              <span className="block text-sm text-muted">
                {t('PPL, overkropp/underkropp, fullkropp og flere', 'PPL, upper/lower, full body and more')}
              </span>
            </span>
            <Icon name="chevron" size={18} className="text-faint" />
          </Link>
        </div>
      ) : (
        // Rutiner uten mappe først, så hver mappe med navnet over (f.eks. «PPLPPL», «PPLUL»). Grouped by folder.
        <div>
          <RoutineBoard
            routines={data.routines.map(({ r }) => r)}
            folders={data.folders}
            nextId={data.nextId}
            closed={closed}
            toggle={toggle}
            render={(r) => {
              const it = data.routines.find((x) => x.r.id === r.id);
              return routineRow(r, it?.count ?? 0, it?.names ?? []);
            }}
          />
          {/* Ny rutine og veien til Rutiner-siden som to bokser nederst. New routine and All routines as two boxes. */}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link
              to="/routines/new"
              className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-raised text-sm font-medium active:bg-line"
            >
              <Icon name="plus" size={16} />
              {t('Ny rutine', 'New routine')}
            </Link>
            <Link
              to="/routines"
              className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-raised text-sm font-medium active:bg-line"
            >
              <Icon name="list" size={16} />
              {t('Alle rutiner', 'All routines')}
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

type BoardRow = { kind: 'header'; folder: string } | { kind: 'routine'; id: string };

/** Rader for brettet: rutiner uten mappe først, så hver mappe med overskrift og rutinene sine. */
function buildRows(routines: Routine[], folders: string[]): BoardRow[] {
  const rows: BoardRow[] = routines.filter((r) => !r.folder).map((r) => ({ kind: 'routine', id: r.id }));
  for (const f of folders) {
    rows.push({ kind: 'header', folder: f });
    for (const r of routines) if (r.folder === f) rows.push({ kind: 'routine', id: r.id });
  }
  return rows;
}

/** Mappen hver rutine havner i: nærmeste overskrift over den (ingen = uten mappe). Folder from the header above. */
function foldersOf(rows: BoardRow[]): Map<string, string | null> {
  const out = new Map<string, string | null>();
  let folder: string | null = null;
  for (const row of rows) {
    if (row.kind === 'header') folder = row.folder;
    else out.set(row.id, folder);
  }
  return out;
}

const HOLD_MS = 300;

/**
 * Rutinene som bobler som kan dras, også mellom mapper. Hold inne hvor som helst på boksen (eller dra i ≡ med en
 * gang), og slipp under en mappe for å flytte rutinen dit. Rekkefølge og mappe lagres når du slipper.
 * Routines as draggable boxes: hold anywhere (or drag ≡ right away), drop under a folder to move it there.
 */
function RoutineBoard({
  routines,
  folders,
  nextId,
  closed,
  toggle,
  render,
}: {
  routines: Routine[];
  folders: string[];
  nextId?: string;
  closed: string[];
  toggle: (folder: string) => void;
  render: (r: Routine) => ReactNode;
}) {
  const key = routines.map((r) => `${r.id}:${r.folder ?? ''}`).join(',') + '|' + folders.join(',');
  const [rows, setRows] = useState<BoardRow[]>(() => buildRows(routines, folders));
  const [dragId, setDragId] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const press = useRef<{
    id: string;
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout> | null;
    el: HTMLElement;
    pointerId: number;
  } | null>(null);
  const justDragged = useRef(false);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  // Nye data tas inn når ingen drar. Sync from props when idle.
  useEffect(() => {
    if (!dragId) setRows(buildRows(routines, folders));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Et drag i gang: målt ved start, og oppdatert direkte i DOM hver bildeflate (ingen React-tegning underveis),
  // så boksen følger fingeren og de andre glir unna. A drag session, measured once and updated per frame.
  const session = useRef<{
    id: string;
    el: HTMLElement;
    startY: number;
    startScroll: number;
    lastY: number;
    items: { key: string; el: HTMLElement; top: number; h: number }[];
    i0: number;
    dragH: number;
    t: number;
    raf: number;
  } | null>(null);

  // Mens du drar: siden ruller ikke av seg selv, og bevegelse og slipp følges i hele vinduet.
  // While dragging: no native scroll, and move/drop are followed on the whole window.
  const finishRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!dragId) return;
    const stop = (e: TouchEvent) => e.preventDefault();
    const move = (e: PointerEvent) => {
      if (session.current) session.current.lastY = e.clientY;
    };
    const up = () => finishRef.current();
    document.addEventListener('touchmove', stop, { passive: false });
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      document.removeEventListener('touchmove', stop);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [dragId]);

  const byId = new Map(routines.map((r) => [r.id, r]));
  const hidden = (folder: string | null) => !!folder && closed.includes(folder);

  // iPhone: et langt trykk skal ikke markere tekst. No text selection from a long press.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const block = (e: Event) => e.preventDefault();
    list.addEventListener('selectstart', block);
    return () => list.removeEventListener('selectstart', block);
  }, []);

  const begin = () => {
    const p = press.current;
    if (!p) return;
    p.timer = null;
    window.getSelection()?.removeAllRanges();
    try {
      p.el.setPointerCapture(p.pointerId);
    } catch {
      // Pekeren kan være borte. The pointer may be gone.
    }
    const list = listRef.current;
    if (!list) return;
    const els = [...list.querySelectorAll<HTMLElement>('[data-board-row]')];
    const items = els.map((el) => {
      const r = el.getBoundingClientRect();
      return { key: el.dataset.boardRow!, el, top: r.top + window.scrollY, h: r.height };
    });
    const i0 = items.findIndex((x) => x.key === p.id);
    if (i0 < 0) return;
    for (const [k, it] of items.entries()) {
      it.el.style.transition = k === i0 ? 'none' : 'transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1)';
      it.el.style.willChange = 'transform';
    }
    session.current = {
      id: p.id,
      el: items[i0].el,
      startY: p.y,
      startScroll: window.scrollY,
      lastY: p.y,
      items,
      i0,
      dragH: items[i0].h + 8,
      t: i0,
      raf: 0,
    };
    const frame = () => {
      const s = session.current;
      if (!s) return;
      // Rull siden når fingeren er nær toppen eller bunnen. Auto-scroll near the edges.
      const edgeTop = 110;
      const edgeBottom = window.innerHeight - 170;
      if (s.lastY < edgeTop) window.scrollBy(0, -Math.ceil((edgeTop - s.lastY) / 8));
      else if (s.lastY > edgeBottom) window.scrollBy(0, Math.ceil((s.lastY - edgeBottom) / 8));
      const dy = s.lastY - s.startY + (window.scrollY - s.startScroll);
      const me = s.items[s.i0];
      s.el.style.transform = `translateY(${dy}px) scale(1.02)`;
      const center = me.top + me.h / 2 + dy;
      const others = s.items.filter((_, k) => k !== s.i0);
      const t = others.filter((o) => o.top + o.h / 2 < center).length;
      if (t !== s.t) {
        s.t = t;
        void buzz(5);
      }
      others.forEach((o, m) => {
        const j = m < s.i0 ? m : m + 1;
        const shift = m < t && j > s.i0 ? -s.dragH : m >= t && j < s.i0 ? s.dragH : 0;
        o.el.style.transform = shift ? `translateY(${shift}px)` : '';
      });
      s.raf = requestAnimationFrame(frame);
    };
    session.current.raf = requestAnimationFrame(frame);
    setDragId(p.id);
    void buzz(10);
  };

  const finish = async () => {
    const s = session.current;
    press.current = null;
    if (!s) {
      setDragId(null);
      return;
    }
    cancelAnimationFrame(s.raf);
    session.current = null;
    // Siste fingerposisjon teller, også ved et raskt slipp. The final finger position decides.
    {
      const me = s.items[s.i0];
      const center = me.top + me.h / 2 + (s.lastY - s.startY) + (window.scrollY - s.startScroll);
      s.t = s.items.filter((_, k) => k !== s.i0).filter((o) => o.top + o.h / 2 < center).length;
    }
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 50);
    // Ny rekkefølge: rett før raden den ble sluppet over (eller sist). New order: before the row it was dropped on.
    const others = s.items.filter((_, k) => k !== s.i0);
    const before = others[s.t]?.key ?? null;
    const cur = rowsRef.current;
    const keyOf = (row: BoardRow) => (row.kind === 'header' ? `h:${row.folder}` : row.id);
    const without = cur.filter((row) => !(row.kind === 'routine' && row.id === s.id));
    let at = before === null ? without.length : without.findIndex((row) => keyOf(row) === before);
    if (at < 0) at = without.length;
    const next = [...without.slice(0, at), { kind: 'routine' as const, id: s.id }, ...without.slice(at)];
    // Tegn den nye rekkefølgen før forskyvningene fjernes, så ingenting hopper. Commit before clearing offsets.
    flushSync(() => {
      setRows(next);
      setDragId(null);
    });
    for (const it of s.items) {
      it.el.style.transition = 'none';
      it.el.style.transform = '';
      it.el.style.willChange = '';
    }
    rowsRef.current = next;
    const target = foldersOf(next);
    for (const [rid, folder] of target) {
      if ((byId.get(rid)?.folder ?? null) !== folder) await setRoutineFolder(rid, folder);
    }
    if (next.map(keyOf).join(',') !== cur.map(keyOf).join(','))
      await reorderRoutines(next.flatMap((row) => (row.kind === 'routine' ? [row.id] : [])));
  };

  finishRef.current = () => void finish();

  let folder: string | null = null;
  return (
    <ul ref={listRef} className="flex flex-col gap-2" aria-label={t('Rutiner', 'Routines')}>
      {rows.map((row) => {
        if (row.kind === 'header') {
          folder = row.folder;
          const f = row.folder;
          const inFolder = rows.filter((x) => x.kind === 'routine' && foldersOf(rows).get(x.id) === f);
          return (
            <li key={`h:${f}`} data-board-row={`h:${f}`} data-folder={f}>
              {/* Mapper kan lukkes og åpnes; valget huskes (samme som på Rutiner). Folders collapse and expand. */}
              <button
                type="button"
                onClick={() => toggle(f)}
                aria-expanded={!closed.includes(f)}
                className="flex min-h-11 w-full items-center gap-2 pt-2 text-left text-[13px] font-semibold text-pencil"
              >
                <Icon name="chevron" size={14} className={`shrink-0 transition-transform ${closed.includes(f) ? '' : 'rotate-90'}`} />
                <span className="min-w-0 flex-1 truncate">{f}</span>
                <span className="font-num shrink-0">{inFolder.length}</span>
                {closed.includes(f) && inFolder.some((x) => x.kind === 'routine' && x.id === nextId) && (
                  <span className="shrink-0">· {t('står for tur', 'up next')}</span>
                )}
              </button>
            </li>
          );
        }
        const r = byId.get(row.id);
        if (!r || hidden(folder)) return null;
        const dragging = dragId === row.id;
        return (
          <li
            key={row.id}
            data-board-row={row.id}
            data-routine-item
            data-folder={folder ?? undefined}
            className={`relative flex items-center gap-1 rounded-xl bg-raised pr-2 transition-shadow select-none [-webkit-touch-callout:none] [-webkit-user-select:none] [&_*]:select-none [&_*]:[-webkit-touch-callout:none] [&_*]:[-webkit-user-select:none] ${
              dragging ? 'z-10 shadow-2xl ring-1 ring-accent/40' : ''
            }`}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              const fromHandle = !!(e.target as HTMLElement).closest('[data-drag-handle]');
              press.current = { id: row.id, x: e.clientX, y: e.clientY, timer: null, el: e.currentTarget, pointerId: e.pointerId };
              if (fromHandle) begin();
              else press.current.timer = setTimeout(begin, HOLD_MS);
            }}
            onPointerMove={(e) => {
              const p = press.current;
              if (!p) return;
              if (p.timer) {
                // Beveger du deg før det har gått et øyeblikk, er det rulling. Moving early means scrolling.
                if (Math.abs(e.clientY - p.y) > 8 || Math.abs(e.clientX - p.x) > 8) {
                  clearTimeout(p.timer);
                  press.current = null;
                }
                return;
              }
            }}
            onPointerUp={() => {
              // Et kort trykk (før det ble et drag): bare rydd opp. A short tap: just clean up.
              if (press.current?.timer) clearTimeout(press.current.timer);
              if (!dragId) press.current = null;
            }}
            onPointerCancel={() => {
              if (press.current?.timer) clearTimeout(press.current.timer);
              if (!dragId) press.current = null;
            }}
            onClickCapture={(e) => {
              // Etter et drag skal ikke slippet åpne rutinen eller starte den. A drop is not a tap.
              if (justDragged.current) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            onContextMenu={(e) => e.preventDefault()}
            // Lenken (navnet) skal ikke dras av nettleseren selv. The browser must not drag the link itself.
            onDragStart={(e) => e.preventDefault()}
          >
            <span
              data-drag-handle
              role="button"
              tabIndex={-1}
              aria-label={t(`Dra ${r.name}`, `Drag ${r.name}`)}
              className="grid h-14 w-10 shrink-0 cursor-grab touch-none place-items-center text-xl text-faint active:cursor-grabbing"
            >
              ≡
            </span>
            {render(r)}
          </li>
        );
      })}
    </ul>
  );
}
