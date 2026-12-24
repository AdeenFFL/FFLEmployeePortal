"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Laptops: a round ← Home button at the top of every page except Home itself, so there is
// always a way back from a page opened on Home. Phones use the bottom bar's Home instead.
export function HomeBack() {
  const pathname = usePathname();
  if (pathname === "/home") return null;
  return (
    <div className="hidden pt-4 md:flex">
      <Link
        href="/home"
        className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 text-sm font-medium text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-900"
      >
        <span
          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-100"
          aria-hidden="true"
        >
          ←
        </span>
        Home
      </Link>
    </div>
  );
}
