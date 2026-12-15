"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { HseContactRole } from "@/types/database";
import {
  addHseContact,
  removeHseContact,
  searchHsePeople,
  type HsePerson,
} from "./actions";

export type CellContact = {
  id: string;
  full_name: string;
  employee_code: string | null;
  inactive: boolean;
};

// The people set for one role at one plant (or plant + department): name chips with ✕, and
// "+ Add" opening a live people search. Errors show inline under the cell.
export function ContactCell({
  role,
  roleLabel,
  siteId,
  departmentId,
  contacts,
}: {
  role: HseContactRole;
  roleLabel: string;
  siteId: string;
  departmentId: string | null;
  contacts: CellContact[];
}) {
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<HsePerson[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const boxRef = useRef<HTMLDivElement>(null);

  const term = query.trim();
  const active = adding && term.length >= 2;

  // Search as you type (after a short pause).
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const r = await searchHsePeople(term);
        if (!cancelled) {
          setResults(r.people);
          setError(r.error);
        }
      } catch {
        if (!cancelled) setError("Search failed. Please try again.");
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, term]);

  // Close the search on a click outside.
  useEffect(() => {
    if (!adding) return;
    function onDown(e: PointerEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node))
        setAdding(false);
    }
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [adding]);

  function run(
    fn: () => Promise<{ error: string | null }>,
    after?: () => void,
  ) {
    setError(null);
    startTransition(async () => {
      try {
        const r = await fn();
        if (r.error) setError(r.error);
        else after?.();
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <div ref={boxRef} className="relative flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {contacts.map((c) => (
          <span
            key={c.id}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              c.inactive
                ? "bg-amber-50 text-amber-800"
                : "bg-blue-50 text-blue-800"
            }`}
            title={
              c.inactive
                ? "Not an active employee"
                : (c.employee_code ?? undefined)
            }
          >
            {c.full_name}
            <button
              type="button"
              disabled={isPending}
              onClick={() => run(() => removeHseContact(c.id))}
              aria-label={`Remove ${c.full_name} as ${roleLabel}`}
              className="-my-1 -mr-1 px-1.5 py-1 text-slate-400 hover:text-red-600 disabled:opacity-50"
            >
              ✕
            </button>
          </span>
        ))}
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            setAdding((a) => !a);
            setQuery("");
            setResults([]);
          }}
          className="rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50 md:px-2.5 md:py-0.5"
        >
          + Add
        </button>
      </div>

      {adding && (
        <div className="absolute right-0 top-full z-20 mt-1 w-72 max-w-[calc(100vw-2.5rem)] rounded-xl md:left-0 md:right-auto border border-slate-200 bg-white p-2 shadow-lg">
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setAdding(false);
            }}
            placeholder={`${roleLabel}: name or code`}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-base md:text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          {active && (
            <ul className="mt-1 max-h-56 overflow-y-auto text-sm">
              {searching && results.length === 0 ? (
                <li className="px-2 py-1.5 text-slate-400">Searching…</li>
              ) : results.length === 0 ? (
                <li className="px-2 py-1.5 text-slate-400">
                  No active employees match.
                </li>
              ) : (
                results.map((p) => (
                  <li key={p.person_id}>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        run(
                          () =>
                            addHseContact(
                              role,
                              siteId,
                              departmentId,
                              p.person_id,
                            ),
                          () => setAdding(false),
                        )
                      }
                      className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-slate-50 disabled:opacity-50"
                    >
                      <span className="text-slate-900">{p.full_name}</span>
                      <span className="block text-xs text-slate-500">
                        {[p.employee_code, p.designation]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}

      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
