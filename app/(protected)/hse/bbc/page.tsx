import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { formatPosted } from "@/lib/hse/bbc";
import {
  BbcStatusTag,
  CategoryTag,
  CountCard,
  RelatedToText,
} from "../_components/hse-ui";

// BBC home: New BBC, and the BBCs I posted (RLS on hse.bbc_observations returns only my own).
// The count cards double as tabs: All / Open / Closed.
export default async function BbcHomePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requirePermission("hse.bbc.post");
  const { tab: tabParam } = await searchParams;
  const tab = tabParam === "open" || tabParam === "closed" ? tabParam : "all";

  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("hse")
    .from("bbc_observations")
    .select(
      "id, bbc_number, posted_at, site_name, department_name, location, related_to, category, status, closed_by_observer",
    )
    .order("posted_at", { ascending: false })
    .limit(200);
  const all = data ?? [];
  const openCount = all.filter((r) => r.status === "Open").length;
  const rows = all.filter(
    (r) =>
      tab === "all" ||
      (tab === "open" ? r.status === "Open" : r.status === "Closed"),
  );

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
        <>
          <div className="mb-4 grid grid-cols-3 gap-2 sm:max-w-md">
            <CountCard
              label="Posted"
              value={all.length}
              href="/hse/bbc"
              active={tab === "all"}
            />
            <CountCard
              label="Open"
              value={openCount}
              tone="amber"
              href="/hse/bbc?tab=open"
              active={tab === "open"}
            />
            <CountCard
              label="Closed"
              value={all.length - openCount}
              tone="emerald"
              href="/hse/bbc?tab=closed"
              active={tab === "closed"}
            />
          </div>

          {rows.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 shadow-sm">
              {tab === "open" ? "No open BBCs." : "No closed BBCs yet."}
            </div>
          ) : (
            <>
              {/* Phone: cards. */}
              <ul className="flex flex-col gap-2 md:hidden">
                {rows.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/hse/bbc/${r.id}`}
                      className="block rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm shadow-sm hover:bg-slate-50 active:bg-slate-100"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900">
                          {r.bbc_number}
                        </span>
                        <BbcStatusTag
                          status={r.status}
                          postedAt={r.posted_at}
                        />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                        <CategoryTag category={r.category} />
                        <RelatedToText relatedTo={r.related_to} />
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500">
                        {r.site_name} · {r.department_name} · {r.location}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {formatPosted(r.posted_at)}
                      </p>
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
                      <th className="px-4 py-3">Plant · Department</th>
                      <th className="px-4 py-3">Location</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium">
                          <Link
                            href={`/hse/bbc/${r.id}`}
                            className="text-blue-700 hover:underline"
                          >
                            {r.bbc_number}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                          {formatPosted(r.posted_at)}
                        </td>
                        <td className="px-4 py-3">
                          <CategoryTag category={r.category} />
                        </td>
                        <td className="px-4 py-3">
                          <RelatedToText relatedTo={r.related_to} />
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {r.site_name} · {r.department_name}
                        </td>
                        <td
                          className="max-w-48 truncate px-4 py-3 text-slate-600"
                          title={r.location}
                        >
                          {r.location}
                        </td>
                        <td className="px-4 py-3">
                          <BbcStatusTag
                            status={r.status}
                            postedAt={r.posted_at}
                          />
                          {r.closed_by_observer && (
                            <span className="ml-1 text-xs text-slate-400">
                              by you
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
