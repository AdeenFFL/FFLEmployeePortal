import Link from "next/link";

// Page title with the round ← back arrow in front of it (the mobile-style page header).
export function BackTitle({
  href,
  label,
  title,
  children,
}: {
  href: string;
  /** What the arrow goes back to, read out by screen readers, e.g. "Back to My Requests". */
  label: string;
  title: React.ReactNode;
  /** Optional things on the right (a button, a status pill). */
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-center gap-3 md:mb-6">
      <Link
        href={href}
        title={label}
        aria-label={label}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-900"
      >
        ←
      </Link>
      <h1 className="min-w-0 flex-1 truncate text-xl font-bold text-slate-900 md:text-2xl">
        {title}
      </h1>
      {children}
    </div>
  );
}
