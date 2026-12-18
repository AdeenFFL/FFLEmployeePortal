"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/lib/auth/sign-out";
import { SUPPORT_EMAIL } from "@/lib/constants";
import {
  ChecklistIcon,
  ClipboardListIcon,
  HelpCircleIcon,
  HomeIcon,
  LogoutIcon,
  UserIcon,
} from "@/components/icons";

// Phones only: the bar at the bottom of every page (Home · Requests · Tasks · Account). Phones
// have no sidebar: Home lists every module, and Account holds My Profile, Help and Logout. The
// bar sits under <main> in the layout, so it never covers a page. HSE pages have their own bar
// (hse/_components/bottom-bar.tsx) instead, so this one hides there.
export function BottomNav({ taskCount }: { taskCount: number }) {
  const pathname = usePathname();
  const [accountOpen, setAccountOpen] = useState(false);
  if (pathname.startsWith("/hse")) return null;

  const tab = (active: boolean) =>
    `flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium active:bg-slate-100 ${
      active ? "text-blue-700" : "text-slate-500"
    }`;
  const onHome = pathname === "/home";
  const onRequests = pathname.startsWith("/requests");
  const onTasks = pathname.startsWith("/it/my-work");
  const onAccount = accountOpen || pathname.startsWith("/profile");

  return (
    <>
      <nav
        aria-label="Main"
        className="flex shrink-0 items-stretch gap-1 border-t border-slate-200 bg-white px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 md:hidden"
      >
        <Link
          href="/home"
          aria-current={onHome ? "page" : undefined}
          className={tab(onHome)}
        >
          <HomeIcon className="h-5 w-5" />
          Home
        </Link>
        <Link
          href="/requests"
          aria-current={onRequests ? "page" : undefined}
          className={tab(onRequests)}
        >
          <ClipboardListIcon className="h-5 w-5" />
          Requests
        </Link>
        <Link
          href="/it/my-work"
          aria-current={onTasks ? "page" : undefined}
          className={tab(onTasks)}
        >
          <span className="relative">
            <ChecklistIcon className="h-5 w-5" />
            {taskCount > 0 && (
              <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                {taskCount > 99 ? "99+" : taskCount}
              </span>
            )}
          </span>
          Tasks
        </Link>
        <button
          type="button"
          onClick={() => setAccountOpen(true)}
          aria-expanded={accountOpen}
          className={tab(onAccount)}
        >
          <UserIcon className="h-5 w-5" />
          Account
        </button>
      </nav>

      {accountOpen && <AccountSheet onClose={() => setAccountOpen(false)} />}
    </>
  );
}

// Slides up from the bottom: My Profile, Help & support, Logout. Closes on a tap outside, Esc or
// a choice. No slide when the phone asks for reduced motion.
function AccountSheet({ onClose }: { onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const options = { duration: 240, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };
    backdropRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], options);
    panelRef.current?.animate(
      [{ transform: "translateY(100%)" }, { transform: "none" }],
      options,
    );
  }, []);

  const row =
    "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-slate-800 active:bg-slate-100";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Account"
      className="fixed inset-0 z-[80] flex items-end md:hidden"
    >
      <div
        ref={backdropRef}
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/50"
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        className="relative w-full rounded-t-2xl bg-white px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 shadow-xl"
      >
        <div className="mb-2 flex justify-center">
          <span className="h-1 w-10 rounded-full bg-slate-300" />
        </div>
        <Link href="/profile" onClick={onClose} className={row}>
          <UserIcon className="h-5 w-5 text-slate-500" />
          <span className="flex-1">My Profile</span>
          <span className="text-slate-400" aria-hidden="true">
            ›
          </span>
        </Link>
        <a href={`mailto:${SUPPORT_EMAIL}`} onClick={onClose} className={row}>
          <HelpCircleIcon className="h-5 w-5 text-slate-500" />
          <span className="flex-1">Help &amp; support</span>
          <span className="text-slate-400" aria-hidden="true">
            ›
          </span>
        </a>
        <form action={signOut} className="mt-1 border-t border-slate-100 pt-1">
          <button type="submit" className={`${row} text-red-600`}>
            <LogoutIcon className="h-5 w-5" />
            Logout
          </button>
        </form>
      </div>
    </div>
  );
}
