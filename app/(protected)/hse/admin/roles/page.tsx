import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { StatusPill } from "@/components/status-pill";
import { RolePermissionsEditor } from "@/components/role-permissions-editor";
import type { Permission } from "@/types/database";
import { saveHseRolePermissions } from "./actions";
import { HseRoleTagButton, NewHseRoleForm } from "./role-forms";

// HSE Roles & Permissions: the HSE module's own access screen, like IT's and HR's. Shows and
// changes ONLY hse.* permissions; giving a role to a person stays on User Management.
// Gated by hse.manage_role_permissions (route + every write, talha_hse_0003).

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

  const [rolesResult, hseRolesResult, permissionsResult] = await Promise.all([
    supabase.from("roles").select("id, name, description").order("name"),
    supabase.schema("hse").from("hse_roles").select("role_id"),
    supabase
      .from("permissions")
      .select("*")
      .eq("module", "hse")
      .like("key", "hse.%")
      .order("key"),
  ]);
  const loadError =
    rolesResult.error ?? hseRolesResult.error ?? permissionsResult.error;

  const roles = rolesResult.data ?? [];
  const hseRoleIds = new Set((hseRolesResult.data ?? []).map((r) => r.role_id));
  const hseRoles = roles.filter((r) => hseRoleIds.has(r.id));
  const otherRoles = roles.filter((r) => !hseRoleIds.has(r.id));
  const selected =
    roles.find((r) => r.id === params.role) ?? hseRoles[0] ?? roles[0] ?? null;

  const hsePermissions = (permissionsResult.data ?? []) as Permission[];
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

  function roleLink(role: { id: string; name: string }) {
    const active = selected?.id === role.id;
    return (
      <li key={role.id}>
        <Link
          href={`/hse/admin/roles?role=${role.id}`}
          aria-current={active ? "page" : undefined}
          className={`block rounded-full px-3 py-1.5 text-sm ${
            active
              ? "bg-blue-100 font-medium text-blue-800"
              : "text-slate-700 hover:bg-slate-50"
          }`}
        >
          {role.name}
        </Link>
      </li>
    );
  }

  return (
    <div className="py-6">
      <h1 className="mb-4 text-base font-semibold text-slate-900">
        HSE Roles &amp; Permissions
      </h1>

      {loadError ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError.message}
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
          <aside className="flex flex-col gap-6">
            <section className={`${card} p-3`}>
              <h2 className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                HSE roles
              </h2>
              {hseRoles.length === 0 ? (
                <p className="px-3 pb-2 text-sm text-slate-400">
                  None yet. Create one below.
                </p>
              ) : (
                <ul className="space-y-0.5">{hseRoles.map(roleLink)}</ul>
              )}
              <h2 className="px-3 pb-2 pt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Other roles
              </h2>
              <ul className="max-h-96 space-y-0.5 overflow-y-auto">
                {otherRoles.map(roleLink)}
              </ul>
            </section>

            <section className={`${card} p-4`}>
              <h2 className="mb-3 text-sm font-semibold text-slate-900">
                New HSE role
              </h2>
              <NewHseRoleForm />
            </section>
          </aside>

          <div>
            {selected ? (
              <>
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  <h2 className="text-base font-semibold text-slate-900">
                    {selected.name}
                  </h2>
                  {hseRoleIds.has(selected.id) ? (
                    <StatusPill label="HSE role" tone="info" />
                  ) : (
                    <StatusPill label="Other role" tone="neutral" />
                  )}
                  <HseRoleTagButton
                    key={selected.id}
                    roleId={selected.id}
                    isHse={hseRoleIds.has(selected.id)}
                  />
                </div>
                {selected.description && (
                  <p className="mb-4 text-sm text-slate-500">
                    {selected.description}
                  </p>
                )}
                {/* key: a fresh editor for each role, so its switches reset. */}
                <RolePermissionsEditor
                  key={selected.id}
                  roleId={selected.id}
                  moduleAccessPermissions={[]}
                  permissionsBySection={sections}
                  initialGrantedIds={(grants ?? []).map((g) => g.permission_id)}
                  grantMetaBySection={grantMetaBySection}
                  saveAction={saveHseRolePermissions}
                />
                <p className="mt-4 text-xs text-slate-400">
                  Which plant an HSE Manager or Officer covers is set on HSE
                  Settings, not here. Giving a role to a person is done on
                  Administration → User Management.
                </p>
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
