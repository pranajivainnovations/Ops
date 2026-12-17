"use client"

import { useActionState, useState } from "react"

import {
  checkLines,
  MAX_LINES,
  priceLines,
  rupees,
  savingsFor,
  whyNoSavings,
  type LineInput,
  type PackOption,
} from "@/lib/pranajiva/hampers"
import { saveContentsAction, setSavingsAction, type HamperResult } from "./actions"

const EMPTY: HamperResult = {}
const box = "w-full rounded-lg border border-slate-300 px-2 py-1 text-sm focus:border-slate-500 focus:outline-none"
const small = "rounded-lg border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
const primary = "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"

function move<T>(list: T[], i: number, by: -1 | 1): T[] {
  const j = i + by
  if (j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

export function HamperEditor({
  id,
  pricePaise,
  initial,
  showSavings,
  checked,
  packs,
}: {
  id: string
  pricePaise: number | null
  initial: LineInput[]
  showSavings: boolean
  checked: string | null
  packs: PackOption[]
}) {
  const [lines, setLines] = useState<LineInput[]>(initial)
  const [saved, save, saving] = useActionState(saveContentsAction, EMPTY)
  const [toggled, toggle, toggling] = useActionState(setSavingsAction, EMPTY)
  const byId = new Map(packs.map((p) => [p.variantId, p]))
  const problems = checkLines(lines, packs)
  const priced = priceLines(lines, packs)
  const dirty = JSON.stringify(lines) !== JSON.stringify(initial)
  const wouldShow = savingsFor(true, pricePaise, priced)
  const reason = whyNoSavings(pricePaise, priced)
  const set = (i: number, patch: Partial<LineInput>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  return (
    <div className="space-y-4">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
            <th className="w-32 py-1">Kind</th>
            <th className="py-1">Item</th>
            <th className="w-20 py-1">Qty</th>
            <th className="w-24 py-1 text-right">Each</th>
            <th className="w-28 py-1" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {lines.map((l, i) => {
            const pack = l.variantId ? byId.get(l.variantId) : undefined
            return (
              <tr key={i} className="align-middle">
                <td className="py-1.5 pr-2">
                  <select className={box} value={l.kind} onChange={(e) => set(i, { kind: e.target.value as LineInput["kind"], variantId: null, label: "" })}>
                    <option value="variant">Product</option>
                    <option value="accessory">Accessory</option>
                  </select>
                </td>
                <td className="py-1.5 pr-2">
                  {l.kind === "variant" ? (
                    <select
                      className={box}
                      value={l.variantId ?? ""}
                      onChange={(e) => {
                        const p = byId.get(e.target.value)
                        set(i, { variantId: e.target.value || null, label: p ? `${p.productTitle} — ${p.variantTitle}` : "" })
                      }}
                    >
                      <option value="">Choose a pack…</option>
                      {packs.map((p) => (
                        <option key={p.variantId} value={p.variantId}>
                          {p.productTitle} — {p.variantTitle}{p.published ? "" : " (not published)"}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input className={box} maxLength={200} placeholder="e.g. Handwoven jute bag" value={l.label} onChange={(e) => set(i, { label: e.target.value })} />
                  )}
                </td>
                <td className="py-1.5 pr-2">
                  <input type="number" min={1} max={99} className={box} value={l.quantity} onChange={(e) => set(i, { quantity: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })} />
                </td>
                <td className="py-1.5 pr-2 text-right tabular-nums text-slate-600">
                  {l.kind === "accessory" ? <span className="text-xs text-slate-400">not sold alone</span> : pack?.unitPaise != null ? rupees(pack.unitPaise) : <span className="text-xs text-rose-700">no price</span>}
                </td>
                <td className="py-1.5">
                  <span className="flex justify-end gap-1">
                    <button type="button" className={small} disabled={i === 0} onClick={() => setLines(move(lines, i, -1))} aria-label="Move up">↑</button>
                    <button type="button" className={small} disabled={i === lines.length - 1} onClick={() => setLines(move(lines, i, 1))} aria-label="Move down">↓</button>
                    <button type="button" className={small} onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label="Remove">✕</button>
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {lines.length < MAX_LINES && (
        <div className="flex gap-2">
          <button type="button" className={small} onClick={() => setLines([...lines, { kind: "variant", variantId: null, label: "", quantity: 1 }])}>+ Product</button>
          <button type="button" className={small} onClick={() => setLines([...lines, { kind: "accessory", variantId: null, label: "", quantity: 1 }])}>+ Accessory</button>
        </div>
      )}

      <div className="rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-700">
        <p>
          Hamper price <strong>{pricePaise === null ? "—" : rupees(pricePaise)}</strong>
          {wouldShow && <> · products bought separately <strong>{rupees(wouldShow.separatePaise)}</strong> · saving <strong>{rupees(wouldShow.savePaise)} ({wouldShow.percent}%)</strong></>}
        </p>
        {reason && <p className="mt-1 text-amber-800">No saving can be shown: {reason}</p>}
      </div>

      <form action={save} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="lines" value={JSON.stringify(lines)} />
        <button className={primary} disabled={saving || !dirty || problems.length > 0}>{saving ? "Saving…" : "Save contents"}</button>
        {dirty && <span className="text-[11px] text-slate-500">Unsaved changes{showSavings ? " — saving will switch off until checked again" : ""}.</span>}
        {problems.map((p) => <span key={p} className="text-[11px] text-rose-700">{p}</span>)}
        {saved.error && <span role="alert" className="text-[11px] text-rose-700">{saved.error}</span>}
        {saved.ok && <span className="text-[11px] text-emerald-700">{saved.ok}</span>}
      </form>

      <form action={toggle} className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="show" value={showSavings ? "0" : "1"} />
        <span className="text-xs text-slate-700">
          Saving on the website: <strong>{showSavings ? "on" : "off"}</strong>
          {showSavings && checked && <span className="text-slate-500"> · {checked}</span>}
        </span>
        <button className={small} disabled={toggling || dirty || (!showSavings && !wouldShow)}>
          {showSavings ? "Hide the saving" : "I have checked the contents — show the saving"}
        </button>
        {toggled.error && <span role="alert" className="text-[11px] text-rose-700">{toggled.error}</span>}
        {toggled.ok && <span className="text-[11px] text-emerald-700">{toggled.ok}</span>}
      </form>
    </div>
  )
}
