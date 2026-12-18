import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { BackTitle } from "../../../_components/back-link";
import { fetchCategoryMaps, fetchOrgUnits } from "@/lib/it/ticket-data";
import { createItTicket } from "../actions";
import { FormMessage } from "../../_components/ticket-ui";
import { TicketForm } from "./ticket-form";

// SCR-01 — Raise IT Support Ticket.
export default async function NewItTicketPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data: personId } = await supabase.rpc("current_person_id");

  const [{ categories, requestTypes }, { sites, departments }, { data: person }] =
    await Promise.all([
      fetchCategoryMaps(supabase),
      fetchOrgUnits(supabase),
      supabase.from("persons").select("site_id").eq("id", personId ?? "").maybeSingle(),
    ]);

  return (
    <div className="mx-auto max-w-4xl py-4 md:py-6">
      <BackTitle href="/requests/new" label="Back to Raise a Ticket" title="Raise IT Ticket" />
      <FormMessage error={error} />
      {/* key: a fresh, empty form on every visit, nothing left over from the last ticket. */}
      <TicketForm
        key={randomUUID()}
        action={createItTicket}
        requestTypes={requestTypes.filter((t) => t.is_active)}
        categories={categories.filter((c) => c.is_active)}
        sites={sites}
        departments={departments}
        defaultSiteId={person?.site_id ?? null}
      />
    </div>
  );
}
