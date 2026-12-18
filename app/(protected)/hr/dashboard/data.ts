import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { FINISHED_STATUSES } from "@/lib/it/onboarding";
import { loadMySigningTasks } from "../clearance/it-clearance-work";
import { addDays, karachiToday } from "../clearance-requests/clearance-view";

// Everything the HR Dashboard shows, read in one place. Nothing here writes to the database or
// needs anything new in it: each figure is computed from the tables the HR screens already read,
// under the same RLS, so a viewer only ever counts what they could open themselves.

type Client = SupabaseClient<Database>;

// HR tickets and anonymous feedback have no due date: they count as overdue once open this long.
export const OVERDUE_AFTER_DAYS = 7;
export const WEEKS_SHOWN = 8;
export const RESOLUTION_WINDOW_DAYS = 90;

const DAY_MS = 86_400_000;
const TZ = "Asia/Karachi";

export type RequestType = "tickets" | "onboarding" | "offboarding" | "clearance" | "feedback";

// One fixed order everywhere (summary, tabs, charts).
export const REQUEST_TYPES: { key: RequestType; label: string; href: string }[] = [
  { key: "tickets", label: "HR Tickets", href: "/hr/feedback" },
  { key: "onboarding", label: "Onboarding", href: "/hr/onboarding?kind=Onboarding" },
  { key: "offboarding", label: "Offboarding", href: "/hr/onboarding?kind=Offboarding" },
  { key: "clearance", label: "Clearance", href: "/hr/clearance-requests" },
  { key: "feedback", label: "Anonymous Feedback", href: "/hr/feedback/anonymous" },
];

export type Access = Record<RequestType, boolean>;

// The same permission keys as each screen's entry in lib/auth/route-permissions.ts.
export function accessFrom(granted: Set<string>): Access {
  const lifecycle = granted.has("hr.onboarding.create") || granted.has("it.onboarding.read");
  return {
    tickets: granted.has("hr.tickets.read"),
    feedback: granted.has("hr.anonymous_feedback.read"),
    clearance: granted.has("hr.clearance.read_all"),
    onboarding: lifecycle,
    offboarding: lifecycle,
  };
}

export type TypeStats = {
  open: number;
  closed: number | null;
  overdue: number;
  // created_at of every open request (for the age buckets).
  openCreated: string[];
  // created_at of everything raised in the last WEEKS_SHOWN weeks.
  raised: string[];
  // Days from raised to resolved, for requests resolved in the last RESOLUTION_WINDOW_DAYS days.
  resolutionDays: number[];
};

type Window = { today: string; now: number; raisedSince: string; resolvedSince: string };

const head = { count: "exact", head: true } as const;
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;
const countOrNull = (r: { count: number | null; error: unknown }) => (r.error ? null : (r.count ?? 0));

async function ticketStats(supabase: Client, w: Window): Promise<TypeStats | null> {
  const t = () => supabase.schema("hr").from("tickets");
  const [open, closed, raised, resolved] = await Promise.all([
    t().select("created_at").in("status", ["Open", "In Progress"]),
    t().select("id", head).in("status", ["Resolved", "Closed"]),
    t().select("created_at").gte("created_at", w.raisedSince),
    t().select("created_at, updated_at").in("status", ["Resolved", "Closed"]).gte("updated_at", w.resolvedSince),
  ]);
  if (open.error) return null;
  const openCreated = open.data.map((r) => r.created_at);
  return {
    open: openCreated.length,
    closed: countOrNull(closed),
    overdue: openCreated.filter((c) => w.now - Date.parse(c) > OVERDUE_AFTER_DAYS * DAY_MS).length,
    openCreated,
    raised: (raised.data ?? []).map((r) => r.created_at),
    // No resolved-at column: the last update of a Resolved / Closed ticket stands in for it.
    resolutionDays: (resolved.data ?? []).map((r) => daysBetween(r.created_at, r.updated_at)),
  };
}

async function feedbackStats(supabase: Client, w: Window): Promise<TypeStats | null> {
  const t = () => supabase.schema("hr").from("anonymous_conversations");
  const [open, closed, raised, resolved] = await Promise.all([
    t().select("created_at").eq("status", "Open"),
    t().select("id", head).eq("status", "Closed"),
    t().select("created_at").gte("created_at", w.raisedSince),
    t().select("created_at, updated_at").eq("status", "Closed").gte("updated_at", w.resolvedSince),
  ]);
  if (open.error) return null;
  const openCreated = open.data.map((r) => r.created_at);
  return {
    open: openCreated.length,
    closed: countOrNull(closed),
    overdue: openCreated.filter((c) => w.now - Date.parse(c) > OVERDUE_AFTER_DAYS * DAY_MS).length,
    openCreated,
    raised: (raised.data ?? []).map((r) => r.created_at),
    resolutionDays: (resolved.data ?? []).map((r) => daysBetween(r.created_at, r.updated_at)),
  };
}

async function clearanceStats(supabase: Client, w: Window): Promise<TypeStats | null> {
  const t = () => supabase.schema("hr").from("clearance_cases");
  const [open, closed, raised, resolved] = await Promise.all([
    t().select("created_at, last_working_date").in("status", ["Submitted", "In Clearance"]),
    t().select("id", head).in("status", ["Completed", "Cancelled"]),
    t().select("created_at").gte("created_at", w.raisedSince),
    t().select("created_at, completed_at").eq("status", "Completed").gte("completed_at", w.resolvedSince),
  ]);
  if (open.error) return null;
  return {
    open: open.data.length,
    closed: countOrNull(closed),
    // Still open after the employee's last working day.
    overdue: open.data.filter((r) => r.last_working_date < w.today).length,
    openCreated: open.data.map((r) => r.created_at),
    raised: (raised.data ?? []).map((r) => r.created_at),
    resolutionDays: (resolved.data ?? []).flatMap((r) => (r.completed_at ? [daysBetween(r.created_at, r.completed_at)] : [])),
  };
}

async function lifecycleStats(supabase: Client, w: Window, kind: "Onboarding" | "Offboarding"): Promise<TypeStats | null> {
  const t = () => supabase.schema("it").from("onboarding_offboarding");
  const finished = `(${FINISHED_STATUSES.join(",")})`;
  const [open, closed, raised, resolved] = await Promise.all([
    t().select("created_at, due_date").eq("kind", kind).not("status", "in", finished),
    t().select("id", head).eq("kind", kind).in("status", FINISHED_STATUSES),
    t().select("created_at").eq("kind", kind).gte("created_at", w.raisedSince),
    t()
      .select("created_at, completed_at, closed_at")
      .eq("kind", kind)
      .in("status", ["Completed", "Closed"])
      .or(`completed_at.gte."${w.resolvedSince}",closed_at.gte."${w.resolvedSince}"`),
  ]);
  if (open.error) return null;
  return {
    open: open.data.length,
    closed: countOrNull(closed),
    // Still open after its due date.
    overdue: open.data.filter((r) => r.due_date !== null && r.due_date < w.today).length,
    openCreated: open.data.map((r) => r.created_at),
    raised: (raised.data ?? []).map((r) => r.created_at),
    resolutionDays: (resolved.data ?? []).flatMap((r) => {
      const end = r.completed_at ?? r.closed_at;
      return end ? [daysBetween(r.created_at, end)] : [];
    }),
  };
}

export type AgeBucket = { label: string; count: number };

export type MyWork = {
  assigned: number;
  approvals: number;
  overdue: number;
};

export type DashboardData = {
  stats: Partial<Record<RequestType, TypeStats | null>>;
  ages: AgeBucket[];
  weeks: { label: string; count: number }[];
  myWork: MyWork;
};

// Monday of the week a date (YYYY-MM-DD) falls in.
function weekStart(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7;
  return addDays(day, -offset);
}

const karachiDay = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
const weekLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export async function loadDashboard(
  supabase: Client,
  access: Access,
  options: { canForward: boolean },
): Promise<DashboardData> {
  const now = Date.now();
  const today = karachiToday();
  const firstWeek = addDays(weekStart(today), -7 * (WEEKS_SHOWN - 1));
  const w: Window = {
    today,
    now,
    raisedSince: `${firstWeek}T00:00:00+05:00`,
    resolvedSince: new Date(now - RESOLUTION_WINDOW_DAYS * DAY_MS).toISOString(),
  };

  const none = Promise.resolve(null);
  const [tickets, feedback, clearance, onboarding, offboarding, myWork] = await Promise.all([
    access.tickets ? ticketStats(supabase, w) : none,
    access.feedback ? feedbackStats(supabase, w) : none,
    access.clearance ? clearanceStats(supabase, w) : none,
    access.onboarding ? lifecycleStats(supabase, w, "Onboarding") : none,
    access.offboarding ? lifecycleStats(supabase, w, "Offboarding") : none,
    loadMyWork(supabase, w, options.canForward),
  ]);
  const stats: DashboardData["stats"] = {};
  if (access.tickets) stats.tickets = tickets;
  if (access.feedback) stats.feedback = feedback;
  if (access.clearance) stats.clearance = clearance;
  if (access.onboarding) stats.onboarding = onboarding;
  if (access.offboarding) stats.offboarding = offboarding;

  const all = Object.values(stats).filter((s): s is TypeStats => Boolean(s));

  const ages: AgeBucket[] = [
    { label: "Less than 1 day", count: 0 },
    { label: "1–3 days", count: 0 },
    { label: "3–7 days", count: 0 },
    { label: "More than 7 days", count: 0 },
  ];
  for (const created of all.flatMap((s) => s.openCreated)) {
    const days = (now - Date.parse(created)) / DAY_MS;
    ages[days < 1 ? 0 : days < 3 ? 1 : days < 7 ? 2 : 3].count += 1;
  }

  const weeks = Array.from({ length: WEEKS_SHOWN }, (_, i) => {
    const start = addDays(firstWeek, 7 * i);
    return { start, label: weekLabel.format(new Date(`${start}T00:00:00Z`)), count: 0 };
  });
  for (const created of all.flatMap((s) => s.raised)) {
    const start = weekStart(karachiDay.format(new Date(created)));
    const week = weeks.find((wk) => wk.start === start);
    if (week) week.count += 1;
  }

  return { stats, ages, weeks: weeks.map(({ label, count }) => ({ label, count })), myWork };
}

// "Your Work": the same items as My Tasks (/it/my-work), plus HR tickets assigned to me, which
// are worked from the Ticket Queue. Overdue: an HR ticket open more than OVERDUE_AFTER_DAYS, or
// clearance work for an employee whose last working day has passed.
async function loadMyWork(supabase: Client, w: Window, canForward: boolean): Promise<MyWork> {
  const { data: personId } = await supabase.rpc("current_person_id");
  if (!personId) return { assigned: 0, approvals: 0, overdue: 0 };
  const hr = supabase.schema("hr");
  const it = supabase.schema("it");

  const [hrTickets, itTickets, itTicketTasks, checklist, lines, assets, handovers, signing, toForward] =
    await Promise.all([
      hr.from("tickets").select("created_at").eq("assigned_to_person_id", personId).in("status", ["Open", "In Progress"]),
      it.from("tickets").select("id", head).eq("assigned_to_person_id", personId).not("status", "in", "(Resolved,Closed)"),
      it.from("ticket_tasks").select("id", head).eq("assigned_to_person_id", personId).in("status", ["Pending", "In Progress"]),
      it.from("checklist_items").select("id", head).eq("assigned_to_person_id", personId).in("status", ["Pending", "In Progress"]),
      hr.rpc("my_clearance_tasks"),
      hr.rpc("my_clearance_asset_tasks"),
      hr.rpc("my_handover_requests"),
      loadMySigningTasks(supabase, personId, "open"),
      canForward
        ? hr.from("clearance_cases").select("last_working_date").eq("status", "Submitted")
        : Promise.resolve({ data: [] as { last_working_date: string }[], error: null }),
    ]);

  const headCount = (r: { count: number | null; error: unknown }) => (r.error ? 0 : (r.count ?? 0));

  // Clearance lines and asset returns handed to me, one task per case (as on My Tasks).
  const caseTasks = new Map<string, string>();
  for (const t of lines.error ? [] : (lines.data ?? [])) {
    if (t.case_status === "In Clearance" && !t.part_locked && !t.outcome) caseTasks.set(t.case_id, t.last_working_date);
  }
  for (const t of assets.error ? [] : (assets.data ?? [])) {
    if (t.case_status === "In Clearance" && !t.part_locked && !t.returned) caseTasks.set(t.case_id, t.last_working_date);
  }
  const openHandovers = (handovers.error ? [] : (handovers.data ?? [])).filter(
    (h) => h.case_status === "In Clearance" && !h.confirmed_at,
  );
  const myHrTickets = hrTickets.error ? [] : (hrTickets.data ?? []);

  // Last working days of the cases I must sign (the signing list doesn't carry them).
  const signCaseIds = [...new Set(signing.map((s) => s.caseId))];
  const { data: signCases } = signCaseIds.length
    ? await hr.from("clearance_cases").select("id, last_working_date").in("id", signCaseIds)
    : { data: [] as { id: string; last_working_date: string }[] };
  const lastDayById = new Map((signCases ?? []).map((c) => [c.id, c.last_working_date]));
  const forwardCases = toForward.error ? [] : (toForward.data ?? []);

  const pastDay = (day: string | undefined) => day !== undefined && day < w.today;

  return {
    assigned:
      myHrTickets.length +
      headCount(itTickets) +
      headCount(itTicketTasks) +
      headCount(checklist) +
      caseTasks.size +
      openHandovers.length,
    approvals: signing.length + forwardCases.length,
    overdue:
      myHrTickets.filter((t) => w.now - Date.parse(t.created_at) > OVERDUE_AFTER_DAYS * DAY_MS).length +
      [...caseTasks.values()].filter((d) => pastDay(d)).length +
      openHandovers.filter((h) => pastDay(h.last_working_date)).length +
      signing.filter((s) => pastDay(lastDayById.get(s.caseId))).length +
      forwardCases.filter((c) => pastDay(c.last_working_date)).length,
  };
}

// ---------------------------------------------------------------------------------------------
// Dashboard tabs: the newest open requests of one type.

export const TAB_ROWS = 5;

export type TabRow = {
  id: string;
  href: string;
  reference: string;
  name: string;
  detail: string | null;
  // The date that matters for this type (raised, joining, last day), YYYY-MM-DD or a timestamp.
  date: string | null;
  createdAt: string;
  status: string;
  // Whole days since it was raised.
  ageDays: number;
};

export async function loadTabRows(supabase: Client, tab: RequestType): Promise<TabRow[] | null> {
  const rows = await loadTabRowsRaw(supabase, tab);
  const now = Date.now();
  return rows && rows.map((r) => ({ ...r, ageDays: Math.floor((now - Date.parse(r.createdAt)) / DAY_MS) }));
}

export const TAB_DATE_LABEL: Record<RequestType, string> = {
  tickets: "Raised",
  onboarding: "Joining date",
  offboarding: "Last working day",
  clearance: "Last working day",
  feedback: "Raised",
};

async function loadTabRowsRaw(supabase: Client, tab: RequestType): Promise<Omit<TabRow, "ageDays">[] | null> {
  if (tab === "tickets") {
    const { data, error } = await supabase
      .schema("hr")
      .from("tickets")
      .select("id, subject, status, created_at, person_id, ticket_categories(name)")
      .in("status", ["Open", "In Progress"])
      .order("created_at", { ascending: false })
      .limit(TAB_ROWS);
    if (error) return null;
    const personIds = [...new Set(data.map((t) => t.person_id))];
    const { data: people } = personIds.length
      ? await supabase.from("persons").select("id, full_name").in("id", personIds)
      : { data: [] as { id: string; full_name: string }[] };
    const nameById = new Map((people ?? []).map((p) => [p.id, p.full_name]));
    return data.map((t) => ({
      id: t.id,
      href: `/hr/tickets/${t.id}`,
      reference: t.subject,
      name: nameById.get(t.person_id) ?? "Unknown",
      detail: t.ticket_categories?.name ?? "General",
      date: t.created_at,
      createdAt: t.created_at,
      status: t.status,
    }));
  }

  if (tab === "feedback") {
    const { data, error } = await supabase
      .schema("hr")
      .from("anonymous_conversations")
      .select("id, status, created_at, department_org_unit_id")
      .eq("status", "Open")
      .order("created_at", { ascending: false })
      .limit(TAB_ROWS);
    if (error) return null;
    const deptIds = [...new Set(data.map((c) => c.department_org_unit_id))];
    const { data: depts } = deptIds.length
      ? await supabase.from("org_units").select("id, name").in("id", deptIds)
      : { data: [] as { id: string; name: string }[] };
    const deptById = new Map((depts ?? []).map((d) => [d.id, d.name]));
    return data.map((c) => ({
      id: c.id,
      href: `/hr/feedback/anonymous/${c.id}`,
      reference: "Anonymous",
      name: deptById.get(c.department_org_unit_id) ?? "Unknown department",
      detail: null,
      date: c.created_at,
      createdAt: c.created_at,
      status: c.status,
    }));
  }

  if (tab === "clearance") {
    const { data, error } = await supabase
      .schema("hr")
      .from("clearance_cases")
      .select("id, case_number, employee_name, designation, last_working_date, status, created_at")
      .in("status", ["Submitted", "In Clearance"])
      .order("created_at", { ascending: false })
      .limit(TAB_ROWS);
    if (error) return null;
    return data.map((c) => ({
      id: c.id,
      href: `/hr/clearance-requests/${c.id}`,
      reference: c.case_number,
      name: c.employee_name,
      detail: c.designation,
      date: c.last_working_date,
      createdAt: c.created_at,
      status: c.status,
    }));
  }

  const kind = tab === "onboarding" ? "Onboarding" : "Offboarding";
  const { data, error } = await supabase
    .schema("it")
    .from("onboarding_offboarding")
    .select("id, request_number, employee_name, designation, joining_date, last_working_date, status, created_at")
    .eq("kind", kind)
    .not("status", "in", `(${FINISHED_STATUSES.join(",")})`)
    .order("created_at", { ascending: false })
    .limit(TAB_ROWS);
  if (error) return null;
  return data.map((r) => ({
    id: r.id,
    href: `/hr/onboarding/${r.id}`,
    reference: r.request_number,
    name: r.employee_name,
    detail: r.designation,
    date: kind === "Onboarding" ? r.joining_date : r.last_working_date,
    createdAt: r.created_at,
    status: r.status,
  }));
}
