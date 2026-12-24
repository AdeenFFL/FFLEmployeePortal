import Link from "next/link";
import { TagIcon, UserIcon } from "@/components/icons";

// The "who you are" card used on Home (tap for My Profile) and at the top of My Profile:
// a white card with blue layered waves in the top-left and bottom-right corners, big
// initials, a divider, then name, designation and employee code · department · plant.
// date: optional small text in the top-right corner on laptops (Home shows today's date).
export function PersonCard({
  name,
  greeting,
  designation,
  code,
  department,
  site,
  href,
  date,
}: {
  name: string;
  greeting?: string;
  designation?: string | null;
  code?: string | null;
  department?: string | null;
  site?: string | null;
  href?: string;
  date?: string;
}) {
  const initials =
    name
      .split(" ")
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";

  const body = (
    <>
      <CardWaves className="pointer-events-none absolute left-0 top-0 h-16 w-36 sm:h-20 sm:w-52" />
      <CardWaves className="pointer-events-none absolute bottom-0 right-0 h-16 w-36 rotate-180 sm:h-20 sm:w-52" />
      {date && (
        <span className="absolute right-6 top-4 hidden text-xs text-slate-500 lg:block">
          {date}
        </span>
      )}
      <span className="relative flex items-center gap-4 sm:gap-6">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xl font-bold text-blue-700 sm:h-24 sm:w-24 sm:text-3xl">
          {initials}
        </span>
        <span className="w-px self-stretch bg-blue-200" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          {greeting && (
            <span className="block text-sm text-slate-600">{greeting}</span>
          )}
          <span className="block truncate text-xl font-bold text-slate-900 sm:text-2xl">
            {name}
          </span>
          {designation && (
            <span className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-700">
              <UserIcon className="h-4 w-4 shrink-0 text-blue-600" />
              <span className="truncate">{designation}</span>
            </span>
          )}
          <span className="my-2 block h-px bg-blue-200" aria-hidden="true" />
          <span className="flex items-center gap-1.5 text-sm text-slate-700">
            <TagIcon className="h-4 w-4 shrink-0 text-blue-600" />
            <span className="truncate">
              <span className="font-medium">{code ?? "No code"}</span>
              {[department, site].filter(Boolean).map((x) => (
                <span key={x} className="text-slate-500">
                  {"  ·  "}
                  {x}
                </span>
              ))}
            </span>
          </span>
        </span>
      </span>
    </>
  );

  const card =
    "relative block overflow-hidden rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6";
  return href ? (
    <Link
      href={href}
      className={`${card} hover:border-blue-300 active:bg-slate-50`}
    >
      {body}
    </Link>
  ) : (
    <div className={card}>{body}</div>
  );
}

/** Two layered blue waves filling a corner (top-left as drawn; rotate-180 for bottom-right). */
function CardWaves({ className }: { className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 200 80"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d="M0 0H200C140 8 70 30 0 80Z" className="fill-blue-200" />
      <path d="M0 0H130C85 10 40 28 0 58Z" className="fill-blue-400/70" />
    </svg>
  );
}
