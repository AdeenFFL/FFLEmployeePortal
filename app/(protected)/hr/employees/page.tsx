import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { getCurrentUserNav } from "../../current-user";
import { EmployeesDirectory, type EmployeeRow } from "./employees-directory";

// HR's own view of everyone onboarded so far — one row per person, linked back to the IT
// onboarding request that brought them in (by person_id) where there is one. Separate from
// /admin/users: that screen is about who can sign in and with what role; this one is the HR
// employee record itself (designation, department, site, employment type, joining date).
export default async function HrEmployeesPage() {
  const supabase = await createClient();
  const [{ data, error }, { permissions }] = await Promise.all([supabase.rpc("hr_list_employees"), getCurrentUserNav()]);
  // The same keys as "/hr/onboarding" in lib/auth/route-permissions.ts.
  const granted = new Set(permissions);
  const canViewOnboarding = granted.has("hr.onboarding.create") || granted.has("it.onboarding.read");

  const rows: EmployeeRow[] = (data ?? []).map((e) => ({
    id: e.id,
    name: e.full_name,
    employeeCode: e.employee_code,
    designation: e.designation,
    department: e.department_name,
    site: e.site_name,
    employmentType: e.employment_type,
    dateOfJoining: e.date_of_joining,
    status: e.status as EmployeeRow["status"],
    personalEmail: e.personal_email,
    phone: e.phone,
    onboardingId: canViewOnboarding ? e.onboarding_request_id : null,
    onboardingNumber: e.onboarding_number,
    onboardingStatus: e.onboarding_status,
  }));

  return (
    <div className="py-6">
      <PageHeader title="Employees" description="Everyone onboarded so far, with their HR employee record." />
      {error ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600 shadow-sm">
          You don&apos;t have access to the employee directory.
        </div>
      ) : (
        <EmployeesDirectory employees={rows} />
      )}
    </div>
  );
}
