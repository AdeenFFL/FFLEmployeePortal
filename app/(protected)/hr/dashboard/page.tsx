import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { ChatIcon, LogIcon, LogoutIcon, TicketIcon, UsersIcon } from "@/components/icons";
import { FINISHED_STATUSES } from "@/lib/it/onboarding";
import { getCurrentUserNav } from "../../current-user";
import { StartClearancePanel } from "../clearance-requests/start-panel";
import { addDays, karachiToday } from "../clearance-requests/clearance-view";
import { CountCard, SummaryCard, quickActionClass } from "./dashboard-cards";

type CountResult = { count: number | null; error: unknown };
const NONE: CountResult = { count: null, error: null };

// A failed count shows as "—", never as a misleading zero.
function countOf(result: CountResult) {
  return result.error ? null : (result.count ?? 0);
}

// HR Dashboard: one card per HR queue, each shown only to people who can open the screen it
// leads to (the same permission keys as lib/auth/route-permissions.ts). RLS scopes every count
// to what this viewer may see.
export default async function HrDashboardPage() {
  const { permissions } = await getCurrentUserNav();
  const granted = new Set(permissions);
  const canTickets = granted.has("hr.tickets.read");
  const canFeedback = granted.has("hr.anonymous_feedback.read");
  const canClearance = granted.has("hr.clearance.read_all");
  const canStartClearance = canClearance && granted.has("hr.clearance.forward");
  const canOnboarding = granted.has("hr.onboarding.create") || granted.has("it.onboarding.read");
  const canNewOnboarding = granted.has("hr.onboarding.create");

  const supabase = await createClient();
  const hr = supabase.schema("hr");
  const today = karachiToday();

  const head = { count: "exact", head: true } as const;
  const finished = `(${FINISHED_STATUSES.join(",")})`;
  // Onboarding and Offboarding share one table and one HR screen (/hr/onboarding), and the
  // same permission. New leavers are started through Clearance now, so Offboarding rows are the
  // ones raised before that, plus any IT still creates.
  const lifecycle = (kind: "Onboarding" | "Offboarding") =>
    supabase.schema("it").from("onboarding_offboarding").select("id", head).eq("kind", kind);

  const [
    ticketsOpen,
    feedbackOpen,
    clearanceOpen,
    clearanceClosed,
    onboardingOpen,
    onboardingClosed,
    offboardingOpen,
    offboardingClosed,
    clearanceSlots,
    clearanceSigners,
  ] = await Promise.all([
    canTickets ? hr.from("tickets").select("id", head).neq("status", "Closed") : NONE,
    canFeedback ? hr.from("anonymous_conversations").select("id", head).eq("status", "Open") : NONE,
    canClearance ? hr.from("clearance_cases").select("id", head).in("status", ["Submitted", "In Clearance"]) : NONE,
    canClearance ? hr.from("clearance_cases").select("id", head).in("status", ["Completed", "Cancelled"]) : NONE,
    canOnboarding ? lifecycle("Onboarding").not("status", "in", finished) : NONE,
    canOnboarding ? lifecycle("Onboarding").in("status", FINISHED_STATUSES) : NONE,
    canOnboarding ? lifecycle("Offboarding").not("status", "in", finished) : NONE,
    canOnboarding ? lifecycle("Offboarding").in("status", FINISHED_STATUSES) : NONE,
    // What the Start clearance panel needs, the same as on Clearance Requests.
    canStartClearance
      ? hr.from("clearance_slots").select("slot_key, label, scope").eq("is_active", true).order("sort_order")
      : { data: null, error: null },
    canStartClearance ? hr.rpc("clearance_list_signers") : { data: null, error: null },
  ]);

  const slots = clearanceSlots.error ? null : clearanceSlots.data;
  const signers = clearanceSigners.error ? null : clearanceSigners.data;
  const hasAnyCard = canTickets || canFeedback || canClearance || canOnboarding;

  return (
    <div className="py-4">
      <PageHeader title="HR Dashboard" />

      {!hasAnyCard ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-sm text-slate-600">
            You don&apos;t have access to any HR queues. Contact whoever manages HR Role Permissions if this
            seems wrong.
          </p>
        </div>
      ) : (
        // Wide screens: the two ticket cards share the top row (3 of 6 columns each); Clearance,
        // Onboarding and Offboarding share the second (2 of 6 each), so nothing scrolls.
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
          {canTickets && (
            <CountCard
              href="/hr/feedback"
              icon={TicketIcon}
              title="Open Tickets"
              count={countOf(ticketsOpen)}
              className="lg:col-span-3"
            />
          )}

          {canFeedback && (
            <CountCard
              href="/hr/feedback/anonymous"
              icon={ChatIcon}
              title="Open Anonymous Feedback"
              count={countOf(feedbackOpen)}
              className="lg:col-span-3"
            />
          )}

          {canClearance && (
            <SummaryCard
              href="/hr/clearance-requests"
              icon={LogIcon}
              title="Clearance"
              open={countOf(clearanceOpen)}
              closed={countOf(clearanceClosed)}
              className="lg:col-span-2"
              action={
                slots &&
                signers && (
                  <StartClearancePanel
                    slots={slots}
                    signers={signers.map((g) => ({
                      slot_key: g.slot_key,
                      site_id: g.site_id,
                      department_id: g.department_id,
                    }))}
                    minDate={addDays(today, -30)}
                    maxDate={addDays(today, 365)}
                    triggerLabel="+ Start"
                    triggerClassName={quickActionClass}
                  />
                )
              }
            />
          )}

          {canOnboarding && (
            <SummaryCard
              href="/hr/onboarding?kind=Onboarding"
              icon={UsersIcon}
              title="Onboarding"
              open={countOf(onboardingOpen)}
              closed={countOf(onboardingClosed)}
              className="lg:col-span-2"
              action={
                canNewOnboarding && (
                  <Link href="/it/onboarding/new?kind=Onboarding" className={quickActionClass}>
                    + New
                  </Link>
                )
              }
            />
          )}

          {canOnboarding && (
            <SummaryCard
              href="/hr/onboarding?kind=Offboarding"
              icon={LogoutIcon}
              title="Offboarding"
              open={countOf(offboardingOpen)}
              closed={countOf(offboardingClosed)}
              className="lg:col-span-2"
            />
          )}
        </div>
      )}
    </div>
  );
}
