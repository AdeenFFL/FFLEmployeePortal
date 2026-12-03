"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { StatusPill } from "@/components/status-pill";
import { UsersIcon, CheckIcon, XIcon, MailIcon } from "@/components/icons";
import { getInitials } from "@/lib/format/initials";
import type { UserStatus } from "@/types/database";

export type EmployeeRow = {
  id: string;
  name: string;
  employeeCode: string | null;
  designation: string | null;
  department: string | null;
  site: string | null;
  employmentType: string | null;
  dateOfJoining: string | null;
  status: UserStatus;
  personalEmail: string | null;
  phone: string | null;
  // The IT onboarding request that brought them in, if there was one (person_id-linked).
  onboardingId: string | null;
  onboardingNumber: string | null;
  onboardingStatus: string | null;
};

const EMPLOYMENT_TYPE_LABEL: Record<string, string> = {
  permanent: "Permanent",
  contractual_with_email: "Contractual — with email",
  contractual_no_email: "Contractual — no email",
  third_party_vendor: "3rd-party / Vendor",
};

const STATUS_FILTERS: { key: "all" | UserStatus; label: string }[] = [
  { key: "all", label: "All" },
  { key: "Active", label: "Active" },
  { key: "Inactive", label: "Inactive" },
  { key: "Suspended", label: "Suspended" },
];

const STATUS_TONE: Record<UserStatus, "positive" | "neutral" | "warning"> = {
  Active: "positive",
  Inactive: "neutral",
  Suspended: "warning",
};

function shortDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });
}

const AVATAR_TONES = [
  "bg-blue-100 text-blue-700",
  "bg-emerald-100 text-emerald-700",
  "bg-amber-100 text-amber-700",
  "bg-violet-100 text-violet-700",
  "bg-rose-100 text-rose-700",
  "bg-cyan-100 text-cyan-700",
];
function avatarTone(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
}

function Avatar({ name, seed, muted }: { name: string; seed: string; muted?: boolean }) {
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
        muted ? "bg-slate-100 text-slate-400" : avatarTone(seed)
      }`}
    >
      {getInitials(name)}
    </span>
  );
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      aria-hidden="true"
      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

const SUMMARY_TONES = {
  blue: "bg-blue-50 text-blue-700",
  emerald: "bg-emerald-50 text-emerald-700",
  slate: "bg-slate-100 text-slate-500",
  amber: "bg-amber-50 text-amber-700",
} as const;

function SummaryCard({
  icon,
  label,
  count,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  count: number;
  tone: keyof typeof SUMMARY_TONES;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3.5 shadow-sm">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${SUMMARY_TONES[tone]}`}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xl font-semibold tabular-nums text-slate-900">{count}</p>
        <p className="truncate text-xs text-slate-500">{label}</p>
      </div>
    </div>
  );
}

const norm = (s: string | null | undefined) => (s ?? "").toLowerCase();

// A read-only directory: search as you type (name, employee ID, designation, department, site),
// filtered by status in the browser. Same visual language as /admin/users — pill-stacked name +
// designation, soft colour-coded status, no dense column-per-field layout.
export function EmployeesDirectory({ employees }: { employees: EmployeeRow[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | UserStatus>("all");

  const terms = norm(query).split(/\s+/).filter(Boolean);
  const matches = (fields: (string | null)[]) => {
    const hay = fields.map(norm).join(" ");
    return terms.every((t) => hay.includes(t));
  };

  const shown = useMemo(
    () =>
      employees.filter(
        (e) =>
          (status === "all" || e.status === status) &&
          matches([e.name, e.employeeCode, e.designation, e.department, e.site, e.personalEmail]),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [employees, status, query],
  );

  const statusCount = (key: "all" | UserStatus) =>
    employees.filter((e) => key === "all" || e.status === key).length;
  const onboardedCount = employees.filter((e) => e.onboardingId).length;
  const filtered = Boolean(query || status !== "all");

  return (
    <div>
      {/* Summary cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard icon={<UsersIcon className="h-5 w-5" />} label="Total employees" count={employees.length} tone="blue" />
        <SummaryCard icon={<CheckIcon className="h-5 w-5" />} label="Active" count={statusCount("Active")} tone="emerald" />
        <SummaryCard icon={<XIcon className="h-5 w-5" />} label="Inactive" count={statusCount("Inactive")} tone="slate" />
        <SummaryCard icon={<MailIcon className="h-5 w-5" />} label="Via onboarding" count={onboardedCount} tone="amber" />
      </div>

      {/* Search + filters */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <SearchIcon />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, employee ID, designation, department or site…"
            aria-label="Search employees"
            className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
        <div role="group" aria-label="Filter by status" className="inline-flex shrink-0 rounded-full bg-slate-100 p-1">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setStatus(s.key)}
              aria-pressed={status === s.key}
              className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                status === s.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {s.label}
              <span className="ml-1 text-xs text-slate-400">{statusCount(s.key)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs font-medium text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">Employee</th>
                <th className="px-4 py-3 font-medium">Site</th>
                <th className="px-4 py-3 font-medium">Employment type</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Onboarding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((e) => {
                const inactive = e.status !== "Active";
                return (
                  <tr key={e.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={e.name} seed={e.id} muted={inactive} />
                        <div className="min-w-0 space-y-1">
                          <span
                            className={`inline-flex max-w-full truncate rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              inactive ? "bg-slate-100 text-slate-400" : "bg-blue-50 text-blue-700"
                            }`}
                            title={e.name}
                          >
                            {e.name}
                          </span>
                          {(e.designation || e.department) && (
                            <span className="block w-fit max-w-full truncate rounded-full bg-slate-50 px-2.5 py-0.5 text-xs text-slate-500">
                              {e.designation ?? "—"}
                              {e.department ? ` · ${e.department}` : ""}
                            </span>
                          )}
                          <p className="truncate pl-0.5 text-xs text-slate-400">
                            {e.employeeCode ? `ID ${e.employeeCode}` : "No employee ID"}
                            {e.personalEmail ? ` · ${e.personalEmail}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{e.site ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {e.employmentType ? (EMPLOYMENT_TYPE_LABEL[e.employmentType] ?? e.employmentType) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">{shortDate(e.dateOfJoining)}</td>
                    <td className="px-4 py-3">
                      <StatusPill label={e.status} tone={STATUS_TONE[e.status]} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {e.onboardingId ? (
                        <Link
                          href={`/it/onboarding/${e.onboardingId}`}
                          className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:underline"
                        >
                          {e.onboardingNumber ?? "View request"}
                        </Link>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {shown.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <UsersIcon className="h-5 w-5" />
            </span>
            <p className="text-sm font-semibold text-slate-900">{filtered ? "No employees match" : "No employees yet"}</p>
            <p className="mt-1 text-sm text-slate-500">
              {filtered ? "Try another name, ID or status." : "Employees appear here once onboarded."}
            </p>
            {filtered && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setStatus("all");
                }}
                className="mt-3 text-sm font-medium text-blue-700 hover:underline"
              >
                Clear search and filters
              </button>
            )}
          </div>
        ) : (
          <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-400">
            {shown.length === employees.length
              ? `${employees.length} employee${employees.length === 1 ? "" : "s"}`
              : `Showing ${shown.length} of ${employees.length} employees`}
          </p>
        )}
      </div>
    </div>
  );
}
