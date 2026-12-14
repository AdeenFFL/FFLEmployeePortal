"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/require-permission";

// HSE Roles & Permissions (talha_hse_0003). Every write goes through security definer functions
// that only touch permissions whose module is 'hse'. Checked here too (defense in depth).
const PATH = "/hse/admin/roles";

// Called by the shared RolePermissionsEditor; throws so the editor shows the message.
// Returns how many people were told about the change.
export async function saveHseRolePermissions(
  roleId: string,
  changes: { permissionId: string; granted: boolean }[],
) {
  const { supabase } = await requirePermission("hse.manage_role_permissions");
  if (changes.length === 0) return 0;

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

export async function createHseRole(
  name: string,
  description: string,
): Promise<{ error: string | null; id?: string }> {
  let supabase;
  try {
    ({ supabase } = await requirePermission("hse.manage_role_permissions"));
  } catch {
    return { error: "You are not allowed to create HSE roles." };
  }
  if (!name.trim()) return { error: "Please write the role name." };

  const { data, error } = await supabase.schema("hse").rpc("create_hse_role", {
    p_name: name.trim(),
    p_description: description.trim() || null,
  });
  if (error || !data) {
    return { error: error?.message ?? "Could not create the role." };
  }
  revalidatePath(PATH);
  return { error: null, id: data };
}

export async function setHseRoleTag(
  roleId: string,
  isHse: boolean,
): Promise<{ error: string | null }> {
  let supabase;
  try {
    ({ supabase } = await requirePermission("hse.manage_role_permissions"));
  } catch {
    return { error: "You are not allowed to change HSE roles." };
  }
  const { error } = await supabase
    .schema("hse")
    .rpc("set_hse_role_tag", { p_role_id: roleId, p_is_hse: isHse });
  if (error) return { error: error.message };
  revalidatePath(PATH);
  return { error: null };
}
