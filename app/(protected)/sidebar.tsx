"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/lib/auth/sign-out";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";
import {
  HomeIcon,
  UserIcon,
  KeyIcon,
  BuildingIcon,
  ChevronDownIcon,
  LogoutIcon,
  TicketIcon,
  HelpCircleIcon,
  ShieldIcon,
  XIcon,
} from "@/components/icons";

type IconComponent = (props: { className?: string }) => React.ReactElement;

// `permission` is a key from the `permissions` table (lib/auth/route-permissions.ts is the
// canonical map of route -> required key). Omit it for something every signed-in person should
// see regardless of role — everything else is shown only if the viewer's resolved permission set
// (computed in app/(protected)/current-user.ts, keyed off role_permissions, never a role
// *name*) actually contains it, so a brand-new custom role sees exactly what it was granted.
// A permission can be a single key, or an array meaning "granted if any of these are held" —
// used for nav entries that front more than one underlying permission-gated resource (e.g. the
// unified Requests queue, which needs it.tickets.read OR it.onboarding.read).
type Permission = string | string[];
// "myTasks": the number of open tasks (taskCount) on the link; "clearance": the clearance
// requests to forward plus the parts waiting for my signature (clearanceCount).
type NavBadge = "myTasks" | "clearance";
type NavChild = { href: string; label: string; permission?: Permission; badge?: NavBadge };
type NavLeaf = {
  type: "link";
  href: string;
  label: string;
  icon: IconComponent;
  permission?: Permission;
  badge?: NavBadge;
};
type NavGroup = {
  type: "group";
  label: string;
  icon: IconComponent;
  children: NavChild[];
};
type NavEntry = NavLeaf | NavGroup;

// Collapsed = icon-only rail; hovering the rail expands it — pushing the main content over,
// same as the sidebar's own width transition — and moving the pointer away collapses it back.
// Small open/close delays smooth out brief graze-past mouse movement.
const EXPAND_DELAY_MS = 100;
const COLLAPSE_DELAY_MS = 200;
const PERMISSION_CHECK_MS = 10_000; // at most one live permission check per 10 seconds

export function Sidebar({
  permissions,
  homePath,
  taskCount = 0,
  clearanceCount = 0,
}: {
  permissions: string[];
  homePath: string;
  // Open tasks of this person (My Tasks badge); refreshed by the same live check as permissions.
  taskCount?: number;
  // Clearance requests to forward + parts to sign (Clearance badge); same live check.
  clearanceCount?: number;
}) {
  // The layout (and so these props) is not re-rendered on client-side navigation, so after an
  // admin changes this person's role or its permissions the sidebar would stay as it was until
  // a full reload. Re-check now and then: after navigating, and when the tab comes back into view.
  const [live, setLive] = useState<{
    permissions: string[];
    homePath: string;
    taskCount?: number;
    clearanceCount?: number;
  } | null>(
    null,
  );
  const lastCheckRef = useRef(0);
  const effectivePermissions = live?.permissions ?? permissions;
  const effectiveHomePath = live?.homePath ?? homePath;
  const effectiveTaskCount = live?.taskCount ?? taskCount;
  const effectiveClearanceCount = live?.clearanceCount ?? clearanceCount;
  const granted = new Set(effectivePermissions);
  const has = (permission?: Permission) =>
    !permission ||
    (Array.isArray(permission) ? permission.some((p) => granted.has(p)) : granted.has(permission));
  const pathname = usePathname();
  const [expandedByHover, setExpandedByHover] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    function check() {
      if (Date.now() - lastCheckRef.current < PERMISSION_CHECK_MS) return;
      lastCheckRef.current = Date.now();
      fetch("/api/me/permissions", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data && Array.isArray(data.permissions)) setLive(data);
        })
        .catch(() => {});
    }
    // The first render already has fresh props, so start the clock instead of fetching at once.
    if (lastCheckRef.current === 0) lastCheckRef.current = Date.now();
    else check();
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname]);

  function handleMouseEnter() {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setExpandedByHover(true), EXPAND_DELAY_MS);
  }

  function handleMouseLeave() {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setExpandedByHover(false), COLLAPSE_DELAY_MS);
  }

  // Phones (below md): the sidebar is hidden and opens as a drawer from the ☰ button.
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const collapsed = !expandedByHover && !mobileOpen;

  const allBaseItems: NavLeaf[] = [
    { type: "link", href: effectiveHomePath, label: "Home", icon: HomeIcon },
    { type: "link", href: "/profile", label: "My Profile", icon: UserIcon },
    { type: "link", href: "/requests", label: "My Requests", icon: TicketIcon },
    // The same My Tasks screen as under IT Management: tickets, onboarding and clearance work.
    // Shown to IT staff, clearance signers and anyone with open work (menu flags from
    // clearance-nav.ts), with the number of open tasks on it.
    {
      type: "link",
      href: "/it/my-work",
      label: "My Tasks",
      icon: TicketIcon,
      permission: [
        "it.tickets.read",
        "it.tickets.update",
        "it.onboarding.read",
        "it.onboarding.update",
        "it.onboarding.assign",
        "clearance:is_signer",
        "tasks:has_open",
      ],
      badge: "myTasks",
    },
    {
      type: "link",
      href: "/hr/tickets",
      label: "HR Tickets",
      icon: TicketIcon,
      permission: "module:hr",
    },
    {
      type: "link",
      href: "/it/my-assets",
      label: "My Assets",
      icon: TicketIcon,
      permission: "module:it",
    },
    { type: "link", href: "/feedback", label: "Anonymous Feedback", icon: HelpCircleIcon },
  ];
  const baseItems: NavEntry[] = allBaseItems.filter((entry) => has(entry.permission));

  // Every module's nav section lists its OWN children with their own required permission
  // (matching lib/auth/route-permissions.ts) — no role name anywhere. A group with zero visible
  // children (nothing in it granted) renders nothing at all, so a custom role sees exactly the
  // modules/screens it was actually given, nothing more, nothing hardcoded by role.
  const allModuleSections: NavGroup[] = [
    {
      type: "group",
      label: "HR Management",
      icon: BuildingIcon,
      children: [
        { href: "/hr/dashboard", label: "Dashboard", permission: "module:hr" },
        { href: "/hr/feedback", label: "Ticket Queue", permission: "hr.tickets.read" },
        {
          href: "/hr/onboarding",
          label: "Onboarding",
          permission: ["hr.onboarding.create", "it.onboarding.read"],
        },
        // One entry for the whole clearance flow: the page shows Requests, To sign, Signers and
        // My tasks as cards, each only with its own permission. Not hr.clearance.sign: every role
        // holds it; "clearance:is_signer" is added by the layout for people set as a signer.
        {
          href: "/hr/clearance-home",
          label: "Clearance",
          permission: ["hr.clearance.read_all", "clearance:is_signer"],
          badge: "clearance",
        },
        {
          href: "/hr/feedback/anonymous",
          label: "Anonymous Feedback",
          permission: "hr.anonymous_feedback.read",
        },
        {
          href: "/hr/admin/categories",
          label: "Ticket Categories",
          permission: "hr.categories.update",
        },
        {
          href: "/hr/admin/roles",
          label: "Role Permissions",
          permission: "hr.manage_role_permissions",
        },
      ],
    },
    {
      type: "group",
      label: "IT Management",
      icon: BuildingIcon,
      children: [
        { href: "/it/dashboard", label: "Dashboard", permission: "it.tickets.read" },
        {
          href: "/it/my-work",
          label: "My Tasks",
          permission: ["it.tickets.read", "it.tickets.update", "it.onboarding.read", "it.onboarding.update", "it.onboarding.assign"],
        },
        // Unified queue: tickets + onboarding/offboarding/replacement in one list, filterable by
        // type (replaces the separate Ticket Queue / Onboarding / Offboarding entries).
        {
          href: "/it/requests",
          label: "Requests",
          permission: ["it.tickets.read", "it.onboarding.read"],
        },
        { href: "/it/reports", label: "Reports", permission: "it.tickets.read" },
        {
          href: "/it/settings",
          label: "Settings",
          permission: ["it.ticket_settings.update", "it.onboarding.assign", "it.onboarding.read"],
        },
        {
          href: "/it/admin/roles",
          label: "IT Roles & Permissions",
          permission: "it.manage_role_permissions",
        },
        // Inventory track (Talha)
        { href: "/it/inventory", label: "Asset Register", permission: "it.assets.read" },
        { href: "/it/inventory/stock", label: "Stock", permission: "it.stock.read" },
        {
          href: "/it/inventory/settings",
          label: "Inventory Settings",
          permission: "it.inventory_settings.update",
        },
        // Procurement track (Javaria) — 09-it-procurement-plan.md. One entry; the procurement
        // pages have their own tab bar (it/procurement/layout.tsx).
        {
          href: "/it/procurement",
          label: "Procurement",
          permission: [
            "it.demands.create",
            "it.demands.read",
            "it.demands.read_all",
            "it.demands.approve",
            "it.invoices.approve",
            "it.invoices.update",
            "it.payments.update",
            "it.vendors.update",
            "it.products.update",
            "it.procurement_settings.update",
          ],
        },
        // (IT Roles & Permissions is listed once, above — shared by both IT tracks.)
      ],
    },
    // HSE Management (Talha, talha_hse_0001): BBC observations for every employee; HSE
    // Settings (plant HSE Managers / Officers, department Heads / DMs) for the HSE Manager.
    {
      type: "group",
      label: "HSE Management",
      icon: ShieldIcon,
      children: [
        { href: "/hse/bbc", label: "BBC", permission: "hse.bbc.post" },
        { href: "/hse/register", label: "BBC Register", permission: "hse.bbc.register" },
        { href: "/hse/settings", label: "HSE Settings", permission: "hse.settings.manage" },
        {
          href: "/hse/admin/roles",
          label: "HSE Roles & Permissions",
          permission: "hse.manage_role_permissions",
        },
      ],
    },
    {
      type: "group",
      label: "Administration",
      icon: KeyIcon,
      children: [
        { href: "/admin/users", label: "User Management", permission: "route:/admin/users" },
        { href: "/admin/roles", label: "Roles & Permissions", permission: "route:/admin/roles" },
        {
          href: "/admin/departments",
          label: "Departments",
          permission: "route:/admin/departments",
        },
        { href: "/admin/sites", label: "Sites", permission: "route:/admin/sites" },
        { href: "/admin/audit-log", label: "Audit Log", permission: "route:/admin/audit-log" },
      ],
    },
  ];
  const moduleSections: NavGroup[] = allModuleSections
    .map((group) => ({ ...group, children: group.children.filter((c) => has(c.permission)) }))
    .filter((group) => group.children.length > 0);

  const adminCentreItems: NavEntry[] = moduleSections;

  // usePathname() never includes a "#fragment" — strip it before comparing so any future
  // hash-linked nav entry still matches on its base path.
  function hrefPath(href: string) {
    return href.split("#")[0];
  }

  function isEntryActive(entry: NavEntry) {
    if (entry.type === "link") {
      const path = hrefPath(entry.href);
      return pathname === path || pathname.startsWith(`${path}/`);
    }
    return entry.children.some((child) => {
      const path = hrefPath(child.href);
      return pathname === path || pathname.startsWith(`${path}/`);
    });
  }

  const allGroupLabels = [...baseItems, ...adminCentreItems]
    .filter((entry): entry is NavGroup => entry.type === "group")
    .map((entry) => entry.label);

  const [expanded, setExpanded] = useState<Set<string>>(
    () =>
      new Set(
        allGroupLabels.filter((label) => {
          const entry = [...baseItems, ...adminCentreItems].find(
            (e) => e.type === "group" && e.label === label,
          );
          return entry ? isEntryActive(entry) : false;
        }),
      ),
  );

  function toggleGroup(label: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }

  const countFor = (badge?: NavBadge) =>
    badge === "myTasks" ? effectiveTaskCount : badge === "clearance" ? effectiveClearanceCount : 0;
  const countPill = (n: number) => (
    <span
      className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white"
      aria-label={`${n} open`}
    >
      {n > 9 ? "9+" : n}
    </span>
  );

  function renderEntry(entry: NavEntry) {
    const active = isEntryActive(entry);
    const ItemIcon = entry.icon;

    if (entry.type === "link") {
      const badgeCount = countFor(entry.badge);
      return (
        <Link
          key={entry.href}
          href={entry.href}
          title={collapsed ? entry.label : undefined}
          className={`flex w-fit items-center rounded-full px-3 py-2 text-sm font-medium transition-colors ${
            collapsed ? "gap-0" : "gap-3"
          } ${
            active
              ? "bg-blue-50 text-blue-700"
              : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          }`}
        >
          <span className="relative shrink-0">
            <ItemIcon className="h-4 w-4" />
            {/* Collapsed rail: a dot on the icon instead of the number. */}
            {badgeCount > 0 && collapsed && (
              <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500" aria-hidden />
            )}
          </span>
          <span
            className={`overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-150 ${
              collapsed ? "max-w-0 opacity-0" : "max-w-40 opacity-100"
            }`}
          >
            {entry.label}
          </span>
          {badgeCount > 0 && !collapsed && countPill(badgeCount)}
        </Link>
      );
    }

    // Collapsing the whole rail also closes every group visually — there's no room to show
    // children in icon-only width, and hovering back in restores whatever was open before.
    const isOpen = !collapsed && expanded.has(entry.label);
    // A child's number also shows on its group (a dot when the rail is collapsed).
    const groupCount = entry.children.reduce((sum, c) => sum + countFor(c.badge), 0);
    return (
      <div key={entry.label}>
        <button
          type="button"
          onClick={() => toggleGroup(entry.label)}
          title={collapsed ? entry.label : undefined}
          className={`flex items-center rounded-full px-3 py-2 text-left text-sm font-medium transition-colors ${
            collapsed ? "w-fit gap-0" : "w-full gap-3"
          } ${
            active
              ? "bg-blue-50 text-blue-700"
              : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          }`}
        >
          <span className="relative shrink-0">
            <ItemIcon className="h-4 w-4" />
            {groupCount > 0 && collapsed && (
              <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500" aria-hidden />
            )}
          </span>
          <span
            className={`overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-150 ${
              collapsed ? "max-w-0 opacity-0" : "max-w-40 flex-1 opacity-100"
            }`}
          >
            {entry.label}
          </span>
          {groupCount > 0 && !collapsed && countPill(groupCount)}
          {!collapsed && (
            <ChevronDownIcon
              className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
            />
          )}
        </button>
        {isOpen && (
          <div className="ml-6 mt-1 space-y-1 border-l border-slate-200 pl-3">
            {entry.children.map((child) => {
              const childPath = hrefPath(child.href);
              const childActive =
                pathname === childPath || pathname.startsWith(`${childPath}/`);
              return (
                <Link
                  key={child.href}
                  href={child.href}
                  className={`flex items-center justify-between gap-2 rounded-full px-3 py-1.5 text-sm transition-colors ${
                    childActive
                      ? "bg-blue-50 font-medium text-blue-700"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {child.label}
                  {countFor(child.badge) > 0 && countPill(countFor(child.badge))}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
    {/* Phones: ☰ opens the drawer (top left, in the top bar's empty corner). */}
    <button
      type="button"
      onClick={() => setMobileOpen(true)}
      aria-label="Open menu"
      aria-expanded={mobileOpen}
      className="fixed left-3 top-4 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm active:bg-slate-100 md:hidden"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-5 w-5" aria-hidden>
        <path d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    </button>
    {mobileOpen && (
      <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setMobileOpen(false)} aria-hidden />
    )}
    <aside
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      // Phones: a link tap closes the drawer.
      onClick={(e) => {
        if (mobileOpen && (e.target as HTMLElement).closest("a")) setMobileOpen(false);
      }}
      className={`fixed inset-y-0 left-0 z-50 h-screen w-72 shrink-0 flex-col overflow-y-auto overflow-x-hidden border-r border-slate-200 bg-white shadow-xl md:static md:z-auto md:flex md:shadow-none md:transition-[width] md:duration-200 md:ease-in-out ${
        mobileOpen ? "flex" : "hidden"
      } ${collapsed ? "md:w-16" : "md:w-64"}`}
    >
      <button
        type="button"
        onClick={() => setMobileOpen(false)}
        aria-label="Close menu"
        className="absolute right-3 top-6 flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 active:bg-slate-100 md:hidden"
      >
        <XIcon className="h-5 w-5" />
      </button>
      <div className="flex w-fit items-center gap-2 px-3 py-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logos/ffl-logo-blue.jpg"
          alt="Fauji Foods Limited"
          className="h-8 w-8 shrink-0 rounded-md object-contain"
        />
        <div
          className={`overflow-hidden whitespace-nowrap transition-opacity duration-150 ${
            collapsed ? "opacity-0" : "opacity-100"
          }`}
        >
          <p className="text-base font-bold text-slate-900">{APP_NAME}</p>
          <p className="text-xs text-slate-500">{APP_TAGLINE}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        {baseItems.map(renderEntry)}

        {adminCentreItems.length > 0 && (
          <>
            <p
              className={`mb-1 mt-4 overflow-hidden whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-400 transition-opacity duration-150 ${
                collapsed ? "opacity-0" : "opacity-100"
              }`}
            >
              Admin Centre
            </p>
            {adminCentreItems.map(renderEntry)}
          </>
        )}
      </nav>

      <div className="space-y-1 border-t border-slate-200 px-3 py-4">
        <Link
          href="/profile"
          title={collapsed ? "Account" : undefined}
          className={`flex w-fit items-center rounded-full px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 ${
            collapsed ? "gap-0" : "gap-3"
          }`}
        >
          <UserIcon className="h-4 w-4 shrink-0" />
          <span
            className={`overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-150 ${
              collapsed ? "max-w-0 opacity-0" : "max-w-40 opacity-100"
            }`}
          >
            Account
          </span>
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            title={collapsed ? "Logout" : undefined}
            className={`flex w-fit items-center rounded-full px-3 py-2 text-left text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 ${
              collapsed ? "gap-0" : "gap-3"
            }`}
          >
            <LogoutIcon className="h-4 w-4 shrink-0" />
            <span
              className={`overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-150 ${
                collapsed ? "max-w-0 opacity-0" : "max-w-40 opacity-100"
              }`}
            >
              Logout
            </span>
          </button>
        </form>
      </div>
    </aside>
    </>
  );
}
