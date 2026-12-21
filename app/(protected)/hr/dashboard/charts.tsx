import { BarChartIcon } from "@/components/icons";
import { Hint, cardClass } from "./dashboard-cards";

// The dashboard's charts, drawn in plain HTML (no chart library). One blue for every single-measure
// chart; Open vs Closed uses blue and green (validated as a colour-blind-safe pair). Bars are thin
// with a 4px rounded data end, every value is printed beside its mark (so nothing needs hovering),
// and each mark also shows its details on hover and keyboard focus. Text stays in slate inks.

const OPEN_FILL = "bg-blue-600";
const CLOSED_FILL = "bg-green-700";
const BAR_FILL = "bg-blue-600 group-hover:bg-blue-700 group-focus-visible:bg-blue-700";

const tooltipClass =
  "pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white shadow-lg group-hover:block group-focus-visible:block";

export function ChartCard({
  id,
  title,
  subtitle,
  hint,
  className = "",
  children,
}: {
  id?: string;
  title: string;
  subtitle?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <figure id={id} className={`${cardClass} flex scroll-mt-6 flex-col p-4 ${className}`}>
      <figcaption className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {hint && <Hint text={hint} />}
      </figcaption>
      {children}
    </figure>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-1.5 py-5 text-center">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <BarChartIcon className="h-4 w-4" />
      </span>
      <p className="text-sm text-slate-500">{text}</p>
    </div>
  );
}

// Columns over time (Requests Raised per Week). Value on each cap, week under each column.
export function ColumnChart({
  data,
  unit,
  emptyText,
}: {
  data: { label: string; count: number }[];
  unit: [singular: string, plural: string];
  emptyText: string;
}) {
  const max = Math.max(0, ...data.map((d) => d.count));
  if (max === 0) return <EmptyChart text={emptyText} />;
  return (
    <div>
      <div className="flex h-24 items-end gap-2 border-b border-slate-300 px-1">
        {data.map((d) => {
          const words = `${d.count} ${d.count === 1 ? unit[0] : unit[1]}`;
          return (
            <div
              key={d.label}
              tabIndex={0}
              aria-label={`Week of ${d.label}: ${words}`}
              className="group relative flex h-full flex-1 flex-col items-center justify-end rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <span className={tooltipClass}>
                <span className="font-semibold">{words}</span> · week of {d.label}
              </span>
              <span className="mb-1 text-xs font-medium tabular-nums text-slate-700">{d.count}</span>
              <span
                className={`w-full max-w-6 rounded-t-[4px] ${BAR_FILL}`}
                style={{ height: `${(d.count / max) * 100}%`, minHeight: d.count > 0 ? 2 : 0 }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-2 px-1">
        {data.map((d) => (
          <span key={d.label} className="flex-1 text-center text-xs tabular-nums text-slate-600">
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

// Horizontal bars, one per named row, in the given order. Value printed at each bar's tip.
export function BarList({
  rows,
  format = (v) => v.toLocaleString(),
  describe,
  emptyText,
}: {
  rows: { label: string; value: number }[];
  format?: (value: number) => string;
  describe?: (row: { label: string; value: number }) => string;
  emptyText: string;
}) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  if (rows.length === 0 || max === 0) return <EmptyChart text={emptyText} />;
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li
          key={r.label}
          tabIndex={0}
          aria-label={describe ? describe(r) : `${r.label}: ${format(r.value)}`}
          className="group relative grid grid-cols-[8.5rem_1fr] items-center gap-3 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <span className="truncate text-sm text-slate-700">{r.label}</span>
          <span className="flex items-center gap-2">
            {r.value > 0 && (
              <span
                className={`h-3 rounded-r-[4px] ${BAR_FILL}`}
                style={{ width: `${Math.max(1, (r.value / max) * 85)}%` }}
              />
            )}
            <span className="text-sm font-semibold tabular-nums text-slate-900">{format(r.value)}</span>
          </span>
          {describe && <span className={tooltipClass}>{describe(r)}</span>}
        </li>
      ))}
    </ul>
  );
}

// Open vs Closed: per row, the two figures and one thin split bar (open blue, closed green).
export function OpenClosedList({
  rows,
  emptyText,
}: {
  rows: { label: string; open: number; closed: number | null }[];
  emptyText: string;
}) {
  if (rows.length === 0) return <EmptyChart text={emptyText} />;
  return (
    <div>
      <ul className="mb-3 flex gap-4 text-xs text-slate-700" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${OPEN_FILL}`} /> Open
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${CLOSED_FILL}`} /> Closed
        </li>
      </ul>
      <ul className="flex flex-col gap-2.5">
        {rows.map((r) => {
          const closed = r.closed ?? 0;
          const total = r.open + closed;
          const openPct = total > 0 ? (r.open / total) * 100 : 0;
          const summary = `${r.label}: ${r.open} open, ${r.closed === null ? "closed not available" : `${closed} closed`}`;
          return (
            <li
              key={r.label}
              tabIndex={0}
              aria-label={summary}
              className="group relative rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <span className={tooltipClass}>
                {total > 0 ? `${Math.round(openPct)}% still open` : "No requests yet"}
              </span>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                <span className="truncate text-slate-700">{r.label}</span>
                <span className="shrink-0 tabular-nums text-slate-600">
                  <span className="font-semibold text-slate-900">{r.open}</span> open ·{" "}
                  <span className="font-semibold text-slate-900">{r.closed === null ? "—" : closed}</span> closed
                </span>
              </div>
              <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-100">
                {r.open > 0 && <span className={`h-full rounded-full ${OPEN_FILL}`} style={{ width: `${openPct}%` }} />}
                {closed > 0 && <span className={`h-full flex-1 rounded-full ${CLOSED_FILL}`} />}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
