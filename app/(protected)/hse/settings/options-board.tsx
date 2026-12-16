"use client";

import { useState, useTransition } from "react";
import type { HseBbcOption, HseBbcOptionKind } from "@/types/database";
import { BBC_OPTION_COLOURS, type BbcOptionColour } from "@/lib/hse/bbc";
import { CategoryTag } from "../_components/hse-ui";
import {
  addBbcOption,
  moveBbcOption,
  setBbcOptionActive,
  setBbcOptionColour,
  type ActionResult,
} from "./actions";

// HSE Settings → BBC options: the Related to and Category lists of the New BBC form.
// Removing hides an option from the form; old BBCs keep it. Categories also have a colour.

const DOTS: Record<BbcOptionColour, string> = {
  slate: "bg-slate-400",
  amber: "bg-amber-400",
  orange: "bg-orange-400",
  red: "bg-red-500",
  rose: "bg-rose-400",
  violet: "bg-violet-400",
  sky: "bg-sky-400",
  emerald: "bg-emerald-500",
  teal: "bg-teal-500",
};

const LISTS: { kind: HseBbcOptionKind; title: string }[] = [
  { kind: "related_to", title: "Related to" },
  { kind: "category", title: "Category" },
];

export function OptionsBoard({ options }: { options: HseBbcOption[] }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {LISTS.map((l) => (
        <OptionList
          key={l.kind}
          kind={l.kind}
          title={l.title}
          options={options.filter((o) => o.kind === l.kind)}
        />
      ))}
    </div>
  );
}

function ColourDots({
  value,
  onPick,
  disabled,
}: {
  value: string;
  onPick: (c: BbcOptionColour) => void;
  disabled: boolean;
}) {
  return (
    <div
      className="flex flex-wrap gap-1.5"
      role="radiogroup"
      aria-label="Colour"
    >
      {BBC_OPTION_COLOURS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          title={c}
          disabled={disabled}
          onClick={() => onPick(c)}
          className={`h-7 w-7 rounded-full ${DOTS[c]} disabled:opacity-50 ${
            value === c ? "ring-2 ring-blue-600 ring-offset-2" : ""
          }`}
        />
      ))}
    </div>
  );
}

function OptionList({
  kind,
  title,
  options,
}: {
  kind: HseBbcOptionKind;
  title: string;
  options: HseBbcOption[];
}) {
  const isCategory = kind === "category";
  const active = options.filter((o) => o.is_active);
  const removed = options.filter((o) => !o.is_active);
  const [name, setName] = useState("");
  const [colour, setColour] = useState<BbcOptionColour>("slate");
  const [colourFor, setColourFor] = useState<string | null>(null);
  const [showRemoved, setShowRemoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else after?.();
    });
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError("Write at least 2 letters.");
      return;
    }
    run(
      () => addBbcOption(kind, name, isCategory ? colour : "slate"),
      () => {
        setName("");
        setColour("slate");
      },
    );
  }

  const smallBtn =
    "flex h-9 min-w-9 items-center justify-center rounded-full border border-slate-200 bg-white px-2 text-sm text-slate-600 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-40 md:h-8 md:min-w-8";

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>

      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {active.map((o, i) => (
          <li key={o.id} className="flex flex-col gap-2 px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1">
                {isCategory ? (
                  <button
                    type="button"
                    onClick={() =>
                      setColourFor(colourFor === o.id ? null : o.id)
                    }
                    title="Change colour"
                    className="max-w-full"
                  >
                    <CategoryTag category={o.name} colour={o.colour} />
                  </button>
                ) : (
                  <span className="text-sm text-slate-800">{o.name}</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => run(() => moveBbcOption(o.id, -1))}
                disabled={pending || i === 0}
                aria-label={`Move ${o.name} up`}
                className={smallBtn}
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => run(() => moveBbcOption(o.id, 1))}
                disabled={pending || i === active.length - 1}
                aria-label={`Move ${o.name} down`}
                className={smallBtn}
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => run(() => setBbcOptionActive(o.id, false))}
                disabled={pending || active.length === 1}
                className={`${smallBtn} px-3 text-xs hover:text-red-700`}
              >
                Remove
              </button>
            </div>
            {isCategory && colourFor === o.id && (
              <ColourDots
                value={o.colour}
                disabled={pending}
                onPick={(c) =>
                  run(
                    () => setBbcOptionColour(o.id, c),
                    () => setColourFor(null),
                  )
                }
              />
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="flex flex-col gap-2">
        <div className="flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder={`New ${title.toLowerCase()} option`}
            disabled={pending}
            className="min-h-11 min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-4 py-1.5 text-base focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 md:min-h-0 md:text-sm"
          />
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 shrink-0 rounded-full bg-blue-600 px-5 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 md:min-h-0"
          >
            Add
          </button>
        </div>
        {isCategory && (
          <ColourDots value={colour} onPick={setColour} disabled={pending} />
        )}
      </form>

      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {removed.length > 0 && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setShowRemoved((v) => !v)}
            aria-expanded={showRemoved}
            className="self-start text-xs font-medium text-slate-500 hover:text-slate-700"
          >
            {showRemoved ? "▾" : "▸"} Removed ({removed.length})
          </button>
          {showRemoved && (
            <ul className="flex flex-col gap-1.5">
              {removed.map((o) => (
                <li key={o.id} className="flex items-center gap-2 px-1">
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-400 line-through">
                    {o.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => run(() => setBbcOptionActive(o.id, true))}
                    disabled={pending}
                    className={`${smallBtn} px-3 text-xs`}
                  >
                    Bring back
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
