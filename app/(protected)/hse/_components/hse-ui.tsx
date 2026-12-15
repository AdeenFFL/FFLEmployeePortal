import { BBC_CATEGORY_STYLES, daysSince, openDaysText } from "@/lib/hse/bbc";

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

// Open (with how long; red after 7 days) or Closed. days: worked out on the server, for lists
// drawn in the browser (so the server and the phone show the same number).
export function BbcStatusTag({
  status,
  postedAt,
  days,
  closedByObserver = false,
  closedByText = "by observer",
}: {
  status: string;
  postedAt: string;
  days?: number;
  closedByObserver?: boolean;
  closedByText?: string;
}) {
  if (status === "Closed") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
          Closed
        </span>
        {closedByObserver && (
          <span className="text-xs text-slate-400">{closedByText}</span>
        )}
      </span>
    );
  }
  const d = days ?? daysSince(postedAt);
  const old = d > 7;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
        Open
      </span>
      <span
        className={`text-xs ${old ? "font-medium text-red-600" : "text-slate-400"}`}
      >
        {openDaysText(d)}
      </span>
    </span>
  );
}

// Grey placeholder block for loading screens (no animation).
export function Placeholder({ className = "" }: { className?: string }) {
  return <div className={`rounded-lg bg-slate-200/70 ${className}`} />;
}
