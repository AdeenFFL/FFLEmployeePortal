import Link from "next/link";
import { PlusIcon } from "@/components/icons";

// Building blocks for the HR dashboard, in the portal's design system: white cards with a subtle
// border and 12px corners on the light page background, blue accents, slate text. Every card uses
// the same icon size, title style and padding.

type Icon = (props: { className?: string }) => React.ReactNode;

// A count the viewer could not load shows as a dash rather than a misleading zero.
export function formatCount(n: number | null) {
  return n === null ? "—" : n.toLocaleString();
}

export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";

export const cardClass = "rounded-xl border border-slate-200 bg-white shadow-sm";

function IconChip({ icon: IconComponent, alert = false }: { icon: Icon; alert?: boolean }) {
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
        alert ? "bg-red-50 text-red-700" : "bg-blue-50 text-blue-700"
      }`}
    >
      <IconComponent className="h-5 w-5" />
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
    <section className={className}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

// Summary card: icon, title, one number; the whole card opens its screen. `alert` marks a count
// that needs attention (red icon and number, only while above zero).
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
      className={`group ${cardClass} flex flex-col gap-2.5 p-4 transition-colors hover:border-blue-300 hover:shadow-md ${focusRing}`}
    >
      <div className="flex items-center gap-3">
        <IconChip icon={icon} alert={showAlert} />
        <h3 className="text-sm font-medium leading-snug text-slate-700 group-hover:text-blue-700">{title}</h3>
      </div>
      <p
        className={`text-3xl font-bold leading-none tracking-tight ${showAlert ? "text-red-700" : "text-slate-900"}`}
      >
        {formatCount(count)}
      </p>
    </Link>
  );
}

// Written out in full so Tailwind generates each class.
const METRIC_COLUMNS = { 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" } as const;

// One card holding several figures side by side (Your Work, Open Requests by Age), each clickable
// when given an href, with an optional note under a figure and an optional link along the bottom.
export function MetricsCard({
  items,
  columns = 3,
  footer,
}: {
  items: {
    label: string;
    value: number | null;
    icon: Icon;
    href?: string;
    alert?: boolean;
    footnote?: React.ReactNode;
  }[];
  columns?: keyof typeof METRIC_COLUMNS;
  footer?: React.ReactNode;
}) {
  return (
    <div className={`${cardClass} flex flex-col`}>
      <dl
        className={`grid grid-cols-1 divide-y divide-slate-100 sm:divide-x sm:divide-y-0 ${METRIC_COLUMNS[columns]}`}
      >
        {items.map((item) => {
          const showAlert = Boolean(item.alert) && (item.value ?? 0) > 0;
          const body = (
            <>
              <dt className="flex items-center gap-2 text-sm font-medium text-slate-700 group-hover:text-blue-700">
                <IconChip icon={item.icon} alert={showAlert} />
                {item.label}
              </dt>
              <dd
                className={`mt-3 text-3xl font-bold leading-none tracking-tight ${
                  showAlert ? "text-red-700" : "text-slate-900"
                }`}
              >
                {formatCount(item.value)}
              </dd>
              {item.footnote && <dd className="mt-2">{item.footnote}</dd>}
            </>
          );
          return item.href ? (
            <Link
              key={item.label}
              href={item.href}
              className={`group block p-4 transition-colors first:rounded-tl-xl hover:bg-slate-50 ${focusRing}`}
            >
              {body}
            </Link>
          ) : (
            <div key={item.label} className="p-4">
              {body}
            </div>
          );
        })}
      </dl>
      {footer && <div className="mt-auto border-t border-slate-100 px-4 py-2.5">{footer}</div>}
    </div>
  );
}

export const actionButtonClass = `inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 ${focusRing}`;

// Icon + label for an action button, so every action reads the same.
export function ActionLabel({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PlusIcon className="h-4 w-4" />
      {children}
    </>
  );
}
