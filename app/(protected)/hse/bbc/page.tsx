import Link from "next/link";
import { Suspense } from "react";
import { BbcCard, BbcCardSkeleton } from "./[id]/bbc-card";
import { BbcPopup } from "../_components/bbc-popup";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { daysSince } from "@/lib/hse/bbc";
import { categoryColours, getBbcOptions } from "@/lib/hse/options";
import { BbcList, type BbcListRow } from "../_components/bbc-list";

// BBC home: New BBC, and the BBCs I posted (RLS on hse.bbc_observations returns only my own).
// The count cards double as tabs: All / Open / Closed (switched in the browser, bbc-list.tsx).
export default async function BbcHomePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; bbc?: string }>;
}) {
  await requirePermission("hse.bbc.post");
  const { tab: tabParam, bbc } = await searchParams;
  const popupId = bbc && /^[0-9a-f-]{36}$/i.test(bbc) ? bbc : null;
  const tab = tabParam === "open" || tabParam === "closed" ? tabParam : "all";

  const supabase = await createClient();
  const [{ data, error }, { options }] = await Promise.all([
    supabase
      .schema("hse")
      .from("bbc_observations")
      .select(
        "id, bbc_number, posted_at, site_name, department_name, location, related_to, category, status, closed_by_observer",
      )
      .order("posted_at", { ascending: false })
      .limit(200),
    getBbcOptions(supabase),
  ]);
  const all = data ?? [];
  const rows: BbcListRow[] = all.map((r) => ({
    ...r,
    days: daysSince(r.posted_at),
  }));

  return (
    <div className="py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-base font-semibold text-slate-900">My BBCs</h1>
        <Link
          href="/hse/bbc/new"
          className="hidden items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 md:inline-flex"
        >
          <span aria-hidden="true">＋</span> New BBC
        </Link>
      </div>

      {error ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error.message}
        </p>
      ) : all.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
          <p className="text-sm text-slate-600">No BBCs yet.</p>
          <Link
            href="/hse/bbc/new"
            className="flex min-h-11 items-center rounded-full bg-blue-600 px-5 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 active:bg-blue-800"
          >
            ＋ New BBC
          </Link>
        </div>
      ) : (
        <BbcList
          rows={rows}
          tabs={["all", "open", "closed"]}
          initialTab={tab}
          defaultTab="all"
          variant="counts"
          allLabel="Posted"
          closedByText="by you"
          search
          categoryColours={categoryColours(options)}
          emptyText={{
            all: "No BBCs yet.",
            open: "No open BBCs.",
            closed: "No closed BBCs yet.",
          }}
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
