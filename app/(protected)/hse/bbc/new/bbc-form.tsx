"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  BBC_CATEGORIES,
  BBC_MAX_FILE_BYTES,
  BBC_MEDIA_BUCKET,
  BBC_RELATED_TO,
  formatFileSize,
} from "@/lib/hse/bbc";
import { submitBbc } from "../actions";

type Profile = {
  person_id: string;
  full_name: string;
  employee_code: string | null;
  designation: string | null;
  department_name: string | null;
  site_id: string | null;
  site_name: string | null;
};
type Unit = { id: string; name: string };

type Uploaded = {
  path: string;
  name: string;
  type: string;
  size: number;
  previewUrl: string;
};

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";
const labelClass = "text-sm font-medium text-slate-700";

// One choice from a short list, as pills (a radio group).
function ChoicePills({
  name,
  options,
  value,
  onChange,
}: {
  name: string;
  options: readonly string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset ${
            value === o
              ? "bg-blue-100 text-blue-800 ring-blue-200"
              : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

// The New BBC form. The photo / video is uploaded straight from the browser to storage (into
// the observer's own folder) as soon as it is picked; Submit then sends the details and the
// file's path to hse.submit_bbc, which checks the file and stamps the date and time.
export function BbcForm({
  profile,
  plants,
  departments,
}: {
  profile: Profile;
  plants: Unit[];
  departments: Unit[];
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<Uploaded | null>(null);
  const [uploading, setUploading] = useState(false);
  const [siteId, setSiteId] = useState(
    profile.site_id && plants.some((p) => p.id === profile.site_id)
      ? profile.site_id
      : "",
  );
  const [departmentId, setDepartmentId] = useState("");
  const [location, setLocation] = useState("");
  const [relatedTo, setRelatedTo] = useState("");
  const [category, setCategory] = useState("");
  const [details, setDetails] = useState("");
  const [actionTaken, setActionTaken] = useState("");
  const [status, setStatus] = useState<"Open" | "Closed">("Open");
  const [error, setError] = useState<string | null>(null);
  const [posted, setPosted] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Free the preview when it is replaced or the page closes.
  useEffect(() => {
    const url = file?.previewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [file?.previewUrl]);

  async function removeUploaded(path: string) {
    // Best effort: an unposted upload in the observer's own folder may be deleted.
    await createClient().storage.from(BBC_MEDIA_BUCKET).remove([path]);
  }

  async function handlePick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    setError(null);
    if (
      !picked.type.startsWith("image/") &&
      !picked.type.startsWith("video/")
    ) {
      setError("Please choose a photo or a video.");
      return;
    }
    if (picked.size > BBC_MAX_FILE_BYTES) {
      setError(
        `The file is ${formatFileSize(picked.size)}. The limit is 100 MB.`,
      );
      return;
    }

    setUploading(true);
    const ext = (picked.name.split(".").pop() ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const path = `${profile.person_id}/${crypto.randomUUID()}${ext ? `.${ext}` : ""}`;
    try {
      const { error: uploadError } = await createClient()
        .storage.from(BBC_MEDIA_BUCKET)
        .upload(path, picked, { contentType: picked.type, upsert: false });
      if (uploadError) {
        setError(`Upload failed: ${uploadError.message}`);
        return;
      }
      if (file) void removeUploaded(file.path);
      setFile({
        path,
        name: picked.name,
        type: picked.type,
        size: picked.size,
        previewUrl: URL.createObjectURL(picked),
      });
    } catch {
      setError("Upload failed. Please check your connection and try again.");
    } finally {
      setUploading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!file) {
      setError("Please upload a photo or video first.");
      return;
    }
    startTransition(async () => {
      try {
        const result = await submitBbc({
          siteId,
          departmentId,
          location,
          relatedTo,
          category,
          details,
          actionTaken,
          status,
          attachmentPath: file.path,
          attachmentName: file.name,
          attachmentType: file.type,
          attachmentSize: file.size,
        });
        if (result.error) setError(result.error);
        else setPosted(true);
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  function startAnother() {
    setFile(null);
    setDepartmentId("");
    setLocation("");
    setRelatedTo("");
    setCategory("");
    setDetails("");
    setActionTaken("");
    setStatus("Open");
    setError(null);
    setPosted(false);
  }

  if (posted) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-green-200 bg-green-50 px-6 py-10 text-center">
        <span className="text-3xl" aria-hidden="true">
          ✅
        </span>
        <p className="text-base font-semibold text-green-800">
          BBC submitted. Thank you!
        </p>
        <p className="text-sm text-green-700">
          The plant HSE team has been notified.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={startAnother}
            className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Post another
          </button>
          <Link
            href="/hse/bbc"
            className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            My BBCs
          </Link>
        </div>
      </div>
    );
  }

  const busy = isPending || uploading;
  const isImage = file?.type.startsWith("image/");

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {/* The observer, from the profile. */}
      <section className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">{profile.full_name}</p>
          <p className="text-xs text-slate-500">
            {[
              profile.employee_code,
              profile.designation,
              profile.department_name,
              profile.site_name,
            ]
              .filter(Boolean)
              .join(" · ") || "—"}
          </p>
        </div>
        <p className="ml-auto text-xs text-slate-500">
          Date and time are added when you submit
        </p>
      </section>

      <section className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        {/* 1. Photo or video, first. */}
        <div className="flex flex-col gap-2">
          <span className={labelClass}>Photo or video</span>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            onChange={handlePick}
            disabled={busy}
            className="hidden"
          />
          {file ? (
            <div className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3 sm:flex-row sm:items-center">
              {isImage ? (
                // eslint-disable-next-line @next/next/no-img-element -- local preview of the picked file
                <img
                  src={file.previewUrl}
                  alt="Your upload"
                  className="max-h-40 rounded-md object-contain"
                />
              ) : (
                <video
                  src={file.previewUrl}
                  controls
                  className="max-h-40 rounded-md"
                />
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                <span className="truncate text-slate-800">{file.name}</span>
                <span className="text-xs text-slate-500">
                  {formatFileSize(file.size)} · uploaded
                </span>
              </div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="rounded-full border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Change
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="flex flex-col items-center gap-1 rounded-lg border-2 border-dashed border-slate-300 px-4 py-8 text-sm text-slate-600 hover:border-blue-400 hover:bg-blue-50/40 disabled:opacity-60"
            >
              <span className="text-2xl" aria-hidden="true">
                📷
              </span>
              <span className="font-medium">
                {uploading ? "Uploading…" : "Take or choose a photo / video"}
              </span>
              <span className="text-xs text-slate-500">Up to 100 MB</span>
            </button>
          )}
        </div>

        {/* 2. Plant and department. */}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>Observation plant</span>
            <select
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              disabled={busy}
              className={inputClass}
            >
              <option value="">Choose a plant</option>
              {plants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={labelClass}>Observation department</span>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              disabled={busy}
              className={inputClass}
            >
              <option value="">Choose a department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* 3. Location. */}
        <label className="flex flex-col gap-1.5">
          <span className={labelClass}>Location / area</span>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            maxLength={200}
            placeholder="e.g. Boiler house, near gate 2"
            disabled={busy}
            className={inputClass}
          />
        </label>

        {/* 4. Related to and category. */}
        <div className="flex flex-col gap-2">
          <span className={labelClass}>Related to</span>
          <ChoicePills
            name="Related to"
            options={BBC_RELATED_TO}
            value={relatedTo}
            onChange={setRelatedTo}
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className={labelClass}>Category</span>
          <ChoicePills
            name="Category"
            options={BBC_CATEGORIES}
            value={category}
            onChange={setCategory}
          />
        </div>

        {/* 5. Details and action taken. */}
        <label className="flex flex-col gap-1.5">
          <span className={labelClass}>Observation details</span>
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={4}
            maxLength={4000}
            placeholder="What did you see?"
            disabled={busy}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={labelClass}>
            Action taken{" "}
            <span className="font-normal text-slate-400">
              (only if you acted yourself)
            </span>
          </span>
          <textarea
            value={actionTaken}
            onChange={(e) => {
              setActionTaken(e.target.value);
              if (!e.target.value.trim()) setStatus("Open");
            }}
            rows={2}
            maxLength={2000}
            disabled={busy}
            className={inputClass}
          />
        </label>

        {/* 6. Status: Closed only when the observer resolved it (action written). */}
        <div className="flex flex-col gap-2">
          <span className={labelClass}>Status</span>
          <div className="flex flex-wrap items-center gap-2">
            {(["Open", "Closed"] as const).map((s) => {
              const blocked = s === "Closed" && !actionTaken.trim();
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={status === s}
                  disabled={busy || blocked}
                  title={
                    blocked
                      ? "Write the action you took to close it yourself"
                      : undefined
                  }
                  onClick={() => setStatus(s)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium ring-1 ring-inset disabled:cursor-not-allowed disabled:opacity-50 ${
                    status === s
                      ? "bg-blue-100 text-blue-800 ring-blue-200"
                      : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {s}
                </button>
              );
            })}
            <span className="text-xs text-slate-500">
              {status === "Closed"
                ? "You resolved it yourself."
                : "The plant HSE Manager will follow it up and close it."}
            </span>
          </div>
        </div>
      </section>

      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-blue-600 px-6 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Submitting…" : "Submit BBC"}
        </button>
      </div>
    </form>
  );
}
