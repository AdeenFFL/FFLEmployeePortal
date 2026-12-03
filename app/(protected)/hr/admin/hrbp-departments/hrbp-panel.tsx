"use client";

import { useState, useTransition } from "react";
import { XIcon } from "@/components/icons";
import {
  assignHrbp,
  removeHrbp,
  searchHrbpCandidates,
  type ActionResult,
  type HrbpCandidate,
} from "./actions";
import { LIVE_SEARCH_MIN, useLiveSearch } from "../../clearance/use-live-search";

export type DepartmentHrbp = {
  person_id: string;
  full_name: string;
  employee_code: string | null;
  designation: string | null;
};

const inputClass =
  "rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500";

// Opened from local state (not a URL param), same recipe as the Clearance Signers panel: the
// search text never goes into the URL, and revalidatePath refreshes the page's own props after
// each change while this panel stays open.
export function HrbpPanel({
  departmentId,
  departmentName,
  hrbps,
}: {
  departmentId: string;
  departmentName: string;
  hrbps: DepartmentHrbp[];
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [isPending, startTransition] = useTransition();
  const { results, error: searchError, searching, tooShort } = useLiveSearch<HrbpCandidate>(
    query,
    searchHrbpCandidates,
  );

  function run(action: () => Promise<ActionResult>, onSuccess?: () => void) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.error) setError(result.error);
        else onSuccess?.();
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  function close() {
    setOpen(false);
    setError(null);
    setQuery("");
  }

  const hrbpPersonIds = new Set(hrbps.map((h) => h.person_id));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
      >
        Manage
      </button>

      {open && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={close} />
          <div className="relative w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl max-h-[85vh]">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">HRBP</h2>
                <p className="text-sm text-slate-500">{departmentName}</p>
              </div>
              <button type="button" onClick={close} aria-label="Close" className="text-slate-400 hover:text-slate-600">
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            {error && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Current HRBPs</h3>
            {hrbps.length === 0 ? (
              <p className="mb-6 text-sm text-amber-700">No HRBP assigned yet.</p>
            ) : (
              <ul className="mb-6 divide-y divide-slate-100 rounded-xl border border-slate-200">
                {hrbps.map((h) => (
                  <li key={h.person_id} className="flex items-start justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{h.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {[h.employee_code, h.designation].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => run(() => removeHrbp(departmentId, h.person_id))}
                      className="shrink-0 rounded-full border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Assign an HRBP</h3>
            <div className="mb-3 flex flex-col gap-1">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a name or employee code"
                aria-label="Search people"
                className={inputClass}
              />
              {tooShort && <p className="text-xs text-slate-400">Type at least {LIVE_SEARCH_MIN} letters.</p>}
              {searching && <p className="text-xs text-slate-400">Searching…</p>}
            </div>
            {searchError && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{searchError}</p>}

            {results && results.length === 0 && <p className="text-sm text-slate-400">No active employee matches.</p>}
            {results && results.length > 0 && (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {results.map((p) => (
                  <li key={p.person_id} className="flex items-start justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{p.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {[p.employee_code, p.designation].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {hrbpPersonIds.has(p.person_id) ? (
                      <span className="shrink-0 text-xs text-slate-400">Already an HRBP</span>
                    ) : (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          run(
                            () => assignHrbp(departmentId, p.person_id),
                            () => setQuery(""),
                          )
                        }
                        className="shrink-0 rounded-full bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        Add
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}
