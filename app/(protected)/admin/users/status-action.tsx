"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { StatusPill } from "@/components/status-pill";
import type { UserStatus } from "@/types/database";
import { setUserStatus } from "./actions";

const TONE_BY_STATUS: Record<UserStatus, "positive" | "neutral" | "warning"> = {
  Active: "positive",
  Inactive: "neutral",
  Suspended: "warning",
};

// The status pill in the users table is clickable: activating or deactivating someone always
// asks first (point 4 of the UI feedback) rather than flipping instantly like the old toggle
// switch did. Suspended accounts can only be reactivated from here — suspending itself isn't a
// click-to-toggle action from this list.
export function UserStatusAction({
  personId,
  displayName,
  status,
  assetsHeld,
}: {
  personId: string;
  displayName: string;
  status: UserStatus;
  assetsHeld: number;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const next: UserStatus = status === "Active" ? "Inactive" : "Active";
  const activating = next === "Active";

  function handleConfirm() {
    setError(null);
    startTransition(async () => {
      try {
        await setUserStatus(personId, next);
        setOpen(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to update.");
        setOpen(false);
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full transition-opacity hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1"
      >
        <StatusPill label={status} tone={TONE_BY_STATUS[status]} />
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}

      <ConfirmDialog
        open={open}
        title={activating ? `Reactivate ${displayName}?` : `Deactivate ${displayName}?`}
        tone={activating ? "primary" : "danger"}
        pending={isPending}
        confirmLabel={activating ? "Reactivate" : "Deactivate"}
        message={
          activating ? (
            <p>They'll be able to sign in again right away.</p>
          ) : (
            <>
              <p>They won't be able to sign in once deactivated.</p>
              {assetsHeld > 0 && (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
                  They still hold {assetsHeld} IT asset{assetsHeld === 1 ? "" : "s"}. Record the
                  return in Fixed Assets (or through offboarding) so it doesn't stay on their name.
                </p>
              )}
            </>
          )
        }
        onConfirm={handleConfirm}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}
