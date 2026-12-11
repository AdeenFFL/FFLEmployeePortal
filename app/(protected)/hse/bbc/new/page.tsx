import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { BbcForm } from "./bbc-form";

// New BBC: the observer's own details come from their profile (shown, not typed), the date and
// time are set by the database when it is posted. Route gated by hse.bbc.post (route-permissions).
export default async function NewBbcPage() {
  await requirePermission("hse.bbc.post");
  const supabase = await createClient();
  const hse = supabase.schema("hse");

  const [profileResult, unitsResult] = await Promise.all([
    hse.rpc("my_observer_profile"),
    hse.rpc("list_units"),
  ]);
  const profile = profileResult.data?.[0] ?? null;
  const units = unitsResult.data ?? [];
  const loadError = profileResult.error ?? unitsResult.error;

  return (
    <div className="mx-auto max-w-2xl py-6">
      <div className="mb-4 flex items-center gap-3">
        <Link
          href="/hse/bbc"
          title="Back to BBC"
          aria-label="Back to BBC"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-900"
        >
          ←
        </Link>
        <h1 className="text-base font-semibold text-slate-900">New BBC</h1>
      </div>

      {loadError || !profile ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError?.message ??
            "Your profile could not be loaded. Please try again."}
        </p>
      ) : (
        <BbcForm
          profile={profile}
          plants={units
            .filter((u) => u.type === "Site")
            .map(({ id, name }) => ({ id, name }))}
          departments={units
            .filter((u) => u.type === "Department")
            .map(({ id, name }) => ({ id, name }))}
        />
      )}
    </div>
  );
}
