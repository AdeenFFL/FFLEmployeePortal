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

export function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
