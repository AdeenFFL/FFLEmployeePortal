import type { createClient } from "@/lib/supabase/server";
import type { HseBbcOption } from "@/types/database";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

// The Related to / Category lists (hse.bbc_options, talha_hse_0005), in screen order.
// Removed options are included (is_active = false) so old BBCs still get their colour.
export async function getBbcOptions(supabase: ServerClient) {
  const { data, error } = await supabase
    .schema("hse")
    .from("bbc_options")
    .select("*")
    .order("sort_order")
    .order("name");
  return { options: (data ?? []) as HseBbcOption[], error };
}

// Category name -> colour, for the tags on lists and the BBC page.
export function categoryColours(options: HseBbcOption[]) {
  const map: Record<string, string> = {};
  for (const o of options) if (o.kind === "category") map[o.name] = o.colour;
  return map;
}

// The names to offer on the New BBC form (active only).
export function activeNames(
  options: HseBbcOption[],
  kind: HseBbcOption["kind"],
) {
  return options
    .filter((o) => o.kind === kind && o.is_active)
    .map((o) => o.name);
}
