// BBC (Behaviour-Based Compliance). The Related to and Category lists live in hse.bbc_options
// (talha_hse_0005) and are managed on HSE Settings; see lib/hse/options.ts.

export const BBC_STATUSES = ["Open", "Closed"] as const;

// Colours an option (a category tag) can have; the same list the database checks.
export const BBC_OPTION_COLOURS = [
  "slate",
  "amber",
  "orange",
  "red",
  "rose",
  "violet",
  "sky",
  "emerald",
  "teal",
] as const;
export type BbcOptionColour = (typeof BBC_OPTION_COLOURS)[number];

// Tag look per colour (full class names, so Tailwind keeps them).
export const BBC_COLOUR_TAGS: Record<BbcOptionColour, string> = {
  slate: "bg-slate-50 text-slate-700 ring-slate-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  orange: "bg-orange-50 text-orange-800 ring-orange-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  teal: "bg-teal-50 text-teal-700 ring-teal-200",
};

export function colourTag(colour: string | undefined) {
  return BBC_COLOUR_TAGS[colour as BbcOptionColour] ?? BBC_COLOUR_TAGS.slate;
}

export const BBC_MEDIA_BUCKET = "hse-bbc-media";

// 100 MB, the bucket's limit.
export const BBC_MAX_FILE_BYTES = 100 * 1024 * 1024;

export const HSE_CONTACT_ROLES = {
  hse_manager: "HSE Manager",
  hse_officer: "HSE Officer",
  dept_head: "Department Head",
  dept_dm: "DM",
} as const;

// Posted date and time, in Pakistan time.
const postedFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Karachi",
});

export function formatPosted(value: string) {
  return postedFormat.format(new Date(value));
}

// Whole days since the BBC was posted (for "Open 4 days" tags).
export function daysSince(value: string) {
  return Math.max(
    0,
    Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000),
  );
}

export function openDaysText(days: number) {
  if (days === 0) return "Open today";
  return `Open ${days} day${days === 1 ? "" : "s"}`;
}

export function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
