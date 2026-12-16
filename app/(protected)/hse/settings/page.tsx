import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { getBbcOptions } from "@/lib/hse/options";
import { SettingsBoard, type BoardContact } from "./settings-board";
import { OptionsBoard } from "./options-board";

// HSE Settings: per plant, who is HSE Manager and HSE Officer (they see the plant's BBCs and the
// observer), and per plant + department, who is the Head and DM (they get the BBC emails). The
// roles in HSE Roles & Permissions only open the screens; this decides which plant.
// Second tab (?tab=options): the Related to / Category lists of the New BBC form.
export default async function HseSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requirePermission("hse.settings.manage");
  const { tab: tabParam } = await searchParams;
  const tab = tabParam === "options" ? "options" : "plants";
  const supabase = await createClient();
  const hse = supabase.schema("hse");

  const tabs = (
    <div className="mb-4 flex gap-2">
      {(
        [
          ["plants", "Plants & contacts", "/hse/settings"],
          ["options", "BBC options", "/hse/settings?tab=options"],
        ] as const
      ).map(([key, label, href]) => (
        <Link
          key={key}
          href={href}
          aria-current={tab === key ? "page" : undefined}
          className={`flex min-h-10 items-center rounded-full px-4 text-sm font-medium md:min-h-0 md:py-1.5 ${
            tab === key
              ? "bg-blue-100 text-blue-800"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 active:bg-slate-100"
          }`}
        >
          {label}
        </Link>
      ))}
    </div>
  );

  if (tab === "options") {
    const { options, error } = await getBbcOptions(supabase);
    return (
      <div className="py-6">
        <h1 className="mb-4 text-base font-semibold text-slate-900">
          HSE Settings
        </h1>
        {tabs}
        {error ? (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error.message}
          </p>
        ) : (
          <OptionsBoard options={options} />
        )}
      </div>
    );
  }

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
      {tabs}

      {loadError ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError.message}
        </p>
      ) : plants.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 shadow-sm">
          No active plants.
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
