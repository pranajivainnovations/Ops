"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import {
  FIELDS,
  INSERT_AUDIENCES,
  INSERT_KINDS,
  type KitInsert,
  type KitSettings,
} from "@/lib/pranajiva/print-kit"
import { removeInsert, saveInsert, saveKitSettings, type KitResult } from "./actions"

const input =
  "w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
const label = "block text-[11px] font-semibold text-slate-500"
const primary =
  "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
const quiet =
  "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"

function Said({ r }: { r: KitResult | null }) {
  if (!r) return null
  return <span className={`text-[11px] ${r.error ? "text-rose-700" : "text-emerald-700"}`}>{r.error ?? r.ok}</span>
}

export function SettingsForm({ initial, disabled }: { initial: KitSettings; disabled: boolean }) {
  const [s, setS] = useState(initial)
  const [result, setResult] = useState<KitResult | null>(null)
  const [pending, start] = useTransition()
  const router = useRouter()
  const set = (k: keyof KitSettings) => (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: e.target.value })

  const field = (k: keyof KitSettings, text: string, hint?: string) => (
    <label className="block space-y-1">
      <span className={label}>{text}</span>
      <input className={input} value={s[k]} onChange={set(k)} disabled={disabled} placeholder={hint} />
    </label>
  )

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const r = await saveKitSettings(s)
          setResult(r)
          if (r.ok) router.refresh()
        })
      }}
    >
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-xs font-semibold text-slate-800">Return address (printed on every label)</legend>
        {field("returnName", "Name", "PranaJiva Innovations")}
        {field("returnPhone", "Phone", "10-digit mobile")}
        {field("returnLine1", "Street line")}
        {field("returnLine2", "Second line (optional)")}
        {field("returnCity", "City")}
        {field("returnState", "State")}
        {field("returnPincode", "Pincode")}
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-xs font-semibold text-slate-800">UPI payee (for Scan & Pay QR codes)</legend>
        {field("upiVpa", "UPI ID, or the upi:// link from your Razorpay QR", "name@bank or upi://pay?…")}
        {field("upiPayeeName", "Payee name, as registered with the UPI ID")}
      </fieldset>
      <div className="flex items-center gap-3">
        <button className={primary} disabled={pending || disabled}>
          {pending ? "Saving…" : "Save details"}
        </button>
        <Said r={result} />
      </div>
    </form>
  )
}

export function InsertForm({
  insert,
  products,
  disabled,
}: {
  insert: KitInsert | null
  products: { handle: string; title: string }[]
  disabled: boolean
}) {
  const blank = {
    kind: "thank_you",
    title: "",
    body: "",
    audience: "all",
    productHandles: [] as string[],
    active: true,
    position: 100,
    endsOn: "",
  }
  const [v, setV] = useState(
    insert
      ? { ...insert, endsOn: insert.endsOn ?? "" }
      : blank
  )
  const [open, setOpen] = useState(false)
  const [result, setResult] = useState<KitResult | null>(null)
  const [pending, start] = useTransition()
  const router = useRouter()

  const toggle = (h: string) =>
    setV({
      ...v,
      productHandles: v.productHandles.includes(h) ? v.productHandles.filter((x) => x !== h) : [...v.productHandles, h],
    })

  if (!open) {
    return insert ? (
      <button type="button" className={quiet} onClick={() => setOpen(true)} disabled={disabled}>
        Edit
      </button>
    ) : (
      <button type="button" className={primary} onClick={() => setOpen(true)} disabled={disabled}>
        Add insert
      </button>
    )
  }

  return (
    <form
      className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const r = await saveInsert({ ...v, id: insert?.id, position: Number(v.position) })
          setResult(r)
          if (r.ok) {
            if (!insert) setV(blank)
            setOpen(false)
            router.refresh()
          }
        })
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block space-y-1">
          <span className={label}>Kind</span>
          <select className={input} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as never })}>
            {Object.entries(INSERT_KINDS).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className={label}>Goes in</span>
          <select className={input} value={v.audience} onChange={(e) => setV({ ...v, audience: e.target.value as never })}>
            {Object.entries(INSERT_AUDIENCES).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className={label}>Print order</span>
            <input
              type="number"
              className={input}
              value={v.position}
              onChange={(e) => setV({ ...v, position: Number(e.target.value) })}
            />
          </label>
          <label className="block space-y-1">
            <span className={label}>Last day (optional)</span>
            <input type="date" className={input} value={v.endsOn} onChange={(e) => setV({ ...v, endsOn: e.target.value })} />
          </label>
        </div>
      </div>
      <label className="block space-y-1">
        <span className={label}>Heading</span>
        <input className={input} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
      </label>
      <label className="block space-y-1">
        <span className={label}>Text</span>
        <textarea
          className={`${input} min-h-32`}
          value={v.body}
          onChange={(e) => setV({ ...v, body: e.target.value })}
        />
        <span className="block text-[11px] text-slate-500">
          Fields:{" "}
          {Object.entries(FIELDS)
            .map(([k, t]) => `{${k}} — ${t}`)
            .join(" · ")}
        </span>
      </label>
      <div className="space-y-1">
        <span className={label}>Applies to products (none ticked = every parcel)</span>
        <div className="flex max-h-40 flex-wrap gap-x-4 gap-y-1 overflow-y-auto">
          {products.map((p) => (
            <label key={p.handle} className="flex items-center gap-1.5 text-xs text-slate-700">
              <input type="checkbox" checked={v.productHandles.includes(p.handle)} onChange={() => toggle(p.handle)} />
              {p.title}
            </label>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 text-xs text-slate-700">
        <input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />
        Active (included in new kits)
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button className={primary} disabled={pending}>
          {pending ? "Saving…" : "Save insert"}
        </button>
        <button type="button" className={quiet} onClick={() => setOpen(false)}>
          Close
        </button>
        {insert && (
          <button
            type="button"
            className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            onClick={() => {
              if (!confirm("Remove this insert? Kits already printed are not affected.")) return
              start(async () => {
                const r = await removeInsert(insert.id)
                setResult(r)
                if (r.ok) router.refresh()
              })
            }}
          >
            Remove
          </button>
        )}
        <Said r={result} />
      </div>
    </form>
  )
}
