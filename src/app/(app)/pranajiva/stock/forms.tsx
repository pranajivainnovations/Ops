"use client"

import { useRouter } from "next/navigation"
import { useMemo, useState, useTransition } from "react"
import {
  adjustAction,
  recordReturnAction,
  saveControlsAction,
  saveCountsAction,
  savePackagingAction,
  setSwitchAction,
} from "./actions"

const input =
  "rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none disabled:bg-slate-50"
const primary =
  "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
const quiet =
  "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"

type R = { ok?: string; error?: string } | null

function Said({ r }: { r: R }) {
  if (!r) return null
  return <span className={`text-[11px] ${r.error ? "text-rose-700" : "text-emerald-700"}`}>{r.error ?? r.ok}</span>
}

function useAction() {
  const [result, setResult] = useState<R>(null)
  const [pending, start] = useTransition()
  const router = useRouter()
  const run = (fn: () => Promise<R>, after?: () => void) =>
    start(async () => {
      const r = await fn()
      setResult(r)
      if (r?.ok) {
        after?.()
        router.refresh()
      }
    })
  return { result, pending, run }
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function SwitchToggle({
  name,
  on,
  allowed,
  explain,
}: {
  name: "offers" | "stock"
  on: boolean
  allowed: boolean
  explain: string
}) {
  const { result, pending, run } = useAction()
  const label = name === "stock" ? "Stock tracking" : "Offers"
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${on ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
        {label}: {on ? "ON" : "OFF"}
      </span>
      <button
        type="button"
        className={quiet}
        disabled={!allowed || pending}
        title={allowed ? undefined : "Needs the features.manage permission"}
        onClick={() => {
          if (confirm(`Switch ${label} ${on ? "OFF" : "ON"}?\n\n${explain}`)) run(() => setSwitchAction(name, !on))
        }}
      >
        Switch {on ? "off" : "on"}
      </button>
      <Said r={result} />
    </div>
  )
}

export interface CountRow {
  variantId: string
  label: string
  physical: number
  verified: boolean
}

/** Bulk count: type what is physically on the shelf for any sizes counted; each becomes verified. */
export function CountForm({ rows, allowed }: { rows: CountRow[]; allowed: boolean }) {
  const [countId, setCountId] = useState(newId)
  const [counted, setCounted] = useState<Record<string, string>>({})
  const [note, setNote] = useState("")
  const [onlyUnverified, setOnlyUnverified] = useState(true)
  const { result, pending, run } = useAction()
  const shown = useMemo(() => (onlyUnverified ? rows.filter((r) => !r.verified) : rows), [rows, onlyUnverified])
  const entered = Object.values(counted).filter((v) => v.trim() !== "").length

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        const list = rows.map((r) => ({ variantId: r.variantId, counted: counted[r.variantId] ?? "" }))
        if (!confirm(`Save ${entered} counted figure(s)? The shelf stock for each becomes exactly what you typed, and it is marked verified.`)) return
        run(
          () => saveCountsAction(countId, list, note),
          () => {
            setCounted({})
            setNote("")
            setCountId(newId())
          }
        )
      }}
    >
      <label className="flex items-center gap-2 text-[11px] text-slate-600">
        <input type="checkbox" checked={onlyUnverified} onChange={(e) => setOnlyUnverified(e.target.checked)} />
        Show only sizes not counted yet
      </label>
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-white">
            <tr className="text-[11px] text-slate-400">
              <th className="py-1 text-left font-normal">Size</th>
              <th className="py-1 text-right font-normal">Figure now</th>
              <th className="py-1 text-right font-normal">Counted</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.variantId} className="border-t border-slate-100">
                <td className="py-1 pr-2 text-slate-800">
                  {r.label}
                  {!r.verified && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">not verified</span>}
                </td>
                <td className="py-1 text-right tabular-nums text-slate-500">{r.physical}</td>
                <td className="py-1 text-right">
                  <input
                    className={`${input} w-20 text-right tabular-nums`}
                    inputMode="numeric"
                    value={counted[r.variantId] ?? ""}
                    onChange={(e) => setCounted({ ...counted, [r.variantId]: e.target.value })}
                    disabled={!allowed}
                    aria-label={`Counted: ${r.label}`}
                  />
                </td>
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={3} className="py-2 text-[11px] text-slate-500">
                  Every size has been counted. Untick the box to count again.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${input} w-72`} placeholder="Note, e.g. Shelf count 26 Dec, Ravi" value={note} onChange={(e) => setNote(e.target.value)} disabled={!allowed} />
        <button className={primary} disabled={!allowed || pending || entered === 0}>
          Save {entered || ""} count(s)
        </button>
        <Said r={result} />
      </div>
    </form>
  )
}

export function AdjustForm({ variantId, allowed }: { variantId: string; allowed: boolean }) {
  const [delta, setDelta] = useState("")
  const [reason, setReason] = useState("")
  const [requestId, setRequestId] = useState(newId)
  const { result, pending, run } = useAction()
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        run(
          () => adjustAction(variantId, delta, reason, requestId),
          () => {
            setDelta("")
            setReason("")
            setRequestId(newId())
          }
        )
      }}
    >
      <input className={`${input} w-20 tabular-nums`} placeholder="+5 / -2" value={delta} onChange={(e) => setDelta(e.target.value)} disabled={!allowed} aria-label="Change" />
      <input className={`${input} w-64`} placeholder="Reason, e.g. 2 jars broke in storage" value={reason} onChange={(e) => setReason(e.target.value)} disabled={!allowed} />
      <button className={quiet} disabled={!allowed || pending}>
        Adjust
      </button>
      <Said r={result} />
    </form>
  )
}

export interface ControlsValue {
  promotionOnly: boolean
  salePaused: boolean
  targetStock: number | null
  lowStockThreshold: number | null
  processingPaise: number | null
  overheadPaise: number | null
  wastagePercent: number | null
}

const s = (n: number | null) => (n === null ? "" : String(n))
const r = (p: number | null) => (p === null ? "" : String(p / 100))

export function ControlsForm({ variantId, value, allowed }: { variantId: string; value: ControlsValue; allowed: boolean }) {
  const [promotionOnly, setPromotionOnly] = useState(value.promotionOnly)
  const [salePaused, setSalePaused] = useState(value.salePaused)
  const [target, setTarget] = useState(s(value.targetStock))
  const [low, setLow] = useState(s(value.lowStockThreshold))
  const [proc, setProc] = useState(r(value.processingPaise))
  const [over, setOver] = useState(r(value.overheadPaise))
  const [waste, setWaste] = useState(s(value.wastagePercent))
  const { result, pending, run } = useAction()
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (salePaused !== value.salePaused && !confirm(salePaused ? "Pause this size? The website will show it as unavailable until you resume it." : "Resume selling this size?")) return
        run(() =>
          saveControlsAction(variantId, {
            promotionOnly,
            salePaused,
            targetStock: target,
            lowStockThreshold: low,
            processing: proc,
            overhead: over,
            wastagePercent: waste,
          })
        )
      }}
    >
      <div className="flex flex-wrap gap-4 text-xs text-slate-700">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={salePaused} onChange={(e) => setSalePaused(e.target.checked)} disabled={!allowed} />
          Pause selling (shown as unavailable)
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={promotionOnly} onChange={(e) => setPromotionOnly(e.target.checked)} disabled={!allowed} />
          Promotion-only (free gift, never sold, hidden from the shop)
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
        <label>
          Target stock <input className={`${input} w-16 tabular-nums`} value={target} onChange={(e) => setTarget(e.target.value)} disabled={!allowed} />
        </label>
        <label>
          Low-stock level <input className={`${input} w-16 tabular-nums`} value={low} onChange={(e) => setLow(e.target.value)} disabled={!allowed} />
        </label>
        <label>
          Processing ₹/unit <input className={`${input} w-16 tabular-nums`} value={proc} onChange={(e) => setProc(e.target.value)} placeholder="?" disabled={!allowed} />
        </label>
        <label>
          Overhead ₹/unit <input className={`${input} w-16 tabular-nums`} value={over} onChange={(e) => setOver(e.target.value)} placeholder="?" disabled={!allowed} />
        </label>
        <label>
          Wastage % <input className={`${input} w-14 tabular-nums`} value={waste} onChange={(e) => setWaste(e.target.value)} placeholder="?" disabled={!allowed} />
        </label>
        <button className={quiet} disabled={!allowed || pending}>
          Save
        </button>
        <Said r={result} />
      </div>
      <p className="text-[11px] text-slate-400">Blank costs stay “not known” — enter 0 only if it really costs nothing.</p>
    </form>
  )
}

export function PackagingForm({
  variantId,
  items,
  materials,
  allowed,
}: {
  variantId: string
  items: { rawMaterialId: string; role: string; qtyPerUnit: number }[]
  materials: { id: string; name: string }[]
  allowed: boolean
}) {
  const [lines, setLines] = useState(
    items.length ? items.map((i) => ({ rawMaterialId: i.rawMaterialId, role: i.role, qty: String(i.qtyPerUnit) })) : [{ rawMaterialId: "", role: "primary", qty: "1" }]
  )
  const { result, pending, run } = useAction()
  const set = (i: number, patch: Partial<(typeof lines)[number]>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  if (!materials.length) {
    return <p className="text-[11px] text-slate-500">Add packaging items (unit “pcs”) on the Production page first — jars, lids, labels, boxes.</p>
  }
  return (
    <form
      className="space-y-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => savePackagingAction(variantId, lines))
      }}
    >
      {lines.map((l, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <select className={`${input} w-56`} value={l.rawMaterialId} onChange={(e) => set(i, { rawMaterialId: e.target.value })} disabled={!allowed}>
            <option value="">Packaging item…</option>
            {materials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <select className={input} value={l.role} onChange={(e) => set(i, { role: e.target.value })} disabled={!allowed}>
            <option value="primary">container</option>
            <option value="secondary">outer box</option>
            <option value="label">label</option>
            <option value="other">other</option>
          </select>
          <input className={`${input} w-14 tabular-nums`} value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} disabled={!allowed} aria-label="Per unit" />
          <span className="text-[11px] text-slate-400">per unit</span>
          <button type="button" className="text-[11px] text-slate-500 hover:underline" onClick={() => setLines(lines.filter((_, j) => j !== i))} disabled={!allowed}>
            remove
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={quiet} onClick={() => setLines([...lines, { rawMaterialId: "", role: "other", qty: "1" }])} disabled={!allowed}>
          Add item
        </button>
        <button className={quiet} disabled={!allowed || pending}>
          Save packaging
        </button>
        <Said r={result} />
      </div>
    </form>
  )
}

export function ReturnForm({ sizes, allowed }: { sizes: { variantId: string; label: string }[]; allowed: boolean }) {
  const [orderNumber, setOrderNumber] = useState("")
  const [variantId, setVariantId] = useState("")
  const [qty, setQty] = useState("1")
  const [outcome, setOutcome] = useState("")
  const [note, setNote] = useState("")
  const { result, pending, run } = useAction()
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!variantId || !outcome) return
        run(
          () => recordReturnAction({ orderNumber, variantId, qty, outcome, note }),
          () => {
            setOrderNumber("")
            setQty("1")
            setNote("")
            setOutcome("")
          }
        )
      }}
    >
      <input className={`${input} w-24`} placeholder="Order #" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} disabled={!allowed} />
      <select className={`${input} w-64`} value={variantId} onChange={(e) => setVariantId(e.target.value)} disabled={!allowed}>
        <option value="">Which size came back…</option>
        {sizes.map((x) => (
          <option key={x.variantId} value={x.variantId}>
            {x.label}
          </option>
        ))}
      </select>
      <input className={`${input} w-14 tabular-nums`} value={qty} onChange={(e) => setQty(e.target.value)} disabled={!allowed} aria-label="Units" />
      <select className={input} value={outcome} onChange={(e) => setOutcome(e.target.value)} disabled={!allowed}>
        <option value="">Checked and found…</option>
        <option value="restock">Good — back on the shelf</option>
        <option value="damaged">Damaged</option>
        <option value="quarantine">Not sure — hold to decide</option>
        <option value="written_off">Write off</option>
      </select>
      <input className={`${input} w-56`} placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} disabled={!allowed} />
      <button className={primary} disabled={!allowed || pending || !variantId || !outcome}>
        Record return
      </button>
      <Said r={result} />
    </form>
  )
}

export function ResolveQuarantine({
  id,
  orderId,
  variantId,
  qty,
  allowed,
}: {
  id: string
  orderId: string
  variantId: string
  qty: number
  allowed: boolean
}) {
  const [n, setN] = useState(String(qty))
  const { result, pending, run } = useAction()
  const go = (outcome: string) => run(() => recordReturnAction({ orderNumber: "", orderId, variantId, qty: n, outcome, note: "", resolvesId: id }))
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <input className={`${input} w-14 tabular-nums`} value={n} onChange={(e) => setN(e.target.value)} disabled={!allowed} aria-label="Units" />
      <button type="button" className={quiet} disabled={!allowed || pending} onClick={() => go("restock")}>
        Restock
      </button>
      <button type="button" className={quiet} disabled={!allowed || pending} onClick={() => go("damaged")}>
        Damaged
      </button>
      <button type="button" className={quiet} disabled={!allowed || pending} onClick={() => go("written_off")}>
        Write off
      </button>
      <Said r={result} />
    </span>
  )
}
