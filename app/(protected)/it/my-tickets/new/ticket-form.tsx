"use client";

import { useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import {
  CONTACT_METHODS,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
  MAX_TOTAL_ATTACHMENT_BYTES,
  TICKET_PRIORITIES,
} from "@/lib/it/tickets";
import {
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "../../_components/ticket-ui";
import { searchMyAssets } from "../actions";

type AssetMatch = {
  asset_id: string;
  asset_tag: string;
  asset_name: string;
  serial_number: string;
  status: string;
};

// A combobox over the requester's OWN assigned assets (IT module revision, Phase 2). Keeps
// assetSystemName as a free-text fallback for "my asset isn't in the register" — selecting a
// match here sets the hidden linkedAssetId field the asset name alone can't provide.
function AssetPicker() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AssetMatch[]>([]);
  const [selected, setSelected] = useState<AssetMatch | null>(null);
  const [isPending, startTransition] = useTransition();

  function search() {
    startTransition(async () => {
      const matches = await searchMyAssets(query);
      setResults(matches);
    });
  }

  if (selected) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm">
        <span>
          <span className="font-medium text-slate-800">{selected.asset_tag}</span> {selected.asset_name}
        </span>
        <button
          type="button"
          onClick={() => setSelected(null)}
          className="text-xs text-slate-500 hover:text-red-600"
        >
          Change
        </button>
        <input type="hidden" name="linkedAssetId" value={selected.asset_id} />
      </div>
    );
  }

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your assigned assets by tag, serial or name"
          className={inputClass}
        />
        <button type="button" onClick={search} disabled={isPending} className={secondaryButtonClass}>
          {isPending ? "Searching…" : "Search"}
        </button>
      </div>
      {results.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
          {results.map((a) => (
            <li key={a.asset_id}>
              <button
                type="button"
                onClick={() => {
                  setSelected(a);
                  setResults([]);
                }}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50"
              >
                <span className="font-medium text-slate-800">{a.asset_tag}</span>
                <span className="min-w-0 flex-1 truncate text-slate-600">{a.asset_name}</span>
                <span className="text-xs text-slate-400">SN {a.serial_number}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim() && !isPending && results.length === 0 && (
        <p className="mt-1 text-xs text-slate-400">
          No match among your assigned assets — not registered yet? Describe it below instead.
        </p>
      )}
    </div>
  );
}

type Option = { id: string; name: string };
type Category = Option & { parent_id: string | null; needs_access_field: boolean };

// Location is already known from the employee's own record (persons.site_id) — showing it as a
// full dropdown every time implied it needed picking, when really it only needs confirming.
// Plain text + a small Edit button that reveals the real dropdown only for the rare case
// someone's actually filing on behalf of a different site.
function LocationField({ sites, defaultSiteId }: { sites: Option[]; defaultSiteId: string | null }) {
  const [editing, setEditing] = useState(false);
  const currentName = sites.find((s) => s.id === defaultSiteId)?.name ?? "Not set";

  if (!editing) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <span className="text-slate-500">Location:</span>
        <span className="font-medium text-slate-800">{currentName}</span>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="text-xs font-medium text-blue-600 hover:underline"
        >
          Edit
        </button>
        <input type="hidden" name="siteId" value={defaultSiteId ?? ""} />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-slate-500">Location:</span>
      <select
        name="siteId"
        defaultValue={defaultSiteId ?? ""}
        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm focus:border-blue-500 focus:ring-blue-500"
      >
        <option value="">—</option>
        {sites.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={`${primaryButtonClass} w-full rounded-full py-2.5 disabled:opacity-60 sm:w-auto sm:py-2`}
    >
      {pending ? "Submitting…" : "Submit Ticket"}
    </button>
  );
}

// SCR-01 / BRD §5.3.1. Subcategory options follow the chosen category; attachments are
// checked here for a quick message and again in createItTicket() (the real check).
export function TicketForm({
  action,
  requestTypes,
  categories,
  sites,
  departments,
  defaultSiteId,
}: {
  action: (formData: FormData) => Promise<void>;
  requestTypes: (Option & { description: string | null })[];
  categories: Category[];
  sites: Option[];
  departments: Option[];
  defaultSiteId: string | null;
}) {
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);

  const topLevel = categories.filter((c) => !c.parent_id);
  const subcategories = categories.filter((c) => c.parent_id === categoryId);
  // Access required only matters for categories an admin has flagged as access-related
  // (/it/settings/tickets) — the selected subcategory wins when there is one, since it's more
  // specific than its parent.
  const selected = categories.find((c) => c.id === (subcategoryId || categoryId));
  const needsAccessField = selected?.needs_access_field ?? false;

  function checkFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length > MAX_ATTACHMENTS) {
      setFileError(`Attach at most ${MAX_ATTACHMENTS} files.`);
      e.target.value = "";
    } else if (files.some((f) => f.size > MAX_ATTACHMENT_BYTES)) {
      setFileError("Each attachment must be 5 MB or smaller.");
      e.target.value = "";
    } else if (files.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL_ATTACHMENT_BYTES) {
      setFileError("Attachments must be 8 MB or smaller in total.");
      e.target.value = "";
    } else {
      setFileError(null);
    }
  }

  return (
    <form
      action={action}
      autoComplete="off"
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:space-y-6 sm:p-6"
    >
      <section className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg bg-slate-50 px-4 py-3">
        <LocationField sites={sites} defaultSiteId={defaultSiteId} />
        <div className="flex items-center gap-2 text-sm">
          <span className="text-slate-500">Department:</span>
          <select
            name="departmentId"
            defaultValue=""
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm focus:border-blue-500 focus:ring-blue-500"
          >
            <option value="">—</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="requestTypeId" className={labelClass}>
            Request type <span className="text-red-500">*</span>
          </label>
          <select id="requestTypeId" name="requestTypeId" required className={inputClass} defaultValue="">
            <option value="" disabled>
              Select…
            </option>
            {requestTypes.map((t) => (
              <option key={t.id} value={t.id} title={t.description ?? undefined}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="priority" className={labelClass}>
            Priority <span className="text-red-500">*</span>
          </label>
          <select id="priority" name="priority" required className={inputClass} defaultValue="Medium">
            {TICKET_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="categoryId" className={labelClass}>
            Category
          </label>
          <select
            id="categoryId"
            name="categoryId"
            className={inputClass}
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setSubcategoryId("");
            }}
          >
            <option value="">Not sure</option>
            {topLevel.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="subcategoryId" className={labelClass}>
            Subcategory
          </label>
          <select
            id="subcategoryId"
            name="subcategoryId"
            className={`${inputClass} disabled:bg-slate-50 disabled:text-slate-400`}
            disabled={subcategories.length === 0}
            key={categoryId}
            value={subcategoryId}
            onChange={(e) => setSubcategoryId(e.target.value)}
          >
            <option value="">{subcategories.length === 0 ? "—" : "Select…"}</option>
            {subcategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <label htmlFor="subject" className={labelClass}>
            Subject <span className="text-red-500">*</span>
          </label>
          <input
            id="subject"
            name="subject"
            required
            maxLength={200}
            placeholder="e.g. Laptop won't connect to office Wi-Fi"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="description" className={labelClass}>
            Description <span className="text-red-500">*</span>
          </label>
          <textarea
            id="description"
            name="description"
            required
            rows={5}
            placeholder="What happened, when it started, and any error message you see."
            className={inputClass}
          />
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={labelClass}>
            Linked asset <span className="font-normal text-slate-400">(if this is about a registered device)</span>
          </label>
          <AssetPicker />
        </div>
        <div>
          <label htmlFor="assetSystemName" className={labelClass}>
            Asset / system name <span className="font-normal text-slate-400">(if applicable)</span>
          </label>
          <input
            id="assetSystemName"
            name="assetSystemName"
            placeholder="e.g. HP ProBook 450, SAP, VPN"
            className={inputClass}
          />
        </div>
        {needsAccessField && (
          <div>
            <label htmlFor="accessRequired" className={labelClass}>
              Access required
            </label>
            <input
              id="accessRequired"
              name="accessRequired"
              required
              placeholder="e.g. Finance shared folder (read/write)"
              className={inputClass}
            />
          </div>
        )}
        <div>
          <label htmlFor="preferredContactMethod" className={labelClass}>
            Preferred contact method
          </label>
          <select
            id="preferredContactMethod"
            name="preferredContactMethod"
            className={inputClass}
            defaultValue="Portal"
          >
            {CONTACT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
          <input
            type="checkbox"
            name="managerApprovalRequired"
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          Manager approval required
        </label>
      </section>

      <section className="space-y-4">
        <div>
          <label htmlFor="attachments" className={labelClass}>
            Attachments{" "}
            <span className="font-normal text-slate-400">
              (optional, up to {MAX_ATTACHMENTS} files, 5 MB each, 8 MB total)
            </span>
          </label>
          <input
            id="attachments"
            name="attachments"
            type="file"
            multiple
            onChange={checkFiles}
            className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-200"
          />
          {fileError && <p className="mt-1 text-sm text-red-600">{fileError}</p>}
        </div>
        <div>
          <label htmlFor="remarks" className={labelClass}>
            Additional remarks
          </label>
          <textarea id="remarks" name="remarks" rows={2} className={inputClass} />
        </div>
      </section>

      {/* Phones: Submit stays pinned at the bottom of the screen while scrolling the form. */}
      <div className="sticky bottom-0 -mx-4 -mb-4 rounded-b-2xl border-t border-slate-100 bg-white/95 px-4 py-3 sm:static sm:mx-0 sm:mb-0 sm:flex sm:justify-end sm:rounded-none sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-4">
        <SubmitButton />
      </div>
    </form>
  );
}
