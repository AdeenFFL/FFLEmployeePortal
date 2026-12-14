import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { SettingsBoard, type BoardContact } from "./settings-board";

// HSE Settings: per plant, who is HSE Manager and HSE Officer (they see the plant's BBCs and the
// observer), and per plant + department, who is the Head and DM (they get the BBC emails). The
// roles in HSE Roles & Permissions only open the screens; this decides which plant.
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
  const plants = units
    .filter((u) => u.type === "Site")
    .map(({ id, name }) => ({ id, name }));
  const departments = units
    .filter((u) => u.type === "Department")
    .map(({ id, name }) => ({ id, name }));

  const contacts: BoardContact[] = (contactsResult.data ?? []).map((c) => ({
    id: c.id,
    role: c.role,
    site_id: c.site_id,
    department_id: c.department_id,
    full_name: c.full_name,
    employee_code: c.employee_code,
    inactive: c.person_status !== "Active",
  }));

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
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 shadow-sm">
          No active plants. Add sites in Administration first.
        </div>
      ) : (
        <SettingsBoard
          plants={plants}
          departments={departments}
          contacts={contacts}
        />
      )}
    </div>
  );
}
