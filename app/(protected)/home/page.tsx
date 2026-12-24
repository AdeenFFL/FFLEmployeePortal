import { getCurrentUserNav } from "../current-user";
import { getNavExtras } from "../hr/clearance/clearance-nav";
import { createClient } from "@/lib/supabase/server";
import { listOpenAssignments } from "@/lib/it/assets";
import {
  AlertTriangleIcon,
  ArchiveIcon,
  BookIcon,
  BuildingIcon,
  ChatIcon,
  ChecklistIcon,
  ClipboardListIcon,
  CogIcon,
  GridIcon,
  HelpCircleIcon,
  HistoryIcon,
  InboxIcon,
  KeyIcon,
  LaptopIcon,
  LayersIcon,
  LockIcon,
  LogIcon,
  LogoutIcon,
  PackageIcon,
  ShoppingBagIcon,
  TagIcon,
  TicketIcon,
  UserIcon,
  UserPlusIcon,
  UsersIcon,
} from "@/components/icons";
import { PersonCard } from "../_components/person-card";
import { ModuleGrid, type HomeItem, type ModuleTone } from "./module-grid";

// Home, like a banking app: a card with who you are, then one card per module with round icons.
// Access-based: an icon shows only if the person holds its permission (the same keys as the
// sidebar and lib/auth/route-permissions.ts, plus the sidebar's extra flags from
// clearance-nav.ts), and a module with nothing allowed is left out. Every role lands here
// (lib/auth/home-path.ts).
export default async function EmployeeHomePage() {
  const supabase = await createClient();
  const [{ displayName, permissions }, navExtras, { data: personId }] =
    await Promise.all([
      getCurrentUserNav(),
      getNavExtras(),
      supabase.rpc("current_person_id"),
    ]);
  const granted = new Set([...permissions, ...navExtras.keys]);
  const has = (permission?: string | string[]) =>
    !permission ||
    (Array.isArray(permission)
      ? permission.some((p) => granted.has(p))
      : granted.has(permission));

  const [{ data: person }, assetCount] = await Promise.all([
    personId
      ? supabase
          .from("persons")
          .select(
            "employee_code, designation, site:org_units!persons_site_id_fkey(name), department:org_units!persons_department_id_fkey(name)",
          )
          .eq("id", personId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    granted.has("module:it") && personId
      ? listOpenAssignments(supabase, personId).then((a) => a.length)
      : Promise.resolve(0),
  ]);
  const profile = person as {
    employee_code: string | null;
    designation: string | null;
    site: { name: string } | null;
    department: { name: string } | null;
  } | null;

  const modules: { title: string; tone: ModuleTone; items: HomeItem[] }[] = [
    {
      title: "For you",
      tone: "blue",
      items: [
        { href: "/profile", label: "My Profile", icon: UserIcon },
        { href: "/requests/new", label: "Raise a Ticket", icon: TicketIcon },
        { href: "/requests", label: "My Requests", icon: ClipboardListIcon },
        {
          href: "/it/my-work",
          label: "My Tasks",
          icon: ChecklistIcon,
          permission: [
            "it.tickets.read",
            "it.tickets.update",
            "it.onboarding.read",
            "it.onboarding.update",
            "it.onboarding.assign",
            "clearance:is_signer",
            "tasks:has_open",
          ],
          count: navExtras.taskCount,
        },
        {
          href: "/it/my-assets",
          label: "My Assets",
          icon: LaptopIcon,
          permission: "module:it",
          count: assetCount,
        },
        {
          href: "/profile",
          label: "Clearance",
          icon: LogoutIcon,
          permission: "hr.clearance.request_self",
          popup: true,
        },
        {
          href: "/feedback",
          label: "Anonymous Feedback",
          icon: HelpCircleIcon,
        },
      ],
    },
    {
      title: "HSE",
      tone: "emerald",
      items: [
        {
          href: "/hse/bbc/new",
          label: "Post a BBC",
          icon: AlertTriangleIcon,
          permission: "hse.bbc.post",
        },
        {
          href: "/hse/bbc",
          label: "My BBCs",
          icon: LogIcon,
          permission: "hse.bbc.post",
        },
        {
          href: "/hse/register",
          label: "BBC Register",
          icon: BookIcon,
          permission: "hse.bbc.register",
        },
        {
          href: "/hse/settings",
          label: "HSE Settings",
          icon: CogIcon,
          permission: "hse.settings.manage",
        },
        {
          href: "/hse/admin/roles",
          label: "HSE Permissions",
          icon: LockIcon,
          permission: "hse.manage_role_permissions",
        },
      ],
    },
    {
      title: "IT",
      tone: "sky",
      items: [
        {
          href: "/it/dashboard",
          label: "Dashboard",
          icon: GridIcon,
          permission: "it.tickets.read",
        },
        {
          href: "/it/requests",
          label: "Requests",
          icon: InboxIcon,
          permission: ["it.tickets.read", "it.onboarding.read"],
        },
        {
          href: "/it/inventory",
          label: "Asset Register",
          icon: ArchiveIcon,
          permission: "it.assets.read",
        },
        {
          href: "/it/inventory/stock",
          label: "Stock",
          icon: PackageIcon,
          permission: "it.stock.read",
        },
        {
          href: "/it/procurement",
          label: "Procurement",
          icon: ShoppingBagIcon,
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
        {
          href: "/it/settings",
          label: "Settings",
          icon: CogIcon,
          permission: [
            "it.ticket_settings.update",
            "it.onboarding.assign",
            "it.onboarding.read",
          ],
        },
        {
          href: "/it/inventory/settings",
          label: "Inventory Settings",
          icon: CogIcon,
          permission: "it.inventory_settings.update",
        },
        {
          href: "/it/admin/roles",
          label: "IT Permissions",
          icon: LockIcon,
          permission: "it.manage_role_permissions",
        },
      ],
    },
    {
      title: "HR",
      tone: "violet",
      items: [
        {
          href: "/hr/dashboard",
          label: "Dashboard",
          icon: GridIcon,
          permission: "module:hr",
        },
        {
          href: "/hr/tickets",
          label: "HR Tickets",
          icon: TicketIcon,
          permission: "module:hr",
        },
        {
          href: "/hr/feedback",
          label: "Ticket Queue",
          icon: InboxIcon,
          permission: "hr.tickets.read",
        },
        {
          href: "/hr/onboarding",
          label: "Onboarding",
          icon: UserPlusIcon,
          permission: ["hr.onboarding.create", "it.onboarding.read"],
        },
        {
          href: "/hr/clearance-home",
          label: "Clearance",
          icon: LogoutIcon,
          permission: ["hr.clearance.read_all", "clearance:is_signer"],
          count: navExtras.clearanceCount,
        },
        {
          href: "/hr/feedback/anonymous",
          label: "Anonymous Feedback",
          icon: ChatIcon,
          permission: "hr.anonymous_feedback.read",
        },
        {
          href: "/hr/admin/categories",
          label: "Ticket Categories",
          icon: TagIcon,
          permission: "hr.categories.update",
        },
        {
          href: "/hr/admin/roles",
          label: "HR Permissions",
          icon: LockIcon,
          permission: "hr.manage_role_permissions",
        },
      ],
    },
    {
      title: "Administration",
      tone: "slate",
      items: [
        {
          href: "/admin/users",
          label: "Users",
          icon: UsersIcon,
          permission: "route:/admin/users",
        },
        {
          href: "/admin/roles",
          label: "Roles & Permissions",
          icon: KeyIcon,
          permission: "route:/admin/roles",
        },
        {
          href: "/admin/departments",
          label: "Departments",
          icon: LayersIcon,
          permission: "route:/admin/departments",
        },
        {
          href: "/admin/sites",
          label: "Sites",
          icon: BuildingIcon,
          permission: "route:/admin/sites",
        },
        {
          href: "/admin/audit-log",
          label: "Audit Log",
          icon: HistoryIcon,
          permission: "route:/admin/audit-log",
        },
      ],
    },
  ];

  // Greeting and date by Pakistan time (the server may run in another time zone).
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "Asia/Karachi",
    }).format(now),
  );
  const greeting =
    hour >= 5 && hour < 12
      ? "Good morning"
      : hour >= 12 && hour < 17
        ? "Good afternoon"
        : "Good evening";
  const today = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Karachi",
  }).format(now);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 py-4 md:py-6 lg:max-w-none">
      {/* Who you are (tap for My Profile). */}
      <PersonCard
        href="/profile"
        greeting={greeting}
        date={today}
        name={displayName}
        designation={profile?.designation}
        code={profile?.employee_code}
        department={profile?.department?.name}
        site={profile?.site?.name}
      />

      {modules.map((m) => (
        <ModuleGrid
          key={m.title}
          title={m.title}
          tone={m.tone}
          items={m.items.filter((item) => has(item.permission))}
        />
      ))}

      <div className="mt-4 border-t border-slate-200 pt-6">
        <p className="mb-3 text-center text-xs font-medium uppercase tracking-wide text-slate-400">
          Part of the Fauji Food Vertical
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 opacity-70 grayscale">
          {[
            { src: "/logos/ffl-logo-blue.jpg", alt: "Fauji Foods Limited" },
            {
              src: "/logos/fresh-n-freeze-logo.png",
              alt: "Fauji Fresh n Freeze",
            },
            { src: "/logos/fauji-cereals-logo.png", alt: "Fauji Cereals" },
            { src: "/logos/nurpur-logo.png", alt: "Nurpur" },
            { src: "/logos/opa-logo.png", alt: "Opa!" },
          ].map((brand) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={brand.alt}
              src={brand.src}
              alt={brand.alt}
              className="h-5 w-auto object-contain sm:h-6"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
