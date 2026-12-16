"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "@/components/icons";

// The BBC photo or video as a small square; tap it to see it full screen: a dark strip on top
// (BBC number, Download, ×); tap the dark area, × or Esc to close. Full screen is put straight on
// <body>, so nothing on the page (or the popup) can cover it.
export function MediaViewer({
  src,
  isVideo,
  alt,
  title,
  downloadUrl,
}: {
  src: string;
  isVideo: boolean;
  alt: string;
  title: string;
  downloadUrl: string | null;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        // Only the viewer closes, not a popup underneath.
        e.stopImmediatePropagation();
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={isVideo ? "Play video" : "See full size"}
        aria-label={isVideo ? "Play video" : "See photo full size"}
        className="relative h-20 w-20 shrink-0 cursor-zoom-in overflow-hidden rounded-lg bg-slate-900 sm:h-24 sm:w-24"
      >
        {isVideo ? (
          <>
            <video
              src={`${src}#t=0.1`}
              muted
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
            />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 pl-0.5 text-sm text-white">
                ▶
              </span>
            </span>
          </>
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage */
          <img src={src} alt={alt} className="h-full w-full object-cover" />
        )}
      </button>

      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={alt}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[90] flex flex-col bg-black/90"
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
              {isVideo ? (
                <video
                  src={src}
                  controls
                  autoPlay
                  playsInline
                  onClick={(e) => e.stopPropagation()}
                  className="max-h-full max-w-full"
                />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage */
                <img
                  src={src}
                  alt={alt}
                  className="max-h-full max-w-full object-contain"
                />
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
