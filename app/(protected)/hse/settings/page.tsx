import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { HSE_CONTACT_ROLES } from "@/lib/hse/bbc";
import type { HseContactRole } from "@/types/database";
import { ContactCell, type CellContact } from "./contact-cell";

// HSE Settings: per plant, who is HSE Manager and HSE Officer (they see the plant's BBCs and the
// observer), and per plant + department, who is the Head and DM (they get the BBC emails). The
// roles in Roles & Permissions only open the screens; this decides which plant.
export default async function HseSettingsPage() {
  await requirePermission("hse.settings.manage");
  const supabase = await createClient();
  const hse = supabase.schema("hse");

  const [unitsResult, contactsResult] = await Promise.all([
    hse.rpc("list_units"),
    hse.rpc("list_contacts"),
  ]);
  const loadError = unitsResult.error ?? contactsResult.error;
  const units = unitsResult.data ?? [];
  const plants = units.filter((u) => u.type === "Site");
  const departments = units.filter((u) => u.type === "Department");

  // "role:site:department" -> the people set there.
  const byCell = new Map<string, CellContact[]>();
  for (const c of contactsResult.data ?? []) {
    const key = `${c.role}:${c.site_id}:${c.department_id ?? ""}`;
    const list = byCell.get(key) ?? [];
    list.push({
      id: c.id,
      full_name: c.full_name,
      employee_code: c.employee_code,
      inactive: c.person_status !== "Active",
    });
    byCell.set(key, list);
  }
  const cell = (
    role: HseContactRole,
    siteId: string,
    departmentId: string | null,
  ) => byCell.get(`${role}:${siteId}:${departmentId ?? ""}`) ?? [];

  return (
    <div className="py-6">
      <h1 className="mb-4 text-base font-semibold text-slate-900">
        HSE Settings
      </h1>

      {loadError ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError.message}
        </p>
      ) : plants.length === 0 ? (
        <p className="text-sm text-slate-500">
          No active plants. Add sites in Administration first.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {plants.map((plant) => {
            const managers = cell("hse_manager", plant.id, null);
            const deptsSet = departments.filter(
              (d) =>
                cell("dept_head", plant.id, d.id).length +
                  cell("dept_dm", plant.id, d.id).length >
                0,
            ).length;
            return (
              <details
                key={plant.id}
                className="group rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2">
                    <span className="text-slate-400 transition-transform group-open:rotate-90">
                      ▸
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {plant.name}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-xs">
                    {managers.length === 0 ? (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                        No HSE Manager
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        HSE Manager:{" "}
                        {managers.map((m) => m.full_name).join(", ")}
                      </span>
                    )}
                    <span className="text-slate-400">
                      · {deptsSet}/{departments.length} departments set
                    </span>
                  </span>
                </summary>

                <div className="flex flex-col gap-4 border-t border-slate-100 px-4 py-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {(["hse_manager", "hse_officer"] as const).map((role) => (
                      <div key={role} className="flex flex-col gap-1.5">
                        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
                          {HSE_CONTACT_ROLES[role]}
                        </span>
                        <ContactCell
                          role={role}
                          roleLabel={HSE_CONTACT_ROLES[role]}
                          siteId={plant.id}
                          departmentId={null}
                          contacts={cell(role, plant.id, null)}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="rounded-lg border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Department</th>
                          <th className="px-3 py-2">
                            {HSE_CONTACT_ROLES.dept_head}
                          </th>
                          <th className="px-3 py-2">
                            {HSE_CONTACT_ROLES.dept_dm}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {departments.map((d) => (
                          <tr key={d.id} className="align-top">
                            <td className="px-3 py-2 font-medium text-slate-800">
                              {d.name}
                            </td>
                            {(["dept_head", "dept_dm"] as const).map((role) => (
                              <td key={role} className="px-3 py-2">
                                <ContactCell
                                  role={role}
                                  roleLabel={HSE_CONTACT_ROLES[role]}
                                  siteId={plant.id}
                                  departmentId={d.id}
                                  contacts={cell(role, plant.id, d.id)}
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
