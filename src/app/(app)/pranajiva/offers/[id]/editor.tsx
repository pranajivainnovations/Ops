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
import { audienceDraft, audienceRules, type AudienceDraft } from "@/lib/pranajiva/offer-audience"
import { AudienceEditor, CodeResults, CodesPanel, MerchantCheck } from "./phase3"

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

type Slot = { label: string; variantIds: string[]; productHandles: string[]; pillarIds: string[]; subgroupIds: string[]; qty: string }
const blankSlot = (): Slot => ({ label: "", variantIds: [], productHandles: [], pillarIds: [], subgroupIds: [], qty: "1" })

type RewardType = "free_items" | "money_off" | "set_price" | "free_delivery" | "tiered"
type TierKind = "gift" | "percent" | "fixed" | "delivery"
type Tier = { min: string; kind: TierKind; variantId: string; qty: string; value: string; scope: "qualifying" | "cart"; cap: string }
const blankTier = (): Tier => ({ min: "", kind: "percent", variantId: "", qty: "1", value: "", scope: "cart", cap: "" })

const REWARD_LABELS: Record<RewardType, string> = {
  free_items: "Free items",
  money_off: "Money off (₹ or %)",
  set_price: "Set price (“any 3 for ₹799”)",
  free_delivery: "Free delivery",
  tiered: "Tiers (spend more, get more)",
}

const toRupeeText = (p: number | null | undefined) => (p === null || p === undefined ? "" : String(p / 100))
const toPercentText = (bps: number | null | undefined) => (bps === null || bps === undefined ? "" : String(bps / 100))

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
  const [budget, setBudget] = useState(toRupeeText(s0.discountBudgetPaise))
  const [seoIndexable, setSeoIndexable] = useState(s0.seoIndexable === true)
  const [access, setAccess] = useState<"automatic" | "code">(s0.access === "code" ? "code" : "automatic")
  const [merchantPromotion, setMerchantPromotion] = useState(s0.merchantPromotion === true)

  // Rules. Free-item campaigns save exactly the Phase 1 shape, so existing drafts read and save unchanged.
  const r0 = c.rules && typeof c.rules === "object" ? c.rules : {}
  const conds: any[] = Array.isArray(r0.conditions) ? r0.conditions : []
  const bundle0 = conds.find((x) => x?.type === "bundle")
  const [condMode, setCondMode] = useState<"product" | "bundle" | "none">(
    bundle0 ? "bundle" : conds.find((x) => x?.type === "product_in_cart") || !conds.length ? "product" : "none"
  )
  const [productCond, setProductCond] = useState<any>(conds.find((x) => x?.type === "product_in_cart") ?? blankProductCondition())
  const [slots, setSlots] = useState<Slot[]>(
    bundle0?.slots?.length
      ? bundle0.slots.map((x: any) => ({ label: x.label ?? "", variantIds: x.variantIds ?? [], productHandles: x.productHandles ?? [], pillarIds: x.pillarIds ?? [], subgroupIds: x.subgroupIds ?? [], qty: String(x.qty ?? 1) }))
      : [blankSlot(), blankSlot()]
  )
  const [cartValue, setCartValue] = useState<string>(() => {
    const cv = conds.find((x) => x?.type === "cart_value")
    return cv ? String(cv.minPaise / 100) : ""
  })
  const [audience, setAudience] = useState<AudienceDraft>(() => audienceDraft(r0.audience))
  const [matching, setMatching] = useState<"higher_priced_first" | "lower_priced_first">(r0.matching === "lower_priced_first" ? "lower_priced_first" : "higher_priced_first")
  const w0 = r0.reward ?? { type: "free_items", items: [], choice: "all", per: "order", maxPerOrder: 1 }
  const [rewardType, setRewardType] = useState<RewardType>((Object.keys(REWARD_LABELS) as RewardType[]).includes(w0.type) ? w0.type : "free_items")
  const [items, setItems] = useState<{ variantId: string; qty: string }[]>(
    (Array.isArray(w0.items) ? w0.items : []).map((i: any) => ({ variantId: i.variantId, qty: String(i.qty) }))
  )
  const [choice, setChoice] = useState<"all" | "one">(w0.choice === "one" ? "one" : "all")
  const [per, setPer] = useState<"order" | "qualifying_unit">(w0.per === "qualifying_unit" ? "qualifying_unit" : "order")
  const [maxPerOrder, setMaxPerOrder] = useState(w0.maxPerOrder === null || w0.maxPerOrder === undefined ? "" : String(w0.maxPerOrder))
  // Money off and set price.
  const [moKind, setMoKind] = useState<"percent" | "fixed">(w0.kind === "fixed" ? "fixed" : "percent")
  const [moPercent, setMoPercent] = useState(toPercentText(w0.percentBps))
  const [moAmount, setMoAmount] = useState(toRupeeText(w0.amountPaise))
  const [moScope, setMoScope] = useState<"qualifying" | "cart">(w0.scope === "cart" ? "cart" : "qualifying")
  const [moCap, setMoCap] = useState(toRupeeText(w0.capPaise))
  const [rounding, setRounding] = useState<"paise" | "rupee_down" | "rupee_up">(w0.rounding === "rupee_down" || w0.rounding === "rupee_up" ? w0.rounding : "paise")
  const [setPriceText, setSetPriceText] = useState(toRupeeText(w0.pricePaise))
  // Tiers.
  const [tierMode, setTierMode] = useState<"highest" | "cumulative">(w0.mode === "cumulative" ? "cumulative" : "highest")
  const [tierMeasure, setTierMeasure] = useState<"cart_value" | "qualifying_units">(w0.measure === "qualifying_units" ? "qualifying_units" : "cart_value")
  const [tiers, setTiers] = useState<Tier[]>(
    w0.type === "tiered" && Array.isArray(w0.tiers)
      ? w0.tiers.map((t: any): Tier => {
          const r = t.reward ?? {}
          const min = w0.measure === "qualifying_units" ? String(t.min) : String(t.min / 100)
          if (r.type === "free_items") return { ...blankTier(), min, kind: "gift", variantId: r.items?.[0]?.variantId ?? "", qty: String(r.items?.[0]?.qty ?? 1) }
          if (r.type === "free_delivery") return { ...blankTier(), min, kind: "delivery" }
          return {
            ...blankTier(), min, kind: r.kind === "fixed" ? "fixed" : "percent",
            value: r.kind === "fixed" ? toRupeeText(r.amountPaise) : toPercentText(r.percentBps),
            scope: r.scope === "qualifying" ? "qualifying" : "cart", cap: toRupeeText(r.capPaise),
          }
        })
      : [blankTier(), blankTier()]
  )

  const optInt = (v: string): number | null => (v.trim() === "" ? null : Number(v.trim()))
  const paise = (v: string) => Math.round(Number(v.trim()) * 100)
  const optPaise = (v: string): number | null => (v.trim() === "" ? null : paise(v))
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
    discountBudgetPaise: optPaise(budget),
    seoIndexable: access === "code" ? false : seoIndexable,
    access,
    merchantPromotion,
  })
  const tierReward = (t: Tier) => {
    if (t.kind === "gift") return { type: "free_items", items: t.variantId ? [{ variantId: t.variantId, qty: Number(t.qty) }] : [], choice: "all", per: "order", maxPerOrder: 1 }
    if (t.kind === "delivery") return { type: "free_delivery" }
    return {
      type: "money_off",
      kind: t.kind,
      ...(t.kind === "percent" ? { percentBps: Math.round(Number(t.value) * 100) } : { amountPaise: paise(t.value) }),
      scope: t.scope,
      per: "order",
      maxPerOrder: null,
      capPaise: optPaise(t.cap),
    }
  }
  const reward = () => {
    switch (rewardType) {
      case "money_off":
        return {
          type: "money_off",
          kind: moKind,
          ...(moKind === "percent" ? { percentBps: Math.round(Number(moPercent) * 100), ...(rounding !== "paise" ? { rounding } : {}) } : { amountPaise: paise(moAmount) }),
          scope: moScope,
          per: moKind === "percent" ? "order" : per,
          maxPerOrder: optInt(maxPerOrder),
          capPaise: optPaise(moCap),
        }
      case "set_price":
        return { type: "set_price", pricePaise: paise(setPriceText), maxPerOrder: optInt(maxPerOrder) }
      case "free_delivery":
        return { type: "free_delivery" }
      case "tiered":
        return {
          type: "tiered",
          mode: tierMode,
          measure: tierMeasure,
          tiers: tiers.map((t) => ({ min: tierMeasure === "cart_value" ? paise(t.min) : Number(t.min), reward: tierReward(t) })),
        }
      default:
        return {
          type: "free_items",
          items: items.filter((i) => i.variantId).map((i) => ({ variantId: i.variantId, qty: Number(i.qty) })),
          choice,
          per,
          maxPerOrder: maxPerOrder.trim() === "" ? null : Number(maxPerOrder),
        }
    }
  }
  const usesSets = rewardType === "set_price" || condMode === "bundle"
  const rules = () => ({
    conditions: [
      ...(condMode === "product" ? [{ ...productCond, minQty: Number(productCond.minQty) }] : []),
      ...(condMode === "bundle"
        ? [{
            type: "bundle",
            slots: slots.map((x) => ({
              ...(x.label.trim() ? { label: x.label.trim() } : {}),
              variantIds: x.variantIds, productHandles: x.productHandles, pillarIds: x.pillarIds, subgroupIds: x.subgroupIds,
              qty: Number(x.qty),
            })),
          }]
        : []),
      ...(cartValue.trim() ? [{ type: "cart_value", minPaise: Math.round(Number(cartValue) * 100) }] : []),
    ],
    reward: reward(),
    ...(usesSets && matching !== "higher_priced_first" ? { matching } : {}),
    ...(audienceRules(audience).length ? { audience: audienceRules(audience) } : {}),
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
          <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
            {(
              [
                ["product", "Buys a product"],
                ["bundle", "Buys a bundle (one from each slot)"],
                ["none", "No product needed (a minimum spend, or who it is for)"],
              ] as const
            ).map(([v, l]) => (
              <label key={v} className="flex items-center gap-1.5">
                <input type="radio" name="cond-mode" checked={condMode === v} onChange={() => setCondMode(v)} disabled={ended} />
                {l}
              </label>
            ))}
          </div>
          {condMode === "product" && (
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
              <Field label="Units needed for one set">
                <input className={`${input} w-20 tabular-nums`} value={String(productCond.minQty ?? 1)} onChange={(e) => setProductCond({ ...productCond, minQty: e.target.value })} disabled={ended} />
              </Field>
            </div>
          )}
          {condMode === "bundle" && (
            <div className="space-y-2 pl-6">
              {slots.map((sl, i) => {
                const put = (patch: Partial<Slot>) => setSlots(slots.map((x, j) => (j === i ? { ...x, ...patch } : x)))
                return (
                  <div key={i} className="rounded-lg border border-slate-100 p-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                      <span className="font-semibold">Slot {i + 1}</span>
                      <input className={`${input} w-48`} placeholder="Called (e.g. a cleanser)" value={sl.label} onChange={(e) => put({ label: e.target.value })} disabled={ended} />
                      <label>
                        Units <input className={`${input} w-14 tabular-nums`} value={sl.qty} onChange={(e) => put({ qty: e.target.value })} disabled={ended} />
                      </label>
                      {slots.length > 1 && (
                        <button type="button" className="text-[11px] text-slate-500 hover:underline" onClick={() => setSlots(slots.filter((_, j) => j !== i))} disabled={ended}>
                          remove slot
                        </button>
                      )}
                    </div>
                    <div className="mt-2 grid gap-2 md:grid-cols-4">
                      <PickList label="Sizes" options={variantOptions} value={sl.variantIds} onChange={(v) => put({ variantIds: v })} disabled={ended} />
                      <PickList label="Products" options={pickers.products.map((p) => ({ id: p.handle, label: p.title }))} value={sl.productHandles} onChange={(v) => put({ productHandles: v })} disabled={ended} />
                      <PickList label="Pillars" options={pickers.pillars.map((p) => ({ id: p.id, label: p.name }))} value={sl.pillarIds} onChange={(v) => put({ pillarIds: v })} disabled={ended} />
                      <PickList label="Sub-groups" options={pickers.subgroups.map((p) => ({ id: p.id, label: p.name }))} value={sl.subgroupIds} onChange={(v) => put({ subgroupIds: v })} disabled={ended} />
                    </div>
                  </div>
                )
              })}
              {slots.length < 6 && (
                <button type="button" className={quiet} onClick={() => setSlots([...slots, blankSlot()])} disabled={ended}>
                  Add slot
                </button>
              )}
              <p className="text-[11px] text-slate-400">A product that fits two slots fills only one of them in each set. The tightest slot is filled first.</p>
            </div>
          )}
          <Field label="And spends at least (₹, on goods after earlier offers' discounts; blank = no minimum)">
            <input className={`${input} w-28 tabular-nums`} value={cartValue} onChange={(e) => setCartValue(e.target.value)} disabled={ended} />
          </Field>
          <div className="flex flex-wrap gap-4 text-xs text-slate-700">
            <Check label="Signed-in customers only" v={requireSignIn} set={setRequireSignIn} disabled={ended} />
            <Check label="Prepaid orders only (not COD)" v={prepaidOnly} set={setPrepaidOnly} disabled={ended} />
            <Check label="Can combine with other offers" v={combinable} set={setCombinable} disabled={ended} />
          </div>
          <p className="text-[11px] text-slate-400">
            One money-off offer per order unless every offer involved can combine. Lower priority number goes first; at equal priority the one
            worth more to the customer on that cart goes first.
          </p>
        </div>
      </section>

      <AudienceEditor
        value={audience}
        onChange={setAudience}
        access={access}
        setAccess={setAccess}
        products={pickers.products.map((p) => ({ id: p.handle, label: p.title }))}
        pillars={pickers.pillars.map((p) => ({ id: p.id, label: p.name }))}
        subgroups={pickers.subgroups.map((p) => ({ id: p.id, label: p.name }))}
        disabled={ended}
      />

      <section className={card}>
        <h2 className={h2}>What they get</h2>
        <div className="mt-3 flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
          {(Object.keys(REWARD_LABELS) as RewardType[]).map((t) => (
            <label key={t} className="flex items-center gap-1.5">
              <input type="radio" name="reward-type" checked={rewardType === t} onChange={() => setRewardType(t)} disabled={ended} />
              {REWARD_LABELS[t]}
            </label>
          ))}
        </div>

        {rewardType === "free_items" && (
          <>
            <ul className="mt-3 space-y-1.5">
              {items.map((it, i) => (
                <li key={i} className="flex flex-wrap items-center gap-2">
                  <VariantSelect options={variantOptions} value={it.variantId} onChange={(v) => setItems(items.map((x, j) => (j === i ? { ...x, variantId: v } : x)))} disabled={ended} />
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
              <PerSelect per={per} setPer={setPer} disabled={ended} />
              <MaxPerOrder v={maxPerOrder} set={setMaxPerOrder} disabled={ended} />
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              Gifts are never held back for stock: if a gift is not made yet it becomes production work. They go on the order as ₹0 lines
              and never count towards cashback or minimum spends.
            </p>
          </>
        )}

        {rewardType === "money_off" && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-700">
            <select className={input} value={moKind} onChange={(e) => setMoKind(e.target.value as "percent" | "fixed")} disabled={ended}>
              <option value="percent">A percentage</option>
              <option value="fixed">A fixed amount</option>
            </select>
            {moKind === "percent" ? (
              <label>
                <input className={`${input} w-16 tabular-nums`} value={moPercent} onChange={(e) => setMoPercent(e.target.value)} disabled={ended} /> % off
              </label>
            ) : (
              <label>
                ₹ <input className={`${input} w-20 tabular-nums`} value={moAmount} onChange={(e) => setMoAmount(e.target.value)} disabled={ended} /> off
              </label>
            )}
            <select className={input} value={moScope} onChange={(e) => setMoScope(e.target.value as "qualifying" | "cart")} disabled={ended}>
              <option value="qualifying">on the qualifying items</option>
              <option value="cart">on the whole cart</option>
            </select>
            {moKind === "fixed" && <PerSelect per={per} setPer={setPer} disabled={ended} />}
            {moKind === "fixed" && per === "qualifying_unit" && <MaxPerOrder v={maxPerOrder} set={setMaxPerOrder} disabled={ended} />}
            <label>
              Most off one order ₹ <input className={`${input} w-20 tabular-nums`} value={moCap} onChange={(e) => setMoCap(e.target.value)} placeholder="no cap" disabled={ended} />
            </label>
            {moKind === "percent" && (
              <label>
                Rounding{" "}
                <select className={input} value={rounding} onChange={(e) => setRounding(e.target.value as typeof rounding)} disabled={ended}>
                  <option value="paise">to the paisa (down)</option>
                  <option value="rupee_down">down to a whole rupee</option>
                  <option value="rupee_up">up to a whole rupee</option>
                </select>
              </label>
            )}
          </div>
        )}

        {rewardType === "set_price" && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-700">
            <label>
              Each complete set costs ₹ <input className={`${input} w-24 tabular-nums`} value={setPriceText} onChange={(e) => setSetPriceText(e.target.value)} disabled={ended} />
            </label>
            <MaxPerOrder v={maxPerOrder} set={setMaxPerOrder} disabled={ended} label="Most sets per order" />
            <p className="w-full text-[11px] text-slate-400">
              Sets come from “Buys a product” (that many units) or “Buys a bundle”. A set that would not be cheaper is left at its normal
              price, so this never raises what anyone pays.
            </p>
          </div>
        )}

        {rewardType === "free_delivery" && (
          <p className="mt-3 text-xs text-slate-600">
            The delivery charge is waived on qualifying orders. Delivery is free on every PranaJiva order today, so this changes nothing until a
            delivery charge is set in the fulfilment settings.
          </p>
        )}

        {rewardType === "tiered" && (
          <div className="mt-3 space-y-2 text-xs text-slate-700">
            <div className="flex flex-wrap items-center gap-3">
              <select className={input} value={tierMode} onChange={(e) => setTierMode(e.target.value as "highest" | "cumulative")} disabled={ended}>
                <option value="highest">Only the highest tier reached</option>
                <option value="cumulative">Every tier reached, together</option>
              </select>
              <select className={input} value={tierMeasure} onChange={(e) => setTierMeasure(e.target.value as "cart_value" | "qualifying_units")} disabled={ended}>
                <option value="cart_value">measured on spend (₹)</option>
                <option value="qualifying_units">measured on qualifying units</option>
              </select>
            </div>
            <ul className="space-y-1.5">
              {tiers.map((t, i) => {
                const put = (patch: Partial<Tier>) => setTiers(tiers.map((x, j) => (j === i ? { ...x, ...patch } : x)))
                return (
                  <li key={i} className="flex flex-wrap items-center gap-2">
                    <span className="w-12 font-semibold">Tier {i + 1}</span>
                    <label>
                      {tierMeasure === "cart_value" ? "Spend ₹" : "Units"}{" "}
                      <input className={`${input} w-20 tabular-nums`} value={t.min} onChange={(e) => put({ min: e.target.value })} disabled={ended} />
                    </label>
                    <select className={input} value={t.kind} onChange={(e) => put({ kind: e.target.value as TierKind })} disabled={ended}>
                      <option value="percent">% off</option>
                      <option value="fixed">₹ off</option>
                      <option value="gift">a free item</option>
                      <option value="delivery">free delivery</option>
                    </select>
                    {(t.kind === "percent" || t.kind === "fixed") && (
                      <>
                        <input className={`${input} w-16 tabular-nums`} value={t.value} onChange={(e) => put({ value: e.target.value })} placeholder={t.kind === "percent" ? "%" : "₹"} disabled={ended} />
                        <select className={input} value={t.scope} onChange={(e) => put({ scope: e.target.value as "qualifying" | "cart" })} disabled={ended}>
                          <option value="cart">whole cart</option>
                          <option value="qualifying">qualifying items</option>
                        </select>
                        <input className={`${input} w-20 tabular-nums`} value={t.cap} onChange={(e) => put({ cap: e.target.value })} placeholder="cap ₹" disabled={ended} />
                      </>
                    )}
                    {t.kind === "gift" && (
                      <>
                        <VariantSelect options={variantOptions} value={t.variantId} onChange={(v) => put({ variantId: v })} disabled={ended} />
                        <input className={`${input} w-14 tabular-nums`} value={t.qty} onChange={(e) => put({ qty: e.target.value })} disabled={ended} />
                      </>
                    )}
                    {tiers.length > 1 && (
                      <button type="button" className="text-[11px] text-slate-500 hover:underline" onClick={() => setTiers(tiers.filter((_, j) => j !== i))} disabled={ended}>
                        remove
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
            {tiers.length < 6 && (
              <button type="button" className={quiet} onClick={() => setTiers([...tiers, blankTier()])} disabled={ended}>
                Add tier
              </button>
            )}
            <p className="text-[11px] text-slate-400">Thresholds go up tier by tier. Spend is counted after earlier offers' discounts and never includes this offer's own reward.</p>
          </div>
        )}

        {usesSets && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-700">
            <label>
              Units picked into sets{" "}
              <select className={input} value={matching} onChange={(e) => setMatching(e.target.value as typeof matching)} disabled={ended}>
                <option value="higher_priced_first">dearer items first</option>
                <option value="lower_priced_first">cheaper items first</option>
              </select>
            </label>
            <span className="text-[11px] text-slate-400">Always the same for the same cart.</span>
          </div>
        )}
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
          <label title="Held (unpaid card orders) and confirmed discounts both count; an offer that would go over is not given">
            Discount budget ₹ <input className={`${input} w-24 tabular-nums`} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="none" disabled={ended} />
          </label>
        </div>
        <div className="mt-3 text-xs text-slate-700">
          <Check label="Let search engines index its page (long-running public offers only)" v={access === "code" ? false : seoIndexable} set={setSeoIndexable} disabled={ended || access === "code"} />
          <p className="mt-0.5 pl-5 text-[11px] text-slate-400">
            Off: the page works for anyone with the link but stays out of search. Short, private or targeted offers should stay off.
            {access === "code" ? " Code offers are never indexed." : ""}
          </p>
        </div>
        <div className="mt-3 text-xs text-slate-700">
          <Check label="List on Google Shopping (Merchant Center promotions)" v={merchantPromotion} set={setMerchantPromotion} disabled={ended} />
          <p className="mt-0.5 pl-5 text-[11px] text-slate-400">
            Listed only while live and not used up, and only if Google can be told exactly what it gives: open to every shopper, an end date
            within 183 days, and at most one shared code. Prices and product listings are not changed.
          </p>
          <MerchantCheck id={c.id} saved={c.settings.merchantPromotion === true} />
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

      <CodesPanel id={c.id} savedAccess={c.settings.access === "code" ? "code" : "automatic"} ended={ended} />

      <Lifecycle c={c} canPublish={canPublish} canOverride={canOverride} />

      <Report id={c.id} />

      <CodeResults id={c.id} />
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
        Revenue {rupees(x.revenuePaise)} − discount {rupees(x.discountPaise ?? 0)}
        {x.discountBps !== null && x.discountBps !== undefined && x.discountPaise > 0 ? ` (${(x.discountBps / 100).toFixed(1)}%)` : ""} − cost of what was
        bought {rupees(x.productCostPaise)} − gift cost {rupees(x.giftCostPaise)} (shop value {rupees(x.giftListPaise)}) − shipping {rupees(x.shippingPaise)}
      </p>
      {x.highDiscount && (
        <p className="mt-1 font-semibold">
          High discount: at or above the {(x.highDiscountWarnBps / 100).toFixed(0)}% warning level. Publishing asks you to confirm. Customers never see this.
        </p>
      )}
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
  const [delivery, setDelivery] = useState("")
  const [code, setCode] = useState("")
  const [customerId, setCustomerId] = useState("")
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
        <label title="Blank = what the shop charges this cart today (free)">
          Delivery ₹ <input className={`${input} w-16 tabular-nums`} value={delivery} onChange={(e) => setDelivery(e.target.value)} placeholder="shop's" />
        </label>
        <label title="Code offers: blank tests as if the shopper has one of its codes">
          Code <input className={`${input} w-28 uppercase`} value={code} onChange={(e) => setCode(e.target.value)} placeholder="any" />
        </label>
        <label title="Test against a real customer's orders, referrals and samples (read only). Customer id from the Customers tab.">
          As customer <input className={`${input} w-40`} value={customerId} onChange={(e) => setCustomerId(e.target.value)} placeholder="cus_…" />
        </label>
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
                pay || null,
                delivery.trim() === "" ? null : Math.round(Number(delivery) * 100),
                code.trim() || null,
                customerId.trim() || null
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
      {out?.codeNote && <p className="mt-2 text-[11px] text-slate-600">{out.codeNote}</p>}
      {out?.customer && (
        <p className="mt-1 text-[11px] text-slate-600">
          That customer: {out.customer.paidOrders} paid order(s), {out.customer.pendingOrders} waiting for payment
          {out.customer.referred ? ", joined through a referral" : ""}, {out.customer.paidFriends} referred friend(s) who bought,{" "}
          {out.customer.samplesDelivered} sample(s) delivered.
        </p>
      )}
      {out?.evaluation && (
        <div className="mt-3 space-y-1 text-xs">
          {out.lines?.length > 0 && (
            <table className="w-full max-w-xl tabular-nums">
              <tbody>
                {out.lines.map((l: any, i: number) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="py-0.5 text-slate-700">
                      {label.get(l.variantId) ?? l.variantId} × {l.qty}
                    </td>
                    <td className="py-0.5 text-right text-slate-600">{rupees(l.linePaise)}</td>
                    <td className="py-0.5 text-right text-emerald-700">{l.discountPaise ? `− ${rupees(l.discountPaise)}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="text-slate-500">
            Goods {rupees(out.merchandisePaise)}
            {out.totals ? (
              <>
                {" "}· discount {rupees(out.totals.discountPaise)} · delivery {rupees(out.totals.deliveryPaise)}
                {out.totals.deliveryWaivedPaise ? ` (${rupees(out.totals.deliveryWaivedPaise)} waived)` : ""} ·{" "}
                <strong className="text-slate-900">to pay {rupees(out.totals.payablePaise)}</strong> before any wallet credit
              </>
            ) : null}
          </p>
          {out.evaluation.gifts.length ? (
            out.evaluation.gifts.map((g: any) => (
              <p key={g.variantId} className="font-semibold text-emerald-700">
                FREE: {g.title || label.get(g.variantId)} × {g.qty} (shop value {rupees(g.listUnitPaise * g.qty)})
              </p>
            ))
          ) : out.evaluation.applied?.length ? null : (
            <p className="text-slate-600">Nothing applied.</p>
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
            if (!confirm(`Publish “${c.settings.name}”? Customers will see it${c.status === "paused" ? " once resumed" : " as soon as Offers are switched on"}.`)) return
            start(async () => {
              let r = await publishAction(c.id, note)
              /* A high discount is a warning the publisher confirms, never a block. */
              if (r.error && /Confirm to publish\.$/.test(r.error) && confirm(r.error.replace(/ Confirm to publish\.$/, "\n\nPublish anyway?"))) {
                r = await publishAction(c.id, note, true)
              }
              setMsg(r)
              if (r.ok) router.refresh()
            })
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
    ["Orders with the offer (paid / COD)", (r) => String(r.qualifyingOrders)],
    ["Waiting for payment", (r) => String(r.pendingPayment)],
    ["Cancelled", (r) => String(r.cancelledRedemptions)],
    ["Gift units given", (r) => String(r.giftsRedeemed)],
    ["Gift units held for unpaid orders", (r) => String(r.giftsReserved)],
    ["Gift units left of the set-aside", (r) => (r.allocationRemaining === null ? "no limit" : String(r.allocationRemaining))],
    ["Orders left before the limit", (r) => (r.totalLimitRemaining === null ? "no limit" : String(r.totalLimitRemaining))],
    ["Shop value of gifts", (r) => rupees(r.giftShopValuePaise)],
    ["Cost of gifts", (r) => `${rupees(r.giftCostPaise)}${r.giftCostUnknownOrders ? ` (+${r.giftCostUnknownOrders} order(s) with unknown cost)` : ""}`],
    ["Revenue of those orders (goods after discount)", (r) => rupees(r.qualifyingRevenuePaise)],
    ["Money off given", (r) => rupees(r.discountGivenPaise ?? 0)],
    ["Money off held for unpaid orders", (r) => rupees(r.discountReservedPaise ?? 0)],
    ["Discount budget left", (r) => (r.discountBudgetPaise === null || r.discountBudgetPaise === undefined ? "no budget" : rupees(r.discountBudgetRemainingPaise))],
    ["Delivery charges waived", (r) => rupees(r.deliveryWaivedPaise ?? 0)],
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

function VariantSelect({ options, value, onChange, disabled }: { options: Option[]; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <select className={`${input} w-96`} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      <option value="">Free size…</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

function PerSelect({ per, setPer, disabled }: { per: "order" | "qualifying_unit"; setPer: (v: "order" | "qualifying_unit") => void; disabled?: boolean }) {
  return (
    <label>
      How often{" "}
      <select className={input} value={per} onChange={(e) => setPer(e.target.value as "order" | "qualifying_unit")} disabled={disabled}>
        <option value="order">once per order</option>
        <option value="qualifying_unit">once per qualifying set</option>
      </select>
    </label>
  )
}

function MaxPerOrder({ v, set, disabled, label = "Most per order" }: { v: string; set: (v: string) => void; disabled?: boolean; label?: string }) {
  return (
    <label>
      {label} <input className={`${input} w-14 tabular-nums`} value={v} onChange={(e) => set(e.target.value)} placeholder="∞" disabled={disabled} />
    </label>
  )
}
