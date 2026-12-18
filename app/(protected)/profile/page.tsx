import Link from "next/link";
import { requireActiveUser } from "@/lib/auth/require-user";
import { updateOwnBiodata, changeOwnPassword } from "./actions";
import { OffboardingCard } from "../hr/clearance/offboarding-card";
import { PersonCard } from "../_components/person-card";

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString();
}

const inputClass =
  "rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500";
const sectionClass = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6";
const headingClass = "text-sm font-semibold uppercase tracking-wide text-slate-500";

// One label/value pair: side by side in a list on phones, a grid cell on laptops.
function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 sm:block sm:py-0">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium text-slate-800 sm:text-left">
        {value}
      </dd>
    </div>
  );
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  const { edit } = await searchParams;
  const { supabase, personId } = await requireActiveUser();

  // Explicit FK hints (companies!persons_company_id_fkey, not just companies(...)) so PostgREST
  // never has to auto-discover which relationship to embed — a stale schema cache (e.g. right
  // after a raw DDL change outside the normal migration flow) can otherwise report "more than
  // one relationship was found" even when only one FK actually exists.
  const { data: profile, error: profileError } = await supabase
    .from("persons")
    .select(
      "*, companies!persons_company_id_fkey(name), org_units!persons_site_id_fkey(name)",
    )
    .eq("id", personId)
    .single();

  // requireActiveUser() above already confirmed this exact person's row is Active via its own
  // query on the same session, so a failure here should never be a genuinely missing row — swallowing
  // the real Supabase/PostgREST error (RLS denial, embed failure, etc.) behind a generic message
  // made this unnecessarily hard to diagnose the one time it did happen. Surface it instead.
  if (!profile) {
    throw new Error(profileError ? `Could not load your profile: ${profileError.message}` : "Profile not found.");
  }

  const [{ data: account }, { data: department }] = await Promise.all([
    supabase.from("user_accounts").select("email, auth_method").eq("person_id", personId).single(),
    profile.department_id
      ? supabase.from("org_units").select("name").eq("id", profile.department_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const name = profile.full_name ?? account?.email ?? "";
  const editingPersonal = edit === "personal";

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 py-4 md:gap-6 md:py-6">
      <h1 className="text-xl font-bold text-slate-900 md:text-2xl">My Profile</h1>

      <PersonCard
        name={name}
        designation={profile.designation}
        code={profile.employee_code}
        department={department?.name}
        site={profile.org_units?.name}
      />

      <section className={sectionClass}>
        <div className="mb-2 flex items-center justify-between sm:mb-4">
          <h2 className={headingClass}>Personal Information</h2>
          {!editingPersonal && (
            <Link
              href="/profile?edit=personal"
              className="rounded-full px-3 py-1 text-sm font-medium text-blue-600 hover:bg-blue-50"
            >
              Edit
            </Link>
          )}
        </div>

        {editingPersonal ? (
          <form action={updateOwnBiodata} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-slate-700">Name</span>
              <input name="display_name" defaultValue={profile.full_name ?? ""} className={inputClass} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-slate-700">CNIC</span>
              <input name="cnic" defaultValue={profile.cnic ?? ""} className={inputClass} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-slate-700">Date of Birth</span>
              <input
                name="date_of_birth"
                type="date"
                defaultValue={profile.date_of_birth ?? ""}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-slate-700">Address</span>
              <input name="address" defaultValue={profile.address ?? ""} className={inputClass} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-slate-700">Emergency Contact Name</span>
              <input
                name="emergency_contact_name"
                defaultValue={profile.emergency_contact_name ?? ""}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-slate-700">Emergency Contact Phone</span>
              <input
                name="emergency_contact_phone"
                type="tel"
                defaultValue={profile.emergency_contact_phone ?? ""}
                className={inputClass}
              />
            </label>
            <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row">
              <Link
                href="/profile"
                className="rounded-full border border-slate-300 px-5 py-2.5 text-center text-sm font-medium text-slate-700 hover:bg-slate-50 sm:py-2"
              >
                Cancel
              </Link>
              <button
                type="submit"
                className="rounded-full bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 sm:order-first sm:py-2"
              >
                Save
              </button>
            </div>
          </form>
        ) : (
          <dl className="divide-y divide-slate-100 text-sm sm:grid sm:grid-cols-3 sm:gap-4 sm:divide-y-0">
            <Field label="Name" value={profile.full_name ?? "—"} />
            <Field label="CNIC" value={profile.cnic ?? "—"} />
            <Field label="Date of Birth" value={formatDate(profile.date_of_birth)} />
            <Field label="Address" value={profile.address ?? "—"} />
            <Field label="Emergency Contact Name" value={profile.emergency_contact_name ?? "—"} />
            <Field label="Emergency Contact Phone" value={profile.emergency_contact_phone ?? "—"} />
          </dl>
        )}
      </section>

      <section className={sectionClass}>
        <h2 className={`mb-2 sm:mb-4 ${headingClass}`}>Employment Information</h2>
        <dl className="divide-y divide-slate-100 text-sm sm:grid sm:grid-cols-3 sm:gap-4 sm:divide-y-0">
          <Field label="Employee ID" value={profile.employee_code ?? "—"} />
          <Field label="Company" value={profile.companies?.name ?? "—"} />
          <Field label="Designation" value={profile.designation ?? "—"} />
          <Field label="Department" value={department?.name ?? "—"} />
          <Field label="Site" value={profile.org_units?.name ?? "—"} />
          <Field label="Date of Joining" value={formatDate(profile.date_of_joining)} />
        </dl>
      </section>

      {account?.auth_method === "password" && (
        <section className={sectionClass}>
          <h2 className={`mb-4 ${headingClass}`}>Change Password</h2>
          <form action={changeOwnPassword} className="flex flex-col gap-4 sm:max-w-md">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-slate-700">New Password</span>
              <input
                name="new_password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-slate-700">Confirm New Password</span>
              <input
                name="confirm_password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                className={inputClass}
              />
            </label>
            <button
              type="submit"
              className="rounded-full bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 sm:w-fit sm:py-2"
            >
              Update Password
            </button>
          </form>
        </section>
      )}
      <OffboardingCard personId={personId} siteId={profile.site_id} departmentId={profile.department_id} />
    </div>
  );
}
