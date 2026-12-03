"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/require-permission";

const PATH = "/hr/admin/hrbp-departments";
const NOT_ALLOWED = "You are not allowed to change HRBP assignments.";

export type ActionResult = { error: string | null };

export type HrbpCandidate = {
  person_id: string;
  full_name: string;
  employee_code: string | null;
  designation: string | null;
};

async function managerClient() {
  try {
    const { supabase } = await requirePermission("hr.hrbp.manage");
    return supabase;
  } catch {
    return null;
  }
}

export async function searchHrbpCandidates(
  query: string,
): Promise<{ error: string | null; people: HrbpCandidate[] }> {
  const supabase = await managerClient();
  if (!supabase) return { error: NOT_ALLOWED, people: [] };

  const q = query.trim();
  if (q.length < 2) return { error: "Type at least 2 letters of a name or employee code.", people: [] };

  const { data, error } = await supabase.schema("hr").rpc("hrbp_search_people", { p_query: q, p_limit: 20 });
  if (error) return { error: error.message, people: [] };
  return { error: null, people: data ?? [] };
}

export async function assignHrbp(departmentId: string, personId: string): Promise<ActionResult> {
  const supabase = await managerClient();
  if (!supabase) return { error: NOT_ALLOWED };

  const { error } = await supabase
    .schema("hr")
    .rpc("assign_hrbp", { p_person_id: personId, p_department_id: departmentId });
  if (error) return { error: error.message };

  revalidatePath(PATH);
  return { error: null };
}

export async function removeHrbp(departmentId: string, personId: string): Promise<ActionResult> {
  const supabase = await managerClient();
  if (!supabase) return { error: NOT_ALLOWED };

  const { error } = await supabase
    .schema("hr")
    .rpc("remove_hrbp", { p_person_id: personId, p_department_id: departmentId });
  if (error) return { error: error.message };

  revalidatePath(PATH);
  return { error: null };
}
