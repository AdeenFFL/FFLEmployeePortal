"use client";

import { useEffect, useState } from "react";
import { XIcon } from "@/components/icons";

// The BBC photo; tap it to see it full screen (tap anywhere, × or Esc to close).
export function PhotoViewer({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Tap to see full screen"
        className="block w-full cursor-zoom-in"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage */}
        <img
          src={src}
          alt={alt}
          className="mx-auto max-h-[28rem] rounded-lg object-contain"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage */}
          <img
            src={src}
            alt={alt}
            className="max-h-full max-w-full object-contain"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close"
            className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>
      )}
    </>
  );
}
