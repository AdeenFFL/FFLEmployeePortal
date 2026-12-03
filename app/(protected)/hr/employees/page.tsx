import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { EmployeesDirectory, type EmployeeRow } from "./employees-directory";

// HR's own view of everyone onboarded so far — one row per person, linked back to the IT
// onboarding request that brought them in (by person_id) where there is one. Separate from
// /admin/users: that screen is about who can sign in and with what role; this one is the HR
// employee record itself (designation, department, site, employment type, joining date).
export default async function HrEmployeesPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("hr_list_employees");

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
    onboardingId: e.onboarding_request_id,
    onboardingNumber: e.onboarding_number,
    onboardingStatus: e.onboarding_status,
  }));

  return (
    <div className="py-6">
      <PageHeader
        title="Employees"
        description="Everyone onboarded so far, linked to their IT onboarding request by employee ID."
      />
      {error ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-8 text-sm text-slate-500 shadow-sm">
          You don't have access to the employee directory.
        </div>
      ) : (
        <EmployeesDirectory employees={rows} />
      )}
    </div>
  );
}
