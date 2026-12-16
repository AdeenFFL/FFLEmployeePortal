"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { shrinkPhoto, uploadWithProgress, UploadNetworkError } from "./upload";
import {
  BBC_MAX_FILE_BYTES,
  BBC_MEDIA_BUCKET,
  formatFileSize,
} from "@/lib/hse/bbc";
import { CheckIcon, PlusIcon } from "@/components/icons";
import { submitBbc } from "../actions";

type Profile = {
  person_id: string;
  full_name: string;
  employee_code: string | null;
  designation: string | null;
  department_id: string | null;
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

type Field =
  | "file"
  | "site"
  | "department"
  | "location"
  | "relatedTo"
  | "category"
  | "details";
type Errors = Partial<Record<Field, string>>;

// The cards, one at a time. Next checks the card; swipe left / right on a phone = Next / Back.
const STEPS = ["Photo", "Where", "What", "Action", "Review"] as const;
const LAST = STEPS.length - 1;

const inputBase =
  "w-full rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-1 disabled:bg-slate-50";
function inputClass(bad: boolean) {
  return `${inputBase} ${
    bad
      ? "border-red-400 focus:border-red-500 focus:ring-red-500"
      : "border-slate-300 focus:border-blue-500 focus:ring-blue-500"
  }`;
}

function Label({
  children,
  required = false,
  hint,
}: {
  children: React.ReactNode;
  required?: boolean;
  hint?: string;
}) {
  return (
    <span className="text-sm font-medium text-slate-700">
      {children}
      {required && (
        <span className="ml-0.5 text-red-600" aria-hidden="true">
          *
        </span>
      )}
      {hint && <span className="ml-1 font-normal text-slate-400">{hint}</span>}
    </span>
  );
}

// The red note under a field that is missing.
function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="text-xs font-medium text-red-600">{message}</span>;
}

function Counter({ value, max }: { value: string; max: number }) {
  return (
    <span className="text-xs text-slate-400">
      {value.length}/{max}
    </span>
  );
}

// One choice from a short list, as rounded chips that wrap side by side (a radio group).
function ChoiceCards({
  id,
  name,
  options,
  value,
  onChange,
  disabled,
  bad,
}: {
  id: string;
  name: string;
  options: readonly string[];
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
  bad: boolean;
}) {
  return (
    <div
      id={id}
      tabIndex={-1}
      role="radiogroup"
      aria-label={name}
      className={`flex flex-wrap gap-2 rounded-xl focus:outline-none ${
        bad ? "ring-2 ring-red-300 ring-offset-2" : ""
      }`}
    >
      {options.map((o) => {
        const selected = value === o;
        return (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(o)}
            className={`min-h-11 rounded-full border px-4 py-2 text-sm font-medium disabled:opacity-60 md:min-h-0 ${
              selected
                ? "border-blue-300 bg-blue-100 text-blue-800"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100"
            }`}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

// One row of the Review card.
function ReviewRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 whitespace-pre-wrap break-words text-slate-800">
        {children}
      </dd>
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
  relatedToOptions,
  categoryOptions,
}: {
  profile: Profile;
  plants: Unit[];
  departments: Unit[];
  // From HSE Settings (BBC options), active only, in order.
  relatedToOptions: string[];
  categoryOptions: string[];
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const dragX = useRef(0);
  // Which way the last move went (1 = next, -1 = back), for the slide-in.
  const slideDir = useRef<0 | 1 | -1>(0);
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<Uploaded | null>(null);
  const [uploading, setUploading] = useState(false);
  // While uploading: null = making the photo smaller, 0-100 = percent sent.
  const [progress, setProgress] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [siteId, setSiteId] = useState(
    profile.site_id && plants.some((p) => p.id === profile.site_id)
      ? profile.site_id
      : "",
  );
  // The department from the profile (only if it is still an active department).
  const profileDepartmentId =
    profile.department_id &&
    departments.some((d) => d.id === profile.department_id)
      ? profile.department_id
      : "";
  const [departmentId, setDepartmentId] = useState(profileDepartmentId);
  const [location, setLocation] = useState("");
  const [relatedTo, setRelatedTo] = useState("");
  const [category, setCategory] = useState("");
  const [details, setDetails] = useState("");
  const [actionTaken, setActionTaken] = useState("");
  const [status, setStatus] = useState<"Open" | "Closed">("Open");
  const [errors, setErrors] = useState<Errors>({});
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

  // Slide the new card in from the side it came from (skipped with "Reduce motion").
  useEffect(() => {
    const dir = slideDir.current;
    slideDir.current = 0;
    const el = cardRef.current;
    if (!dir || !el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate(
      [
        { transform: `translateX(${dir * 48}px)`, opacity: 0 },
        { transform: "translateX(0)", opacity: 1 },
      ],
      { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
  }, [step]);

  // Change card; remembers the direction for the slide-in.
  function move(target: number) {
    if (target !== step) slideDir.current = target > step ? 1 : -1;
    setStep(target);
  }

  function clearError(field: Field) {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function removeUploaded(path: string) {
    // Best effort: an unposted upload in the observer's own folder may be deleted.
    await createClient().storage.from(BBC_MEDIA_BUCKET).remove([path]);
  }

  async function uploadFile(original: File) {
    setError(null);
    if (
      !original.type.startsWith("image/") &&
      !original.type.startsWith("video/")
    ) {
      setErrors((e) => ({ ...e, file: "Please choose a photo or a video." }));
      return;
    }

    setUploading(true);
    setProgress(null);
    // Photos are made smaller first (much faster on mobile data); videos go as they are.
    const picked = await shrinkPhoto(original);
    if (picked.size > BBC_MAX_FILE_BYTES) {
      setUploading(false);
      setErrors((e) => ({
        ...e,
        file: `The file is ${formatFileSize(picked.size)}. The limit is 100 MB.`,
      }));
      return;
    }

    setProgress(0);
    const ext = (picked.name.split(".").pop() ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const path = `${profile.person_id}/${crypto.randomUUID()}${ext ? `.${ext}` : ""}`;
    try {
      await uploadWithProgress(BBC_MEDIA_BUCKET, path, picked, setProgress);
      if (file) void removeUploaded(file.path);
      setFile({
        path,
        name: picked.name,
        type: picked.type,
        size: picked.size,
        previewUrl: URL.createObjectURL(picked),
      });
      clearError("file");
    } catch (err) {
      setErrors((e) => ({
        ...e,
        file:
          err instanceof UploadNetworkError || !(err instanceof Error)
            ? "Upload failed. Please check your connection and try again."
            : `Upload failed: ${err.message}`,
      }));
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  function handlePick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (picked) void uploadFile(picked);
  }

  // What is missing on one card (the Action card and Review never block).
  function check(s: number): Errors {
    const found: Errors = {};
    if (s === 0 && !file) found.file = "Please add a photo or video.";
    if (s === 1) {
      if (!siteId) found.site = "Choose the plant.";
      if (!departmentId) found.department = "Choose the department.";
      if (location.trim().length < 2)
        found.location = "Write where it was (at least 2 letters).";
    }
    if (s === 2) {
      if (!relatedTo) found.relatedTo = "Choose what it is related to.";
      if (!category) found.category = "Choose the category.";
      if (details.trim().length < 5)
        found.details = "Describe what you saw (at least 5 letters).";
    }
    return found;
  }

  // Show the notes and put the cursor on the first missing field.
  function showMissing(found: Errors) {
    setErrors(found);
    const first = Object.keys(found)[0];
    if (!first) return;
    requestAnimationFrame(() => {
      const el = document.getElementById(`bbc-${first}`);
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
    });
  }

  function goTo(target: number) {
    setError(null);
    if (target <= step) {
      move(target);
      return;
    }
    // Forward: every card on the way must be complete.
    for (let s = step; s < target; s++) {
      const found = check(s);
      if (Object.keys(found).length > 0) {
        move(s);
        showMissing(found);
        return;
      }
    }
    setErrors({});
    move(target);
    window.scrollTo({ top: 0 });
  }

  function next() {
    if (step < LAST) goTo(step + 1);
  }
  function back() {
    if (step > 0) goTo(step - 1);
  }

  // Swipe on a phone; not while typing or watching the video.
  function onTouchStart(e: React.TouchEvent) {
    const target = e.target as HTMLElement;
    if (target.closest("input, textarea, select, video")) {
      touchStart.current = null;
      return;
    }
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }
  // The card follows the finger a little while swiping sideways.
  function onTouchMove(e: React.TouchEvent) {
    const start = touchStart.current;
    const el = cardRef.current;
    if (!start || !el || isPending || uploading) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    if (Math.abs(dx) < Math.abs(dy)) return;
    dragX.current = dx * 0.35;
    el.style.transform = `translateX(${dragX.current}px)`;
  }
  function onTouchEnd(e: React.TouchEvent) {
    const start = touchStart.current;
    touchStart.current = null;
    const el = cardRef.current;
    const offset = dragX.current;
    dragX.current = 0;
    if (el) el.style.transform = "";
    if (!start) return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    const swiped =
      !isPending &&
      !uploading &&
      Math.abs(dx) >= 60 &&
      Math.abs(dx) >= Math.abs(dy) * 1.5;
    if (swiped) {
      if (dx < 0) next();
      else back();
    }
    // Did not move to another card (too short, first / last card, or something missing):
    // spring back into place.
    if (slideDir.current === 0 && el && offset !== 0) {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      el.animate(
        [
          { transform: `translateX(${offset}px)` },
          { transform: "translateX(0)" },
        ],
        { duration: 180, easing: "ease-out" },
      );
    }
  }

  function handleSubmit() {
    setError(null);
    for (let s = 0; s < LAST; s++) {
      const found = check(s);
      if (Object.keys(found).length > 0) {
        move(s);
        showMissing(found);
        return;
      }
    }
    if (!file) return;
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
    setDepartmentId(profileDepartmentId);
    setLocation("");
    setRelatedTo("");
    setCategory("");
    setDetails("");
    setActionTaken("");
    setStatus("Open");
    setErrors({});
    setError(null);
    setStep(0);
    setPosted(false);
  }

  if (posted) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-6 py-10 text-center">
        <span
          className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"
          aria-hidden="true"
        >
          <CheckIcon className="h-6 w-6" />
        </span>
        <p className="text-base font-semibold text-emerald-800">
          BBC submitted. Thank you!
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
  const plantName = plants.find((p) => p.id === siteId)?.name ?? "—";
  const departmentName =
    departments.find((d) => d.id === departmentId)?.name ?? "—";
  const initials = profile.full_name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  const pillBtn =
    "rounded-full px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60";

  // Laptop side panel: what has been filled in so far; a line jumps to its card.
  const summary: [string, string, number][] = [
    ["Plant", siteId ? plantName : "—", 1],
    ["Department", departmentId ? departmentName : "—", 1],
    ["Location", location.trim() || "—", 1],
    ["Related to", relatedTo || "—", 2],
    ["Category", category || "—", 2],
    ["Details", details.trim() || "—", 2],
    ["Status", status, 3],
  ];

  return (
    // Laptops: profile across the top, the steps, then the step card with "Your BBC" beside it at
    // the same height, and Back / Next under the card.
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:grid-rows-[auto_auto_1fr_auto] lg:gap-x-6 lg:gap-y-4">
      <div className="flex flex-1 flex-col gap-4 lg:contents">
        {/* The observer, from the profile. */}
        <section className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm lg:col-span-2 lg:row-start-1">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-800"
            aria-hidden="true"
          >
            {initials || "?"}
          </span>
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
        </section>

        {/* Progress: tap a finished step to go back to it. */}
        <ol
          className="grid grid-cols-5 gap-1.5 lg:col-start-1 lg:row-start-2"
          aria-label="Steps"
        >
          {STEPS.map((label, i) => {
            const current = i === step;
            const finished = i < step;
            return (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  disabled={busy}
                  aria-current={current ? "step" : undefined}
                  className="flex w-full flex-col gap-1 text-left disabled:cursor-not-allowed"
                >
                  <span
                    className={`h-1.5 rounded-full ${
                      current
                        ? "bg-blue-600"
                        : finished
                          ? "bg-emerald-500"
                          : "bg-slate-200"
                    }`}
                  />
                  <span
                    className={`truncate text-xs ${
                      current
                        ? "font-semibold text-blue-800"
                        : finished
                          ? "text-emerald-700"
                          : "text-slate-400"
                    }`}
                  >
                    {finished ? "✓ " : ""}
                    {label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {/* The current card. */}
        <section
          ref={cardRef}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          className="flex min-h-[22rem] flex-1 touch-pan-y flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-start-1 lg:row-start-3"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            <span className="mr-2 text-xs font-medium text-slate-400">
              {step + 1}/{STEPS.length}
            </span>
            {
              [
                "Photo or video",
                "Where was it?",
                "What did you see?",
                "Action and status",
                "Check and submit",
              ][step]
            }
          </h2>

          {/* 1. Photo or video. */}
          {step === 0 && (
            <div className="flex flex-col gap-3">
              <input
                ref={cameraRef}
                type="file"
                accept="image/*,video/*"
                capture="environment"
                onChange={handlePick}
                disabled={busy}
                className="hidden"
              />
              <input
                ref={galleryRef}
                type="file"
                accept="image/*,video/*"
                onChange={handlePick}
                disabled={busy}
                className="hidden"
              />

              {file && (
                <div className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3 sm:flex-row sm:items-center">
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local preview of the picked file
                    <img
                      src={file.previewUrl}
                      alt="Your upload"
                      className="max-h-56 rounded-md object-contain"
                    />
                  ) : (
                    <video
                      src={file.previewUrl}
                      controls
                      className="max-h-56 rounded-md"
                    />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                    <span className="truncate text-slate-800">{file.name}</span>
                    <span className="text-xs text-emerald-700">
                      ✓ Uploaded · {formatFileSize(file.size)}
                    </span>
                  </div>
                </div>
              )}

              {/* Drop a file here on a computer; on a phone, the two buttons below. */}
              <div
                id="bbc-file"
                tabIndex={-1}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped && !busy) void uploadFile(dropped);
                }}
                // A click anywhere in the box (not on a button) opens the picker; on a phone the
                // picker offers both the camera and the gallery.
                onClick={(e) => {
                  if (busy || (e.target as HTMLElement).closest("button"))
                    return;
                  galleryRef.current?.click();
                }}
                className={`flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed px-4 py-8 text-center focus:outline-none ${
                  errors.file
                    ? "border-red-300 bg-red-50/40"
                    : dragOver
                      ? "border-blue-400 bg-blue-50"
                      : "border-slate-300"
                }`}
              >
                <button
                  type="button"
                  onClick={() => galleryRef.current?.click()}
                  disabled={busy}
                  aria-label="Add a photo or video"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-700 hover:bg-blue-200 active:bg-blue-200 disabled:opacity-60"
                >
                  <PlusIcon className="h-6 w-6" />
                </button>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => cameraRef.current?.click()}
                    disabled={busy}
                    className={`${pillBtn} bg-blue-600 text-white shadow-sm hover:bg-blue-700`}
                  >
                    {uploading
                      ? "Uploading…"
                      : file
                        ? "Take another"
                        : "Take photo / video"}
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryRef.current?.click()}
                    disabled={busy}
                    className={`${pillBtn} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
                  >
                    Choose from gallery
                  </button>
                </div>
                {uploading && (
                  <div
                    className="flex w-full max-w-xs flex-col gap-1.5"
                    aria-live="polite"
                  >
                    <span className="text-xs font-medium text-slate-600">
                      {progress === null
                        ? "Preparing photo…"
                        : `Uploading ${progress}%`}
                    </span>
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={progress ?? 0}
                      className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
                    >
                      <div
                        className="h-full rounded-full bg-blue-600"
                        style={{ width: `${progress ?? 0}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
              <FieldError message={errors.file} />
            </div>
          )}

          {/* 2. Where. */}
          {step === 1 && (
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <Label required>Plant</Label>
                <select
                  id="bbc-site"
                  value={siteId}
                  onChange={(e) => {
                    setSiteId(e.target.value);
                    clearError("site");
                  }}
                  disabled={busy}
                  className={inputClass(Boolean(errors.site))}
                >
                  <option value="">Choose a plant</option>
                  {plants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <FieldError message={errors.site} />
              </label>
              <label className="flex flex-col gap-1.5">
                <Label required>Department</Label>
                <select
                  id="bbc-department"
                  value={departmentId}
                  onChange={(e) => {
                    setDepartmentId(e.target.value);
                    clearError("department");
                  }}
                  disabled={busy}
                  className={inputClass(Boolean(errors.department))}
                >
                  <option value="">Choose a department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <FieldError message={errors.department} />
              </label>
              <label className="flex flex-col gap-1.5">
                <Label required>Location / area</Label>
                <input
                  id="bbc-location"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    if (e.target.value.trim().length >= 2)
                      clearError("location");
                  }}
                  maxLength={200}
                  placeholder="e.g. Boiler house, near gate 2"
                  disabled={busy}
                  className={inputClass(Boolean(errors.location))}
                />
                <span className="flex items-start justify-between gap-2">
                  <FieldError message={errors.location} />
                  <span className="ml-auto">
                    <Counter value={location} max={200} />
                  </span>
                </span>
              </label>
            </div>
          )}

          {/* 3. What. */}
          {step === 2 && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label required>Related to</Label>
                <ChoiceCards
                  id="bbc-relatedTo"
                  name="Related to"
                  options={relatedToOptions}
                  value={relatedTo}
                  onChange={(v) => {
                    setRelatedTo(v);
                    clearError("relatedTo");
                  }}
                  disabled={busy}
                  bad={Boolean(errors.relatedTo)}
                />
                <FieldError message={errors.relatedTo} />
              </div>
              <div className="flex flex-col gap-2">
                <Label required>Category</Label>
                <ChoiceCards
                  id="bbc-category"
                  name="Category"
                  options={categoryOptions}
                  value={category}
                  onChange={(v) => {
                    setCategory(v);
                    clearError("category");
                  }}
                  disabled={busy}
                  bad={Boolean(errors.category)}
                />
                <FieldError message={errors.category} />
              </div>
              <label className="flex flex-col gap-1.5">
                <Label required>Details</Label>
                <textarea
                  id="bbc-details"
                  value={details}
                  onChange={(e) => {
                    setDetails(e.target.value);
                    if (e.target.value.trim().length >= 5)
                      clearError("details");
                  }}
                  rows={4}
                  maxLength={4000}
                  placeholder="What did you see? Who or what was at risk?"
                  disabled={busy}
                  className={inputClass(Boolean(errors.details))}
                />
                <span className="flex items-start justify-between gap-2">
                  <FieldError message={errors.details} />
                  <span className="ml-auto">
                    <Counter value={details} max={4000} />
                  </span>
                </span>
              </label>
            </div>
          )}

          {/* 4. Action and status: Closed only when the observer resolved it (action written). */}
          {step === 3 && (
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <Label>Action taken</Label>
                <textarea
                  value={actionTaken}
                  onChange={(e) => {
                    setActionTaken(e.target.value);
                    if (!e.target.value.trim()) setStatus("Open");
                  }}
                  rows={3}
                  maxLength={2000}
                  placeholder="e.g. Asked him to wear gloves; put a sign on the wet floor"
                  disabled={busy}
                  className={inputClass(false)}
                />
                <span className="self-end">
                  <Counter value={actionTaken} max={2000} />
                </span>
              </label>
              <div className="flex flex-col gap-2">
                <Label required>Status</Label>
                <div
                  role="radiogroup"
                  aria-label="Status"
                  className="grid gap-2 sm:grid-cols-2"
                >
                  {(
                    [
                      ["Open", ""],
                      ["Closed", "Write the action first"],
                    ] as const
                  ).map(([s, hint]) => {
                    const blocked = s === "Closed" && !actionTaken.trim();
                    const selected = status === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={busy || blocked}
                        onClick={() => setStatus(s)}
                        className={`rounded-xl border px-3 py-2.5 text-left text-sm disabled:cursor-not-allowed disabled:opacity-50 ${
                          selected
                            ? "border-blue-300 bg-blue-100 text-blue-800"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span className="block font-medium">{s}</span>
                        {blocked && (
                          <span className="block text-xs text-slate-500">
                            {hint}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 5. Review. */}
          {step === 4 && (
            <div className="flex flex-col gap-3">
              {file && (
                <div className="flex items-center gap-3 rounded-lg border border-slate-200 p-2">
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local preview of the picked file
                    <img
                      src={file.previewUrl}
                      alt="Your upload"
                      className="h-16 w-16 rounded-md object-cover"
                    />
                  ) : (
                    <span className="flex h-16 w-16 items-center justify-center rounded-md bg-slate-100 text-xs text-slate-500">
                      Video
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-700">
                    {file.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => goTo(0)}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    Edit
                  </button>
                </div>
              )}
              {(
                [
                  [
                    1,
                    [
                      ["Plant", plantName],
                      ["Department", departmentName],
                      ["Location", location.trim()],
                    ],
                  ],
                  [
                    2,
                    [
                      ["Related to", relatedTo],
                      ["Category", category],
                      ["Details", details.trim()],
                    ],
                  ],
                  [
                    3,
                    [
                      ["Action taken", actionTaken.trim() || "None"],
                      ["Status", status],
                    ],
                  ],
                ] as const
              ).map(([target, rows]) => (
                <div
                  key={target}
                  className="rounded-lg border border-slate-200 px-3"
                >
                  <dl className="divide-y divide-slate-100">
                    {rows.map(([label, value]) => (
                      <ReviewRow key={label} label={label}>
                        {value}
                      </ReviewRow>
                    ))}
                  </dl>
                  <div className="flex justify-end pb-2">
                    <button
                      type="button"
                      onClick={() => goTo(target)}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Back / Next: a bar stuck to the bottom of the screen; laptops: plain buttons under the card. */}
        <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 sm:mx-0 sm:rounded-xl sm:border lg:static lg:col-start-1 lg:row-start-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={back}
              disabled={busy || step === 0}
              className={`${pillBtn} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 ${
                step === 0 ? "invisible" : ""
              }`}
            >
              ← Back
            </button>
            {step < LAST ? (
              <button
                type="button"
                onClick={next}
                disabled={busy}
                className={`${pillBtn} bg-blue-600 px-6 text-white shadow-sm hover:bg-blue-700`}
              >
                {uploading ? "Uploading…" : "Next →"}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={busy}
                className={`${pillBtn} bg-blue-600 px-6 text-white shadow-sm hover:bg-blue-700`}
              >
                {isPending ? "Submitting…" : "Submit BBC"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Laptops only: "Your BBC" so far. */}
      <aside className="hidden flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-start-2 lg:row-start-3 lg:flex">
        <h2 className="text-sm font-semibold text-slate-900">Your BBC</h2>
        <button
          type="button"
          onClick={() => goTo(0)}
          disabled={busy}
          className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-500 hover:border-blue-300 disabled:cursor-not-allowed"
        >
          {file && isImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview of the picked file
            <img
              src={file.previewUrl}
              alt="Your upload"
              className="max-h-44 w-full object-cover"
            />
          ) : (
            <span className="flex h-24 items-center justify-center">
              {file ? `Video · ${formatFileSize(file.size)}` : "No photo yet"}
            </span>
          )}
        </button>
        <div className="flex flex-col text-sm">
          {summary.map(([label, value, target]) => (
            <button
              key={label}
              type="button"
              onClick={() => goTo(target)}
              disabled={busy}
              className="flex items-baseline gap-3 rounded-md px-2 py-1.5 text-left hover:bg-slate-50 disabled:cursor-not-allowed"
            >
              <span className="w-20 shrink-0 text-xs text-slate-500">
                {label}
              </span>
              <span
                className={`min-w-0 flex-1 truncate ${value === "—" ? "text-slate-400" : "text-slate-800"}`}
                title={value}
              >
                {value}
              </span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
