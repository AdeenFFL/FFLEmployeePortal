import Link from "next/link";
import { BBC_CATEGORY_STYLES, daysSince, openForText } from "@/lib/hse/bbc";

// Shared pieces for the HSE pages, so categories, statuses and counts look the same everywhere.

export function CategoryTag({ category }: { category: string }) {
  const style = BBC_CATEGORY_STYLES[category];
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
        style?.tag ?? "bg-slate-50 text-slate-700 ring-slate-200"
      }`}
    >
      {category}
    </span>
  );
}

export function RelatedToText({ relatedTo }: { relatedTo: string }) {
  return <span className="whitespace-nowrap text-slate-700">{relatedTo}</span>;
}

// Open (with how long; red after 7 days) or Closed.
export function BbcStatusTag({
  status,
  postedAt,
  closedByObserver = false,
}: {
  status: string;
  postedAt: string;
  closedByObserver?: boolean;
}) {
  if (status === "Closed") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
          Closed
        </span>
        {closedByObserver && (
          <span className="text-xs text-slate-400">by observer</span>
        )}
      </span>
    );
  }
  const old = daysSince(postedAt) > 7;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
        Open
      </span>
      <span
        className={`text-xs ${old ? "font-medium text-red-600" : "text-slate-400"}`}
      >
        {openForText(postedAt)}
      </span>
    </span>
  );
}

const COUNT_TONES = {
  slate: "text-slate-900",
  amber: "text-amber-700",
  emerald: "text-emerald-700",
  red: "text-red-600",
} as const;

// A small number card; with href it is a link (e.g. to a tab), active = selected.
export function CountCard({
  label,
  value,
  tone = "slate",
  href,
  active = false,
}: {
  label: string;
  value: number;
  tone?: keyof typeof COUNT_TONES;
  href?: string;
  active?: boolean;
}) {
  const body = (
    <>
      <span className={`text-xl font-semibold ${COUNT_TONES[tone]}`}>
        {value}
      </span>
      <span className="text-xs text-slate-500">{label}</span>
    </>
  );
  const cls = `flex flex-col rounded-xl border px-4 py-3 shadow-sm ${
    active
      ? "border-blue-300 bg-blue-50"
      : "border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100"
  }`;
  return href ? (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cls}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

// Grey placeholder block for loading screens (no animation).
export function Placeholder({ className = "" }: { className?: string }) {
  return <div className={`rounded-lg bg-slate-200/70 ${className}`} />;
}
