import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/require-permission";
import { BbcCard } from "./bbc-card";

// One BBC as a full page: opened from an email link or a refresh. From My BBCs and the Register
// the same card opens as a popup instead (?bbc=… on those pages).
export default async function BbcDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("hse.bbc.post");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  return (
    <div className="mx-auto max-w-2xl py-6">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <BbcCard id={id} variant="page" />
      </div>
    </div>
  );
}
