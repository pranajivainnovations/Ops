"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import {
  cancelBatchAction,
  deleteMaterialAction,
  deleteRecipeAction,
  saveMaterialAction,
  saveRecipeAction,
  saveSampleSizeAction,
  startBatchAction,
  toggleLineAction,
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
  const run = (fn: () => Promise<R>) =>
    start(async () => {
      const r = await fn()
      setResult(r)
      if (r?.ok) router.refresh()
    })
  return { result, pending, run }
}

export function StartBatchButton({ disabled, label }: { disabled: boolean; label: string }) {
  const { result, pending, run } = useAction()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={primary}
        disabled={disabled || pending}
        onClick={() => {
          if (confirm(`${label}? Everything listed above goes into the new batch.`)) run(() => startBatchAction())
        }}
      >
        {pending ? "Starting…" : label}
      </button>
      <Said r={result} />
    </div>
  )
}

export function LineTick({ id, done, label }: { id: string; done: boolean; label: string }) {
  const { result, pending, run } = useAction()
  return (
    <label className="inline-flex cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        className="h-4 w-4 accent-emerald-600"
        checked={done}
        disabled={pending}
        aria-label={label}
        onChange={(e) => run(() => toggleLineAction(id, e.target.checked))}
      />
      {result?.error && <Said r={result} />}
      {result?.ok && result.ok !== "Saved." && <Said r={result} />}
    </label>
  )
}

/** A raw material: enter what actually arrived, then tick. It goes into stock at once. */
export function ReceiveTick({ id, toBuy, unit, label }: { id: string; toBuy: number; unit: string; label: string }) {
  const [qty, setQty] = useState(String(toBuy))
  const { result, pending, run } = useAction()
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="text-[11px] text-slate-500">received</span>
      <input
        className={`${input} w-24 text-right tabular-nums`}
        inputMode="decimal"
        value={qty}
        onChange={(e) => setQty(e.target.value)}
        disabled={pending}
        aria-label={`Received of ${label}`}
      />
      <span className="text-[11px] text-slate-500">{unit}</span>
      <button type="button" className={quiet} disabled={pending} onClick={() => run(() => toggleLineAction(id, true, qty))}>
        Received ✓
      </button>
      <Said r={result} />
    </span>
  )
}

export function CancelBatchButton({ id, number }: { id: string; number: number }) {
  const { result, pending, run } = useAction()
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        className="text-[11px] font-semibold text-rose-700 hover:underline disabled:opacity-50"
        disabled={pending}
        onClick={() => {
          if (confirm(`Cancel batch ${number}? Its orders and samples go back to the open list. Stock is not changed.`))
            run(() => cancelBatchAction(id))
        }}
      >
        Cancel batch
      </button>
      <Said r={result} />
    </span>
  )
}

export function SampleSizeForm({ initial, disabled }: { initial: number | null; disabled: boolean }) {
  const [v, setV] = useState(initial === null ? "" : String(initial))
  const { result, pending, run } = useAction()
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => saveSampleSizeAction(v))
      }}
    >
      <label className="text-xs font-semibold text-slate-700" htmlFor="sample-size">
        One free sample =
      </label>
      <input
        id="sample-size"
        className={`${input} w-20 tabular-nums`}
        inputMode="decimal"
        value={v}
        onChange={(e) => setV(e.target.value)}
        disabled={disabled}
        placeholder="e.g. 20"
      />
      <span className="text-xs text-slate-500">g (mL for oils)</span>
      <button className={quiet} disabled={disabled || pending}>
        Save
      </button>
      <Said r={result} />
    </form>
  )
}

export function MaterialRow({
  m,
  disabled,
}: {
  m: { id: string; name: string; unit: string; inStock: number }
  disabled: boolean
}) {
  const [name, setName] = useState(m.name)
  const [unit, setUnit] = useState(m.unit)
  const [stock, setStock] = useState(String(m.inStock))
  const { result, pending, run } = useAction()
  const changed = name !== m.name || unit !== m.unit || stock !== String(m.inStock)
  return (
    <tr className="border-t border-slate-100">
      <td className="py-1.5 pr-2">
        <input className={`${input} w-full`} value={name} onChange={(e) => setName(e.target.value)} disabled={disabled} />
      </td>
      <td className="py-1.5 pr-2">
        <select className={input} value={unit} onChange={(e) => setUnit(e.target.value)} disabled={disabled}>
          <option value="g">g</option>
          <option value="mL">mL</option>
        </select>
      </td>
      <td className="py-1.5 pr-2">
        <input
          className={`${input} w-28 text-right tabular-nums`}
          inputMode="decimal"
          value={stock}
          onChange={(e) => setStock(e.target.value)}
          disabled={disabled}
        />
      </td>
      <td className="whitespace-nowrap py-1.5">
        <button
          type="button"
          className={quiet}
          disabled={disabled || pending || !changed}
          onClick={() => run(() => saveMaterialAction({ id: m.id, name, unit, inStock: stock }))}
        >
          Save
        </button>{" "}
        <button
          type="button"
          className="text-[11px] text-rose-700 hover:underline disabled:opacity-50"
          disabled={disabled || pending}
          onClick={() => {
            if (confirm(`Remove ${m.name}?`)) run(() => deleteMaterialAction(m.id))
          }}
        >
          Remove
        </button>{" "}
        <Said r={result} />
      </td>
    </tr>
  )
}

export function AddMaterialForm({ disabled }: { disabled: boolean }) {
  const [name, setName] = useState("")
  const [unit, setUnit] = useState("g")
  const [stock, setStock] = useState("")
  const { result, pending, run } = useAction()
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        run(async () => {
          const r = await saveMaterialAction({ name, unit, inStock: stock })
          if (r.ok) {
            setName("")
            setStock("")
          }
          return r
        })
      }}
    >
      <input className={`${input} w-56`} placeholder="Raw material, e.g. Masoor dal powder" value={name} onChange={(e) => setName(e.target.value)} disabled={disabled} />
      <select className={input} value={unit} onChange={(e) => setUnit(e.target.value)} disabled={disabled}>
        <option value="g">g</option>
        <option value="mL">mL</option>
      </select>
      <input className={`${input} w-28 tabular-nums`} placeholder="In stock" inputMode="decimal" value={stock} onChange={(e) => setStock(e.target.value)} disabled={disabled} />
      <button className={primary} disabled={disabled || pending}>
        Add raw material
      </button>
      <Said r={result} />
    </form>
  )
}

type RecipeLine = { rawMaterialId: string; percent: string }

export function RecipeEditor({
  products,
  materials,
  initial,
  disabled,
}: {
  products: { handle: string; title: string }[]
  materials: { id: string; name: string; unit: string }[]
  initial: { productHandle: string; lossPercent: number; items: { rawMaterialId: string; percent: number }[] } | null
  disabled: boolean
}) {
  const [handle, setHandle] = useState(initial?.productHandle ?? "")
  const [loss, setLoss] = useState(initial ? String(initial.lossPercent) : "0")
  const [lines, setLines] = useState<RecipeLine[]>(
    initial?.items.length
      ? initial.items.map((i) => ({ rawMaterialId: i.rawMaterialId, percent: String(i.percent) }))
      : [{ rawMaterialId: "", percent: "" }]
  )
  const { result, pending, run } = useAction()
  const sum = lines.reduce((a, l) => a + (Number(l.percent) || 0), 0)
  const set = (i: number, patch: Partial<RecipeLine>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => saveRecipeAction({ productHandle: handle, lossPercent: loss, items: lines }))
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        {initial ? (
          <span className="text-xs font-semibold text-slate-800">
            {products.find((p) => p.handle === handle)?.title ?? handle}
          </span>
        ) : (
          <select className={input} value={handle} onChange={(e) => setHandle(e.target.value)} disabled={disabled}>
            <option value="">Choose a product…</option>
            {products.map((p) => (
              <option key={p.handle} value={p.handle}>
                {p.title}
              </option>
            ))}
          </select>
        )}
        <label className="text-[11px] text-slate-500">
          Process loss{" "}
          <input className={`${input} w-16 tabular-nums`} inputMode="decimal" value={loss} onChange={(e) => setLoss(e.target.value)} disabled={disabled} /> %
        </label>
      </div>
      <ul className="space-y-1.5">
        {lines.map((l, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <select className={`${input} w-60`} value={l.rawMaterialId} onChange={(e) => set(i, { rawMaterialId: e.target.value })} disabled={disabled}>
              <option value="">Raw material…</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.unit})
                </option>
              ))}
            </select>
            <input
              className={`${input} w-20 text-right tabular-nums`}
              inputMode="decimal"
              placeholder="%"
              value={l.percent}
              onChange={(e) => set(i, { percent: e.target.value })}
              disabled={disabled}
            />
            <span className="text-[11px] text-slate-400">%</span>
            {lines.length > 1 && (
              <button type="button" className="text-[11px] text-slate-500 hover:underline" onClick={() => setLines(lines.filter((_, j) => j !== i))}>
                remove
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={quiet} disabled={disabled} onClick={() => setLines([...lines, { rawMaterialId: "", percent: "" }])}>
          Add line
        </button>
        <span className={`text-[11px] tabular-nums ${Math.abs(sum - 100) < 0.01 ? "text-emerald-700" : "text-amber-700"}`}>
          Total {Math.round(sum * 100) / 100}% (must be 100%)
        </span>
        <button className={primary} disabled={disabled || pending}>
          Save recipe
        </button>
        {initial && (
          <button
            type="button"
            className="text-[11px] text-rose-700 hover:underline"
            disabled={pending}
            onClick={() => {
              if (confirm("Remove this recipe?")) run(() => deleteRecipeAction(handle))
            }}
          >
            Remove recipe
          </button>
        )}
        <Said r={result} />
      </div>
    </form>
  )
}
