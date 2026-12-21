import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ChatIcon, LogIcon, LogoutIcon, TicketIcon, UsersIcon } from "@/components/icons";
import { getCurrentUserNav } from "../../current-user";
import { StartClearancePanel } from "../clearance-requests/start-panel";
import { addDays, karachiToday } from "../clearance-requests/clearance-view";
import {
  ActionLabel,
  ArrowLink,
  CountList,
  ProgressList,
  Section,
  SummaryCard,
  actionButtonClass,
  cardClass,
} from "./dashboard-cards";
import { BarList, ChartCard, ColumnChart, OpenClosedList } from "./charts";
import { DashboardTabs } from "./dashboard-tabs";
import { AlertIcon, ApprovalIcon, ClipboardIcon } from "./icons";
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
  feedback: { title: "Anonymous Feedback", icon: ChatIcon },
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
    <div className="flex flex-col gap-6 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">HR Dashboard</h1>
          <p className="mt-0.5 text-sm text-slate-500">HR requests at a glance</p>
        </div>
        {(startClearance || canNewOnboarding) && (
          <div className="flex flex-wrap items-center gap-2">
            {startClearance}
            {canNewOnboarding && (
              <Link href="/it/onboarding/new?kind=Onboarding" className={actionButtonClass}>
                <ActionLabel>New Onboarding</ActionLabel>
              </Link>
            )}
          </div>
        )}
      </header>

      {/* 1. Summary cards */}
      {visible.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
          {SUMMARY_ORDER.filter((k) => access[k]).map((k) => (
            <SummaryCard
              key={k}
              href={REQUEST_TYPES.find((t) => t.key === k)!.href}
              icon={SUMMARY[k].icon}
              title={SUMMARY[k].title}
              count={statOf(k)?.open ?? null}
            />
          ))}
          <SummaryCard href="#overdue" icon={AlertIcon} title="Overdue Requests" count={overdueTotal} alert />
        </div>
      ) : (
        <div className={`${cardClass} p-5`}>
          <p className="text-sm text-slate-600">
            You don&apos;t have access to any HR request queues. Contact whoever manages HR Role Permissions if this
            seems wrong.
          </p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 2. Your Work */}
        <Section title="Your Work" aside={myTasksHref && <ArrowLink href={myTasksHref}>View all tasks</ArrowLink>}>
          <CountList
            items={[
              { label: "Assigned to Me", value: data.myWork.assigned, icon: ClipboardIcon, href: myTasksHref },
              { label: "Pending Approvals", value: data.myWork.approvals, icon: ApprovalIcon, href: approvalsHref },
              { label: "Overdue", value: data.myWork.overdue, icon: AlertIcon, href: myTasksHref, alert: true },
            ]}
          />
        </Section>

        {/* 3. Open Requests by Age */}
        {visible.length > 0 && (
          <Section
            title="Open Requests by Age"
            aside={<span className="text-sm text-slate-500">{openTotal.toLocaleString()} open</span>}
          >
            <ProgressList
              total={openTotal}
              rows={data.ages.map((a, i) => ({ label: a.label, value: a.count, alert: i === data.ages.length - 1 }))}
            />
          </Section>
        )}
      </div>

      {/* 4. Dashboard Tabs */}
      {activeTab && (
        <Section title="Open Requests">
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
              title="Requests per Week"
              subtitle={`Last ${WEEKS_SHOWN} weeks`}
              hint="All HR requests you can see, by the week they were raised. Weeks start on Monday."
              className="lg:col-span-2"
            >
              <ColumnChart data={data.weeks} unit={["request", "requests"]} emptyText="No requests yet" />
            </ChartCard>

            <ChartCard title="By Category" subtitle={`Raised, last ${WEEKS_SHOWN} weeks`}>
              <BarList
                rows={shown.map((t) => ({ label: t.label, value: t.stats?.raised.length ?? 0 }))}
                emptyText="No requests yet"
              />
            </ChartCard>

            <ChartCard title="Open vs. Closed" subtitle="All time">
              <OpenClosedList
                rows={shown.map((t) => ({ label: t.label, open: t.stats?.open ?? 0, closed: t.stats?.closed ?? null }))}
                emptyText="No requests yet"
              />
            </ChartCard>

            <ChartCard
              title="Avg. Resolution Time"
              subtitle={`Last ${RESOLUTION_WINDOW_DAYS} days`}
              hint="Average days from raised to resolved. HR tickets and anonymous feedback use their last update."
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
                emptyText="Nothing resolved yet"
              />
            </ChartCard>

            <ChartCard
              id="overdue"
              title="Overdue by Category"
              subtitle="Right now"
              hint={`Onboarding and offboarding past their due date, clearance past the last working day, and HR tickets or anonymous feedback open over ${OVERDUE_AFTER_DAYS} days.`}
            >
              <BarList
                rows={shown.map((t) => ({ label: t.label, value: t.stats?.overdue ?? 0 }))}
                emptyText="Nothing overdue"
              />
            </ChartCard>
          </div>
        </Section>
      )}
    </div>
  );
}
