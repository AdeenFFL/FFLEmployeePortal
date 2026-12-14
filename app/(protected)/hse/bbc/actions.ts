"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/require-permission";
import { queueItEmails } from "@/lib/it/notifications";
import { BBC_CATEGORIES, BBC_RELATED_TO } from "@/lib/hse/bbc";

// Expected failures are RETURNED, not thrown (Next.js hides a thrown message in production);
// the form shows `error` inline.
export type BbcInput = {
  siteId: string;
  departmentId: string;
  location: string;
  relatedTo: string;
  category: string;
  details: string;
  actionTaken: string;
  status: "Open" | "Closed";
  attachmentPath: string;
  attachmentName: string;
  attachmentType: string;
  attachmentSize: number;
};

export async function submitBbc(
  input: BbcInput,
): Promise<{ error: string | null; id?: string }> {
  let supabase;
  try {
    ({ supabase } = await requirePermission("hse.bbc.post"));
  } catch {
    return { error: "You are not allowed to post a BBC." };
  }

  if (!input.attachmentPath)
    return { error: "Please upload a photo or video first." };
  if (!input.siteId) return { error: "Please choose the plant." };
  if (!input.departmentId) return { error: "Please choose the department." };
  if (input.location.trim().length < 2)
    return { error: "Please write the location or area." };
  if (!(BBC_RELATED_TO as readonly string[]).includes(input.relatedTo)) {
    return { error: "Please choose what the observation is related to." };
  }
  if (!(BBC_CATEGORIES as readonly string[]).includes(input.category)) {
    return { error: "Please choose the observation category." };
  }
  if (input.details.trim().length < 5)
    return { error: "Please describe the observation." };
  if (input.status === "Closed" && !input.actionTaken.trim()) {
    return { error: "To submit it as Closed, write the action you took." };
  }

  const { data, error } = await supabase.schema("hse").rpc("submit_bbc", {
    p_site_id: input.siteId,
    p_department_id: input.departmentId,
    p_location: input.location.trim(),
    p_related_to: input.relatedTo,
    p_category: input.category,
    p_details: input.details.trim(),
    p_action_taken: input.actionTaken.trim() || null,
    p_status: input.status,
    p_attachment_path: input.attachmentPath,
    p_attachment_name: input.attachmentName || null,
    p_attachment_type: input.attachmentType || null,
    p_attachment_size: input.attachmentSize || null,
  });
  if (error) return { error: error.message };

  // Emails to the plant HSE team and the department Head / DM, after the response.
  queueItEmails();
  revalidatePath("/hse/bbc");
  return { error: null, id: data ?? undefined };
}

// Close an Open BBC: the database allows it only for the HSE Manager of the BBC's plant.
export async function closeBbc(
  id: string,
  remarks: string,
): Promise<{ error: string | null }> {
  let supabase;
  try {
    ({ supabase } = await requirePermission("hse.bbc.close"));
  } catch {
    return { error: "You are not allowed to close a BBC." };
  }
  if (remarks.trim().length < 5) {
    return { error: "Please write the closing remarks (what was done)." };
  }

  const { error } = await supabase
    .schema("hse")
    .rpc("close_bbc", { p_id: id, p_remarks: remarks.trim() });
  if (error) return { error: error.message };

  // Emails to the plant HSE team, the department Head / DM and the observer.
  queueItEmails();
  revalidatePath("/hse/bbc", "layout");
  return { error: null };
}
