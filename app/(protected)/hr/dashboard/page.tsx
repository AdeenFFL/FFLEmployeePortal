import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { ChatIcon, LogIcon, LogoutIcon, TicketIcon, UsersIcon } from "@/components/icons";
import { getCurrentUserNav } from "../../current-user";
import { StartClearancePanel } from "../clearance-requests/start-panel";
import { addDays, karachiToday } from "../clearance-requests/clearance-view";
import {
  ActionLabel,
  MetricsCard,
  Section,
  SummaryCard,
  actionButtonClass,
  cardClass,
  focusRing,
} from "./dashboard-cards";
import { BarList, ChartCard, ColumnChart, OpenClosedList } from "./charts";
import { DashboardTabs } from "./dashboard-tabs";
import { AlertIcon, ApprovalIcon, ArrowRightIcon, ClipboardIcon, ClockIcon } from "./icons";
import {
  OVERDUE_AFTER_DAYS,
  REQUEST_TYPES,
  RESOLUTION_WINDOW_DAYS,
  WEEKS_SHOWN,
  accessFrom,
  loadDashboard,
  loadTabRows,
  type RequestType,
} from "./data";

// The same keys as "/it/my-work" in lib/auth/route-permissions.ts.
const MY_TASKS_KEYS = [
  "it.tickets.read",
  "it.tickets.update",
  "it.onboarding.read",
  "it.onboarding.update",
  "it.onboarding.assign",
  "hr.clearance.sign",
];

const SUMMARY: Record<RequestType, { title: string; icon: (p: { className?: string }) => React.ReactNode }> = {
  tickets: { title: "Open HR Tickets", icon: TicketIcon },
  feedback: { title: "Pending Anonymous Feedback", icon: ChatIcon },
  onboarding: { title: "Active Onboarding", icon: UsersIcon },
  offboarding: { title: "Active Offboarding", icon: LogoutIcon },
  clearance: { title: "Pending Clearances", icon: LogIcon },
};
const SUMMARY_ORDER: RequestType[] = ["tickets", "feedback", "onboarding", "offboarding", "clearance"];

function formatDays(days: number) {
  return `${days < 10 ? days.toFixed(1) : Math.round(days)} days`;
}

// HR Dashboard. Every card, tab and chart covers only the request types the viewer can open
// (lib/auth/route-permissions.ts), and RLS scopes every figure to what they may see.
export default async function HrDashboardPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [{ permissions }, params] = await Promise.all([getCurrentUserNav(), searchParams]);
  const granted = new Set(permissions);
  const access = accessFrom(granted);
  const visible = REQUEST_TYPES.filter((t) => access[t.key]);
  const canForward = access.clearance && granted.has("hr.clearance.forward");
  const canNewOnboarding = granted.has("hr.onboarding.create");
  const canMyTasks = MY_TASKS_KEYS.some((k) => granted.has(k));
  const activeTab = visible.find((t) => t.key === params.tab)?.key ?? visible[0]?.key ?? null;

  const supabase = await createClient();
  const hr = supabase.schema("hr");
  const today = karachiToday();

  const [data, tabRows, slots, signers] = await Promise.all([
    loadDashboard(supabase, access, { canForward }),
    activeTab ? loadTabRows(supabase, activeTab) : Promise.resolve(null),
    // What the Start Clearance panel needs, the same as on Clearance Requests.
    canForward
      ? hr.from("clearance_slots").select("slot_key, label, scope").eq("is_active", true).order("sort_order")
      : Promise.resolve({ data: null, error: null }),
    canForward ? hr.rpc("clearance_list_signers") : Promise.resolve({ data: null, error: null }),
  ]);

  const statOf = (key: RequestType) => data.stats[key] ?? null;
  const shown = visible.map((t) => ({ ...t, stats: statOf(t.key) }));
  const overdueTotal = shown.some((t) => !t.stats) ? null : shown.reduce((sum, t) => sum + (t.stats?.overdue ?? 0), 0);
  const openTotal = data.ages.reduce((sum, a) => sum + a.count, 0);
  const myTasksHref = canMyTasks ? "/it/my-work" : undefined;
  const approvalsHref = granted.has("hr.clearance.sign")
    ? "/hr/clearance"
    : canForward
      ? "/hr/clearance-requests?status=Submitted"
      : undefined;

  const startClearance = canForward && !slots.error && !signers.error && slots.data && signers.data && (
    <StartClearancePanel
      slots={slots.data}
      signers={signers.data.map((g) => ({ slot_key: g.slot_key, site_id: g.site_id, department_id: g.department_id }))}
      minDate={addDays(today, -30)}
      maxDate={addDays(today, 365)}
      triggerLabel={<ActionLabel>Start Clearance</ActionLabel>}
      triggerClassName={actionButtonClass}
    />
  );

  return (
    <div className="flex flex-col gap-6 py-4">
      <PageHeader
        title="HR Dashboard"
        description="HR requests, your work and trends at a glance."
        action={
          (startClearance || canNewOnboarding) && (
            <div className="flex flex-wrap gap-2">
              {startClearance}
              {canNewOnboarding && (
                <Link href="/it/onboarding/new?kind=Onboarding" className={actionButtonClass}>
                  <ActionLabel>New Onboarding</ActionLabel>
                </Link>
              )}
            </div>
          )
        }
      />

      {/* 1. Summary cards */}
      {visible.length > 0 ? (
        <div className="-mt-6 grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
          {SUMMARY_ORDER.filter((k) => access[k]).map((k) => (
            <SummaryCard
              key={k}
              href={REQUEST_TYPES.find((t) => t.key === k)!.href}
              icon={SUMMARY[k].icon}
              title={SUMMARY[k].title}
              count={statOf(k)?.open ?? null}
            />
          ))}
          <SummaryCard href="#overdue" icon={AlertIcon} title="Overdue HR Requests" count={overdueTotal} alert />
        </div>
      ) : (
        <div className={`${cardClass} -mt-6 p-6`}>
          <p className="text-sm text-slate-600">
            You don&apos;t have access to any HR request queues. Contact whoever manages HR Role Permissions if this
            seems wrong.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 2. Your Work */}
        <Section title="Your Work">
          <MetricsCard
            items={[
              { label: "My Assigned Tasks", value: data.myWork.assigned, icon: ClipboardIcon, href: myTasksHref },
              { label: "Pending Approvals", value: data.myWork.approvals, icon: ApprovalIcon, href: approvalsHref },
              { label: "Overdue Tasks", value: data.myWork.overdue, icon: AlertIcon, href: myTasksHref, alert: true },
            ]}
            footer={
              myTasksHref && (
                <Link
                  href={myTasksHref}
                  className={`group inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline ${focusRing}`}
                >
                  View All Tasks
                  <ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              )
            }
          />
        </Section>

        {/* 3. Open Requests by Age */}
        {visible.length > 0 && (
          <Section
            title="Open Requests by Age"
            aside={<span className="text-xs text-slate-600">{openTotal.toLocaleString()} open in total</span>}
          >
            <MetricsCard
              columns={4}
              items={data.ages.map((a, i) => {
                const pct = openTotal > 0 ? Math.round((a.count / openTotal) * 100) : 0;
                return {
                  label: a.label,
                  value: a.count,
                  icon: ClockIcon,
                  alert: i === data.ages.length - 1,
                  footnote: (
                    <div aria-label={`${pct}% of open requests`}>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                        {pct > 0 && <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />}
                      </div>
                      <p className="mt-1 text-xs tabular-nums text-slate-600">{pct}% of open</p>
                    </div>
                  ),
                };
              })}
            />
          </Section>
        )}
      </div>

      {/* 4. Dashboard Tabs */}
      {activeTab && (
        <Section title="Open Requests" className="scroll-mt-6">
          <div id="requests" className="scroll-mt-6">
            <DashboardTabs
              tabs={shown.map((t) => ({ key: t.key, label: t.label, href: t.href, open: t.stats?.open ?? null }))}
              active={activeTab}
              rows={tabRows}
            />
          </div>
        </Section>
      )}

      {/* 5. Analytics and Reports */}
      {visible.length > 0 && (
        <Section title="Analytics and Reports">
          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <ChartCard
              title="Requests Raised per Week"
              subtitle={`All HR requests you can see, last ${WEEKS_SHOWN} weeks (weeks start Monday)`}
              className="lg:col-span-2"
            >
              <ColumnChart data={data.weeks} unit={["request", "requests"]} emptyText="No requests raised in this period." />
            </ChartCard>

            <ChartCard title="Requests by Category" subtitle={`Raised in the last ${WEEKS_SHOWN} weeks`}>
              <BarList
                rows={shown.map((t) => ({ label: t.label, value: t.stats?.raised.length ?? 0 }))}
                emptyText="No requests raised in this period."
              />
            </ChartCard>

            <ChartCard title="Open vs. Closed Requests" subtitle="All time">
              <OpenClosedList
                rows={shown.map((t) => ({ label: t.label, open: t.stats?.open ?? 0, closed: t.stats?.closed ?? null }))}
                emptyText="No requests yet."
              />
            </ChartCard>

            <ChartCard
              title="Average Resolution Time"
              subtitle={`Days from raised to resolved, for requests resolved in the last ${RESOLUTION_WINDOW_DAYS} days`}
            >
              <BarList
                rows={shown
                  .filter((t) => (t.stats?.resolutionDays.length ?? 0) > 0)
                  .map((t) => {
                    const days = t.stats!.resolutionDays;
                    return { label: t.label, value: days.reduce((s, d) => s + d, 0) / days.length };
                  })}
                format={formatDays}
                describe={(r) => {
                  const n = shown.find((t) => t.label === r.label)?.stats?.resolutionDays.length ?? 0;
                  return `${r.label}: ${formatDays(r.value)} on average, ${n} resolved`;
                }}
                emptyText={`Nothing resolved in the last ${RESOLUTION_WINDOW_DAYS} days.`}
              />
            </ChartCard>

            <ChartCard
              id="overdue"
              title="Overdue Requests by Category"
              subtitle={`Past due or last working day; tickets and feedback open over ${OVERDUE_AFTER_DAYS} days`}
            >
              <BarList
                rows={shown.map((t) => ({ label: t.label, value: t.stats?.overdue ?? 0 }))}
                emptyText="Nothing is overdue."
              />
            </ChartCard>
          </div>
        </Section>
      )}

      {visible.length > 0 && (
        <p className="-mt-3 text-xs text-slate-600">
          Overdue: onboarding and offboarding past their due date, clearance past the employee&apos;s last working day,
          and HR tickets or anonymous feedback open more than {OVERDUE_AFTER_DAYS} days. Resolution time for tickets and
          feedback uses their last update.
        </p>
      )}
    </div>
  );
}
