"use client";

import { useEffect, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { formatPosted } from "@/lib/hse/bbc";
import { markPopupOpenedFromList } from "./bbc-popup";
import { BbcStatusTag, CategoryTag, RelatedToText } from "./hse-ui";

// The BBC list on My BBCs and the BBC Register. Tabs (All / Open / Closed) switch here in the
// browser with a slide, and on a phone a sideways swipe on the list changes the tab too.
// Phones: slim rows (BBC no., date, status); wider screens: a table. Tapping a BBC opens it as a
// popup on this page (?bbc=<id>, bbc-popup.tsx).

export type BbcListRow = {
  id: string;
  bbc_number: string;
  posted_at: string;
  days: number; // whole days since posting, worked out on the server
  site_name: string;
  department_name: string;
  location: string;
  related_to: string;
  category: string;
  status: string;
  closed_by_observer: boolean;
  observer_name?: string | null;
};

export type BbcTab = "all" | "open" | "closed";

const TAB_LABELS: Record<BbcTab, string> = {
  all: "All",
  open: "Open",
  closed: "Closed",
};
const COUNT_TONES: Record<BbcTab, string> = {
  all: "text-slate-900",
  open: "text-amber-700",
  closed: "text-emerald-700",
};

export function BbcList({
  rows,
  tabs,
  initialTab,
  defaultTab,
  variant,
  allLabel = "All",
  closedByText = "by observer",
  showObserver = false,
  emptyText,
  filters,
  categoryColours = {},
  search = false,
}: {
  rows: BbcListRow[];
  tabs: BbcTab[]; // in screen order; a swipe moves along this order
  initialTab: BbcTab;
  defaultTab: BbcTab; // left out of the address bar
  variant: "counts" | "segmented";
  allLabel?: string;
  closedByText?: string;
  showObserver?: boolean;
  emptyText: Record<BbcTab, string>;
  // Category name -> colour (HSE Settings).
  categoryColours?: Record<string, string>;
  // My BBCs: a search box that filters as you type (no reload).
  search?: boolean;
  // Register only: plant and search (a normal GET form, so they reload the list).
  filters?: {
    action: string;
    plants: [string, string][];
    plant: string;
    q: string;
  };
}) {
  const [tab, setTab] = useState<BbcTab>(initialTab);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const listRef = useRef<HTMLDivElement>(null);
  const slideDir = useRef<0 | 1 | -1>(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [query, setQuery] = useState("");

  const needle = query.trim().toLowerCase();
  const found = needle
    ? rows.filter((r) =>
        [
          r.bbc_number,
          r.site_name,
          r.department_name,
          r.location,
          r.related_to,
          r.category,
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle),
      )
    : rows;
  const counts: Record<BbcTab, number> = {
    all: found.length,
    open: found.filter((r) => r.status === "Open").length,
    closed: found.filter((r) => r.status === "Closed").length,
  };
  const shown = found.filter(
    (r) =>
      tab === "all" ||
      (tab === "open" ? r.status === "Open" : r.status === "Closed"),
  );

  // Slide the new list in from the side we are moving to.
  useEffect(() => {
    const dir = slideDir.current;
    slideDir.current = 0;
    const el = listRef.current;
    if (!dir || !el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate(
      [
        { transform: `translateX(${dir * 48}px)`, opacity: 0 },
        { transform: "translateX(0)", opacity: 1 },
      ],
      { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
  }, [tab]);

  function choose(next: BbcTab) {
    if (next === tab) return;
    slideDir.current = tabs.indexOf(next) > tabs.indexOf(tab) ? 1 : -1;
    setTab(next);
    // Keep the address bar in step, so refresh and Back land on the same tab.
    const url = new URL(window.location.href);
    if (next === defaultTab) url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  function onTouchStart(e: React.TouchEvent) {
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY };
  }
  function onTouchEnd(e: React.TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const i = tabs.indexOf(tab) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < tabs.length) choose(tabs[i]);
  }

  const status = (r: BbcListRow) => (
    <BbcStatusTag
      status={r.status}
      postedAt={r.posted_at}
      days={r.days}
      closedByObserver={r.closed_by_observer}
      closedByText={closedByText}
    />
  );
  const withObserver = showObserver && rows.some((r) => r.observer_name);

  // This page with ?bbc=<id> (keeping plant, search and the current tab).
  function popupHref(id: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (tab === defaultTab) params.delete("tab");
    else params.set("tab", tab);
    params.set("bbc", id);
    return `${pathname}?${params}`;
  }

  return (
    <div>
      {filters && (
        <form
          action={filters.action}
          className="mb-3 grid grid-cols-[1fr_auto] gap-2 md:flex md:items-center"
        >
          {tab !== defaultTab && <input type="hidden" name="tab" value={tab} />}
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            placeholder="BBC no., location, department…"
            className={`min-h-11 w-full rounded-full border border-slate-300 bg-white px-4 py-1.5 text-base md:order-first md:min-h-0 md:w-56 md:px-3 md:text-sm ${
              filters.plants.length > 1 ? "col-span-2 -order-1" : ""
            }`}
          />
          {filters.plants.length > 1 && (
            <select
              name="plant"
              defaultValue={filters.plant}
              className="min-h-11 min-w-0 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-base md:min-h-0 md:text-sm"
            >
              <option value="">All plants</option>
              {filters.plants.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
          <button
            type="submit"
            className="min-h-11 rounded-full bg-blue-600 px-5 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-blue-700 active:bg-blue-800 md:min-h-0 md:px-4"
          >
            Search
          </button>
        </form>
      )}

      {search && (
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
          placeholder="Search BBC no., plant, location…"
          aria-label="Search my BBCs"
          className="mb-3 min-h-11 w-full rounded-full border border-slate-300 bg-white px-4 py-1.5 text-base md:min-h-0 md:max-w-sm md:px-3 md:text-sm"
        />
      )}

      {variant === "counts" ? (
        <div className="mb-4 grid grid-cols-3 gap-2 sm:max-w-md">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => choose(t)}
              aria-pressed={tab === t}
              className={`flex flex-col rounded-xl border px-4 py-3 text-left shadow-sm ${
                tab === t
                  ? "border-blue-300 bg-blue-50"
                  : "border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100"
              }`}
            >
              <span className={`text-xl font-semibold ${COUNT_TONES[t]}`}>
                {counts[t]}
              </span>
              <span className="text-xs text-slate-500">
                {t === "all" ? allLabel : TAB_LABELS[t]}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="mb-4 grid grid-cols-3 gap-1 rounded-full bg-slate-100 p-1 md:flex md:flex-wrap md:gap-2 md:bg-transparent md:p-0">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => choose(t)}
              aria-pressed={tab === t}
              className={`flex min-h-10 items-center justify-center rounded-full px-3 py-1.5 text-sm font-medium md:min-h-0 ${
                tab === t
                  ? "bg-blue-100 text-blue-800 shadow-sm md:shadow-none"
                  : "text-slate-600 active:bg-slate-200 md:border md:border-slate-200 md:bg-white md:hover:bg-slate-50"
              }`}
            >
              {t === "all" ? allLabel : TAB_LABELS[t]}
              <span className="ml-1 text-xs opacity-70">{counts[t]}</span>
            </button>
          ))}
        </div>
      )}

      <div
        ref={listRef}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className="min-h-40 touch-pan-y"
      >
        {shown.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 shadow-sm">
            {needle ? "Nothing found." : emptyText[tab]}
          </div>
        ) : (
          <>
            {/* Phone: slim rows; tap to see the rest. */}
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:hidden">
              {shown.map((r) => (
                <li key={r.id}>
                  <Link
                    href={popupHref(r.id)}
                    scroll={false}
                    onClick={markPopupOpenedFromList}
                    className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-slate-50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-slate-900">
                        {r.bbc_number}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {formatPosted(r.posted_at)}
                      </span>
                    </span>
                    {status(r)}
                    <OpenArrow />
                  </Link>
                </li>
              ))}
            </ul>

            {/* Wider screens: a table. */}
            <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">BBC no.</th>
                    <th className="px-4 py-3">Posted</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Related to</th>
                    <th className="px-4 py-3">Plant</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Location</th>
                    {withObserver && <th className="px-4 py-3">Observer</th>}
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shown.map((r) => (
                    <tr
                      key={r.id}
                      onClick={(e) => {
                        if ((e.target as Element).closest("a")) return;
                        markPopupOpenedFromList();
                        router.push(popupHref(r.id), { scroll: false });
                      }}
                      className="cursor-pointer hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 font-medium">
                        <Link
                          href={popupHref(r.id)}
                          scroll={false}
                          onClick={markPopupOpenedFromList}
                          className="text-blue-700 hover:underline"
                        >
                          {r.bbc_number}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {formatPosted(r.posted_at)}
                      </td>
                      <td className="px-4 py-3">
                        <CategoryTag
                          category={r.category}
                          colour={categoryColours[r.category]}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <RelatedToText relatedTo={r.related_to} />
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {r.site_name}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {r.department_name}
                      </td>
                      <td
                        className="max-w-48 truncate px-4 py-3 text-slate-600"
                        title={r.location}
                      >
                        {r.location}
                      </td>
                      {withObserver && (
                        <td className="px-4 py-3 text-slate-600">
                          {r.observer_name ?? (
                            <span className="text-slate-400">Hidden</span>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3">{status(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// The › on a phone row; "…" while the popup is loading.
function OpenArrow() {
  const { pending } = useLinkStatus();
  return (
    <span
      className="w-4 shrink-0 text-center text-slate-400"
      aria-hidden="true"
    >
      {pending ? "…" : "›"}
    </span>
  );
}
