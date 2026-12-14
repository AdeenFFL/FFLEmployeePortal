// BBC (Behaviour-Based Compliance) choices: the same lists the database checks
// (hse.bbc_observations in talha_hse_0001).
export const BBC_RELATED_TO = [
  "Safety",
  "Health",
  "Environment",
  "Quality / Food Safety",
  "Others",
] as const;

export const BBC_CATEGORIES = [
  "Unsafe Behaviour",
  "Unsafe Condition",
  "Near Miss",
] as const;

export const BBC_STATUSES = ["Open", "Closed"] as const;

// One look for every HSE page: a colour and a short hint per category.
export const BBC_CATEGORY_STYLES: Record<
  string,
  { tag: string; hint: string }
> = {
  "Unsafe Behaviour": {
    tag: "bg-amber-50 text-amber-800 ring-amber-200",
    hint: "Someone working unsafely",
  },
  "Unsafe Condition": {
    tag: "bg-orange-50 text-orange-800 ring-orange-200",
    hint: "A hazard in the place or equipment",
  },
  "Near Miss": {
    tag: "bg-red-50 text-red-700 ring-red-200",
    hint: "Almost caused harm",
  },
};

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

export function openForText(postedAt: string) {
  const days = daysSince(postedAt);
  if (days === 0) return "Open today";
  return `Open ${days} day${days === 1 ? "" : "s"}`;
}

export function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
