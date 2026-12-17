import Link from "next/link";

// Building blocks for the HR dashboard's cards: one colour scheme (the portal's blue) on every
// card, and only a title and numbers on each, so the whole dashboard fits on one screen.

type Icon = (props: { className?: string }) => React.ReactNode;

// A count the viewer could not load shows as a dash rather than a misleading zero.
export function formatCount(n: number | null) {
  return n === null ? "—" : n.toLocaleString();
}

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

const cardBase =
  "relative flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-5 shadow-sm";

function TopStrip() {
  return <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-blue-600" />;
}

function IconChip({ icon: IconComponent }: { icon: Icon }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-blue-700 ring-1 ring-blue-100">
      <IconComponent className="h-5 w-5" />
    </span>
  );
}

// Open Tickets / Open Anonymous Feedback: the whole card opens the queue.
export function CountCard({
  href,
  icon,
  title,
  count,
  className = "",
}: {
  href: string;
  icon: Icon;
  title: string;
  count: number | null;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`group ${cardBase} transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md ${focusRing} ${className}`}
    >
      <TopStrip />
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <IconChip icon={icon} />
          <h2 className="text-base font-semibold text-slate-900 group-hover:text-blue-700">{title}</h2>
        </div>
        <span className="text-3xl font-bold tracking-tight text-blue-700">{formatCount(count)}</span>
      </div>
    </Link>
  );
}

// Clearance / Onboarding / Offboarding: the title opens the screen; Open and Closed counts, and
// at most one quick action.
export function SummaryCard({
  href,
  icon,
  title,
  open,
  closed,
  action,
  className = "",
}: {
  href: string;
  icon: Icon;
  title: string;
  open: number | null;
  closed: number | null;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`${cardBase} ${className}`}>
      <TopStrip />
      <div className="flex items-center justify-between gap-3">
        <Link href={href} className={`group flex min-w-0 items-center gap-3 rounded-lg ${focusRing}`}>
          <IconChip icon={icon} />
          <h2 className="text-base font-semibold text-slate-900 group-hover:text-blue-700 group-hover:underline">
            {title} <span aria-hidden>→</span>
          </h2>
        </Link>
        {action}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Stat label="Open" value={open} highlight />
        <Stat label="Closed" value={closed} />
      </div>
    </section>
  );
}

function Stat({ label, value, highlight = false }: { label: string; value: number | null; highlight?: boolean }) {
  return (
    <div className={`rounded-lg px-3 py-2 ${highlight ? "bg-blue-50" : "bg-white"}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</p>
      <p className={`text-2xl font-bold tracking-tight ${highlight ? "text-blue-700" : "text-slate-900"}`}>
        {formatCount(value)}
      </p>
    </div>
  );
}

export const quickActionClass = `inline-flex shrink-0 items-center rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 ${focusRing}`;
