import Link from "next/link";
import { PlusIcon } from "@/components/icons";
import { ArrowRightIcon, InfoIcon } from "./icons";

// Building blocks for the HR dashboard, in the portal's design system: white cards with a subtle
// border and shadow on the light grey page, blue for primary elements, red for overdue, slate text.
// Every card uses the same corner radius, padding, icon size and heading style.

type Icon = (props: { className?: string }) => React.ReactNode;

// A count the viewer could not load shows as a dash rather than a misleading zero.
export function formatCount(n: number | null) {
  return n === null ? "—" : n.toLocaleString();
}

export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

export const cardClass = "rounded-xl border border-slate-200 bg-white shadow-sm";

export const linkClass = `group inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline ${focusRing}`;

function IconChip({ icon: IconComponent, alert = false }: { icon: Icon; alert?: boolean }) {
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
        alert ? "bg-red-50 text-red-600" : "bg-blue-50 text-blue-600"
      }`}
    >
      <IconComponent className="h-[18px] w-[18px]" />
    </span>
  );
}

// "View all" style link with a small arrow.
export function ArrowLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={linkClass}>
      {children}
      <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

// A small (i) that shows an explanation on hover or keyboard focus, so definitions don't need
// a paragraph of text on the page.
export function Hint({ text }: { text: string }) {
  return (
    <span tabIndex={0} aria-label={text} className="group relative inline-flex rounded-full text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
      <InfoIcon className="h-4 w-4" />
      <span className="pointer-events-none absolute bottom-full right-0 z-20 mb-2 hidden w-60 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-normal leading-snug text-white shadow-lg group-hover:block group-focus-visible:block">
        {text}
      </span>
    </span>
  );
}

// A section of the dashboard: heading (and optional note or link) above its content.
export function Section({
  title,
  aside,
  className = "",
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`flex flex-col ${className}`}>
      <div className="mb-2 flex min-h-6 flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

// Summary card: icon beside a large number and a short label; the whole card opens its screen.
// `alert` marks a count that needs attention (red, only while above zero).
export function SummaryCard({
  href,
  icon,
  title,
  count,
  alert = false,
}: {
  href: string;
  icon: Icon;
  title: string;
  count: number | null;
  alert?: boolean;
}) {
  const showAlert = alert && (count ?? 0) > 0;
  return (
    <Link
      href={href}
      className={`group ${cardClass} flex h-full items-center gap-3 p-3.5 transition hover:shadow-md ${
        showAlert ? "border-red-200 hover:border-red-300" : "hover:border-blue-300"
      } ${focusRing}`}
    >
      <IconChip icon={icon} alert={showAlert} />
      <div className="min-w-0">
        <p className={`text-2xl font-bold leading-tight tabular-nums ${showAlert ? "text-red-700" : "text-slate-900"}`}>
          {formatCount(count)}
        </p>
        <h3 className="truncate text-xs font-medium text-slate-600 group-hover:text-blue-700">{title}</h3>
      </div>
    </Link>
  );
}

// A card listing a few counts, one per row: icon, label, count aligned on the right.
export function CountList({
  items,
  footer,
}: {
  items: { label: string; value: number | null; icon: Icon; href?: string; alert?: boolean }[];
  footer?: React.ReactNode;
}) {
  return (
    <div className={`${cardClass} flex flex-1 flex-col`}>
      <ul className="divide-y divide-slate-100">
        {items.map((item) => {
          const showAlert = Boolean(item.alert) && (item.value ?? 0) > 0;
          const body = (
            <>
              <IconChip icon={item.icon} alert={showAlert} />
              <span className="flex-1 text-sm font-medium text-slate-700 group-hover:text-blue-700">{item.label}</span>
              <span
                className={`text-xl font-bold tabular-nums ${showAlert ? "text-red-700" : "text-slate-900"}`}
              >
                {formatCount(item.value)}
              </span>
            </>
          );
          const rowClass = "flex items-center gap-3 px-4 py-2.5";
          return (
            <li key={item.label}>
              {item.href ? (
                <Link href={item.href} className={`group ${rowClass} transition-colors hover:bg-slate-50 ${focusRing}`}>
                  {body}
                </Link>
              ) : (
                <div className={rowClass}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {footer && <div className="mt-auto border-t border-slate-100 px-4 py-2">{footer}</div>}
    </div>
  );
}

// A card of labelled thin progress bars (Open Requests by Age). `alert` rows are drawn in red.
export function ProgressList({
  rows,
  total,
}: {
  rows: { label: string; value: number; alert?: boolean }[];
  total: number;
}) {
  return (
    <div className={`${cardClass} flex flex-1 flex-col justify-center gap-3.5 px-4 py-4`}>
      {rows.map((r) => {
        const pct = total > 0 ? Math.round((r.value / total) * 100) : 0;
        const showAlert = Boolean(r.alert) && r.value > 0;
        return (
          <div
            key={r.label}
            title={`${pct}% of open requests`}
            aria-label={`${r.label}: ${r.value} (${pct}% of open requests)`}
            className="grid grid-cols-[6rem_1fr_2.5rem] items-center gap-3"
          >
            <span className="text-sm text-slate-700">{r.label}</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-slate-100">
              {pct > 0 && (
                <span
                  className={`block h-full rounded-full ${showAlert ? "bg-red-600" : "bg-blue-600"}`}
                  style={{ width: `${pct}%` }}
                />
              )}
            </span>
            <span
              className={`text-right text-sm font-semibold tabular-nums ${showAlert ? "text-red-700" : "text-slate-900"}`}
            >
              {r.value.toLocaleString()}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export const actionButtonClass = `inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700 ${focusRing}`;

// Icon + label for an action button, so every action reads the same.
export function ActionLabel({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PlusIcon className="h-4 w-4" />
      {children}
    </>
  );
}
