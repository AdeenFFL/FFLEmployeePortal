import { createClient } from "@/lib/supabase/server";
import { listOpenAssignments } from "@/lib/it/assets";
import { formatDateTime } from "@/lib/it/tickets";
import { cardClass } from "../_components/ticket-ui";
import { formatDate } from "../inventory/asset-status";
import { AcknowledgeButton } from "./acknowledge-button";

// INV-05 — assets the signed-in employee currently holds. Any module:it holder; RLS
// (talha_it_0004) limits the rows to their own open assignments and the assets on them.
// Phones: one card per asset. Laptops: a table.
export default async function MyAssetsPage() {
  const supabase = await createClient();
  const { data: personId } = await supabase.rpc("current_person_id");

  const assignments = personId ? await listOpenAssignments(supabase, personId) : [];

  return (
    <div className="py-4 md:py-6">
      <h1 className="mb-4 text-xl font-bold text-slate-900 md:mb-6 md:text-2xl">My Assets</h1>

      {assignments.length === 0 ? (
        <div className={`${cardClass} p-8 text-center text-sm text-slate-500`}>
          You have no IT assets assigned to you.
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-3 md:hidden">
            {assignments.map((a) => {
              const model = [a.assets?.manufacturer, a.assets?.model_number]
                .filter(Boolean)
                .join(" · ");
              return (
                <li
                  key={a.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">
                        {a.assets?.asset_name ?? "—"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {a.assets?.asset_types?.name ?? "—"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-0.5 font-mono text-xs text-blue-700">
                      {a.assets?.asset_tag ?? "—"}
                    </span>
                  </div>
                  <dl className="mt-3 divide-y divide-slate-100 rounded-xl bg-slate-50 px-3 text-sm">
                    {[
                      ["Model", model || "—"],
                      ["Serial no.", a.assets?.serial_number ?? "—"],
                      ["Assigned", formatDate(a.assigned_date)],
                      ["Condition", a.assigned_condition ?? "—"],
                    ].map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-4 py-2">
                        <dt className="text-slate-500">{label}</dt>
                        <dd className="min-w-0 break-words text-right font-medium text-slate-800">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {a.remarks && <p className="mt-2 text-xs text-slate-500">{a.remarks}</p>}
                  {a.acknowledged_at ? (
                    <p className="mt-3 text-sm text-emerald-700">
                      Acknowledged {formatDateTime(a.acknowledged_at)}
                    </p>
                  ) : (
                    <AcknowledgeButton assignmentId={a.id} className="mt-3" />
                  )}
                </li>
              );
            })}
          </ul>

          <div className={`${cardClass} hidden overflow-x-auto md:block`}>
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tag</th>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Serial number</th>
                  <th className="px-4 py-3">Assigned</th>
                  <th className="px-4 py-3">Condition</th>
                  <th className="px-4 py-3">Handover</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignments.map((a) => (
                  <tr key={a.id} className="align-top">
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {a.assets?.asset_tag ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-900">
                      {a.assets?.asset_name ?? "—"}
                      {a.remarks && <p className="mt-1 text-xs text-slate-500">{a.remarks}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {[a.assets?.manufacturer, a.assets?.model_number]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {a.assets?.asset_types?.name ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {a.assets?.serial_number ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{formatDate(a.assigned_date)}</td>
                    <td className="px-4 py-3 text-slate-700">{a.assigned_condition ?? "—"}</td>
                    <td className="px-4 py-3">
                      {a.acknowledged_at ? (
                        <span className="text-xs text-emerald-700">
                          Acknowledged {formatDateTime(a.acknowledged_at)}
                        </span>
                      ) : (
                        <AcknowledgeButton assignmentId={a.id} />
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
