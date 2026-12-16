import { Suspense } from "react";
import { BbcCard, BbcCardSkeleton } from "../bbc/[id]/bbc-card";
import { BbcPopup } from "../_components/bbc-popup";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { daysSince } from "@/lib/hse/bbc";
import { categoryColours, getBbcOptions } from "@/lib/hse/options";
import { BbcList, type BbcListRow, type BbcTab } from "../_components/bbc-list";

// BBC Register: the BBCs of the plants where I am HSE Manager / Officer (HSE Settings);
// HSE Settings managers see every plant without the observer. Route gated by hse.bbc.register.
// Plant and search reload the page; the Open / Closed / All tabs switch in the browser.
export default async function BbcRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    plant?: string;
    q?: string;
    bbc?: string;
  }>;
}) {
  await requirePermission("hse.bbc.register");
  const params = await searchParams;
  const tab: BbcTab =
    params.tab === "closed" || params.tab === "all" ? params.tab : "open";
  const plant = params.plant ?? "";
  const q = (params.q ?? "").trim();
  const popupId =
    params.bbc && /^[0-9a-f-]{36}$/i.test(params.bbc) ? params.bbc : null;

  const supabase = await createClient();
  const [{ data, error }, { options }] = await Promise.all([
    supabase.schema("hse").rpc("list_bbc"),
    getBbcOptions(supabase),
  ]);
  const all = data ?? [];

  const plants = [
    ...new Map(all.map((r) => [r.site_id, r.site_name])).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1]));

  const needle = q.toLowerCase();
  const rows: BbcListRow[] = all
    .filter(
      (r) =>
        (!plant || r.site_id === plant) &&
        (!needle ||
          [
            r.bbc_number,
            r.location,
            r.department_name,
            r.category,
            r.related_to,
          ]
            .join(" ")
            .toLowerCase()
            .includes(needle)),
    )
    .map((r) => ({
      id: r.id,
      bbc_number: r.bbc_number,
      posted_at: r.posted_at,
      days: daysSince(r.posted_at),
      site_name: r.site_name,
      department_name: r.department_name,
      location: r.location,
      related_to: r.related_to,
      category: r.category,
      status: r.status,
      closed_by_observer: r.closed_by_observer,
      observer_name: r.observer_name,
    }));

  return (
    <div className="py-6">
      <h1 className="mb-4 text-base font-semibold text-slate-900">
        BBC Register
      </h1>

      {error ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error.message}
        </p>
      ) : all.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-600 shadow-sm">
          No BBCs yet.
        </div>
      ) : (
        <BbcList
          rows={rows}
          tabs={["open", "closed", "all"]}
          initialTab={tab}
          defaultTab="open"
          variant="segmented"
          showObserver
          categoryColours={categoryColours(options)}
          emptyText={{
            all: "Nothing here.",
            open: "Nothing here.",
            closed: "Nothing here.",
          }}
          filters={{ action: "/hse/register", plants, plant, q }}
        />
      )}
      {/* A BBC tapped in the list opens here as a popup. */}
      {popupId && (
        <BbcPopup key={popupId}>
          <Suspense fallback={<BbcCardSkeleton />}>
            <BbcCard id={popupId} variant="popup" />
          </Suspense>
        </BbcPopup>
      )}
    </div>
  );
}
