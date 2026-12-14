import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { StatusPill } from "@/components/status-pill";
import { daysSince, formatPosted, openForText } from "@/lib/hse/bbc";

// BBC Register: the BBCs of the plants where I am HSE Manager / Officer (HSE Settings);
// HSE Settings managers see every plant without the observer. Route gated by hse.bbc.register.
const TABS = [
  { key: "open", label: "Open" },
  { key: "closed", label: "Closed" },
  { key: "all", label: "All" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export default async function BbcRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; plant?: string; q?: string }>;
}) {
  await requirePermission("hse.bbc.register");
  const params = await searchParams;
  const tab: TabKey =
    params.tab === "closed" || params.tab === "all" ? params.tab : "open";
  const plant = params.plant ?? "";
  const q = (params.q ?? "").trim();

  const supabase = await createClient();
  const { data, error } = await supabase.schema("hse").rpc("list_bbc");
  const all = data ?? [];

  const plants = [
    ...new Map(all.map((r) => [r.site_id, r.site_name])).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1]));

  // Plant and search first; the tab counts follow them.
  const needle = q.toLowerCase();
  const filtered = all.filter(
    (r) =>
      (!plant || r.site_id === plant) &&
      (!needle ||
        [r.bbc_number, r.location, r.department_name, r.category, r.related_to]
          .join(" ")
          .toLowerCase()
          .includes(needle)),
  );
  const counts = {
    open: filtered.filter((r) => r.status === "Open").length,
    closed: filtered.filter((r) => r.status === "Closed").length,
    all: filtered.length,
  };
  const rows = filtered.filter(
    (r) =>
      tab === "all" ||
      (tab === "open" ? r.status === "Open" : r.status === "Closed"),
  );
  const showObserver = rows.some((r) => r.observer_name);

  function tabHref(key: TabKey) {
    const sp = new URLSearchParams();
    if (key !== "open") sp.set("tab", key);
    if (plant) sp.set("plant", plant);
    if (q) sp.set("q", q);
    const s = sp.toString();
    return s ? `/hse/register?${s}` : "/hse/register";
  }

  return (
    <div className="py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-base font-semibold text-slate-900">BBC Register</h1>
        <form
          action="/hse/register"
          className="flex flex-wrap items-center gap-2"
        >
          {tab !== "open" && <input type="hidden" name="tab" value={tab} />}
          {plants.length > 1 && (
            <select
              name="plant"
              defaultValue={plant}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">All plants</option>
              {plants.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="BBC no., location, department…"
            className="w-56 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            className="rounded-full bg-blue-600 px-4 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
          >
            Search
          </button>
        </form>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={tabHref(t.key)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              tab === t.key
                ? "bg-blue-100 text-blue-800"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}{" "}
            <span className="ml-0.5 text-xs opacity-70">{counts[t.key]}</span>
          </Link>
        ))}
      </div>

      {error ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error.message}
        </p>
      ) : all.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
          <span className="text-3xl" aria-hidden="true">
            📋
          </span>
          <p className="text-sm text-slate-600">
            No BBCs yet for your plants. If you expected some, check in HSE
            Settings that you are set as HSE Manager or Officer of your plant.
          </p>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 shadow-sm">
          Nothing here.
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
                    <StatusCell
                      status={r.status}
                      postedAt={r.posted_at}
                      byObserver={r.closed_by_observer}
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
                    {r.observer_name && ` · ${r.observer_name}`}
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
                  {showObserver && <th className="px-4 py-3">Observer</th>}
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
                    {showObserver && (
                      <td className="px-4 py-3 text-slate-600">
                        {r.observer_name ?? (
                          <span className="text-slate-400">Hidden</span>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <StatusCell
                        status={r.status}
                        postedAt={r.posted_at}
                        byObserver={r.closed_by_observer}
                      />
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

function StatusCell({
  status,
  postedAt,
  byObserver,
}: {
  status: string;
  postedAt: string;
  byObserver: boolean;
}) {
  if (status === "Closed") {
    return (
      <span className="inline-flex items-center gap-1">
        <StatusPill label="Closed" tone="positive" />
        {byObserver && (
          <span className="text-xs text-slate-400">by observer</span>
        )}
      </span>
    );
  }
  // Open more than 7 days: red, so old ones stand out.
  const old = daysSince(postedAt) > 7;
  return (
    <span className="inline-flex items-center gap-1.5">
      <StatusPill label="Open" tone="warning" />
      <span
        className={`text-xs ${old ? "font-medium text-red-600" : "text-slate-400"}`}
      >
        {openForText(postedAt)}
      </span>
    </span>
  );
}
