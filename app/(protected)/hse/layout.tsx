import { createClient } from "@/lib/supabase/server";
import { HseBottomBar } from "./_components/bottom-bar";

// Every HSE page. Adds the phone-only bottom bar (My BBCs · New BBC · Register); the links shown
// follow the user's permissions. Pages still check their own permission.
export default async function HseLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const [post, register] = await Promise.all([
    supabase.rpc("has_permission", { p_permission_key: "hse.bbc.post" }),
    supabase.rpc("has_permission", { p_permission_key: "hse.bbc.register" }),
  ]);

  return (
    // Full height, so on a short page the bar still sits at the bottom of the screen. On phones
    // -mx-4 takes back half of the 32px side padding the main layout gives every page.
    <div className="-mx-4 flex min-h-full flex-col md:mx-0">
      <div className="flex-1">{children}</div>
      <HseBottomBar
        canPost={post.data === true}
        canRegister={register.data === true}
      />
    </div>
  );
}
