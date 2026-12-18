import Link from "next/link";
import { getCurrentUserNav } from "../../current-user";
import { BackTitle } from "../../_components/back-link";
import { TicketIcon, BuildingIcon, LogoutIcon } from "@/components/icons";
import { ClearancePopup } from "../../hr/clearance/clearance-popup";
import { MyClearanceCard } from "../../hr/clearance/my-clearance-card";

// The front door for raising anything — purely a routing/UX layer in front of the two
// existing, separate create flows (hr.tickets vs it.tickets). Pairs with /requests the same
// way /it/my-onboarding's "+ New" button pairs with /it/my-onboarding/new.
export default async function NewRequestPage() {
  const { permissions } = await getCurrentUserNav();
  const granted = new Set(permissions);

  const choices = [
    {
      href: "/it/my-tickets/new",
      label: "IT issue",
      description: "Hardware, software, access or accounts",
      icon: TicketIcon,
      permission: "module:it",
    },
    {
      href: "/hr/tickets",
      label: "HR question",
      description: "Benefits, policy or anything HR",
      icon: BuildingIcon,
      permission: "module:hr",
    },
    {
      // HR clearance flow: opens the employee's Clearance card (as on the profile) in a popup.
      href: "/profile",
      label: "Clearance",
      description: "Leaving the company",
      icon: LogoutIcon,
      permission: "hr.clearance.request_self",
      popup: true,
    },
  ].filter((c) => granted.has(c.permission));

  return (
    <div className="mx-auto max-w-3xl py-4 md:py-6">
      <BackTitle href="/requests" label="Back to My Requests" title="Raise a Ticket" />

      {choices.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-sm text-slate-400">
            You don&apos;t have access to either ticketing system yet.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:grid sm:grid-cols-2 sm:gap-4">
          {choices.map((c) => {
            const Icon = c.icon;
            const cardClass =
              "group flex w-full items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all active:bg-slate-50 hover:border-blue-200 sm:flex-col sm:items-start sm:gap-3 sm:p-6 sm:hover:-translate-y-0.5 sm:hover:shadow-md";
            if ("popup" in c && c.popup) {
              return (
                <ClearancePopup
                  key={c.label}
                  triggerClassName={cardClass}
                  trigger={
                    <>
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-100 sm:h-10 sm:w-10">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="block min-w-0 flex-1">
                        <span className="block text-base font-semibold text-slate-900">{c.label}</span>
                        <span className="mt-0.5 block text-sm text-slate-500">{c.description}</span>
                      </span>
                      <span className="text-xl text-slate-300 sm:hidden" aria-hidden="true">›</span>
                    </>
                  }
                >
                  <MyClearanceCard />
                </ClearancePopup>
              );
            }
            return (
              <Link
                key={c.href}
                href={c.href}
                className={cardClass}
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-100 sm:h-10 sm:w-10">
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold text-slate-900">{c.label}</p>
                  <p className="mt-0.5 text-sm text-slate-500">{c.description}</p>
                </div>
                <span className="text-xl text-slate-300 sm:hidden" aria-hidden="true">›</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
