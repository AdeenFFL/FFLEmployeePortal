import Link from "next/link";
import { ClearancePopup } from "../hr/clearance/clearance-popup";
import { MyClearanceCard } from "../hr/clearance/my-clearance-card";

export type IconComponent = (props: { className?: string }) => React.ReactElement;

export type HomeItem = {
  href: string;
  label: string;
  icon: IconComponent;
  // Who sees it: one key, or any of several (same keys as the sidebar). None = everyone.
  permission?: string | string[];
  count?: number; // red number on the icon
  popup?: boolean; // opens the Clearance popup instead of a page
};

export type ModuleTone = "blue" | "emerald" | "sky" | "violet" | "slate";

const TONES: Record<ModuleTone, string> = {
  blue: "bg-blue-50 text-blue-700 group-hover:bg-blue-100 group-active:bg-blue-100",
  emerald:
    "bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100 group-active:bg-emerald-100",
  sky: "bg-sky-50 text-sky-700 group-hover:bg-sky-100 group-active:bg-sky-100",
  violet:
    "bg-violet-50 text-violet-700 group-hover:bg-violet-100 group-active:bg-violet-100",
  slate:
    "bg-slate-100 text-slate-700 group-hover:bg-slate-200 group-active:bg-slate-200",
};

// Laptops: the bar before the module name, in the module's colour.
const BAR: Record<ModuleTone, string> = {
  blue: "bg-blue-600",
  emerald: "bg-emerald-600",
  sky: "bg-sky-600",
  violet: "bg-violet-600",
  slate: "bg-slate-500",
};

// One module on Home: its name, then round icons with the name under each
// (4 a row on phones, 6 on tablets, 8 on laptops).
export function ModuleGrid({
  title,
  tone,
  items,
}: {
  title: string;
  tone: ModuleTone;
  items: HomeItem[];
}) {
  if (items.length === 0) return null;
  return (
    // Phones: the card holds the name and the icons. Laptops: the name (with a coloured bar)
    // sits above the card, and the card holds only the icons, with even space above and below
    // and thin grey lines between them.
    <section className="rounded-2xl border border-slate-200 bg-white px-3 pb-4 pt-3 shadow-sm sm:px-5 lg:mt-1 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
      <h2 className="mb-3 flex items-center gap-2 px-1 text-sm font-semibold text-slate-900 lg:mb-2 lg:text-base lg:font-bold">
        <span className={`hidden h-5 w-1 rounded-full lg:block ${BAR[tone]}`} aria-hidden="true" />
        {title}
      </h2>
      <ul className="grid grid-cols-4 gap-x-1 gap-y-4 sm:grid-cols-6 lg:grid-cols-8 lg:gap-x-0 lg:rounded-2xl lg:border lg:border-slate-200 lg:bg-white lg:px-5 lg:py-5 lg:shadow-sm">
        {items.map((item) => (
          <li
            key={item.label}
            className="lg:border-l lg:border-slate-200 lg:px-2 lg:[&:nth-child(8n+1)]:border-l-0"
          >
            {item.popup ? (
              <ClearancePopup
                triggerClassName="group flex w-full flex-col items-center gap-1.5 text-center"
                trigger={<Tile item={item} tone={tone} />}
              >
                <MyClearanceCard />
              </ClearancePopup>
            ) : (
              <Link
                href={item.href}
                className="group flex flex-col items-center gap-1.5 text-center"
              >
                <Tile item={item} tone={tone} />
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tile({ item, tone }: { item: HomeItem; tone: ModuleTone }) {
  const ItemIcon = item.icon;
  return (
    <>
      <span
        className={`relative flex h-12 w-12 items-center justify-center rounded-full transition-colors sm:h-14 sm:w-14 lg:h-12 lg:w-12 ${TONES[tone]}`}
      >
        <ItemIcon className="h-6 w-6" />
        {!!item.count && item.count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white ring-2 ring-white">
            {item.count > 99 ? "99+" : item.count}
          </span>
        )}
      </span>
      <span className="line-clamp-2 text-center text-[11px] leading-tight text-slate-700 transition-colors sm:text-xs lg:group-hover:text-blue-700">
        {item.label}
      </span>
    </>
  );
}
