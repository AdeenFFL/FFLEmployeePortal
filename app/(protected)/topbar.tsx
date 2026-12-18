import Link from "next/link";
import { HelpCircleIcon } from "@/components/icons";
import { NotificationBell } from "@/components/notification-bell";
import { SUPPORT_EMAIL } from "@/lib/constants";
import type { RecentNotification } from "./notification-actions";

export function TopBar({
  displayName,
  unreadCount = 0,
  notifications = [],
}: {
  displayName: string;
  unreadCount?: number;
  notifications?: RecentNotification[];
}) {
  const initials =
    displayName
      .split(" ")
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";

  return (
    <div className="flex shrink-0 items-center justify-end gap-4 border-b border-slate-200 bg-white px-4 py-2.5 md:bg-slate-50 md:px-8 md:py-4">
      {/* Phones: no sidebar, so the logo sits here and goes Home. Help and the initials are in
          the bottom bar's Account sheet instead. */}
      <Link href="/home" className="mr-auto flex items-center gap-2 md:hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logos/ffl-logo-blue.jpg"
          alt=""
          className="h-8 w-8 rounded-md object-contain"
        />
        <span className="text-sm font-semibold text-slate-900">Employee Portal</span>
      </Link>
      <a
        href={`mailto:${SUPPORT_EMAIL}`}
        aria-label="Help"
        className="hidden rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 md:block"
      >
        <HelpCircleIcon className="h-5 w-5" />
      </a>
      {/* Inbox lives in the IT module for now (it.notifications) — the only module with one. */}
      <NotificationBell initialUnreadCount={unreadCount} initialNotifications={notifications} />
      <div
        className="hidden h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700 md:flex"
        title={displayName}
      >
        {initials}
      </div>
    </div>
  );
}
