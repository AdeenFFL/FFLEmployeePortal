"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { closeBbc } from "../actions";

// Starts as one Close BBC button; tapping it shows the closing remarks, then a confirm step
// (closing cannot be undone).
export function CloseBbcForm({ id }: { id: string }) {
  const router = useRouter();
  const [remarks, setRemarks] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [started, setStarted] = useState(false);

  function askConfirm() {
    if (remarks.trim().length < 5) {
      setError("Please write the closing remarks (what was done).");
      return;
    }
    setError(null);
    setConfirming(true);
  }

  function close() {
    startTransition(async () => {
      const result = await closeBbc(id, remarks);
      if (result.error) {
        setError(result.error);
        setConfirming(false);
        return;
      }
      router.refresh();
    });
  }

  if (!started) {
    return (
      <button
        type="button"
        onClick={() => setStarted(true)}
        className="min-h-11 w-full rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 active:bg-blue-800 md:min-h-10"
      >
        Close BBC
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">
          Closing remarks <span className="text-red-600">*</span>
        </span>
        <textarea
          value={remarks}
          onChange={(e) => {
            setRemarks(e.target.value);
            setConfirming(false);
          }}
          rows={3}
          autoFocus
          maxLength={2000}
          placeholder="What was done to fix it?"
          className="rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-blue-500 md:text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </label>

      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {confirming ? (
        <div className="flex flex-col gap-2 rounded-lg bg-amber-50 px-3 py-3 md:flex-row md:flex-wrap md:items-center md:py-2">
          <span className="text-sm text-amber-800">
            Close this BBC? Everyone who got the first email will be told.
          </span>
          <button
            type="button"
            onClick={close}
            disabled={pending}
            className="min-h-11 rounded-full bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-60 md:min-h-0"
          >
            {pending ? "Closing…" : "Yes, close it"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={pending}
            className="min-h-11 rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm text-slate-700 hover:bg-slate-50 active:bg-slate-100 md:min-h-0"
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={askConfirm}
            className="min-h-11 flex-1 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 active:bg-blue-800 md:min-h-0 md:flex-none"
          >
            Close BBC
          </button>
          <button
            type="button"
            onClick={() => {
              setStarted(false);
              setError(null);
            }}
            className="min-h-11 rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm text-slate-700 hover:bg-slate-50 active:bg-slate-100 md:min-h-0"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
