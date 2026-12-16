import { createClient } from "@/lib/supabase/server";
import { HseBottomBar } from "./_components/bottom-bar";
import { PullToRefresh } from "./_components/pull-refresh";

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
  const canRegister = register.data === true;

  // Red number on Register: open BBCs in my Register (only their ids are fetched).
  let openCount = 0;
  if (canRegister) {
    const { data } = await supabase
      .schema("hse")
      .rpc("list_bbc")
      .eq("status", "Open")
      .select("id");
    openCount = data?.length ?? 0;
  }

  return (
    // Full height, so on a short page the bar still sits at the bottom of the screen. On phones
    // -mx-4 takes back half of the 32px side padding the main layout gives every page.
    <div className="-mx-4 flex min-h-full flex-col md:mx-0">
      {/* A page can take the leftover height with flex-1 (the New BBC card does). */}
      <PullToRefresh>
        <div className="flex flex-1 flex-col *:w-full">{children}</div>
      </PullToRefresh>
      <HseBottomBar
        canPost={post.data === true}
        canRegister={canRegister}
        openCount={openCount}
      />
    </div>
  );
}
