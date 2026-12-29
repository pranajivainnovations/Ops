"use client"

import { useEffect, useState, useTransition } from "react"
import { SEGMENTS } from "@/lib/customers/rules"
import {
  codeReportAction,
  codesAction,
  createCodesAction,
  disableCodesAction,
  merchantAction,
  segmentForCodesAction,
  type CodeReportRow,
  type MerchantRow,
  type OfferCode,
} from "../actions"
import type { AudienceDraft } from "@/lib/pranajiva/offer-audience"

/**
 * Phase 3 parts of the campaign editor: who the offer is for, its codes and links, results by code
 * and channel, and the Google Merchant Center check. Every write goes through the backend.
 */

const input =
  "rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none disabled:bg-slate-50"
const primary = "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
const quiet = "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
const card = "rounded-xl border border-slate-200 bg-white p-4"
const h2 = "text-sm font-semibold text-slate-900"
const rupees = (p: number | null | undefined) => (p === null || p === undefined ? "—" : `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`)

type Option = { id: string; label: string }

/* ── Who it is for ──────────────────────────────────────────────────────────────────────────────── */

export function AudienceEditor({
  value,
  onChange,
  access,
  setAccess,
  products,
  pillars,
  subgroups,
  disabled,
}: {
  value: AudienceDraft
  onChange: (v: AudienceDraft) => void
  access: "automatic" | "code"
  setAccess: (v: "automatic" | "code") => void
  products: Option[]
  pillars: Option[]
  subgroups: Option[]
  disabled?: boolean
}) {
  const put = <K extends keyof AudienceDraft>(k: K, patch: Partial<AudienceDraft[K]>) => onChange({ ...value, [k]: { ...value[k], ...patch } })
  const num = "w-16 tabular-nums"
  return (
    <section className={card}>
      <h2 className={h2}>Who it is for</h2>
      <div className="mt-3 space-y-3 text-xs text-slate-700">
        <div className="flex flex-wrap gap-4 font-semibold">
          <label className="flex items-center gap-1.5">
            <input type="radio" name="access" checked={access === "automatic"} onChange={() => setAccess("automatic")} disabled={disabled} />
            Everyone who qualifies (applied automatically)
          </label>
          <label className="flex items-center gap-1.5">
            <input type="radio" name="access" checked={access === "code"} onChange={() => setAccess("code")} disabled={disabled} />
            Only people with a code or link
          </label>
        </div>
        <p className="text-[11px] text-slate-400">
          Code offers are not listed on the website. A shopper gets one by typing a code in the bag or opening a code link; a wrong or ended code
          never stops them buying.
        </p>

        <p className="pt-1 font-semibold text-slate-800">And only these customers (all ticked rules must hold; none ticked = anyone)</p>
        <div className="space-y-2">
          <Row on={value.first_order.on} set={(on) => put("first_order", { on })} disabled={disabled} label="First order">
            No paid PranaJiva order, and none waiting for payment, on this account or mobile.
          </Row>
          <Row on={value.returning.on} set={(on) => put("returning", { on })} disabled={disabled} label="Returning customer">
            At least <input className={`${input} ${num}`} value={value.returning.minOrders} onChange={(e) => put("returning", { minOrders: e.target.value })} disabled={disabled} /> paid
            orders; spent at least ₹<input className={`${input} w-20 tabular-nums`} value={value.returning.minSpend} onChange={(e) => put("returning", { minSpend: e.target.value })} placeholder="any" disabled={disabled} />;
            last order at least <input className={`${input} ${num}`} value={value.returning.minDays} onChange={(e) => put("returning", { minDays: e.target.value })} placeholder="—" disabled={disabled} /> and
            at most <input className={`${input} ${num}`} value={value.returning.maxDays} onChange={(e) => put("returning", { maxDays: e.target.value })} placeholder="—" disabled={disabled} /> days ago
            <span className="text-slate-400"> (a minimum makes it a win-back offer)</span>
          </Row>
          <Row on={value.referred_friend.on} set={(on) => put("referred_friend", { on })} disabled={disabled} label="Referred friend">
            Joined through a friend’s referral link and has not bought yet.
          </Row>
          <Row on={value.referrer.on} set={(on) => put("referrer", { on })} disabled={disabled} label="Referrer">
            Has referred at least <input className={`${input} ${num}`} value={value.referrer.minFriends} onChange={(e) => put("referrer", { minFriends: e.target.value })} disabled={disabled} /> friends
            who went on to buy.
          </Row>
          <Row on={value.sample_delivered.on} set={(on) => put("sample_delivered", { on })} disabled={disabled} label="Sample received">
            A free sample arrived in the last <input className={`${input} ${num}`} value={value.sample_delivered.withinDays} onChange={(e) => put("sample_delivered", { withinDays: e.target.value })} disabled={disabled} /> days
            and they have not bought since.
          </Row>
          <Row on={value.bought_product.on} set={(on) => put("bought_product", { on })} disabled={disabled} label="Refill / reorder">
            Bought one of the products below between <input className={`${input} ${num}`} value={value.bought_product.minDays} onChange={(e) => put("bought_product", { minDays: e.target.value })} disabled={disabled} /> and
            <input className={`${input} ${num} ml-1`} value={value.bought_product.maxDays} onChange={(e) => put("bought_product", { maxDays: e.target.value })} disabled={disabled} /> days ago.
            {value.bought_product.on && (
              <div className="mt-2 grid gap-2 md:grid-cols-3">
                <Pick label="Products" options={products} value={value.bought_product.productHandles} onChange={(v) => put("bought_product", { productHandles: v })} disabled={disabled} />
                <Pick label="Pillars" options={pillars} value={value.bought_product.pillarIds} onChange={(v) => put("bought_product", { pillarIds: v })} disabled={disabled} />
                <Pick label="Sub-groups" options={subgroups} value={value.bought_product.subgroupIds} onChange={(v) => put("bought_product", { subgroupIds: v })} disabled={disabled} />
              </div>
            )}
          </Row>
        </div>
        <p className="text-[11px] text-slate-400">
          Checked against the customer’s own PranaJiva orders (paid, not cancelled, not marked as a test), referrals and samples when the bag is
          read and again when the order is placed. Guests are asked to sign in at checkout. A referral offer gives what you choose here — it
          never adds wallet credit.
        </p>
      </div>
    </section>
  )
}

function Row({ on, set, label, children, disabled }: { on: boolean; set: (v: boolean) => void; label: string; children: React.ReactNode; disabled?: boolean }) {
  return (
    <div className="flex gap-2">
      <input type="checkbox" className="mt-0.5" checked={on} onChange={(e) => set(e.target.checked)} disabled={disabled} aria-label={label} />
      <div className={on ? "" : "text-slate-400"}>
        <span className="font-semibold">{label}.</span> {children}
      </div>
    </div>
  )
}

function Pick({ label, options, value, onChange, disabled }: { label: string; options: Option[]; value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  return (
    <label className="block text-[11px] text-slate-500">
      {label}
      <select
        multiple
        className={`${input} mt-0.5 h-24 w-full`}
        value={value}
        onChange={(e) => onChange(Array.from(e.target.selectedOptions).map((o) => o.value))}
        disabled={disabled}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/* ── Codes & links ──────────────────────────────────────────────────────────────────────────────── */

const KIND_LABEL: Record<OfferCode["kind"], string> = { public: "Shared", single_use: "Single-use", assigned: "Personal" }

export function CodesPanel({ id, savedAccess, ended }: { id: string; savedAccess: "automatic" | "code"; ended: boolean }) {
  const [codes, setCodes] = useState<OfferCode[] | null>(null)
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null)
  const [pending, start] = useTransition()
  const [kind, setKind] = useState<OfferCode["kind"]>("public")
  const [code, setCode] = useState("")
  const [prefix, setPrefix] = useState("")
  const [count, setCount] = useState("50")
  const [maxUses, setMaxUses] = useState("")
  const [channel, setChannel] = useState("instagram")
  const [label, setLabel] = useState("")
  const [group, setGroup] = useState("dormant")
  const [consentOnly, setConsentOnly] = useState(true)
  const [made, setMade] = useState<{ code: string; link: string }[]>([])

  const load = () =>
    start(async () => {
      const r = await codesAction(id)
      if (r.error) setMsg(r)
      else setCodes(r.data?.codes ?? [])
    })
  useEffect(() => {
    if (savedAccess === "code") load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, savedAccess])

  if (savedAccess !== "code") {
    return (
      <section className={card}>
        <h2 className={h2}>Codes &amp; links</h2>
        <p className="mt-1 text-[11px] text-slate-500">Choose “Only people with a code or link” above and save, then make codes here.</p>
      </section>
    )
  }

  const create = () =>
    start(async () => {
      let customerIds: string[] | null = null
      if (kind === "assigned") {
        const seg = await segmentForCodesAction(group, consentOnly)
        if (seg.error || !seg.data) return setMsg({ error: seg.error ?? "Could not read that group." })
        if (!seg.data.ids.length) return setMsg({ error: `Nobody in “${seg.data.label}”${consentOnly ? " has allowed PranaJiva marketing" : ""}.` })
        if (!window.confirm(`Make ${seg.data.ids.length} personal codes for “${seg.data.label}”? (${seg.data.withConsent} of ${seg.data.total} allowed PranaJiva marketing.) Nothing is sent.`)) return
        customerIds = seg.data.ids
      }
      const r = await createCodesAction(id, {
        kind,
        code: kind === "public" ? code.trim() || null : null,
        prefix: kind === "public" ? null : prefix.trim() || null,
        count: kind === "single_use" ? Number(count) : null,
        customerIds,
        maxUses: kind === "single_use" ? 1 : maxUses.trim() ? Number(maxUses) : null,
        channel: channel.trim() || null,
        label: label.trim() || null,
      })
      setMsg(r)
      if (r.data) {
        setMade(r.data.codes.map((k) => ({ code: k.code, link: k.link })))
        setCode("")
        const fresh = await codesAction(id)
        setCodes(fresh.data?.codes ?? codes)
      }
    })

  const disable = (ids: string[], batchId: string | null = null) =>
    start(async () => {
      if (!window.confirm(batchId ? "Switch off every unused code in this batch? This cannot be undone." : "Switch this code off? This cannot be undone.")) return
      const r = await disableCodesAction(id, ids, batchId)
      setMsg(r)
      const fresh = await codesAction(id)
      setCodes(fresh.data?.codes ?? codes)
    })

  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <h2 className={h2}>Codes &amp; links</h2>
        <button type="button" className={quiet} onClick={load} disabled={pending}>
          Refresh
        </button>
      </div>
      <p className="mt-1 text-[11px] text-slate-500">
        A link is a code in a URL: opening it puts the code in the bag. Making codes sends nothing to anyone — outreach stays manual, and only to
        people who allowed PranaJiva marketing.
      </p>

      {!ended && (
        <div className="mt-3 space-y-2 rounded-lg border border-slate-100 p-3 text-xs text-slate-700">
          <div className="flex flex-wrap gap-4 font-semibold">
            {(["public", "single_use", "assigned"] as const).map((k) => (
              <label key={k} className="flex items-center gap-1.5">
                <input type="radio" name="code-kind" checked={kind === k} onChange={() => setKind(k)} />
                {k === "public" ? "One shared code (e.g. GLOW10)" : k === "single_use" ? "A batch of single-use codes" : "Personal codes for a customer group"}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {kind === "public" && (
              <>
                <label>
                  Code <input className={`${input} w-36 uppercase`} value={code} onChange={(e) => setCode(e.target.value)} placeholder="blank = make one" />
                </label>
                <label title="Blank = no limit beyond the campaign's own">
                  Uses <input className={`${input} w-16 tabular-nums`} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} placeholder="any" />
                </label>
              </>
            )}
            {kind === "single_use" && (
              <label>
                How many <input className={`${input} w-16 tabular-nums`} value={count} onChange={(e) => setCount(e.target.value)} />
              </label>
            )}
            {kind === "assigned" && (
              <>
                <label>
                  Group{" "}
                  <select className={input} value={group} onChange={(e) => setGroup(e.target.value)}>
                    {Object.entries(SEGMENTS)
                      .filter(([k]) => !["crossfriend_only", "brand_unknown", "all"].includes(k))
                      .map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={consentOnly} onChange={(e) => setConsentOnly(e.target.checked)} />
                  Only people who allowed PranaJiva marketing
                </label>
              </>
            )}
            {kind !== "public" && (
              <label>
                Starts with <input className={`${input} w-20 uppercase`} value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="PJ" />
              </label>
            )}
            <label title="Where you will share it; uses are counted under it">
              Channel{" "}
              <select className={input} value={channel} onChange={(e) => setChannel(e.target.value)}>
                {["instagram", "whatsapp", "facebook", "youtube", "email", "sms", "influencer", "print", "other", ""].map((c) => (
                  <option key={c} value={c}>
                    {c || "not set"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Note <input className={`${input} w-40`} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. reel 12 Jan" />
            </label>
            <button type="button" className={primary} onClick={create} disabled={pending}>
              Make codes
            </button>
          </div>
          {made.length > 0 && (
            <details className="rounded bg-emerald-50 p-2 text-[11px] text-emerald-900" open={made.length <= 3}>
              <summary className="cursor-pointer font-semibold">Just made: {made.length}</summary>
              <ul className="mt-1 space-y-0.5 font-mono">
                {made.slice(0, 500).map((m) => (
                  <li key={m.code} className="break-all">
                    {m.code} · {m.link}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {msg && <p className={`mt-2 text-[11px] ${msg.error ? "text-rose-700" : "text-emerald-700"}`}>{msg.error ?? msg.ok}</p>}

      {codes && codes.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-left text-[11px] text-slate-500">
              <tr>
                <th className="py-1">Code</th>
                <th>Kind</th>
                <th>For</th>
                <th>Channel</th>
                <th className="text-right">Orders</th>
                <th className="text-right">Waiting</th>
                <th className="text-right">Money off</th>
                <th>Link</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {codes.map((k) => (
                <tr key={k.id} className={`border-t border-slate-100 ${k.disabledAt ? "text-slate-400" : ""}`}>
                  <td className="py-1 font-mono font-semibold">{k.code}</td>
                  <td>
                    {KIND_LABEL[k.kind]}
                    {k.maxUses !== null && k.kind === "public" ? ` · ${k.maxUses} uses` : ""}
                  </td>
                  <td>{k.kind === "assigned" ? k.customerName || k.customerId : k.label || "anyone"}</td>
                  <td>{k.channel ?? "—"}</td>
                  <td className="text-right tabular-nums">{k.orders}</td>
                  <td className="text-right tabular-nums">{k.pending}</td>
                  <td className="text-right tabular-nums">{rupees(k.discountPaise)}</td>
                  <td className="max-w-[16rem] truncate font-mono text-[10px]" title={k.link}>
                    {k.link}
                  </td>
                  <td className="whitespace-nowrap text-right">
                    {k.disabledAt ? (
                      "switched off"
                    ) : ended ? null : (
                      <>
                        <button type="button" className="text-[11px] text-rose-700 hover:underline" onClick={() => disable([k.id])} disabled={pending}>
                          switch off
                        </button>
                        {k.batchId && (
                          <button type="button" className="ml-2 text-[11px] text-rose-700 hover:underline" onClick={() => disable([], k.batchId)} disabled={pending}>
                            whole batch
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {codes && codes.length === 0 && <p className="mt-2 text-[11px] text-slate-500">No codes yet.</p>}
    </section>
  )
}

/* ── Results by code and channel ────────────────────────────────────────────────────────────────── */

export function CodeResults({ id }: { id: string }) {
  const [rep, setRep] = useState<{ total: CodeReportRow; byChannel: (CodeReportRow & { channel: string })[]; byCode: (CodeReportRow & { code: string; channel: string })[] } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const cells = (r: CodeReportRow) => (
    <>
      <td className="text-right tabular-nums">{r.orders}</td>
      <td className="text-right tabular-nums">{r.newBuyers}</td>
      <td className="text-right tabular-nums">{r.returningBuyers}</td>
      <td className="text-right tabular-nums">{rupees(r.revenuePaise)}</td>
      <td className="text-right tabular-nums">{rupees(r.offerCostPaise)}</td>
      <td className="text-right tabular-nums">{rupees(r.costPerNewBuyerPaise)}</td>
      <td className="text-right tabular-nums">{r.profitPaise === null ? "cost not known" : rupees(r.profitPaise)}</td>
    </>
  )
  const head = (
    <tr className="text-left text-[11px] text-slate-500">
      <th className="py-1" />
      <th className="text-right">Orders</th>
      <th className="text-right">New buyers</th>
      <th className="text-right">Returning</th>
      <th className="text-right">Revenue</th>
      <th className="text-right">Offer cost</th>
      <th className="text-right">Per new buyer</th>
      <th className="text-right">Profit</th>
    </tr>
  )
  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <h2 className={h2}>Results by channel and code</h2>
        <button
          type="button"
          className={quiet}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await codeReportAction(id)
              setErr(r.error ?? null)
              setRep(r.data ?? null)
            })
          }
        >
          {rep ? "Refresh" : "Show"}
        </button>
      </div>
      <p className="mt-1 text-[11px] text-slate-500">
        Paid and cash-on-delivery orders that used the offer. A new buyer had no earlier paid PranaJiva order on that account or mobile. Offer
        cost = money off + free items at cost + delivery waived. Profit = revenue after discount − goods and free items at cost − delivery
        waived, shown only where every cost is known. No GST is assumed.
      </p>
      {err && <p className="mt-2 text-[11px] text-rose-700">{err}</p>}
      {rep && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>{head}</thead>
            <tbody>
              <tr className="border-t border-slate-200 font-semibold">
                <td className="py-1">All</td>
                {cells(rep.total)}
              </tr>
              {rep.byChannel.map((r) => (
                <tr key={`ch-${r.channel}`} className="border-t border-slate-100">
                  <td className="py-1">{r.channel === "direct" ? "No channel (typed or untagged)" : r.channel}</td>
                  {cells(r)}
                </tr>
              ))}
              {rep.byCode.map((r) => (
                <tr key={`k-${r.code}-${r.channel}`} className="border-t border-slate-100 text-slate-600">
                  <td className="py-1 pl-4 font-mono">
                    {r.code} <span className="font-sans text-[10px] text-slate-400">{r.channel}</span>
                  </td>
                  {cells(r)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/* ── Google Merchant Center ─────────────────────────────────────────────────────────────────────── */

export function MerchantCheck({ id, saved }: { id: string; saved: boolean }) {
  const [row, setRow] = useState<MerchantRow | null | undefined>(undefined)
  const [err, setErr] = useState<string | null>(null)
  const [pending, start] = useTransition()
  if (!saved) return null
  return (
    <div className="mt-2 rounded-lg border border-slate-100 p-2 text-[11px] text-slate-600">
      <div className="flex items-center gap-2">
        <span>Google promotions feed: pranajiva.in/feeds/google-promotions.xml</span>
        <button
          type="button"
          className="text-[11px] font-semibold text-slate-800 hover:underline"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await merchantAction()
              setErr(r.error ?? null)
              setRow(r.data?.rows.find((x) => x.campaignId === id) ?? null)
            })
          }
        >
          Check this offer
        </button>
      </div>
      {err && <p className="text-rose-700">{err}</p>}
      {row === null && <p>Not ticked for Google, or not saved yet.</p>}
      {row && row.listed && <p className="text-emerald-700">Listed. Google reviews each promotion before showing it.</p>}
      {row && !row.listed && (
        <ul className="list-disc pl-4 text-amber-800">
          {row.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
