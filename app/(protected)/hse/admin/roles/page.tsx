import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { RolePermissionsEditor } from "@/components/role-permissions-editor";
import type { Permission } from "@/types/database";
import { saveHseRolePermissions } from "./actions";

// HSE Permissions: which HSE access each role has. Shows and changes ONLY hse.* permissions.
// Roles themselves (making them, putting people in them) are decided on Administration.
// Gated by hse.manage_role_permissions (route + every write, talha_hse_0003 / 0006). Someone who is
// not a full Admin does not see the Admin role, and sees their own roles read-only (talha_hse_0007).

const card = "rounded-xl border border-slate-200 bg-white shadow-sm";

// Unknown future keys fall into "Other HSE".
const SECTIONS: { label: string; prefixes: string[] }[] = [
  { label: "BBC observations", prefixes: ["hse.bbc."] },
  { label: "Dashboard", prefixes: ["hse.dashboard."] },
  { label: "Settings", prefixes: ["hse.settings."] },
  { label: "Administration", prefixes: ["hse.manage_role_permissions"] },
];

export default async function HseRolesPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  await requirePermission("hse.manage_role_permissions");
  const params = await searchParams;
  const supabase = await createClient();

  const [rolesResult, permissionsResult, locksResult] = await Promise.all([
    supabase.from("roles").select("id, name, description").order("name"),
    supabase
      .from("permissions")
      .select("*")
      .eq("module", "hse")
      .like("key", "hse.%")
      .order("key"),
    // Roles I may not change: the Admin role, and my own roles (talha_hse_0007).
    supabase.schema("hse").rpc("locked_roles"),
  ]);
  const lockOf = new Map(
    (locksResult.data ?? []).map((l) => [l.role_id, l.reason]),
  );
  const hsePermissions = (permissionsResult.data ?? []) as Permission[];

  // Roles with HSE access beyond posting BBCs (every role can post) are listed first.
  const { data: wider, error: widerError } = await supabase
    .from("role_permissions")
    .select("role_id")
    .in(
      "permission_id",
      hsePermissions.filter((p) => p.key !== "hse.bbc.post").map((p) => p.id),
    );
  const loadError =
    rolesResult.error ??
    permissionsResult.error ??
    locksResult.error ??
    widerError;

  // Someone who is not a full Admin does not see the Admin role at all.
  const roles = (rolesResult.data ?? []).filter(
    (r) => lockOf.get(r.id) !== "admin",
  );
  const hseRoleIds = new Set((wider ?? []).map((r) => r.role_id));
  const hseRoles = roles.filter((r) => hseRoleIds.has(r.id));
  const otherRoles = roles.filter((r) => !hseRoleIds.has(r.id));
  const selected =
    roles.find((r) => r.id === params.role) ?? hseRoles[0] ?? roles[0] ?? null;

  const sections: [string, Permission[]][] = [];
  for (const section of SECTIONS) {
    const inSection = hsePermissions.filter((p) =>
      section.prefixes.some((prefix) => p.key.startsWith(prefix)),
    );
    if (inSection.length) sections.push([section.label, inSection]);
  }
  const placed = new Set(sections.flatMap(([, ps]) => ps.map((p) => p.id)));
  const leftover = hsePermissions.filter((p) => !placed.has(p.id));
  if (leftover.length) sections.push(["Other HSE", leftover]);

  // The selected role's HSE grants, and when each section was last changed.
  const { data: grants } = selected
    ? await supabase
        .from("role_permissions")
        .select("permission_id, granted_by, granted_at")
        .eq("role_id", selected.id)
        .in(
          "permission_id",
          hsePermissions.map((p) => p.id),
        )
    : {
        data: [] as {
          permission_id: string;
          granted_by: string | null;
          granted_at: string;
        }[],
      };

  // Who changed it (persons is not readable here; talha_hse_0004).
  const granterIds = [
    ...new Set(
      (grants ?? []).flatMap((g) => (g.granted_by ? [g.granted_by] : [])),
    ),
  ];
  const { data: granters } = granterIds.length
    ? await supabase
        .schema("hse")
        .rpc("role_grant_names", { p_person_ids: granterIds })
    : { data: [] as { person_id: string; full_name: string }[] };
  const nameOf = new Map(
    (granters ?? []).map((g) => [g.person_id, g.full_name]),
  );

  const grantMetaBySection: Record<
    string,
    { grantedByName: string | null; grantedAt: string | null } | null
  > = {};
  for (const [label, ps] of sections) {
    const ids = new Set(ps.map((p) => p.id));
    const latest = (grants ?? [])
      .filter((g) => ids.has(g.permission_id))
      .sort((a, b) => b.granted_at.localeCompare(a.granted_at))[0];
    grantMetaBySection[label] = latest
      ? {
          grantedByName: latest.granted_by
            ? (nameOf.get(latest.granted_by) ?? null)
            : null,
          grantedAt: latest.granted_at,
        }
      : null;
  }

  const selectedLock = selected ? lockOf.get(selected.id) : undefined;
  const grantedIds = new Set((grants ?? []).map((g) => g.permission_id));

  function roleLink(role: { id: string; name: string }) {
    const active = selected?.id === role.id;
    const locked = lockOf.has(role.id);
    return (
      <li key={role.id} className="shrink-0">
        <Link
          href={`/hse/admin/roles?role=${role.id}`}
          aria-current={active ? "page" : undefined}
          className={`block whitespace-nowrap rounded-full px-3 py-2 text-sm md:whitespace-normal md:py-1.5 ${
            active
              ? "bg-blue-100 font-medium text-blue-800"
              : "bg-slate-50 text-slate-700 hover:bg-slate-50 active:bg-slate-100 md:bg-transparent"
          }`}
        >
          {role.name}
          {locked && (
            <span className="ml-1.5 text-xs font-normal text-slate-400">
              Your role
            </span>
          )}
        </Link>
      </li>
    );
  }

  return (
    <div className="py-6">
      <h1 className="mb-4 text-base font-semibold text-slate-900">
        HSE Permissions
      </h1>

      {loadError ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError.message}
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
          {/* Phones: roles on top (sideways-scrolling pills), then the editor. */}
          <aside className="min-w-0">
            <section className={`${card} min-w-0 p-3`}>
              <h2 className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                HSE access
              </h2>
              {hseRoles.length === 0 ? (
                <p className="px-3 pb-2 text-sm text-slate-400">None yet.</p>
              ) : (
                <ul className="flex gap-1.5 overflow-x-auto pb-1 md:block md:space-y-0.5 md:pb-0">
                  {hseRoles.map(roleLink)}
                </ul>
              )}
              <h2 className="px-3 pb-2 pt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Other roles
              </h2>
              <ul className="flex gap-1.5 overflow-x-auto pb-1 md:block md:max-h-96 md:space-y-0.5 md:overflow-y-auto md:pb-0">
                {otherRoles.map(roleLink)}
              </ul>
            </section>
          </aside>

          <div className="min-w-0">
            {selected ? (
              <>
                <h2 className="mb-4 text-base font-semibold text-slate-900">
                  {selected.name}
                </h2>
                {selected.description && (
                  <p className="mb-4 text-sm text-slate-500">
                    {selected.description}
                  </p>
                )}
                {selectedLock ? (
                  // Not mine to change: what the role has, read-only.
                  <div className="flex flex-col gap-4">
                    <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      This is your own role. Only an Admin can change it.
                    </p>
                    {sections.map(([label, ps]) => (
                      <section key={label} className={`${card} p-4`}>
                        <h3 className="mb-2 text-sm font-semibold text-slate-900">
                          {label}
                        </h3>
                        <ul className="divide-y divide-slate-100 text-sm">
                          {ps.map((p) => (
                            <li
                              key={p.id}
                              className="flex items-center justify-between gap-3 py-2"
                            >
                              <span className="min-w-0 text-slate-700">
                                {p.label}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                  grantedIds.has(p.id)
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-500"
                                }`}
                              >
                                {grantedIds.has(p.id) ? "On" : "Off"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>
                ) : (
                  /* key: a fresh editor for each role, so its switches reset. */
                  <RolePermissionsEditor
                    key={selected.id}
                    roleId={selected.id}
                    moduleAccessPermissions={[]}
                    permissionsBySection={sections}
                    initialGrantedIds={(grants ?? []).map(
                      (g) => g.permission_id,
                    )}
                    grantMetaBySection={grantMetaBySection}
                    saveAction={saveHseRolePermissions}
                  />
                )}
              </>
            ) : (
              <p className="text-sm text-slate-400">No roles exist yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
