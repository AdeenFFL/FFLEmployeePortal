import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { HrbpPanel, type DepartmentHrbp } from "./hrbp-panel";

// Who is the HRBP (HR Business Partner) for each department — gated on hr.hrbp.manage, its own
// permission (not a role named "HRBP" anywhere in this code; see lib/auth/require-permission.ts).
// Everything here goes through hr.hrbp_list_departments()/hrbp_list_assignments(): persons and
// org_units are both admin-only under their own RLS, same reasoning as Clearance Signers.
export default async function HrbpDepartmentsPage() {
  const supabase = await createClient();
  const hr = supabase.schema("hr");

  const [departmentsResult, assignmentsResult] = await Promise.all([
    hr.rpc("hrbp_list_departments"),
    hr.rpc("hrbp_list_assignments"),
  ]);

  const loadError = departmentsResult.error ?? assignmentsResult.error;
  if (loadError) {
    return (
      <div className="py-6">
        <PageHeader title="HRBP Assignments" />
        <div className="rounded-2xl border border-slate-100 bg-white p-8 text-sm text-slate-500 shadow-sm">
          You don't have access to HRBP assignments.
        </div>
      </div>
    );
  }

  const departments = departmentsResult.data ?? [];
  const assignments = assignmentsResult.data ?? [];

  const hrbpsByDepartment = new Map<string, DepartmentHrbp[]>();
  for (const a of assignments) {
    const list = hrbpsByDepartment.get(a.department_id) ?? [];
    list.push({
      person_id: a.person_id,
      full_name: a.full_name,
      employee_code: a.employee_code,
      designation: a.designation,
    });
    hrbpsByDepartment.set(a.department_id, list);
  }

  const missing = departments.filter((d) => !(hrbpsByDepartment.get(d.id) ?? []).length);

  return (
    <div className="py-6">
      <PageHeader
        title="HRBP Assignments"
        description="Who is the HR Business Partner for each department — they read and reply to that department's anonymous feedback."
      />

      {missing.length === 0 ? (
        <p className="mb-6 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Every department has an HRBP.
        </p>
      ) : (
        <p className="mb-6 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No HRBP yet: {missing.map((d) => d.name).join(", ")}.
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs font-medium text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">Department</th>
                <th className="px-4 py-3 font-medium">HRBP</th>
                <th className="px-4 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {departments.map((d) => {
                const hrbps = hrbpsByDepartment.get(d.id) ?? [];
                return (
                  <tr key={d.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-medium text-slate-900">{d.name}</td>
                    <td className="px-4 py-3">
                      {hrbps.length === 0 ? (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                          None assigned
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {hrbps.map((h) => (
                            <span
                              key={h.person_id}
                              className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
                            >
                              {h.full_name}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <HrbpPanel departmentId={d.id} departmentName={d.name} hrbps={hrbps} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {departments.length === 0 && (
          <p className="px-6 py-14 text-center text-sm text-slate-400">No active departments yet.</p>
        )}
      </div>
    </div>
  );
}
