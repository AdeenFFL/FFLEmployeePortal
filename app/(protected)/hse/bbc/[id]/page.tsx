import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { UserIcon } from "@/components/icons";
import {
  BBC_MEDIA_BUCKET,
  daysSince,
  formatFileSize,
  formatPosted,
  openDaysText,
} from "@/lib/hse/bbc";
import {
  BbcStatusTag,
  CategoryTag,
  RelatedToText,
} from "../../_components/hse-ui";
import { categoryColours, getBbcOptions } from "@/lib/hse/options";
import { CloseBbcForm } from "./close-form";
import { PhotoViewer } from "./photo-viewer";

const card = "rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5";

// One BBC. hse.get_bbc decides who may open it and leaves the observer out for everyone but the
// observer and the plant HSE Manager / Officer (talha_hse_0002).
export default async function BbcDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("hse.bbc.post");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const [bbcResult, registerResult, { options }] = await Promise.all([
    supabase.schema("hse").rpc("get_bbc", { p_id: id }),
    supabase.rpc("has_permission", { p_permission_key: "hse.bbc.register" }),
    getBbcOptions(supabase),
  ]);
  if (bbcResult.error) {
    return (
      <p className="my-6 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
        {bbcResult.error.message}
      </p>
    );
  }
  const b = bbcResult.data?.[0];
  if (!b) notFound();

  // A second link that makes the browser save the file (named after the BBC) instead of opening it.
  const extension = (b.attachment_name ?? "").match(/.[a-z0-9]+$/i)?.[0] ?? "";
  const media = supabase.storage.from(BBC_MEDIA_BUCKET);
  const [{ data: signed }, { data: signedDownload }] = await Promise.all([
    media.createSignedUrl(b.attachment_path, 600),
    media.createSignedUrl(b.attachment_path, 600, {
      download: `${b.bbc_number}${extension}`,
    }),
  ]);
  const mediaUrl = signed?.signedUrl ?? null;
  const categoryColour = categoryColours(options)[b.category];
  const isVideo = (b.attachment_type ?? "").startsWith("video/");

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
    <div className="mx-auto max-w-3xl py-6 lg:max-w-6xl">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link
          href={backHref}
          title="Back"
          aria-label="Back"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-900 active:bg-slate-100 md:h-8 md:w-8"
        >
          ←
        </Link>
        <h1 className="text-base font-semibold text-slate-900">
          {b.bbc_number}
        </h1>
        <BbcStatusTag status={b.status} postedAt={b.posted_at} />
        <CategoryTag category={b.category} colour={categoryColour} />
      </div>

      {/* Laptops: photo on the left (stays in view), the rest on the right. Phones: one column. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start">
        {/* The photo or video. */}
        <section className={`${card} lg:sticky lg:top-4`}>
          {mediaUrl ? (
            isVideo ? (
              <video
                src={mediaUrl}
                controls
                className="max-h-[28rem] w-full rounded-lg bg-black lg:max-h-[70vh]"
              />
            ) : (
              <PhotoViewer
                src={mediaUrl}
                alt={b.attachment_name ?? "BBC photo"}
                title={b.bbc_number}
                downloadUrl={signedDownload?.signedUrl ?? null}
              />
            )
          ) : (
            <p className="text-sm text-slate-500">
              The photo or video could not be loaded.
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span className="truncate">
              {b.attachment_name ?? "Attachment"}
              {b.attachment_size
                ? ` · ${formatFileSize(b.attachment_size)}`
                : ""}
            </span>
            {mediaUrl && (
              <a
                href={mediaUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-blue-700 hover:underline"
              >
                Open full size
              </a>
            )}
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-4">
          {/* The observation. */}
          <section className={card}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Observation
              </h2>
              {b.sees_observer ? (
                // Wider screens: hover card. Phones use the tap-to-open section below.
                <div className="group relative hidden md:block">
                  <button
                    type="button"
                    title="Observer"
                    aria-label="Observer details"
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-blue-50 hover:text-blue-700 focus:bg-blue-50 focus:text-blue-700 focus:outline-none"
                  >
                    <UserIcon className="h-3.5 w-3.5" />
                    {b.is_mine ? "You" : b.observer_name}
                  </button>
                  <div className="invisible absolute right-0 top-full z-30 pt-1 opacity-0 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                    <dl className="grid w-72 grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg">
                      {observer.map(([label, value]) => (
                        <div key={label} className="contents">
                          <dt className="text-slate-500">{label}</dt>
                          <dd className="min-w-0 break-words font-medium text-slate-800">
                            {value ?? "—"}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              ) : (
                <span className="text-xs text-slate-400">Observer hidden</span>
              )}
            </div>

            {b.sees_observer && (
              <details className="group mb-4 rounded-lg border border-slate-200 md:hidden">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm text-slate-700 active:bg-slate-50 [&::-webkit-details-marker]:hidden">
                  <UserIcon className="h-4 w-4 text-slate-500" />
                  <span className="flex-1 truncate">
                    Observer: {b.is_mine ? "You" : b.observer_name}
                  </span>
                  <span className="text-slate-400 group-open:hidden">▸</span>
                  <span className="hidden text-slate-400 group-open:inline">
                    ▾
                  </span>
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

            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Field label="Plant">{b.site_name}</Field>
              <Field label="Department">{b.department_name}</Field>
              <Field label="Location / area">{b.location}</Field>
              <Field label="Related to">
                <RelatedToText relatedTo={b.related_to} />
              </Field>
              <Field label="Category">
                <CategoryTag category={b.category} colour={categoryColour} />
              </Field>
            </dl>

            <div className="mt-4 border-t border-slate-100 pt-4">
              <p className="text-xs font-medium text-slate-500">Details</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                {b.details}
              </p>
            </div>
            <div className="mt-4">
              <p className="text-xs font-medium text-slate-500">Action taken</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                {b.action_taken || (
                  <span className="text-slate-400">None written</span>
                )}
              </p>
            </div>

            {/* Timeline: Posted → Closed (or still open). */}
            <ol className="mt-4 border-t border-slate-100 pt-4 text-sm">
              <TimelineStep
                done
                title="Posted"
                when={formatPosted(b.posted_at)}
                who={
                  b.is_mine
                    ? "by You"
                    : b.sees_observer && b.observer_name
                      ? `by ${b.observer_name}`
                      : null
                }
                last={false}
              />
              {b.status === "Closed" ? (
                <TimelineStep
                  done
                  title="Closed"
                  when={b.closed_at ? formatPosted(b.closed_at) : null}
                  who={
                    b.closed_by_observer
                      ? "by the observer when posting"
                      : `by ${b.closed_by_name ?? "the HSE Manager"}`
                  }
                  last
                />
              ) : (
                <TimelineStep
                  done={false}
                  title={openDaysText(daysSince(b.posted_at))}
                  when={null}
                  who={null}
                  last
                />
              )}
            </ol>
          </section>

          {/* Closing. */}
          {b.status === "Closed" ? (
            <section className={`${card} border-emerald-200 bg-emerald-50/40`}>
              <h2 className="text-sm font-semibold text-slate-900">Closed</h2>
              <p className="mt-1 text-sm text-slate-700">
                {b.closed_by_observer
                  ? `Closed by the observer${b.closed_by_name ? ` (${b.closed_by_name})` : ""} when posting`
                  : `Closed by ${b.closed_by_name ?? "the HSE Manager"}`}
                {b.closed_at && ` · ${formatPosted(b.closed_at)}`}
              </p>
              {b.closing_remarks && (
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">
                  {b.closing_remarks}
                </p>
              )}
            </section>
          ) : b.can_close ? (
            <section className={card}>
              <h2 className="mb-2 text-sm font-semibold text-slate-900">
                Close this BBC
              </h2>
              <CloseBbcForm id={b.id} />
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-slate-800">{children}</dd>
    </div>
  );
}

function TimelineStep({
  done,
  title,
  when,
  who,
  last,
}: {
  done: boolean;
  title: string;
  when: string | null;
  who: string | null;
  last: boolean;
}) {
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
        {(when || who) && (
          <p className="text-xs text-slate-500">
            {[when, who].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>
    </li>
  );
}
