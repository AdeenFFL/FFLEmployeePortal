"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/require-permission";
import type { HseBbcOptionKind, HseContactRole } from "@/types/database";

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

// BBC options (talha_hse_0005): the Related to / Category lists on the New BBC form.
// The form, lists and BBC page read them too, so refresh all HSE pages.
function refreshOptions() {
  revalidatePath("/hse", "layout");
}

export async function addBbcOption(
  kind: HseBbcOptionKind,
  name: string,
  colour: string,
): Promise<ActionResult> {
  const supabase = await settingsClient();
  if (!supabase) return { error: NOT_ALLOWED };
  const clean = name.trim();
  if (clean.length < 2) return { error: "Write at least 2 letters." };

  const { error } = await supabase
    .schema("hse")
    .rpc("add_bbc_option", { p_kind: kind, p_name: clean, p_colour: colour });
  if (error) return { error: error.message };
  refreshOptions();
  return { error: null };
}

export async function setBbcOptionActive(
  id: string,
  active: boolean,
): Promise<ActionResult> {
  const supabase = await settingsClient();
  if (!supabase) return { error: NOT_ALLOWED };
  const { error } = await supabase
    .schema("hse")
    .rpc("set_bbc_option_active", { p_id: id, p_active: active });
  if (error) return { error: error.message };
  refreshOptions();
  return { error: null };
}

export async function moveBbcOption(
  id: string,
  direction: -1 | 1,
): Promise<ActionResult> {
  const supabase = await settingsClient();
  if (!supabase) return { error: NOT_ALLOWED };
  const { error } = await supabase
    .schema("hse")
    .rpc("move_bbc_option", { p_id: id, p_direction: direction });
  if (error) return { error: error.message };
  refreshOptions();
  return { error: null };
}

export async function setBbcOptionColour(
  id: string,
  colour: string,
): Promise<ActionResult> {
  const supabase = await settingsClient();
  if (!supabase) return { error: NOT_ALLOWED };
  const { error } = await supabase
    .schema("hse")
    .rpc("set_bbc_option_colour", { p_id: id, p_colour: colour });
  if (error) return { error: error.message };
  refreshOptions();
  return { error: null };
}
