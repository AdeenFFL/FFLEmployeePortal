import Link from "next/link";
import { StatusPill } from "@/components/status-pill";
import { formatDay, formatTimestamp } from "../clearance-requests/clearance-view";
import { ArrowLink, cardClass, focusRing } from "./dashboard-cards";
import { TAB_DATE_LABEL, type RequestType, type TabRow } from "./data";
import { AlertIcon, InboxIcon } from "./icons";

// Dashboard Tabs: one tab per HR request type the viewer can open, showing its newest open
// requests. The tab lives in the URL (?tab=), so it survives a refresh and needs no client code.

type Tone = "info" | "warning" | "neutral";

// Waiting to be picked up: blue. Being worked on: amber. Anything else: grey.
function toneFor(status: string): Tone {
  if (["Open", "Submitted", "Under Review"].includes(status)) return "info";
  if (["In Progress", "In Clearance", "Awaiting Confirmation", "Pending Final Review"].includes(status)) return "warning";
  return "neutral";
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return value.length === 10 ? formatDay(value) : formatTimestamp(value);
}

function EmptyState({ icon: IconComponent, text }: { icon: (p: { className?: string }) => React.ReactNode; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-6 text-center">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <IconComponent className="h-5 w-5" />
      </span>
      <p className="text-sm text-slate-500">{text}</p>
    </div>
  );
}

function formatAge(days: number) {
  if (days <= 0) return "Today";
  return days === 1 ? "1 day" : `${days} days`;
}

export function DashboardTabs({
  tabs,
  active,
  rows,
}: {
  tabs: { key: RequestType; label: string; href: string; open: number | null }[];
  active: RequestType;
  rows: TabRow[] | null;
}) {
  const current = tabs.find((t) => t.key === active) ?? tabs[0];
  return (
    <div className={cardClass}>
      <div className="flex flex-wrap items-center gap-x-4 border-b border-slate-200 px-2">
        <nav aria-label="Request types" className="flex flex-1 flex-wrap gap-1">
          {tabs.map((t) => {
            const selected = t.key === current.key;
            return (
              <Link
                key={t.key}
                href={`/hr/dashboard?tab=${t.key}#requests`}
                scroll={false}
                aria-current={selected ? "page" : undefined}
                className={`-mb-px flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                  selected
                    ? "border-blue-600 text-blue-700"
                    : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900"
                } ${focusRing}`}
              >
                {t.label}
                <span
                  className={`min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums ${
                    selected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {t.open === null ? "—" : t.open}
                </span>
              </Link>
            );
          })}
        </nav>
        <span className="px-2 py-2">
          <ArrowLink href={current.href}>View all</ArrowLink>
        </span>
      </div>

      {rows === null ? (
        <EmptyState icon={AlertIcon} text="Couldn't load. Try refreshing." />
      ) : rows.length === 0 ? (
        <EmptyState icon={InboxIcon} text="No open requests" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">{current.key === "tickets" ? "Subject" : "Request"}</th>
                <th className="px-4 py-2 font-medium">{current.key === "feedback" ? "Department" : "Employee"}</th>
                <th className="px-4 py-2 font-medium">{TAB_DATE_LABEL[current.key]}</th>
                <th className="px-4 py-2 font-medium">Age</th>
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="max-w-[16rem] px-4 py-2">
                    <Link href={r.href} className={`block truncate font-medium text-blue-700 hover:underline ${focusRing}`}>
                      {r.reference}
                    </Link>
                  </td>
                  <td className="px-4 py-2">
                    <span className="text-slate-900">{r.name}</span>
                    {r.detail && <span className="block text-xs text-slate-600">{r.detail}</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-slate-700">{formatDate(r.date)}</td>
                  <td className="whitespace-nowrap px-4 py-2 tabular-nums text-slate-700">{formatAge(r.ageDays)}</td>
                  <td className="px-4 py-2">
                    <StatusPill label={r.status} tone={toneFor(r.status)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
