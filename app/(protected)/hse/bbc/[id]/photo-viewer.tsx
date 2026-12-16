"use client";

import { useEffect, useState } from "react";
import { XIcon } from "@/components/icons";

// The BBC photo; tap it to see it full screen (tap the photo or the dark area, × or Esc to close).
// Full screen has a dark strip on top: the BBC number, Download and ×.
export function PhotoViewer({
  src,
  alt,
  title,
  downloadUrl,
}: {
  src: string;
  alt: string;
  title: string;
  downloadUrl: string | null;
}) {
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
          className="mx-auto max-h-[28rem] rounded-lg object-contain lg:max-h-[70vh]"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex flex-col bg-black/90"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-2 bg-black/60 px-3 py-2 text-white"
          >
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              {title}
            </p>
            {downloadUrl && (
              <a
                href={downloadUrl}
                className="flex min-h-11 items-center rounded-full bg-white/15 px-4 text-sm font-medium hover:bg-white/25 active:bg-white/30"
              >
                Download
              </a>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 active:bg-white/30"
            >
              <XIcon className="h-5 w-5" />
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage */}
            <img
              src={src}
              alt={alt}
              className="max-h-full max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
