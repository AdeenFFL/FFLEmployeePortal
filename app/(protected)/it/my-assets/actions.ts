"use server";

import { revalidatePath } from "next/cache";
import { requireActiveUser } from "@/lib/auth/require-user";

const PATH = "/it/my-assets";

// INV-05 — the holder confirms they received the asset. it.acknowledge_assignment() only updates
// the caller's own open, not-yet-acknowledged assignment, so no extra check is needed here.
// Returns { error } for the button to show inline; on success the page re-renders as acknowledged.
export async function acknowledgeAssignment(
  assignmentId: string,
): Promise<{ error?: string }> {
  const { supabase } = await requireActiveUser();

  const { error } = await supabase
    .schema("it")
    .rpc("acknowledge_assignment", { p_assignment_id: assignmentId });
  if (error) return { error: error.message };

  revalidatePath(PATH);
  return {};
}
