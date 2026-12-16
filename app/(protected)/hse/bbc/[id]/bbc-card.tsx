import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { UserIcon } from "@/components/icons";
import {
  BBC_MEDIA_BUCKET,
  daysSince,
  formatPosted,
  openDaysText,
} from "@/lib/hse/bbc";
import { categoryColours, getBbcOptions } from "@/lib/hse/options";
import {
  BbcStatusTag,
  CategoryTag,
  RelatedToText,
} from "../../_components/hse-ui";
import { CloseBbcForm } from "./close-form";
import { MediaViewer } from "./photo-viewer";

// One BBC as a compact card: used by the BBC page (/hse/bbc/[id], e.g. from an email) and by the
// popup that opens from My BBCs and the Register. hse.get_bbc decides who may open it and leaves
// the observer out for everyone but the observer and the plant HSE Manager / Officer.
export async function BbcCard({
  id,
  variant,
}: {
  id: string;
  variant: "page" | "popup";
}) {
  const supabase = await createClient();
  const [bbcResult, registerResult, { options }] = await Promise.all([
    supabase.schema("hse").rpc("get_bbc", { p_id: id }),
    variant === "page"
      ? supabase.rpc("has_permission", {
          p_permission_key: "hse.bbc.register",
        })
      : Promise.resolve({ data: false }),
    getBbcOptions(supabase),
  ]);
  if (bbcResult.error) {
    return (
      <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
        {bbcResult.error.message}
      </p>
    );
  }
  const b = bbcResult.data?.[0];
  if (!b) {
    if (variant === "page") notFound();
    return (
      <p className="py-6 text-center text-sm text-slate-500">
        This BBC could not be found.
      </p>
    );
  }

  // Two links: one to show the file, one that makes the browser save it (named after the BBC).
  const extension = (b.attachment_name ?? "").match(/\.[a-z0-9]+$/i)?.[0] ?? "";
  const media = supabase.storage.from(BBC_MEDIA_BUCKET);
  const [{ data: signed }, { data: signedDownload }] = await Promise.all([
    media.createSignedUrl(b.attachment_path, 600),
    media.createSignedUrl(b.attachment_path, 600, {
      download: `${b.bbc_number}${extension}`,
    }),
  ]);
  const colour = categoryColours(options)[b.category];
  const backHref =
    !b.is_mine && registerResult.data ? "/hse/register" : "/hse/bbc";

  const observer: [string, string | null][] = [
    ["Name", b.observer_name],
    ["Employee ID", b.observer_code],
    ["Designation", b.observer_designation],
    ["Department", b.observer_department],
    ["Plant", b.observer_site],
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Title, status and category on one line (the popup keeps room for its ×). */}
      <div
        className={`flex flex-wrap items-center gap-2 ${variant === "popup" ? "pr-12" : ""}`}
      >
        {variant === "page" && (
          <Link
            href={backHref}
            title="Back"
            aria-label="Back"
            className="mr-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-900 active:bg-slate-100 md:h-8 md:w-8"
          >
            ←
          </Link>
        )}
        <h1 className="text-base font-semibold text-slate-900">
          {b.bbc_number}
        </h1>
        <BbcStatusTag status={b.status} postedAt={b.posted_at} />
        <CategoryTag category={b.category} colour={colour} />
      </div>

      {/* Small photo (tap for full screen) next to the main facts. */}
      <div className="flex gap-3 sm:gap-4">
        {signed?.signedUrl ? (
          <MediaViewer
            src={signed.signedUrl}
            isVideo={(b.attachment_type ?? "").startsWith("video/")}
            alt={b.attachment_name ?? "BBC photo"}
            title={b.bbc_number}
            downloadUrl={signedDownload?.signedUrl ?? null}
          />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-center text-[11px] text-slate-400 sm:h-24 sm:w-24">
            No photo
          </div>
        )}
        <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] content-start gap-x-3 gap-y-1.5 rounded-lg bg-slate-50 px-3 py-2.5 text-sm">
          <Fact label="Related to">
            <RelatedToText relatedTo={b.related_to} />
          </Fact>
          <Fact label="Plant">{b.site_name}</Fact>
          <Fact label="Department">{b.department_name}</Fact>
          <Fact label="Location">{b.location}</Fact>
        </dl>
      </div>

      <div>
        <p className="text-xs font-medium text-slate-500">Details</p>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-800">
          {b.details}
        </p>
      </div>
      {b.action_taken && (
        <div>
          <p className="text-xs font-medium text-slate-500">Action taken</p>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-slate-800">
            {b.action_taken}
          </p>
        </div>
      )}

      {b.sees_observer && (
        <details className="group rounded-lg border border-slate-200">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm text-slate-700 active:bg-slate-50 md:min-h-9 [&::-webkit-details-marker]:hidden">
            <UserIcon className="h-4 w-4 text-slate-500" />
            <span className="flex-1 truncate">
              Observer: {b.is_mine ? "You" : b.observer_name}
            </span>
            <span className="text-slate-400 group-open:rotate-90">▸</span>
          </summary>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 border-t border-slate-100 px-3 py-2.5 text-xs">
            {observer.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-slate-500">{label}</dt>
                <dd className="min-w-0 break-words font-medium text-slate-800">
                  {value ?? "—"}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      {/* Timeline: Posted → Closed (or still open). */}
      <ol className="border-t border-slate-100 pt-4 text-sm">
        <TimelineStep
          done
          title="Posted"
          lines={[
            formatPosted(b.posted_at),
            b.is_mine
              ? "by You"
              : b.sees_observer && b.observer_name
                ? `by ${b.observer_name}`
                : null,
          ]}
          last={false}
        />
        {b.status === "Closed" ? (
          <TimelineStep
            done
            title="Closed"
            lines={[
              b.closed_at ? formatPosted(b.closed_at) : null,
              b.closed_by_observer
                ? "by the observer when posting"
                : `by ${b.closed_by_name ?? "the HSE Manager"}`,
            ]}
            remarks={b.closing_remarks}
            last
          />
        ) : (
          <TimelineStep
            done={false}
            title={openDaysText(daysSince(b.posted_at))}
            lines={[]}
            last
          />
        )}
      </ol>

      {b.status !== "Closed" && b.can_close && <CloseBbcForm id={b.id} />}
    </div>
  );
}

// Grey placeholder while the popup loads.
export function BbcCardSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="h-6 w-48 rounded bg-slate-200" />
      <div className="flex gap-3">
        <div className="h-20 w-20 shrink-0 rounded-lg bg-slate-200 sm:h-24 sm:w-24" />
        <div className="h-24 flex-1 rounded-lg bg-slate-100" />
      </div>
      <div className="h-4 w-24 rounded bg-slate-200" />
      <div className="h-12 rounded bg-slate-100" />
      <div className="h-10 rounded bg-slate-100" />
    </div>
  );
}

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <dt className="text-xs leading-5 text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-slate-800">{children}</dd>
    </>
  );
}

function TimelineStep({
  done,
  title,
  lines,
  remarks,
  last,
}: {
  done: boolean;
  title: string;
  lines: (string | null)[];
  remarks?: string | null;
  last: boolean;
}) {
  const sub = lines.filter(Boolean).join(" · ");
  return (
    <li className="relative flex gap-3 pb-3 last:pb-0">
      {!last && (
        <span
          className="absolute left-[5px] top-4 h-full w-0.5 bg-slate-200"
          aria-hidden="true"
        />
      )}
      <span
        className={`relative mt-1.5 h-3 w-3 shrink-0 rounded-full ${
          done ? "bg-emerald-500" : "border-2 border-slate-300 bg-white"
        }`}
        aria-hidden="true"
      />
      <div className="min-w-0">
        <p className={done ? "font-medium text-slate-900" : "text-slate-500"}>
          {title}
        </p>
        {sub && <p className="text-xs text-slate-500">{sub}</p>}
        {remarks && (
          <p className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-emerald-50 px-3 py-2 text-sm text-slate-800">
            {remarks}
          </p>
        )}
      </div>
    </li>
  );
}
