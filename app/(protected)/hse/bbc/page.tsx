import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { StatusPill } from "@/components/status-pill";
import { formatPosted } from "@/lib/hse/bbc";

// BBC home: New BBC, and the BBCs I posted (RLS on hse.bbc_observations returns only my own).
export default async function BbcHomePage() {
  await requirePermission("hse.bbc.post");
  const supabase = await createClient();

  const { data, error } = await supabase
    .schema("hse")
    .from("bbc_observations")
    .select(
      "id, bbc_number, posted_at, site_name, department_name, location, related_to, category, status, closed_by_observer",
    )
    .order("posted_at", { ascending: false })
    .limit(200);
  const rows = data ?? [];
  const openCount = rows.filter((r) => r.status === "Open").length;

  return (
    <div className="py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-base font-semibold text-slate-900">My BBCs</h1>
          {rows.length > 0 && (
            <span className="text-xs text-slate-500">
              {rows.length} posted · {openCount} open
            </span>
          )}
        </div>
        <Link
          href="/hse/bbc/new"
          className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
        >
          <span aria-hidden="true">＋</span> New BBC
        </Link>
      </div>

      {error ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error.message}
        </p>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
          <span className="text-3xl" aria-hidden="true">
            👀
          </span>
          <p className="text-sm text-slate-600">
            Seen something unsafe? Post your first BBC.
          </p>
        </div>
      ) : (
        <>
          {/* Phone: cards. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/hse/bbc/${r.id}`}
                  className="block rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm hover:bg-slate-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">
                      {r.bbc_number}
                    </span>
                    <StatusPill
                      label={r.status}
                      tone={r.status === "Open" ? "warning" : "positive"}
                    />
                  </div>
                  <p className="mt-1 text-slate-700">
                    {r.category} · {r.related_to}
                  </p>
                  <p className="text-xs text-slate-500">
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
                    <td className="px-4 py-3 text-slate-600">
                      {formatPosted(r.posted_at)}
                    </td>
                    <td className="px-4 py-3">{r.category}</td>
                    <td className="px-4 py-3">{r.related_to}</td>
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
                      <StatusPill
                        label={r.status}
                        tone={r.status === "Open" ? "warning" : "positive"}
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
    </div>
  );
}
