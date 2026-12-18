"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, LogIcon, PlusIcon, ShieldIcon } from "@/components/icons";

// Phone-only bar at the bottom of the HSE pages (Home · My BBCs · New BBC · Register); on HSE
// pages it takes the place of the portal's bottom bar (bottom-nav.tsx). It sticks to the bottom
// of the scrolling page area. Hidden on the New BBC form, which has its own Back / Next bar.
export function HseBottomBar({
  canPost,
  canRegister,
  openCount,
}: {
  canPost: boolean;
  canRegister: boolean;
  openCount: number; // open BBCs in my Register; shown as a red number
}) {
  const pathname = usePathname();
  if (pathname.startsWith("/hse/bbc/new")) return null;

  const onMine = pathname.startsWith("/hse/bbc");
  const onRegister = pathname.startsWith("/hse/register");

  const item = (active: boolean) =>
    `flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium active:bg-slate-100 ${
      active ? "text-blue-700" : "text-slate-500"
    }`;

  return (
    <nav
      aria-label="HSE"
      className="sticky bottom-0 z-20 -mx-4 -mb-10 mt-6 flex items-end gap-1 border-t border-slate-200 bg-white/95 px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 md:hidden"
    >
      <Link href="/home" className={item(false)}>
        <HomeIcon className="h-5 w-5" />
        Home
      </Link>
      {canPost && (
        <Link
          href="/hse/bbc"
          aria-current={onMine ? "page" : undefined}
          className={item(onMine)}
        >
          <LogIcon className="h-5 w-5" />
          My BBCs
        </Link>
      )}
      {canPost && (
        <Link
          href="/hse/bbc/new"
          className="flex flex-1 flex-col items-center gap-0.5 text-xs font-medium text-slate-700"
        >
          <span className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-md ring-4 ring-white active:bg-blue-700">
            <PlusIcon className="h-6 w-6" />
          </span>
          New BBC
        </Link>
      )}
      {canRegister && (
        <Link
          href="/hse/register"
          aria-current={onRegister ? "page" : undefined}
          className={item(onRegister)}
        >
          <span className="relative">
            <ShieldIcon className="h-5 w-5" />
            {openCount > 0 && (
              <span
                className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white"
                aria-label={`${openCount} open`}
              >
                {openCount > 99 ? "99+" : openCount}
              </span>
            )}
          </span>
          Register
        </Link>
      )}
    </nav>
  );
}
