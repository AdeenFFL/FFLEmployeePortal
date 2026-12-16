"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/require-permission";

// HSE Permissions (talha_hse_0003 / 0006). Every write goes through a security definer function
// that only touches permissions whose module is 'hse'. Checked here too (defense in depth).
// Roles themselves are made on Administration, not here.
const PATH = "/hse/admin/roles";

// Called by the shared RolePermissionsEditor; throws so the editor shows the message.
// Returns how many people were told about the change.
export async function saveHseRolePermissions(
  roleId: string,
  changes: { permissionId: string; granted: boolean }[],
) {
  const { supabase } = await requirePermission("hse.manage_role_permissions");
  if (changes.length === 0) return 0;

  // Not the Admin role, not my own role (unless I am a full Admin; talha_hse_0007).
  const { data: locks, error: lockError } = await supabase
    .schema("hse")
    .rpc("locked_roles");
  if (lockError) throw new Error(lockError.message);
  const lock = (locks ?? []).find((l) => l.role_id === roleId)?.reason;
  if (lock === "admin") throw new Error("Only an Admin can change this role.");
  if (lock === "own")
    throw new Error("This is your own role. Only an Admin can change it.");

  for (const change of changes) {
    const { error } = await supabase
      .schema("hse")
      .rpc("set_role_hse_permission", {
        p_role_id: roleId,
        p_permission_id: change.permissionId,
        p_granted: change.granted,
      });
    if (error) throw new Error(error.message);
  }

  revalidatePath(PATH);
  revalidatePath("/", "layout"); // the sidebar follows permissions

  // Best effort: the permissions are already saved.
  const { data: labels } = await supabase
    .from("permissions")
    .select("id, label")
    .in(
      "id",
      changes.map((c) => c.permissionId),
    );
  const labelOf = new Map((labels ?? []).map((p) => [p.id, p.label]));
  const summary = changes
    .map(
      (c) =>
        `${labelOf.get(c.permissionId) ?? "A permission"} ${c.granted ? "turned on" : "turned off"}`,
    )
    .join("; ");
  const { data, error } = await supabase
    .schema("hse")
    .rpc("notify_role_access_changed", {
      p_role_id: roleId,
      p_summary: summary,
    });
  if (error)
    console.error("hse.notify_role_access_changed failed:", error.message);
  return error ? 0 : (data ?? 0);
}
