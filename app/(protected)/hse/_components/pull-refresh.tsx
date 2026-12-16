"use client";

import { useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";

const TRIGGER = 70; // px of pull (after the drag is halved) that refreshes

// Phones: at the top of an HSE page, pull down and let go to reload the page's data.
// Off on the New BBC form, so it never gets in the way of the swipe cards.
export function PullToRefresh({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pull, setPull] = useState(0);
  const [refreshing, startRefresh] = useTransition();
  const start = useRef<{ x: number; y: number } | null>(null);
  const off = pathname.startsWith("/hse/bbc/new");

  function onTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (off || refreshing) return;
    // Not inside a popup or the full-screen photo (they have their own drag).
    if ((e.target as Element).closest('[role="dialog"]')) return;
    // <main> is the part of the screen that scrolls; only start at its very top.
    const scroller = e.currentTarget.closest("main");
    if (scroller && scroller.scrollTop > 0) return;
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY };
  }

  function onTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    const s = start.current;
    if (!s) return;
    const t = e.touches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    // Sideways (tab swipe) or upwards: not a pull.
    if (dy <= 0 || Math.abs(dx) > dy) {
      start.current = null;
      setPull(0);
      return;
    }
    setPull(Math.min(dy / 2, TRIGGER + 20));
  }

  function onTouchEnd() {
    if (!start.current) return;
    start.current = null;
    if (pull >= TRIGGER) startRefresh(() => router.refresh());
    setPull(0);
  }

  const height = refreshing ? 40 : pull;

  return (
    <div
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      className="flex flex-1 flex-col"
    >
      <div
        aria-live="polite"
        style={{ height }}
        className="flex items-end justify-center overflow-hidden text-xs font-medium text-slate-500 md:hidden"
      >
        {height > 0 && (
          <span className="pb-2">
            {refreshing
              ? "Refreshing…"
              : pull >= TRIGGER
                ? "Release to refresh"
                : "Pull to refresh"}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}
