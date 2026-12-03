"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { IconButton, IconLink } from "@/components/icon-button";
import { MailIcon, PencilIcon, TrashIcon, UsersIcon, CheckIcon, XIcon } from "@/components/icons";
import { getInitials } from "@/lib/format/initials";
import type { UserStatus } from "@/types/database";
import { resendInviteEmail, revokeInvitation } from "./actions";
import { DeleteUserButton } from "./delete-user-button";
import { UserStatusAction } from "./status-action";

export type UserRow = {
  id: string;
  name: string | null;
  email: string | null;
  roleId: string | null;
  roleName: string | null;
  designation: string | null;
  department: string | null;
  employeeCode: string | null;
  status: UserStatus;
  lastLogin: string | null;
  // Open asset assignments (Fixed Assets).
  assetsHeld: number;
};

export type InviteRow = {
  email: string;
  name: string | null;
  roleName: string | null;
  invitedAt: string;
  onboardingId: string | null;
  onboardingNumber: string | null;
};

const STATUS_FILTERS: { key: "all" | UserStatus; label: string }[] = [
  { key: "all", label: "All" },
  { key: "Active", label: "Active" },
  { key: "Inactive", label: "Inactive" },
  { key: "Suspended", label: "Suspended" },
];

// A fixed time zone, so the server render and the browser print the same text.
function shortDate(iso: string | null) {
  if (!iso) return "Never";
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

const norm = (s: string | null | undefined) => (s ?? "").toLowerCase();

// Quick-glance counts above the table (point 2 of the UI feedback) — a soft-toned card per
// status, plus pending invites, so the admin doesn't have to read the whole table to know the
// shape of things.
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

// The User Management list: search as you type (name, email, designation, department, employee
// ID, role), filtered by role and status in the browser with no reload. Pending invites sit in a
// side column rather than a second tab, so they're always visible — even with a couple hundred
// users in the main table, invites never scroll out of view. Edit / delete / status still go
// through the same server actions.
export function UsersDirectory({
  users,
  invites,
  roles,
}: {
  users: UserRow[];
  invites: InviteRow[];
  roles: { id: string; name: string }[];
}) {
  const [query, setQuery] = useState("");
  const [roleId, setRoleId] = useState("");
  const [status, setStatus] = useState<"all" | UserStatus>("all");

  const terms = norm(query).split(/\s+/).filter(Boolean);
  const matches = (fields: (string | null)[]) => {
    const hay = fields.map(norm).join(" ");
    return terms.every((t) => hay.includes(t));
  };

  const shownUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          (!roleId || u.roleId === roleId) &&
          (status === "all" || u.status === status) &&
          matches([u.name, u.email, u.designation, u.department, u.employeeCode, u.roleName]),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [users, roleId, status, query],
  );

  const statusCount = (key: "all" | UserStatus) =>
    users.filter((u) => (!roleId || u.roleId === roleId) && (key === "all" || u.status === key)).length;
  const filtered = Boolean(query || roleId || status !== "all");

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        {/* Summary cards */}
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SummaryCard icon={<UsersIcon className="h-5 w-5" />} label="Total users" count={users.length} tone="blue" />
          <SummaryCard
            icon={<CheckIcon className="h-5 w-5" />}
            label="Active"
            count={statusCount("Active")}
            tone="emerald"
          />
          <SummaryCard
            icon={<XIcon className="h-5 w-5" />}
            label="Inactive"
            count={statusCount("Inactive")}
            tone="slate"
          />
          <SummaryCard
            icon={<MailIcon className="h-5 w-5" />}
            label="Pending invites"
            count={invites.length}
            tone="amber"
          />
        </div>

        {/* Search + filters, one row */}
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <SearchIcon />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, email, designation, department or employee ID…"
              aria-label="Search users"
              className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <select
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
            aria-label="Filter by role"
            className="rounded-full border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">All roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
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
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Assets</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shownUsers.map((u) => {
                  const display = u.name ?? u.email ?? "—";
                  const inactive = u.status !== "Active";
                  return (
                    <tr key={u.id} className="group transition-colors hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={display} seed={u.id} muted={inactive} />
                          <div className="min-w-0 space-y-1">
                            <span
                              className={`inline-flex max-w-full truncate rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                inactive ? "bg-slate-100 text-slate-400" : "bg-blue-50 text-blue-700"
                              }`}
                              title={display}
                            >
                              {display}
                            </span>
                            {u.designation && (
                              <span className="block w-fit max-w-full truncate rounded-full bg-slate-50 px-2.5 py-0.5 text-xs text-slate-500">
                                {u.designation}
                                {u.department ? ` · ${u.department}` : ""}
                              </span>
                            )}
                            {u.email && u.email !== display && (
                              <p className="truncate pl-0.5 text-xs text-slate-400">{u.email}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {u.roleName ? (
                          <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700">
                            {u.roleName}
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                            No role yet
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {u.assetsHeld > 0 ? (
                          <Link
                            href={`/it/inventory?holder=${u.id}`}
                            title={`See the ${u.assetsHeld} asset${u.assetsHeld === 1 ? "" : "s"} ${display} holds`}
                            className={`rounded-full px-2.5 py-1 text-xs font-medium hover:underline ${
                              inactive ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-blue-700"
                            }`}
                          >
                            {u.assetsHeld} held{inactive ? ": not returned" : ""}
                          </Link>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <UserStatusAction
                          personId={u.id}
                          displayName={display}
                          status={u.status}
                          assetsHeld={u.assetsHeld}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1 opacity-60 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <IconLink
                            href={`/admin/users?edit=${encodeURIComponent(u.email ?? "")}`}
                            icon={<PencilIcon className="h-4 w-4" />}
                            label={`Edit ${display}`}
                            tone="primary"
                          />
                          <DeleteUserButton
                            personId={u.id}
                            confirmMessage={`Permanently delete ${display}? This deletes their account and ALL associated data (tickets, messages, assets, onboarding records — including ones owned by other people but assigned to or touched by them). This cannot be undone.`}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {shownUsers.length === 0 ? (
            <EmptyState
              title={filtered ? "No users match" : "No users yet"}
              hint={filtered ? "Try another name, role or status." : "Add the first user to get started."}
              onClear={
                filtered
                  ? () => {
                      setQuery("");
                      setRoleId("");
                      setStatus("all");
                    }
                  : undefined
              }
            />
          ) : (
            <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-400">
              {shownUsers.length === users.length
                ? `${users.length} user${users.length === 1 ? "" : "s"}`
                : `Showing ${shownUsers.length} of ${users.length} users`}
            </p>
          )}
        </div>
      </div>

      {/* Pending invites: its own column, not a tab, so it stays visible beside however long the
          users table gets. */}
      <div className="lg:sticky lg:top-6 lg:self-start">
        <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Pending invites <span className="ml-1 text-xs font-normal text-slate-400">{invites.length}</span>
            </h2>
          </div>
          {invites.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-400">No pending invites.</p>
          ) : (
            <ul className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto">
              {invites.map((i) => {
                const display = i.name ?? i.email;
                return (
                  <li key={i.email} className="group px-4 py-3 hover:bg-slate-50/70">
                    <div className="flex items-start gap-2.5">
                      <Avatar name={display} seed={i.email} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">{display}</p>
                        <p className="truncate text-xs text-slate-500">{i.email}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {i.roleName && (
                            <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">
                              {i.roleName}
                            </span>
                          )}
                          {i.onboardingId && (
                            <Link
                              href={`/it/onboarding/${i.onboardingId}`}
                              className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:underline"
                            >
                              Onboarding {i.onboardingNumber ?? ""}
                            </Link>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">Invited {shortDate(i.invitedAt)}</p>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-end gap-1 opacity-60 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <form action={resendInviteEmail.bind(null, i.email)}>
                        <IconButton icon={<MailIcon className="h-4 w-4" />} label="Resend invite email" tone="primary" />
                      </form>
                      <IconLink
                        href={`/admin/users?edit=${encodeURIComponent(i.email)}`}
                        icon={<PencilIcon className="h-4 w-4" />}
                        label="Edit invite"
                      />
                      <form action={revokeInvitation.bind(null, i.email)}>
                        <IconButton icon={<TrashIcon className="h-4 w-4" />} label="Revoke invite" tone="danger" />
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyState({ title, hint, onClear }: { title: string; hint: string; onClear?: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className="h-5 w-5" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
      </span>
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{hint}</p>
      {onClear && (
        <button type="button" onClick={onClear} className="mt-3 text-sm font-medium text-blue-700 hover:underline">
          Clear search and filters
        </button>
      )}
    </div>
  );
}
