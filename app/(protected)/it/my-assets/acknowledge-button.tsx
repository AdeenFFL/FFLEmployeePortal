"use client";

import { useState, useTransition } from "react";
import { acknowledgeAssignment } from "./actions";

// "I received it" for one assigned asset. Errors show right under the button.
export function AcknowledgeButton({
  assignmentId,
  className = "",
}: {
  assignmentId: string;
  className?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await acknowledgeAssignment(assignmentId);
        if (result.error) setError(result.error);
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        className="w-full rounded-full bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 md:w-auto md:py-2"
      >
        {isPending ? "Saving…" : "Acknowledge"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
