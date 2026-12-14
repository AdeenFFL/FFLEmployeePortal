"use client";

import { useState } from "react";
import { HSE_CONTACT_ROLES } from "@/lib/hse/bbc";
import type { HseContactRole } from "@/types/database";
import { ContactCell, type CellContact } from "./contact-cell";

export type BoardContact = CellContact & {
  role: HseContactRole;
  site_id: string;
  department_id: string | null;
};
type Unit = { id: string; name: string };

// A green tick or an amber "missing" chip for one plant-level role.
function RoleChip({ label, set }: { label: string; set: boolean }) {
  return set ? (
    <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
      ✓ {label}
    </span>
  ) : (
    <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
      No {label}
    </span>
  );
}

// HSE Settings: one card per plant with a summary, opened to set the HSE Manager / Officer and
// each department's Head / DM. Search and "only missing" filter the departments.
export function SettingsBoard({
  plants,
  departments,
  contacts,
}: {
  plants: Unit[];
  departments: Unit[];
  contacts: BoardContact[];
}) {
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(plants.length === 1 ? [plants[0].id] : []),
  );
  const [query, setQuery] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);

  const byCell = new Map<string, CellContact[]>();
  for (const c of contacts) {
    const key = `${c.role}:${c.site_id}:${c.department_id ?? ""}`;
    byCell.set(key, [...(byCell.get(key) ?? []), c]);
  }
  const cell = (role: HseContactRole, siteId: string, deptId: string | null) =>
    byCell.get(`${role}:${siteId}:${deptId ?? ""}`) ?? [];

  const needle = query.trim().toLowerCase();
  const filtering = needle.length > 0 || onlyMissing;

  const noManager = plants.filter(
    (p) => cell("hse_manager", p.id, null).length === 0,
  ).length;

  function toggle(id: string) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Summary and filters. */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500">
          {plants.length} plant{plants.length === 1 ? "" : "s"}
          {noManager > 0 && (
            <span className="ml-1 font-medium text-amber-700">
              · {noManager} without an HSE Manager
            </span>
          )}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a department…"
            className="w-52 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <button
            type="button"
            aria-pressed={onlyMissing}
            onClick={() => setOnlyMissing((v) => !v)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              onlyMissing
                ? "bg-blue-100 text-blue-800"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            Only missing
          </button>
        </div>
      </div>

      {plants.map((plant) => {
        const managers = cell("hse_manager", plant.id, null);
        const officers = cell("hse_officer", plant.id, null);
        const headsSet = departments.filter(
          (d) => cell("dept_head", plant.id, d.id).length > 0,
        ).length;
        const dmsSet = departments.filter(
          (d) => cell("dept_dm", plant.id, d.id).length > 0,
        ).length;

        const shownDepartments = departments.filter((d) => {
          if (needle && !d.name.toLowerCase().includes(needle)) return false;
          if (
            onlyMissing &&
            cell("dept_head", plant.id, d.id).length > 0 &&
            cell("dept_dm", plant.id, d.id).length > 0
          )
            return false;
          return true;
        });
        // While filtering, every plant with a match is open.
        const isOpen = filtering
          ? shownDepartments.length > 0
          : open.has(plant.id);
        if (filtering && shownDepartments.length === 0) return null;

        return (
          <section
            key={plant.id}
            className={`rounded-xl border bg-white shadow-sm ${
              managers.length === 0 ? "border-amber-200" : "border-slate-200"
            }`}
          >
            <button
              type="button"
              onClick={() => toggle(plant.id)}
              disabled={filtering}
              aria-expanded={isOpen}
              className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-left hover:bg-slate-50 disabled:hover:bg-transparent"
            >
              <span className="flex items-center gap-2">
                <span className="w-3 text-slate-400" aria-hidden="true">
                  {isOpen ? "▾" : "▸"}
                </span>
                <span className="text-sm font-semibold text-slate-900">
                  {plant.name}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-1.5 text-xs">
                <RoleChip label="HSE Manager" set={managers.length > 0} />
                <RoleChip label="HSE Officer" set={officers.length > 0} />
                <span
                  className={`rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${
                    headsSet === departments.length
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                      : "bg-slate-50 text-slate-600 ring-slate-200"
                  }`}
                >
                  Heads {headsSet}/{departments.length}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${
                    dmsSet === departments.length
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                      : "bg-slate-50 text-slate-600 ring-slate-200"
                  }`}
                >
                  DMs {dmsSet}/{departments.length}
                </span>
              </span>
            </button>

            {isOpen && (
              <div className="flex flex-col gap-4 border-t border-slate-100 px-4 py-4">
                {managers.length === 0 && (
                  <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    No HSE Manager: nobody can close this plant&apos;s BBCs.
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  {(["hse_manager", "hse_officer"] as const).map((role) => (
                    <div
                      key={role}
                      className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50/50 p-3"
                    >
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {HSE_CONTACT_ROLES[role]}
                      </span>
                      <ContactCell
                        role={role}
                        roleLabel={HSE_CONTACT_ROLES[role]}
                        siteId={plant.id}
                        departmentId={null}
                        contacts={cell(role, plant.id, null)}
                      />
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Department</th>
                        <th className="px-3 py-2">
                          {HSE_CONTACT_ROLES.dept_head}
                        </th>
                        <th className="px-3 py-2">
                          {HSE_CONTACT_ROLES.dept_dm}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {shownDepartments.map((d) => (
                        <tr key={d.id} className="align-top">
                          <td className="px-3 py-2 font-medium text-slate-800">
                            {d.name}
                          </td>
                          {(["dept_head", "dept_dm"] as const).map((role) => (
                            <td key={role} className="px-3 py-2">
                              <ContactCell
                                role={role}
                                roleLabel={HSE_CONTACT_ROLES[role]}
                                siteId={plant.id}
                                departmentId={d.id}
                                contacts={cell(role, plant.id, d.id)}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        );
      })}

      {filtering &&
        plants.every((plant) =>
          departments.every((d) => {
            if (needle && !d.name.toLowerCase().includes(needle)) return true;
            return (
              onlyMissing &&
              cell("dept_head", plant.id, d.id).length > 0 &&
              cell("dept_dm", plant.id, d.id).length > 0
            );
          }),
        ) && (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 shadow-sm">
            {onlyMissing && !needle
              ? "Every department has a Head and a DM."
              : "No department matches."}
          </div>
        )}
    </div>
  );
}
