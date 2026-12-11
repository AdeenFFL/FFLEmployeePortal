"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/require-permission";
import type { HseContactRole } from "@/types/database";

const PATH = "/hse/settings";
const NOT_ALLOWED = "You are not allowed to change HSE Settings.";

// Expected failures are RETURNED (shown inline), never thrown.
export type ActionResult = { error: string | null };

export type HsePerson = {
  person_id: string;
  full_name: string;
  employee_code: string | null;
  designation: string | null;
};

async function settingsClient() {
  try {
    const { supabase } = await requirePermission("hse.settings.manage");
    return supabase;
  } catch {
    return null;
  }
}

export async function searchHsePeople(
  query: string,
): Promise<{ error: string | null; people: HsePerson[] }> {
  const supabase = await settingsClient();
  if (!supabase) return { error: NOT_ALLOWED, people: [] };
  const q = query.trim();
  if (q.length < 2) return { error: null, people: [] };

  const { data, error } = await supabase
    .schema("hse")
    .rpc("search_people", { p_query: q, p_limit: 20 });
  if (error) return { error: error.message, people: [] };
  return { error: null, people: data ?? [] };
}

export async function addHseContact(
  role: HseContactRole,
  siteId: string,
  departmentId: string | null,
  personId: string,
): Promise<ActionResult> {
  const supabase = await settingsClient();
  if (!supabase) return { error: NOT_ALLOWED };

  const { error } = await supabase.schema("hse").rpc("add_contact", {
    p_role: role,
    p_site_id: siteId,
    p_department_id: departmentId,
    p_person_id: personId,
  });
  if (error) return { error: error.message };
  revalidatePath(PATH);
  return { error: null };
}

export async function removeHseContact(
  contactId: string,
): Promise<ActionResult> {
  const supabase = await settingsClient();
  if (!supabase) return { error: NOT_ALLOWED };

  const { error } = await supabase
    .schema("hse")
    .rpc("remove_contact", { p_contact_id: contactId });
  if (error) return { error: error.message };
  revalidatePath(PATH);
  return { error: null };
}
