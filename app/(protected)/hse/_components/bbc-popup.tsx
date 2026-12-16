"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { XIcon } from "@/components/icons";

// Set when a list row opens the popup, so closing can step Back (the phone's Back button then
// behaves the same). Opened from a typed / refreshed address instead: closing just drops ?bbc.
let openedFromList = false;
export function markPopupOpenedFromList() {
  openedFromList = true;
}

const DRAG = 80; // px of drag that expands, shrinks or closes the card

const isPhone = () => window.matchMedia("(max-width: 767px)").matches;
const still = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const offScreen = () =>
  isPhone() ? "translateY(100%)" : "translateY(24px) scale(0.98)";

// The BBC popup over My BBCs / the Register (?bbc=<id>). Phones: a card slides up from the bottom
// to half the screen; swipe up for the full card (the whole screen), swipe down to go back to
// half and then close. Laptops: a card in the middle. Closes with ×, a tap on the
// dimmed area, Esc or Back. No slide when the phone asks for reduced motion.
export function BbcPopup({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  // Phones only: false = half the screen, true = the whole screen.
  const [expanded, setExpanded] = useState(false);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const leave = () => {
      if (openedFromList) {
        openedFromList = false;
        router.back();
      } else {
        const params = new URLSearchParams(searchParams.toString());
        params.delete("bbc");
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, {
          scroll: false,
        });
      }
    };
    const panel = panelRef.current;
    if (!panel || still()) return leave();
    const options = {
      duration: 200,
      easing: "ease-in",
      fill: "forwards",
    } as const;
    backdropRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], options);
    panel
      .animate(
        [
          { transform: panel.style.transform || "none", opacity: 1 },
          { transform: offScreen(), opacity: isPhone() ? 1 : 0 },
        ],
        options,
      )
      .finished.then(leave, leave);
  }, [pathname, router, searchParams]);

  // Slide in when it opens.
  useEffect(() => {
    const panel = panelRef.current;
    panel?.focus({ preventScroll: true });
    if (!panel || still()) return;
    const options = { duration: 280, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };
    backdropRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], options);
    panel.animate(
      [
        { transform: offScreen(), opacity: isPhone() ? 1 : 0 },
        { transform: "none", opacity: 1 },
      ],
      options,
    );
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  // Phones: swipe up / down on the card. In the full card a swipe down only counts when its
  // content is scrolled to the top (otherwise it just scrolls).
  function onTouchStart(e: React.TouchEvent) {
    if (!isPhone()) return;
    drag.current = { y: e.touches[0].clientY, dy: 0 };
  }
  function onTouchMove(e: React.TouchEvent) {
    const d = drag.current;
    const panel = panelRef.current;
    if (!d || !panel) return;
    d.dy = e.touches[0].clientY - d.y;
    const atTop = (scrollRef.current?.scrollTop ?? 0) <= 0;
    panel.style.transition = "none";
    if (d.dy > 0 && (!expanded || atTop)) {
      // Down: the card follows the finger.
      panel.style.transform = `translateY(${d.dy}px)`;
      panel.style.height = "";
    } else if (d.dy < 0 && !expanded) {
      // Up from half: the card grows with the finger.
      panel.style.transform = "";
      panel.style.height = `min(100dvh, calc(50dvh + ${-d.dy}px))`;
    } else {
      panel.style.transform = "";
      panel.style.height = "";
    }
  }
  function onTouchEnd() {
    const d = drag.current;
    drag.current = null;
    const panel = panelRef.current;
    if (!d || !panel) return;
    const atTop = (scrollRef.current?.scrollTop ?? 0) <= 0;
    panel.style.transition = "";
    if (d.dy > DRAG && !expanded) return close();
    panel.style.transform = "";
    panel.style.height = "";
    if (d.dy > DRAG && expanded && atTop) setExpanded(false);
    else if (d.dy < -DRAG / 2 && !expanded) setExpanded(true);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="BBC"
      className="fixed inset-0 z-[80] flex items-end justify-center md:items-center md:p-6"
    >
      <div
        ref={backdropRef}
        onClick={close}
        className="absolute inset-0 bg-slate-900/50"
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        // Typing (e.g. closing remarks) needs the full card.
        onFocus={(e) => {
          if (e.target.matches("textarea, input")) setExpanded(true);
        }}
        className={`relative flex w-full flex-col overflow-hidden bg-white shadow-xl outline-none transition-[height] duration-200 ease-out motion-reduce:transition-none md:h-auto md:max-h-[88vh] md:max-w-2xl md:rounded-2xl ${
          expanded
            ? "h-dvh pt-[env(safe-area-inset-top)]"
            : "h-[50dvh] touch-none rounded-t-2xl md:touch-auto"
        }`}
      >
        {/* Drag handle (phones; tap it to switch between half and full) and ×. */}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-label={expanded ? "Show less" : "Show the full card"}
          className="flex h-6 w-full shrink-0 touch-none items-center justify-center md:pointer-events-none md:h-2"
        >
          <span className="h-1 w-10 rounded-full bg-slate-300 md:hidden" />
        </button>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className={`absolute right-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 active:bg-slate-300 md:top-3 ${
            expanded ? "top-[calc(env(safe-area-inset-top)+0.75rem)]" : "top-3"
          }`}
        >
          <XIcon className="h-5 w-5" />
        </button>
        <div
          ref={scrollRef}
          className={`overscroll-contain px-4 ${
            expanded ? "overflow-y-auto" : "overflow-hidden md:overflow-y-auto"
          } pb-6 pt-2 md:px-6 md:pb-6 md:pt-4`}
        >
          {children}
        </div>
        {/* Half card: a soft fade at the bottom says there is more. */}
        {!expanded && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-white to-transparent md:hidden"
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}
