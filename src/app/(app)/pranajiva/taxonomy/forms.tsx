"use client"

import { useActionState } from "react"

import { cellClass } from "../../_components/matrix-grid"
import {
  addEntryAction,
  bulkHomeAction,
  savePlacementsAction,
  setEntryActiveAction,
  setPairAction,
  updateEntryAction,
  type TaxResult,
} from "./actions"

const EMPTY: TaxResult = {}

const box =
  "w-full rounded-lg border border-slate-300 px-2 py-1 text-sm focus:border-slate-500 focus:outline-none"
const small =
  "rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
const primary =
  "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"

function Result({ state }: { state: TaxResult }) {
  if (state.error) return <p role="alert" className="mt-1.5 text-[11px] text-rose-700">{state.error}</p>
  if (state.ok) return <p className="mt-1.5 text-[11px] text-emerald-700">{state.ok}</p>
  return null
}

/* ── Matrix cell ─────────────────────────────────────────────────────────────────────────────── */

export function PairToggle({
  pillarId,
  subgroupId,
  on,
  live,
  label,
  placed,
}: {
  pillarId: string
  subgroupId: string
  on: boolean
  live: boolean
  label: string
  placed: number
}) {
  const [state, action, pending] = useActionState(setPairAction, EMPTY)
  return (
    <form action={action}>
      <input type="hidden" name="pillarId" value={pillarId} />
      <input type="hidden" name="subgroupId" value={subgroupId} />
      <input type="hidden" name="on" value={String(!on)} />
      <button
        type="submit"
        disabled={pending}
        aria-label={`${on ? "Unpair" : "Pair"} ${label}`}
        title={
          on && !live
            ? "Paired, but hidden because the pillar or sub-group is retired"
            : on
              ? `Paired${placed ? `, ${placed} product${placed === 1 ? "" : "s"} placed` : ""} — click to unpair`
              : "Not paired — click to pair"
        }
        className={cellClass(live ? "live" : on ? "paired-hidden" : "off")}
      >
        {on && placed > 0 ? placed : "✓"}
      </button>
      {state.error && <p role="alert" className="mx-auto mt-1 w-40 text-[10px] leading-snug text-rose-700">{state.error}</p>}
    </form>
  )
}

/* ── Pillars and sub-groups ──────────────────────────────────────────────────────────────────── */

export interface EntryView {
  id: string
  slug: string
  name: string
  icon: string | null
  displayOrder: number
  isActive: boolean
  showInNav: boolean
  description: string | null
  seoTitle: string | null
  seoDescription: string | null
  /** Pillars only. */
  tagline?: string | null
  bannerUrl?: string | null
  showOnHomepage?: boolean
  /** Sub-groups only. */
  thumbnailUrl?: string | null
}

export function EntryRow({ kind, entry }: { kind: "pillar" | "subgroup"; entry: EntryView }) {
  const [state, action, pending] = useActionState(updateEntryAction, EMPTY)
  const [activeState, activeAction, activePending] = useActionState(setEntryActiveAction, EMPTY)
  const pillar = kind === "pillar"

  return (
    <div className="px-5 py-3">
      <form action={action}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={entry.id} />
        <div className="flex flex-wrap items-center gap-2">
          <input
            name="icon"
            defaultValue={entry.icon ?? ""}
            aria-label={`Icon for ${entry.name}`}
            placeholder="•"
            className={`${box} w-12 text-center`}
          />
          <input
            name="name"
            defaultValue={entry.name}
            required
            aria-label={`Name of ${entry.name}`}
            className={`${box} min-w-32 flex-1 ${entry.isActive ? "text-slate-900" : "text-slate-400 line-through"}`}
          />
          <input
            name="displayOrder"
            type="number"
            defaultValue={entry.displayOrder}
            aria-label={`Order of ${entry.name}`}
            className={`${box} w-16`}
          />
          <button type="submit" disabled={pending} className={small}>
            Save
          </button>
        </div>

        <details className="mt-2">
          <summary className="cursor-pointer text-[11px] font-semibold text-slate-500">
            Web address, text and display
          </summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600">Web address</span>
              <input name="slug" defaultValue={entry.slug} className={`${box} font-mono`} />
            </label>
            {pillar ? (
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-600">Tagline</span>
                <input name="tagline" defaultValue={entry.tagline ?? ""} className={box} />
              </label>
            ) : (
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-600">Thumbnail image link</span>
                <input name="thumbnailUrl" defaultValue={entry.thumbnailUrl ?? ""} placeholder="https://" className={box} />
              </label>
            )}
            <label className="block sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-600">Description</span>
              <textarea name="description" rows={2} defaultValue={entry.description ?? ""} className={box} />
            </label>
            {pillar && (
              <label className="block sm:col-span-2">
                <span className="text-[11px] font-semibold text-slate-600">Banner image link</span>
                <input name="bannerUrl" defaultValue={entry.bannerUrl ?? ""} placeholder="https://" className={box} />
              </label>
            )}
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600">Search title</span>
              <input name="seoTitle" defaultValue={entry.seoTitle ?? ""} className={box} />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600">Search description</span>
              <input name="seoDescription" defaultValue={entry.seoDescription ?? ""} className={box} />
            </label>
            <div className="flex flex-wrap gap-4 sm:col-span-2">
              {pillar && (
                <label className="flex items-center gap-1.5 text-xs text-slate-700">
                  <input type="checkbox" name="showOnHomepage" defaultChecked={entry.showOnHomepage} />
                  Show on homepage
                </label>
              )}
              <label className="flex items-center gap-1.5 text-xs text-slate-700">
                <input type="checkbox" name="showInNav" defaultChecked={entry.showInNav} />
                Show in menu
              </label>
            </div>
          </div>
        </details>
        <Result state={state} />
      </form>

      <form action={activeAction} className="mt-1.5 flex items-center gap-3">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={entry.id} />
        <input type="hidden" name="active" value={String(!entry.isActive)} />
        <span className="font-mono text-[11px] text-slate-400">/{entry.slug}</span>
        <button
          type="submit"
          disabled={activePending}
          aria-label={`${entry.isActive ? "Retire" : "Bring back"} ${entry.name}`}
          className={`text-[11px] font-semibold ${
            entry.isActive ? "text-amber-600 hover:text-amber-800" : "text-emerald-600 hover:text-emerald-800"
          }`}
        >
          {entry.isActive ? "Retire" : "Bring back"}
        </button>
      </form>
      <Result state={activeState} />
    </div>
  )
}

export function AddEntryForm({ kind }: { kind: "pillar" | "subgroup" }) {
  const [state, action, pending] = useActionState(addEntryAction, EMPTY)
  const noun = kind === "pillar" ? "pillar" : "sub-group"
  return (
    <form action={action} className="border-t border-slate-200 bg-slate-50 px-5 py-3">
      <input type="hidden" name="kind" value={kind} />
      <div className="flex flex-wrap items-center gap-2">
        <input
          name="name"
          required
          placeholder={kind === "pillar" ? "Name, e.g. Wellness" : "Name, e.g. Menstrual Care"}
          aria-label={`New ${noun} name`}
          className={`${box} min-w-40 flex-1`}
        />
        <input
          name="slug"
          placeholder="Web address (optional)"
          aria-label={`New ${noun} web address`}
          className={`${box} min-w-36 flex-1 font-mono`}
        />
        <button type="submit" disabled={pending} className={primary}>
          + Add {noun}
        </button>
      </div>
      <Result state={state} />
    </form>
  )
}

/* ── Placements ──────────────────────────────────────────────────────────────────────────────── */

export interface PairOption {
  key: string
  pillarName: string
  subgroupName: string
  /** False when the pillar or the sub-group is retired. */
  active: boolean
}

function byPillar(options: PairOption[]): [string, PairOption[]][] {
  const groups = new Map<string, PairOption[]>()
  for (const o of options) groups.set(o.pillarName, [...(groups.get(o.pillarName) ?? []), o])
  return [...groups.entries()]
}

/**
 * One product's home and "also in" places. Used on the Taxonomy page (one per row) and in the
 * catalogue product's Pillars panel, so both save through the same rules.
 */
export function PlacementForm({
  productId,
  options,
  home,
  alsoIn,
  live,
  compact = false,
}: {
  productId: string
  options: PairOption[]
  home: string
  alsoIn: string[]
  live: boolean
  compact?: boolean
}) {
  const [state, action, pending] = useActionState(savePlacementsAction, EMPTY)
  const groups = byPillar(options)
  const also = new Set(alsoIn)

  return (
    <form action={action} className={compact ? "space-y-1.5" : "space-y-2"}>
      <input type="hidden" name="productId" value={productId} />
      <label className="block">
        {!compact && <span className="block text-[11px] font-semibold text-slate-700">Home</span>}
        <select name="home" defaultValue={home} aria-label="Home pillar and sub-group" className={`${box} text-xs`}>
          <option value="">{live ? "Choose a home" : "No home yet"}</option>
          {groups.map(([pillar, list]) => (
            <optgroup key={pillar} label={pillar}>
              {list.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.pillarName} › {o.subgroupName}
                  {o.active ? "" : " (retired)"}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <details open={!compact && also.size > 0}>
        <summary className="cursor-pointer text-[11px] font-semibold text-slate-600">
          Also show in{also.size ? ` (${also.size})` : ""}
        </summary>
        <div className="mt-1.5 space-y-2">
          {groups.map(([pillar, list]) => (
            <fieldset key={pillar}>
              <legend className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{pillar}</legend>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {list.map((o) => (
                  <label key={o.key} className="flex items-center gap-1 text-xs text-slate-700">
                    <input type="checkbox" name="alsoIn" value={o.key} defaultChecked={also.has(o.key)} />
                    {o.subgroupName}
                    {o.active ? "" : " (retired)"}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </details>

      <button type="submit" disabled={pending} className={small}>
        Save placement
      </button>
      <Result state={state} />
    </form>
  )
}

/** Give every ticked product the same home. Row checkboxes join this form through form="bulk-home". */
export function BulkHomeForm({ options }: { options: PairOption[] }) {
  const [state, action, pending] = useActionState(bulkHomeAction, EMPTY)
  return (
    <form id="bulk-home" action={action} className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-slate-700">Ticked products → home:</span>
      <select name="home" defaultValue="" aria-label="Home for ticked products" className={`${box} w-auto text-xs`}>
        <option value="">Choose…</option>
        {byPillar(options).map(([pillar, list]) => (
          <optgroup key={pillar} label={pillar}>
            {list
              .filter((o) => o.active)
              .map((o) => (
                <option key={o.key} value={o.key}>
                  {o.pillarName} › {o.subgroupName}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      <button type="submit" disabled={pending} className={small}>
        Set home
      </button>
      <Result state={state} />
    </form>
  )
}
