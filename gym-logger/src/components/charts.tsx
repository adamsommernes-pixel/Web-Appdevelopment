import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { locale } from '../i18n';

// Felles grafstil: svak rutelinje, grønn strek, tekst i dempede tokens.
const AXIS = { stroke: 'var(--color-faint)', tick: { fontSize: 11 }, tickLine: false, axisLine: false } as const;
/** Ingen hvit fokusramme rundt grafen når den trykkes på. No focus ring around the chart on tap. */
export const CHART_FOCUS = '[&_.recharts-surface]:outline-none [&_.recharts-wrapper]:outline-none select-none';
const TOOLTIP = {
  contentStyle: { background: 'var(--color-raised)', border: 'none', borderRadius: 12, color: 'var(--color-ink)' },
  labelStyle: { color: 'var(--color-muted)' },
  cursor: { fill: 'color-mix(in srgb, var(--color-accent) 10%, transparent)' },
};

export function LineTrend({
  data,
  label,
  unit,
  selected,
  onSelect,
}: {
  data: { x: string; y: number }[];
  label: string;
  unit: string;
  /** Valgt punkt. Med onSelect viser siden tallet i overskriften i stedet for en boble. With onSelect the page shows the value. */
  selected?: number | null;
  onSelect?: (i: number | null) => void;
}) {
  const picking = !!onSelect;
  const pick = useChartPick({ n: data.length, selected, onSelect, left: 36, right: 12, kind: 'point' });
  return (
    <div
      className={`h-52 ${CHART_FOCUS}`}
      role="img"
      aria-label={`Graf: ${label}`}
      data-line-trend
      data-picked={selected ?? undefined}
      {...pick}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="x" {...AXIS} minTickGap={16} />
          <YAxis
            {...AXIS}
            width={44}
            domain={['auto', 'auto']}
            tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })}k` : String(v))}
          />
          {picking ? (
            <Tooltip content={() => null} cursor={{ stroke: 'var(--color-faint)', strokeDasharray: '3 3' }} />
          ) : (
            <Tooltip
              {...TOOLTIP}
              formatter={(v) => [`${Number(v).toLocaleString(locale(), { maximumFractionDigits: 1 })} ${unit}`, label]}
            />
          )}
          <Line
            type="monotone"
            dataKey="y"
            stroke="var(--color-accent)"
            strokeWidth={2.5}
            dot={(p: { cx?: number; cy?: number; index?: number }) =>
              p.index === selected ? (
                <circle
                  key={p.index}
                  cx={p.cx}
                  cy={p.cy}
                  r={5.5}
                  fill="var(--color-accent)"
                  stroke="var(--color-bg)"
                  strokeWidth={2}
                  data-picked=""
                />
              ) : (
                <circle key={p.index} cx={p.cx} cy={p.cy} r={3} fill="var(--color-accent)" />
              )
            }
            activeDot={{ r: 5, fill: 'var(--color-accent)' }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Hvilket punkt eller hvilken stolpe som ligger under fingeren. Regnes ut fra x-posisjonen, så et raskt trykk på mobil
 * treffer uten at grafen først må ha fått «hover». Stolper deler bredden likt; punkter ligger fra kant til kant.
 * Which bar or point is under the finger, from the x position, so a quick tap on a phone hits without a prior hover.
 */
export function indexAt(x: number, width: number, n: number, left: number, right: number, kind: 'band' | 'point'): number | null {
  const w = width - left - right;
  if (n <= 0 || w <= 0) return null;
  const rel = Math.min(Math.max(x - left, 0), w);
  const i = kind === 'band' ? Math.floor((rel / w) * n) : Math.round((rel / w) * (n - 1));
  return Math.min(n - 1, Math.max(0, i));
}

/**
 * Trykk velger et punkt (trykk på det samme igjen for å fjerne valget); dra sidelengs for å bla gjennom dem.
 * Tap picks a point (tap it again to clear); drag sideways to scrub through them.
 */
export function useChartPick({
  n,
  selected,
  onSelect,
  left,
  right,
  kind,
}: {
  n: number;
  selected: number | null | undefined;
  onSelect: ((i: number | null) => void) | undefined;
  left: number;
  right: number;
  kind: 'band' | 'point';
}) {
  const down = useRef<{ start: number | null; was: number | null; moved: boolean } | null>(null);
  if (!onSelect) return {};
  const at = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return indexAt(e.clientX - r.left, r.width, n, left, right, kind);
  };
  return {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      const i = at(e);
      down.current = { start: i, was: selected ?? null, moved: false };
      if (i !== selected) onSelect(i);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = down.current;
      if (!d) return;
      const i = at(e);
      if (i !== d.start) d.moved = true;
      if (d.moved && i !== selected) onSelect(i);
    },
    onPointerUp: () => {
      const d = down.current;
      down.current = null;
      // Et trykk på punktet som allerede var valgt, fjerner valget. A tap on the already chosen point clears it.
      if (d && !d.moved && d.start !== null && d.start === d.was) onSelect(null);
    },
    onPointerCancel: () => {
      down.current = null;
    },
    onPointerLeave: () => {
      down.current = null;
    },
    style: { touchAction: 'pan-y', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' } as const,
  };
}

export function BarTrend({
  data,
  label,
  unit,
  tick,
  decimals = 0,
  selected,
  onSelect,
}: {
  data: { x: string; y: number; current?: boolean }[];
  label: string;
  unit: string;
  /** Egen tekst på y-aksen, f.eks. «4 t». Own y-axis text, e.g. "4 hrs". */
  tick?: (v: number) => string;
  decimals?: number;
  /**
   * Valgt stolpe. Med onSelect viser grafen ingen boble: siden viser tallet i overskriften i stedet, og de andre stolpene dempes.
   * The chosen bar. With onSelect there is no tooltip: the page shows the number in its headline, and the other bars dim.
   */
  selected?: number | null;
  onSelect?: (i: number | null) => void;
}) {
  const picking = !!onSelect;
  // Plottet starter etter y-aksen (44 px minus 8 px marg) og slutter 4 px før kanten. Plot bounds.
  const pick = useChartPick({ n: data.length, selected, onSelect, left: 36, right: 4, kind: 'band' });
  return (
    <div
      className={`h-48 ${CHART_FOCUS}`}
      role="img"
      aria-label={`Graf: ${label}`}
      data-bar-trend
      data-picked={selected ?? undefined}
      {...pick}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="x" {...AXIS} interval="preserveStartEnd" minTickGap={8} />
          <YAxis
            {...AXIS}
            width={44}
            allowDecimals={false}
            tickFormatter={(v) =>
              tick ? tick(v) : v >= 1000 ? `${(v / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })}k` : String(v)
            }
          />
          {picking ? (
            <Tooltip content={() => null} cursor={false} />
          ) : (
            <Tooltip
              {...TOOLTIP}
              formatter={(v) => [`${Number(v).toLocaleString(locale(), { maximumFractionDigits: decimals })} ${unit}`, label]}
            />
          )}
          <Bar dataKey="y" radius={[4, 4, 0, 0]} fill="var(--color-accent)" maxBarSize={28}>
            {data.map((_, i) => (
              <Cell
                key={i}
                fillOpacity={selected == null || selected === i ? 1 : 0.35}
                style={{ transition: 'fill-opacity 180ms ease-out' }}
                data-picked={selected === i ? '' : undefined}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
