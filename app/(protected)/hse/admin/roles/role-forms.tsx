"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createHseRole, setHseRoleTag } from "./actions";

const inputClass =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-base md:text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";

// "New HSE role": creates it, then opens it so its permissions can be switched on.
export function NewHseRoleForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await createHseRole(name, description);
      if (result.error) {
        setError(result.error);
        return;
      }
      setError(null);
      setName("");
      setDescription("");
      router.push(`/hse/admin/roles?role=${result.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          placeholder="e.g. HSE Supervisor"
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">Description</span>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={300}
          className={inputClass}
        />
      </label>
      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <div>
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 w-full rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 md:min-h-0 md:w-auto"
        >
          {pending ? "Creating…" : "Create HSE role"}
        </button>
      </div>
    </form>
  );
}

// "Mark as HSE role" / "Remove from HSE roles": only moves the role between the two lists.
export function HseRoleTagButton({
  roleId,
  isHse,
}: {
  roleId: string;
  isHse: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      const result = await setHseRoleTag(roleId, !isHse);
      if (result.error) {
        setError(result.error);
        return;
      }
      setError(null);
      router.refresh();
    });
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className="min-h-9 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 md:min-h-0"
      >
        {isHse ? "Remove from HSE roles" : "Mark as HSE role"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
