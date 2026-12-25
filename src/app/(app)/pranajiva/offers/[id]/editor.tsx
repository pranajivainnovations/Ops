"use client"

import { useRouter } from "next/navigation"
import { useMemo, useState, useTransition } from "react"
import {
  marginAction,
  publishAction,
  reportAction,
  saveCampaignAction,
  simulateAction,
  statusAction,
  type MarginResult,
  type SettingsInput,
} from "../actions"

const input =
  "rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none disabled:bg-slate-50"
const primary =
  "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
const quiet =
  "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
const card = "rounded-xl border border-slate-200 bg-white p-4"
const h2 = "text-sm font-semibold text-slate-900"

type Option = { id: string; label: string }

export interface EditorCampaign {
  id: string
  ref: string
  status: "draft" | "live" | "paused" | "ended"
  liveVersion: number | null
  settings: SettingsInput
  rules: any
  draftDiffers: boolean
}

export interface EditorPickers {
  variants: { id: string; label: string; pricePaise: number | null; promotionOnly: boolean }[]
  products: { handle: string; title: string }[]
  pillars: { id: string; name: string }[]
  subgroups: { id: string; name: string }[]
}

const rupees = (p: number | null | undefined) => (p === null || p === undefined ? "—" : `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`)

/** datetime-local (the browser's own time, IST for the team) ⇄ ISO. */
const toLocal = (iso: string | null) => {
  if (!iso) return ""
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null)

function blankProductCondition() {
  return { type: "product_in_cart", variantIds: [] as string[], productHandles: [] as string[], pillarIds: [] as string[], subgroupIds: [] as string[], minQty: 1 }
}

export function CampaignEditor({ c, pickers, canPublish, canOverride }: { c: EditorCampaign; pickers: EditorPickers; canPublish: boolean; canOverride: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null)
  const ended = c.status === "ended"

  // Settings, held as text where the person types numbers.
  const s0 = c.settings
  const [name, setName] = useState(s0.name)
  const [title, setTitle] = useState(s0.title)
  const [description, setDescription] = useState(s0.description)
  const [terms, setTerms] = useState(s0.terms)
  const [startsAt, setStartsAt] = useState(toLocal(s0.startsAt))
  const [endsAt, setEndsAt] = useState(toLocal(s0.endsAt))
  const [priority, setPriority] = useState(String(s0.priority))
  const [combinable, setCombinable] = useState(s0.combinable)
  const [requireSignIn, setRequireSignIn] = useState(s0.requireSignIn)
  const [prepaidOnly, setPrepaidOnly] = useState(s0.prepaidOnly)
  const [totalLimit, setTotalLimit] = useState(s0.totalLimit === null ? "" : String(s0.totalLimit))
  const [perCustomer, setPerCustomer] = useState(s0.perCustomerLimit === null ? "" : String(s0.perCustomerLimit))
  const [allocation, setAllocation] = useState(s0.giftAllocation === null ? "" : String(s0.giftAllocation))
  const [show, setShow] = useState({ home: s0.showHome, listing: s0.showListing, product: s0.showProduct, cart: s0.showCart, landing: s0.showLanding })
  const [utm, setUtm] = useState(s0.utmCampaign ?? "")
  const [shipping, setShipping] = useState(s0.estShippingPaise === null ? "" : String(s0.estShippingPaise / 100))

  // Rules.
  const r0 = c.rules && typeof c.rules === "object" ? c.rules : {}
  const conds: any[] = Array.isArray(r0.conditions) ? r0.conditions : []
  const [productCond, setProductCond] = useState<any | null>(conds.find((x) => x?.type === "product_in_cart") ?? (conds.length ? null : blankProductCondition()))
  const [cartValue, setCartValue] = useState<string>(() => {
    const cv = conds.find((x) => x?.type === "cart_value")
    return cv ? String(cv.minPaise / 100) : ""
  })
  const w0 = r0.reward ?? { type: "free_items", items: [], choice: "all", per: "order", maxPerOrder: 1 }
  const [items, setItems] = useState<{ variantId: string; qty: string }[]>(
    (Array.isArray(w0.items) ? w0.items : []).map((i: any) => ({ variantId: i.variantId, qty: String(i.qty) }))
  )
  const [choice, setChoice] = useState<"all" | "one">(w0.choice === "one" ? "one" : "all")
  const [per, setPer] = useState<"order" | "qualifying_unit">(w0.per === "qualifying_unit" ? "qualifying_unit" : "order")
  const [maxPerOrder, setMaxPerOrder] = useState(w0.maxPerOrder === null || w0.maxPerOrder === undefined ? "" : String(w0.maxPerOrder))

  const optInt = (v: string): number | null => (v.trim() === "" ? null : Number(v.trim()))
  const settings = (): SettingsInput => ({
    name,
    title,
    description,
    terms,
    startsAt: fromLocal(startsAt),
    endsAt: fromLocal(endsAt),
    priority: Number(priority) || 100,
    combinable,
    requireSignIn,
    prepaidOnly,
    totalLimit: optInt(totalLimit),
    perCustomerLimit: optInt(perCustomer),
    giftAllocation: optInt(allocation),
    showHome: show.home,
    showListing: show.listing,
    showProduct: show.product,
    showCart: show.cart,
    showLanding: show.landing,
    utmCampaign: utm.trim() || null,
    estShippingPaise: shipping.trim() === "" ? null : Math.round(Number(shipping) * 100),
  })
  const rules = () => ({
    conditions: [
      ...(productCond ? [{ ...productCond, minQty: Number(productCond.minQty) }] : []),
      ...(cartValue.trim() ? [{ type: "cart_value", minPaise: Math.round(Number(cartValue) * 100) }] : []),
    ],
    reward: {
      type: "free_items",
      items: items.filter((i) => i.variantId).map((i) => ({ variantId: i.variantId, qty: Number(i.qty) })),
      choice,
      per,
      maxPerOrder: maxPerOrder.trim() === "" ? null : Number(maxPerOrder),
    },
  })

  const save = () =>
    start(async () => {
      const r = await saveCampaignAction(c.id, settings(), rules())
      setMsg(r)
      if (r.ok) router.refresh()
    })

  // Margin.
  const [margin, setMargin] = useState<MarginResult | null>(null)
  const checkMargin = () =>
    start(async () => {
      const r = await marginAction(rules(), settings().estShippingPaise)
      if (r.error) setMsg(r)
      else setMargin(r.data ?? null)
    })

  const variantOptions: Option[] = pickers.variants.map((v) => ({
    id: v.id,
    label: `${v.label}${v.pricePaise !== null ? ` · ${rupees(v.pricePaise)}` : ""}${v.promotionOnly ? " · promotion-only" : ""}`,
  }))

  return (
    <div className="space-y-4">
      {c.status !== "draft" && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          This campaign is {c.status}. Saving changes the dates, limits and wording at once (needs “Publish offers”). Rule changes stay in
          the draft until you publish them as a new version{c.draftDiffers ? " — the draft below differs from the live version" : ""}.
        </p>
      )}

      <section className={card}>
        <h2 className={h2}>What the customer sees</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          <Field label="Internal name">
            <input className={`${input} w-full`} value={name} onChange={(e) => setName(e.target.value)} disabled={ended} />
          </Field>
          <Field label="Headline on the website">
            <input className={`${input} w-full`} value={title} onChange={(e) => setTitle(e.target.value)} disabled={ended} placeholder="Free 250 g refill" />
          </Field>
          <Field label="One-line description">
            <input className={`${input} w-full`} value={description} onChange={(e) => setDescription(e.target.value)} disabled={ended} />
          </Field>
          <Field label="Terms (shown in full)">
            <textarea className={`${input} w-full`} rows={2} value={terms} onChange={(e) => setTerms(e.target.value)} disabled={ended} />
          </Field>
        </div>
      </section>

      <section className={card}>
        <h2 className={h2}>Who qualifies</h2>
        <div className="mt-3 space-y-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input type="checkbox" checked={productCond !== null} onChange={(e) => setProductCond(e.target.checked ? blankProductCondition() : null)} disabled={ended} />
            Buys a product
          </label>
          {productCond && (
            <div className="grid gap-3 pl-6 md:grid-cols-2">
              <PickList label="These sizes" options={variantOptions} value={productCond.variantIds ?? []} onChange={(v) => setProductCond({ ...productCond, variantIds: v })} disabled={ended} />
              <PickList
                label="Any size of these products"
                options={pickers.products.map((p) => ({ id: p.handle, label: p.title }))}
                value={productCond.productHandles ?? []}
                onChange={(v) => setProductCond({ ...productCond, productHandles: v })}
                disabled={ended}
              />
              <PickList label="Any product in these pillars" options={pickers.pillars.map((p) => ({ id: p.id, label: p.name }))} value={productCond.pillarIds ?? []} onChange={(v) => setProductCond({ ...productCond, pillarIds: v })} disabled={ended} />
              <PickList label="Any product in these sub-groups" options={pickers.subgroups.map((p) => ({ id: p.id, label: p.name }))} value={productCond.subgroupIds ?? []} onChange={(v) => setProductCond({ ...productCond, subgroupIds: v })} disabled={ended} />
              <Field label="Units needed for one gift">
                <input className={`${input} w-20 tabular-nums`} value={String(productCond.minQty ?? 1)} onChange={(e) => setProductCond({ ...productCond, minQty: e.target.value })} disabled={ended} />
              </Field>
            </div>
          )}
          <Field label="And spends at least (₹, on goods; blank = no minimum)">
            <input className={`${input} w-28 tabular-nums`} value={cartValue} onChange={(e) => setCartValue(e.target.value)} disabled={ended} />
          </Field>
          <div className="flex flex-wrap gap-4 text-xs text-slate-700">
            <Check label="Signed-in customers only" v={requireSignIn} set={setRequireSignIn} disabled={ended} />
            <Check label="Prepaid orders only (not COD)" v={prepaidOnly} set={setPrepaidOnly} disabled={ended} />
            <Check label="Can combine with other offers" v={combinable} set={setCombinable} disabled={ended} />
          </div>
        </div>
      </section>

      <section className={card}>
        <h2 className={h2}>What they get</h2>
        <ul className="mt-3 space-y-1.5">
          {items.map((it, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              <select className={`${input} w-96`} value={it.variantId} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, variantId: e.target.value } : x)))} disabled={ended}>
                <option value="">Free size…</option>
                {variantOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-slate-500">×</span>
              <input className={`${input} w-14 tabular-nums`} value={it.qty} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} disabled={ended} />
              <button type="button" className="text-[11px] text-slate-500 hover:underline" onClick={() => setItems(items.filter((_, j) => j !== i))} disabled={ended}>
                remove
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className={`${quiet} mt-2`} onClick={() => setItems([...items, { variantId: "", qty: "1" }])} disabled={ended}>
          Add free item
        </button>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-700">
          <label>
            Customer gets{" "}
            <select className={input} value={choice} onChange={(e) => setChoice(e.target.value as "all" | "one")} disabled={ended}>
              <option value="all">all of these</option>
              <option value="one">their choice of one</option>
            </select>
          </label>
          <label>
            How often{" "}
            <select className={input} value={per} onChange={(e) => setPer(e.target.value as "order" | "qualifying_unit")} disabled={ended}>
              <option value="order">once per order</option>
              <option value="qualifying_unit">once per qualifying set of units</option>
            </select>
          </label>
          <label>
            Most per order <input className={`${input} w-14 tabular-nums`} value={maxPerOrder} onChange={(e) => setMaxPerOrder(e.target.value)} placeholder="∞" disabled={ended} />
          </label>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          Gifts are never held back for stock: if a gift is not made yet it becomes production work. They go on the order as ₹0 lines
          and never count towards cashback or minimum spends.
        </p>
      </section>

      <section className={card}>
        <h2 className={h2}>When, how many, where</h2>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-700">
          <label>
            Starts <input type="datetime-local" className={input} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} disabled={ended} />
          </label>
          <label>
            Ends <input type="datetime-local" className={input} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} disabled={ended} />
          </label>
          <label>
            Total orders limit <input className={`${input} w-20 tabular-nums`} value={totalLimit} onChange={(e) => setTotalLimit(e.target.value)} placeholder="none" disabled={ended} />
          </label>
          <label>
            Per customer <input className={`${input} w-16 tabular-nums`} value={perCustomer} onChange={(e) => setPerCustomer(e.target.value)} placeholder="none" disabled={ended} />
          </label>
          <label>
            Gift units set aside <input className={`${input} w-20 tabular-nums`} value={allocation} onChange={(e) => setAllocation(e.target.value)} placeholder="none" disabled={ended} />
          </label>
          <label title="Lower number wins when offers cannot combine">
            Priority <input className={`${input} w-16 tabular-nums`} value={priority} onChange={(e) => setPriority(e.target.value)} disabled={ended} />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-700">
          <Check label="Product pages" v={show.product} set={(v) => setShow({ ...show, product: v })} disabled={ended} />
          <Check label="Shop listings" v={show.listing} set={(v) => setShow({ ...show, listing: v })} disabled={ended} />
          <Check label="Cart & checkout" v={show.cart} set={(v) => setShow({ ...show, cart: v })} disabled={ended} />
          <Check label="Its own page (/offers/…)" v={show.landing} set={(v) => setShow({ ...show, landing: v })} disabled={ended} />
          <Check label="Homepage" v={show.home} set={(v) => setShow({ ...show, home: v })} disabled={ended} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-700">
          <label>
            Campaign tag (UTM) <input className={`${input} w-48`} value={utm} onChange={(e) => setUtm(e.target.value)} placeholder={c.ref} disabled={ended} />
          </label>
          <label>
            Estimated shipping per order ₹ <input className={`${input} w-20 tabular-nums`} value={shipping} onChange={(e) => setShipping(e.target.value)} placeholder="?" disabled={ended} />
          </label>
        </div>
      </section>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white/95 p-3 backdrop-blur">
        <button type="button" className={primary} onClick={save} disabled={pending || ended}>
          Save draft
        </button>
        <button type="button" className={quiet} onClick={checkMargin} disabled={pending}>
          Check margin
        </button>
        {msg && <span className={`text-[11px] ${msg.error ? "text-rose-700" : "text-emerald-700"}`}>{msg.error ?? msg.ok}</span>}
      </div>

      {margin && <MarginPanel m={margin} />}

      <Simulator id={c.id} variants={variantOptions} />

      <Lifecycle c={c} canPublish={canPublish} canOverride={canOverride} />

      <Report id={c.id} />
    </div>
  )
}

function MarginPanel({ m }: { m: MarginResult }) {
  if (m.problems.length) {
    return (
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        <h2 className="font-semibold">Fix these first</h2>
        <ul className="mt-1 list-disc pl-5">
          {m.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </section>
    )
  }
  const x = m.margin!
  const tone = x.level === "critical" ? "border-rose-200 bg-rose-50 text-rose-900" : x.level === "warning" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-900"
  return (
    <section className={`rounded-xl border p-4 text-xs ${tone}`}>
      <h2 className="font-semibold">Margin, cheapest qualifying order: {x.marginPaise === null ? "not known" : rupees(x.marginPaise)}</h2>
      <p className="mt-1 tabular-nums">
        Revenue {rupees(x.revenuePaise)} − cost of what was bought {rupees(x.productCostPaise)} − gift cost {rupees(x.giftCostPaise)} (shop value{" "}
        {rupees(x.giftListPaise)}) − shipping {rupees(x.shippingPaise)}
      </p>
      {x.messages.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {x.messages.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      <p className="mt-1 opacity-70">No GST is assumed. Unknown costs are named above, never taken as zero.</p>
    </section>
  )
}

function Simulator({ id, variants }: { id: string; variants: Option[] }) {
  const [lines, setLines] = useState<{ variantId: string; qty: string }[]>([{ variantId: "", qty: "1" }])
  const [signedIn, setSignedIn] = useState(false)
  const [pay, setPay] = useState<"" | "cod" | "razorpay">("")
  const [out, setOut] = useState<any>(null)
  const [err, setErr] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const label = useMemo(() => new Map(variants.map((v) => [v.id, v.label])), [variants])
  return (
    <section className={card}>
      <h2 className={h2}>Try a cart</h2>
      <p className="text-[11px] text-slate-500">Uses the SAVED draft as if it were live now. Save first. Nothing is written.</p>
      <ul className="mt-2 space-y-1.5">
        {lines.map((l, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <select className={`${input} w-96`} value={l.variantId} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, variantId: e.target.value } : x)))}>
              <option value="">Size…</option>
              {variants.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <input className={`${input} w-14 tabular-nums`} value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} />
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-700">
        <button type="button" className={quiet} onClick={() => setLines([...lines, { variantId: "", qty: "1" }])}>
          Add line
        </button>
        <Check label="Signed in" v={signedIn} set={setSignedIn} />
        <select className={input} value={pay} onChange={(e) => setPay(e.target.value as any)}>
          <option value="">Payment not chosen yet</option>
          <option value="cod">Cash on delivery</option>
          <option value="razorpay">Prepaid</option>
        </select>
        <button
          type="button"
          className={primary}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await simulateAction(
                id,
                lines.filter((l) => l.variantId).map((l) => ({ variantId: l.variantId, qty: Number(l.qty) || 0 })),
                signedIn,
                pay || null
              )
              setErr(r.error ?? null)
              setOut(r.data ?? null)
            })
          }
        >
          Run
        </button>
      </div>
      {err && <p className="mt-2 text-[11px] text-rose-700">{err}</p>}
      {out?.problems?.length > 0 && <p className="mt-2 text-[11px] text-amber-800">Draft not valid: {out.problems.join(" ")}</p>}
      {out?.evaluation && (
        <div className="mt-3 space-y-1 text-xs">
          <p className="text-slate-500">Goods: {rupees(out.merchandisePaise)}</p>
          {out.evaluation.gifts.length ? (
            out.evaluation.gifts.map((g: any) => (
              <p key={g.variantId} className="font-semibold text-emerald-700">
                FREE: {g.title || label.get(g.variantId)} × {g.qty} (shop value {rupees(g.listUnitPaise * g.qty)})
              </p>
            ))
          ) : (
            <p className="text-slate-600">No gift.</p>
          )}
          {out.evaluation.choices?.map((ch: any) => (
            <p key={ch.campaignId} className="text-slate-600">
              Customer picks one of: {ch.options.map((o: any) => o.title).join(", ")}
            </p>
          ))}
          {out.evaluation.near?.map((n: any) => (
            <p key={n.campaignId} className="text-sky-700">
              Nudge shown: “{n.message}”
            </p>
          ))}
          {out.evaluation.skipped?.map((s: any) => (
            <p key={s.campaignId} className="text-amber-700">
              Not applied: {s.reason}
            </p>
          ))}
        </div>
      )}
    </section>
  )
}

function Lifecycle({ c, canPublish, canOverride }: { c: EditorCampaign; canPublish: boolean; canOverride: boolean }) {
  const router = useRouter()
  const [note, setNote] = useState("")
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null)
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<{ ok?: string; error?: string }>) =>
    start(async () => {
      const r = await fn()
      setMsg(r)
      if (r.ok) router.refresh()
    })
  if (c.status === "ended") return <section className={card}><p className="text-xs text-slate-500">This campaign has ended. Its orders keep their gifts.</p></section>
  return (
    <section className={card}>
      <h2 className={h2}>Publish</h2>
      <p className="text-[11px] text-slate-500">
        {c.liveVersion ? `Live rules: version ${c.liveVersion}.` : "Never published."} Publishing makes the saved draft the live rules
        {c.status === "paused" ? " (it stays paused until resumed)" : ""}. Orders already placed never change.
        {!canPublish && " You need the “Publish offers” permission."}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          className={`${input} w-80`}
          placeholder={canOverride ? "Reason, only if the margin check is critical" : "Margin override needs its own permission"}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={!canOverride}
        />
        <button
          type="button"
          className={primary}
          disabled={!canPublish || pending}
          onClick={() => {
            if (confirm(`Publish “${c.settings.name}”? Customers will see it${c.status === "paused" ? " once resumed" : " as soon as Offers are switched on"}.`)) run(() => publishAction(c.id, note))
          }}
        >
          Publish{c.liveVersion ? " new version" : ""}
        </button>
        {c.status === "live" && (
          <button type="button" className={quiet} disabled={!canPublish || pending} onClick={() => confirm("Pause? It disappears from the website and carts at once.") && run(() => statusAction(c.id, "pause"))}>
            Pause
          </button>
        )}
        {c.status === "paused" && (
          <button type="button" className={quiet} disabled={!canPublish || pending} onClick={() => run(() => statusAction(c.id, "resume"))}>
            Resume
          </button>
        )}
        {c.status !== "draft" && (
          <button
            type="button"
            className="text-[11px] font-semibold text-rose-700 hover:underline disabled:opacity-50"
            disabled={!canPublish || pending}
            onClick={() => confirm("End this campaign for good? It cannot be restarted; its link will say the offer has ended.") && run(() => statusAction(c.id, "end"))}
          >
            End campaign
          </button>
        )}
        {msg && <span className={`text-[11px] ${msg.error ? "text-rose-700" : "text-emerald-700"}`}>{msg.error ?? msg.ok}</span>}
      </div>
    </section>
  )
}

function Report({ id }: { id: string }) {
  const [rep, setRep] = useState<Record<string, any> | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const rows: [string, (r: Record<string, any>) => string][] = [
    ["Status now", (r) => r.status],
    ["Orders with the gift (paid / COD)", (r) => String(r.qualifyingOrders)],
    ["Waiting for payment", (r) => String(r.pendingPayment)],
    ["Cancelled", (r) => String(r.cancelledRedemptions)],
    ["Gift units given", (r) => String(r.giftsRedeemed)],
    ["Gift units held for unpaid orders", (r) => String(r.giftsReserved)],
    ["Gift units left of the set-aside", (r) => (r.allocationRemaining === null ? "no limit" : String(r.allocationRemaining))],
    ["Orders left before the limit", (r) => (r.totalLimitRemaining === null ? "no limit" : String(r.totalLimitRemaining))],
    ["Shop value of gifts", (r) => rupees(r.giftShopValuePaise)],
    ["Cost of gifts", (r) => `${rupees(r.giftCostPaise)}${r.giftCostUnknownOrders ? ` (+${r.giftCostUnknownOrders} order(s) with unknown cost)` : ""}`],
    ["Revenue of those orders (goods)", (r) => rupees(r.qualifyingRevenuePaise)],
    ["Delivered", (r) => String(r.deliveredOrders)],
    ["Carts that qualified", (r) => String(r.cartsEligible)],
    ["Carts shown “almost there”", (r) => String(r.cartsNear)],
    ["Orders from the campaign link", (r) => (r.attributedOrders === null ? "—" : `${r.attributedOrders} (${rupees(r.attributedRevenuePaise)})`)],
  ]
  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <h2 className={h2}>Results</h2>
        <button
          type="button"
          className={quiet}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await reportAction(id)
              setErr(r.error ?? null)
              setRep(r.data ?? null)
            })
          }
        >
          {rep ? "Refresh" : "Show results"}
        </button>
      </div>
      {err && <p className="mt-2 text-[11px] text-rose-700">{err}</p>}
      {rep && (
        <table className="mt-2 w-full text-xs">
          <tbody>
            {rows.map(([k, f]) => (
              <tr key={k} className="border-t border-slate-100">
                <td className="py-1 text-slate-600">{k}</td>
                <td className="py-1 text-right tabular-nums font-semibold text-slate-900">{f(rep)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-[11px] text-slate-500">
      {label}
      <div className="mt-0.5">{children}</div>
    </label>
  )
}

function Check({ label, v, set, disabled }: { label: string; v: boolean; set: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex items-center gap-1.5">
      <input type="checkbox" checked={v} onChange={(e) => set(e.target.checked)} disabled={disabled} />
      {label}
    </label>
  )
}

function PickList({ label, options, value, onChange, disabled }: { label: string; options: Option[]; value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const [q, setQ] = useState("")
  const chosen = new Set(value)
  const shown = options.filter((o) => chosen.has(o.id) || o.label.toLowerCase().includes(q.toLowerCase()))
  return (
    <div>
      <p className="text-[11px] text-slate-500">
        {label} {value.length ? <strong className="text-slate-800">· {value.length} chosen</strong> : null}
      </p>
      <input className={`${input} mt-0.5 w-full`} placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-1 max-h-36 overflow-auto rounded-lg border border-slate-100 p-1">
        {shown.length === 0 && <p className="px-1 text-[11px] text-slate-400">Nothing to choose.</p>}
        {shown.map((o) => (
          <label key={o.id} className="flex items-center gap-1.5 px-1 py-0.5 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={chosen.has(o.id)}
              disabled={disabled}
              onChange={(e) => onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))}
            />
            {o.label}
          </label>
        ))}
      </div>
    </div>
  )
}
