import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { locale } from '../i18n';

// Felles grafstil: svak rutelinje, grønn strek, tekst i dempede tokens.
const AXIS = { stroke: 'var(--color-faint)', tick: { fontSize: 11 }, tickLine: false, axisLine: false } as const;
const TOOLTIP = {
  contentStyle: { background: 'var(--color-raised)', border: 'none', borderRadius: 12, color: 'var(--color-ink)' },
  labelStyle: { color: 'var(--color-muted)' },
  cursor: { fill: 'color-mix(in srgb, var(--color-accent) 10%, transparent)' },
};

export function LineTrend({ data, label, unit }: { data: { x: string; y: number }[]; label: string; unit: string }) {
  return (
    <div className="h-52" role="img" aria-label={`Graf: ${label}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="x" {...AXIS} minTickGap={36} />
          <YAxis {...AXIS} width={44} domain={['auto', 'auto']} />
          <Tooltip {...TOOLTIP} formatter={(v) => [`${Number(v).toLocaleString(locale(), { maximumFractionDigits: 1 })} ${unit}`, label]} />
          <Line
            type="monotone"
            dataKey="y"
            stroke="var(--color-accent)"
            strokeWidth={2.5}
            dot={{ r: 3, fill: 'var(--color-accent)', strokeWidth: 0 }}
            activeDot={{ r: 5, fill: 'var(--color-accent)' }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarTrend({
  data,
  label,
  unit,
  tick,
  decimals = 0,
}: {
  data: { x: string; y: number; current?: boolean }[];
  label: string;
  unit: string;
  /** Egen tekst på y-aksen, f.eks. «4 t». Own y-axis text, e.g. "4 hrs". */
  tick?: (v: number) => string;
  decimals?: number;
}) {
  return (
    <div className="h-48" role="img" aria-label={`Graf: ${label}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          {/* Færre datoer på aksen (4–5), så de ikke står tett i tett. Fewer axis dates. */}
          <XAxis dataKey="x" {...AXIS} interval="preserveStartEnd" minTickGap={36} />
          <YAxis
            {...AXIS}
            width={44}
            allowDecimals={false}
            tickFormatter={(v) =>
              tick ? tick(v) : v >= 1000 ? `${(v / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 })}k` : String(v)
            }
          />
          <Tooltip
            {...TOOLTIP}
            formatter={(v) => [`${Number(v).toLocaleString(locale(), { maximumFractionDigits: decimals })} ${unit}`, label]}
          />
          <Bar dataKey="y" radius={[4, 4, 0, 0]} fill="var(--color-accent)" maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
