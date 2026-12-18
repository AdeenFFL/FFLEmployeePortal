"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { StatusPill } from "@/components/status-pill";
import { CheckIcon, CopyIcon, MailIcon, ShieldIcon, UserIcon, UsersIcon, XIcon } from "@/components/icons";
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

const PAGE_SIZE = 15;
const NA = "Not Available";

const EMPLOYMENT_TYPE_LABEL: Record<string, string> = {
  permanent: "Permanent",
  contractual_with_email: "Contractual — with email",
  contractual_no_email: "Contractual — no email",
  third_party_vendor: "3rd-party / Vendor",
};

type StatusKey = "all" | UserStatus;
const STATUS_TABS: { key: StatusKey; label: string }[] = [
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
const STATUS_ORDER: Record<UserStatus, number> = { Active: 0, Inactive: 1, Suspended: 2 };

type SortKey = "name" | "joined" | "status";
type Sort = { key: SortKey; dir: "asc" | "desc" };

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1";

function formatDate(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Karachi",
  });
}

function employmentLabel(type: string | null) {
  return type ? (EMPLOYMENT_TYPE_LABEL[type] ?? type) : null;
}

// Missing information reads "Not Available", in a lighter ink than real values.
function Value({ children }: { children: React.ReactNode }) {
  return children ? <>{children}</> : <span className="text-slate-500">{NA}</span>;
}

function Avatar({ name, muted, size = "sm" }: { name: string; muted?: boolean; size?: "sm" | "lg" }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${
        size === "lg" ? "h-12 w-12 text-sm" : "h-8 w-8 text-xs"
      } ${muted ? "bg-slate-100 text-slate-500" : "bg-blue-50 text-blue-700"}`}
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
      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function DotsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-5 w-5">
      <circle cx="12" cy="5" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="12" cy="19" r="1.6" />
    </svg>
  );
}

function SortArrow({ dir }: { dir: "asc" | "desc" | null }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true" className="h-3.5 w-3.5">
      {dir === "asc" ? (
        <path d="m7 14 5-5 5 5" />
      ) : dir === "desc" ? (
        <path d="m7 10 5 5 5-5" />
      ) : (
        <path d="m8 9 4-4 4 4M8 15l4 4 4-4" className="opacity-60" />
      )}
    </svg>
  );
}

function SummaryCard({ icon, label, count }: { icon: React.ReactNode; label: string; count: number }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">{icon}</span>
      <div className="min-w-0">
        <p className="text-2xl font-bold leading-none tracking-tight text-slate-900">{count.toLocaleString()}</p>
        <p className="mt-1 truncate text-sm font-medium text-slate-600">{label}</p>
      </div>
    </div>
  );
}

const norm = (s: string | null | undefined) => (s ?? "").toLowerCase();

function compare(a: EmployeeRow, b: EmployeeRow, sort: Sort) {
  const dir = sort.dir === "asc" ? 1 : -1;
  if (sort.key === "joined") {
    // Employees without a joining date always go last.
    if (!a.dateOfJoining || !b.dateOfJoining) return a.dateOfJoining ? -1 : b.dateOfJoining ? 1 : 0;
    return a.dateOfJoining.localeCompare(b.dateOfJoining) * dir;
  }
  if (sort.key === "status") {
    const diff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (diff !== 0) return diff * dir;
  }
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) * (sort.key === "name" ? dir : 1);
}

type MenuState = { id: string; style: React.CSSProperties };

// HR's employee directory: summary cards, search and status tabs, a sortable and paginated table,
// a three-dot menu per row and a details panel. Everything is filtered in the browser from the one
// hr_list_employees() read the page does; nothing here writes.
export function EmployeesDirectory({ employees }: { employees: EmployeeRow[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusKey>("all");
  const [sort, setSort] = useState<Sort>({ key: "name", dir: "asc" });
  const [page, setPage] = useState(1);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [details, setDetails] = useState<EmployeeRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuTrigger = useRef<HTMLButtonElement | null>(null);

  const terms = norm(query).split(/\s+/).filter(Boolean);

  const shown = useMemo(() => {
    const matches = (e: EmployeeRow) => {
      const hay = [e.name, e.employeeCode, e.designation, e.department, e.site, e.personalEmail].map(norm).join(" ");
      return terms.every((t) => hay.includes(t));
    };
    return employees.filter((e) => (status === "all" || e.status === status) && matches(e)).sort((a, b) => compare(a, b, sort));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employees, status, query, sort]);

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = shown.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const statusCount = (key: StatusKey) => employees.filter((e) => key === "all" || e.status === key).length;
  const filtered = Boolean(query || status !== "all");

  // Any change to what's listed starts again from page 1.
  const changeQuery = (value: string) => {
    setQuery(value);
    setPage(1);
  };
  const changeStatus = (value: StatusKey) => {
    setStatus(value);
    setPage(1);
  };
  const changeSort = (key: SortKey) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "joined" ? "desc" : "asc" }));
    setPage(1);
  };

  // The menu is fixed-positioned beside its button so the table's scroll area can't clip it.
  function openMenu(e: React.MouseEvent<HTMLButtonElement>, id: string) {
    if (menu?.id === id) {
      setMenu(null);
      return;
    }
    menuTrigger.current = e.currentTarget;
    const rect = e.currentTarget.getBoundingClientRect();
    const right = window.innerWidth - rect.right;
    const style: React.CSSProperties =
      rect.bottom + 200 > window.innerHeight
        ? { bottom: window.innerHeight - rect.top + 4, right }
        : { top: rect.bottom + 4, right };
    setMenu({ id, style });
  }

  function closeMenu(returnFocus: boolean) {
    setMenu(null);
    if (returnFocus) menuTrigger.current?.focus();
  }

  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const onPointer = (ev: MouseEvent) => {
      if (menuRef.current?.contains(ev.target as Node) || menuTrigger.current?.contains(ev.target as Node)) return;
      setMenu(null);
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setMenu(null);
        menuTrigger.current?.focus();
      }
    };
    const onMove = () => setMenu(null);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [menu]);

  useEffect(() => {
    if (!details) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setDetails(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [details]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function copyId(code: string) {
    closeMenu(true);
    try {
      await navigator.clipboard.writeText(code);
      setNotice(`Employee ID ${code} copied`);
    } catch {
      setNotice("Couldn't copy the employee ID");
    }
  }

  const menuEmployee = menu ? employees.find((e) => e.id === menu.id) : undefined;
  const menuItemClass = `flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none`;

  const sortHeader = (key: SortKey, label: string, className: string) => {
    const active = sort.key === key;
    return (
      <th
        scope="col"
        aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
        className={`px-4 py-2.5 font-semibold ${className}`}
      >
        <button
          type="button"
          onClick={() => changeSort(key)}
          className={`inline-flex items-center gap-1 rounded uppercase tracking-wide ${
            active ? "text-blue-700" : "text-slate-600 hover:text-slate-900"
          } ${focusRing}`}
        >
          {label}
          <SortArrow dir={active ? sort.dir : null} />
        </button>
      </th>
    );
  };

  return (
    <div>
      {/* Summary cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard icon={<UsersIcon className="h-5 w-5" />} label="Total Employees" count={employees.length} />
        <SummaryCard icon={<CheckIcon className="h-5 w-5" />} label="Active" count={statusCount("Active")} />
        <SummaryCard icon={<XIcon className="h-5 w-5" />} label="Inactive" count={statusCount("Inactive")} />
        <SummaryCard icon={<ShieldIcon className="h-5 w-5" />} label="Suspended" count={statusCount("Suspended")} />
      </div>

      {/* Search + status tabs, on one line */}
      <div className="mb-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <SearchIcon />
          <input
            type="search"
            value={query}
            onChange={(e) => changeQuery(e.target.value)}
            placeholder="Search name, ID, designation, department…"
            aria-label="Search employees"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div role="tablist" aria-label="Filter by status" className="inline-flex w-fit rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
          {STATUS_TABS.map((s) => {
            const selected = status === s.key;
            return (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => changeStatus(s.key)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  selected ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                } ${focusRing}`}
              >
                {s.label}
                <span
                  className={`rounded-full px-1.5 text-xs tabular-nums ${selected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}
                >
                  {statusCount(s.key)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] table-fixed text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
              <tr>
                {sortHeader("name", "Employee", "w-[30%]")}
                <th scope="col" className="w-[17%] px-4 py-2.5 font-semibold uppercase tracking-wide">
                  Department
                </th>
                <th scope="col" className="w-[13%] px-4 py-2.5 font-semibold uppercase tracking-wide">
                  Site
                </th>
                <th scope="col" className="w-[15%] px-4 py-2.5 font-semibold uppercase tracking-wide">
                  Employment Type
                </th>
                {sortHeader("joined", "Joined", "w-[12%]")}
                {sortHeader("status", "Status", "w-[9%]")}
                <th scope="col" className="w-14 px-2 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="text-slate-800">
              {pageRows.map((e) => {
                const inactive = e.status !== "Active";
                const subline = [e.designation, e.employeeCode ? `ID ${e.employeeCode}` : null].filter(Boolean).join(" · ");
                return (
                  <tr key={e.id} className="border-b border-slate-100 last:border-0 even:bg-slate-50/70 hover:bg-blue-50/40">
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-3">
                        <Avatar name={e.name} muted={inactive} />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setDetails(e)}
                            className={`block max-w-full truncate rounded text-left font-semibold text-slate-900 hover:text-blue-700 hover:underline ${focusRing}`}
                            title={e.name}
                          >
                            {e.name}
                          </button>
                          <p className="truncate text-xs text-slate-600">{subline || `Designation and ID ${NA}`}</p>
                        </div>
                      </div>
                    </td>
                    <td className="truncate px-4 py-2" title={e.department ?? undefined}>
                      <Value>{e.department}</Value>
                    </td>
                    <td className="truncate px-4 py-2" title={e.site ?? undefined}>
                      <Value>{e.site}</Value>
                    </td>
                    <td className="truncate px-4 py-2">
                      <Value>{employmentLabel(e.employmentType)}</Value>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 tabular-nums">
                      <Value>{formatDate(e.dateOfJoining)}</Value>
                    </td>
                    <td className="px-4 py-2">
                      <StatusPill label={e.status} tone={STATUS_TONE[e.status]} />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <button
                        type="button"
                        onClick={(ev) => openMenu(ev, e.id)}
                        aria-haspopup="menu"
                        aria-expanded={menu?.id === e.id}
                        aria-label={`Actions for ${e.name}`}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 ${focusRing}`}
                      >
                        <DotsIcon />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {shown.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-700">
              <UsersIcon className="h-5 w-5" />
            </span>
            <p className="text-sm font-semibold text-slate-900">{filtered ? "No employees match" : "No employees yet"}</p>
            <p className="mt-1 text-sm text-slate-600">
              {filtered ? "Try another name, ID or status." : "Employees appear here once onboarded."}
            </p>
            {filtered && (
              <button
                type="button"
                onClick={() => {
                  changeQuery("");
                  changeStatus("all");
                }}
                className={`mt-3 rounded text-sm font-medium text-blue-700 hover:underline ${focusRing}`}
              >
                Clear search and filters
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2 border-t border-slate-200 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-slate-600">
              Showing{" "}
              <span className="font-medium text-slate-900">
                {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, shown.length)}
              </span>{" "}
              of <span className="font-medium text-slate-900">{shown.length}</span>{" "}
              {shown.length === 1 ? "employee" : "employees"}
            </p>
            {pageCount > 1 && (
              <nav aria-label="Pages" className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage(currentPage - 1)}
                  disabled={currentPage === 1}
                  className={`rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
                >
                  Previous
                </button>
                {Array.from({ length: pageCount }, (_, i) => i + 1)
                  .filter((n) => n === 1 || n === pageCount || Math.abs(n - currentPage) <= 1)
                  .map((n, i, list) => (
                    <span key={n} className="flex items-center gap-1">
                      {i > 0 && n - list[i - 1] > 1 && <span className="px-1 text-slate-500">…</span>}
                      <button
                        type="button"
                        onClick={() => setPage(n)}
                        aria-current={n === currentPage ? "page" : undefined}
                        className={`min-w-8 rounded-lg px-2 py-1.5 font-medium tabular-nums ${
                          n === currentPage ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-100"
                        } ${focusRing}`}
                      >
                        {n}
                      </button>
                    </span>
                  ))}
                <button
                  type="button"
                  onClick={() => setPage(currentPage + 1)}
                  disabled={currentPage === pageCount}
                  className={`rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
                >
                  Next
                </button>
              </nav>
            )}
          </div>
        )}
      </div>

      {/* Three-dot menu */}
      {menu && menuEmployee && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Actions for ${menuEmployee.name}`}
          style={menu.style}
          className="fixed z-30 w-56 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            className={menuItemClass}
            onClick={() => {
              closeMenu(false);
              setDetails(menuEmployee);
            }}
          >
            <UserIcon className="h-4 w-4 text-blue-700" /> View details
          </button>
          {menuEmployee.onboardingId && (
            <Link
              role="menuitem"
              href={`/hr/onboarding/${menuEmployee.onboardingId}`}
              className={menuItemClass}
              onClick={() => closeMenu(false)}
            >
              <CheckIcon className="h-4 w-4 text-blue-700" /> View onboarding request
            </Link>
          )}
          {menuEmployee.personalEmail && (
            <a
              role="menuitem"
              href={`mailto:${menuEmployee.personalEmail}`}
              className={menuItemClass}
              onClick={() => closeMenu(false)}
            >
              <MailIcon className="h-4 w-4 text-blue-700" /> Email employee
            </a>
          )}
          {menuEmployee.employeeCode && (
            <button
              type="button"
              role="menuitem"
              className={menuItemClass}
              onClick={() => copyId(menuEmployee.employeeCode!)}
            >
              <CopyIcon className="h-4 w-4 text-blue-700" /> Copy employee ID
            </button>
          )}
        </div>
      )}

      {/* Employee details panel */}
      {details && (
        <div className="fixed inset-0 z-40">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setDetails(null)} />
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="employee-details-title"
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl"
          >
            <div className="flex items-start gap-3 border-b border-slate-200 p-5">
              <Avatar name={details.name} muted={details.status !== "Active"} size="lg" />
              <div className="min-w-0 flex-1">
                <h2 id="employee-details-title" className="text-lg font-semibold text-slate-900">
                  {details.name}
                </h2>
                <p className="text-sm text-slate-600">
                  <Value>{details.designation}</Value>
                </p>
                <div className="mt-2">
                  <StatusPill label={details.status} tone={STATUS_TONE[details.status]} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetails(null)}
                aria-label="Close"
                autoFocus
                className={`rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 ${focusRing}`}
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            <dl className="flex-1 divide-y divide-slate-100 overflow-y-auto px-5 text-sm">
              {(
                [
                  ["Employee ID", details.employeeCode],
                  ["Department", details.department],
                  ["Site", details.site],
                  ["Employment type", employmentLabel(details.employmentType)],
                  ["Joining date", formatDate(details.dateOfJoining)],
                  ["Personal email", details.personalEmail],
                  ["Phone", details.phone],
                  [
                    "Onboarding request",
                    details.onboardingNumber
                      ? `${details.onboardingNumber}${details.onboardingStatus ? ` · ${details.onboardingStatus}` : ""}`
                      : null,
                  ],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="grid grid-cols-[9rem_1fr] gap-3 py-3">
                  <dt className="text-slate-600">{label}</dt>
                  <dd className="break-words font-medium text-slate-900">
                    <Value>{value}</Value>
                  </dd>
                </div>
              ))}
            </dl>
            {(details.onboardingId || details.personalEmail) && (
              <div className="flex flex-wrap gap-2 border-t border-slate-200 p-4">
                {details.onboardingId && (
                  <Link
                    href={`/hr/onboarding/${details.onboardingId}`}
                    className={`rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 ${focusRing}`}
                  >
                    View onboarding request
                  </Link>
                )}
                {details.personalEmail && (
                  <a
                    href={`mailto:${details.personalEmail}`}
                    className={`rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 ${focusRing}`}
                  >
                    Email employee
                  </a>
                )}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Short confirmation (copy ID) */}
      <div aria-live="polite" className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2">
        {notice && <p className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">{notice}</p>}
      </div>
    </div>
  );
}
