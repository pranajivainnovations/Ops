import Link from "next/link"

import { SectionHeader } from "../_components/section"
import { ist } from "@/lib/ist"
import { listHandles, formatPaise } from "@/lib/pranajiva/catalogue"
import type { ProductLine } from "@/lib/pranajiva/sample-campaign-report"
import { campaignReports, listCampaigns, sampleCampaignsReady, type Campaign } from "@/lib/pranajiva/sample-campaigns"
import { EditToggle, StateButtons } from "./forms"

export const dynamic = "force-dynamic"

/**
 * Controlled Free Samples — campaigns.
 *
 * Each campaign is named, offers chosen products, has one total cap shared by all of them, an
 * optional daily cap and optional start/end days, and is switched on, paused, resumed or closed
 * here. Below each one: what it has handed out, what it has cost, and who went on to buy.
 */

const STATE_CHIP: Record<Campaign["state"], string> = {
  active: "bg-emerald-100 text-emerald-800",
  paused: "bg-amber-100 text-amber-800",
  closed: "bg-slate-100 text-slate-600",
}

function istToday(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)
}

/** Why an active campaign is or is not on the site right now — the question an operator asks first. */
function liveNote(c: Campaign): string {
  if (c.state === "paused") return c.activatedAt ? "Paused: the site takes no new requests." : "Not yet switched on."
  if (c.state === "closed") return "Closed: the site takes no new requests."
  const today = istToday()
  if (!c.products.length) return "Active, but no products are selected, so nothing is offered."
  if (c.totalCap === null) return "Active, but no total cap is set, so nothing is offered."
  if (c.startsOn && c.startsOn > today) return `Active, and offered on the site from ${c.startsOn}.`
  if (c.endsOn && c.endsOn < today) return "Active, but its end date has passed, so nothing is offered."
  if (c.reserved >= c.totalCap) return "Active, but every slot is taken, so nothing is offered."
  if (c.dailyCap !== null && c.reservedToday >= c.dailyCap) return "Active; today's cap is reached. Offered again tomorrow."
  return "Live on pranajiva.in/sample now."
}

export default async function SampleCampaignsPage() {
  if (!(await sampleCampaignsReady())) {
    return (
      <div>
        <SectionHeader title="Sample campaigns" description="Controlled free samples for pranajiva.in/sample." />
        <div className="p-6">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            The campaign tables are not on this server yet (backend migration SampleCampaigns1732600000000). Until then
            the site offers no samples and shows its product guidance.
          </div>
        </div>
      </div>
    )
  }

  const [campaigns, products] = await Promise.all([listCampaigns(), listHandles()])
  const reports = await campaignReports(campaigns)
  const title = new Map(products.map((p) => [p.handle, p.title.replace(/^PranaJiva\s+/i, "")]))

  return (
    <div>
      <SectionHeader
        title="Sample campaigns"
        description="Free samples run only inside a campaign: chosen products, a cap, optional dates. Pausing stops new requests at once; accepted ones are still fulfilled on the Free samples screen."
      />

      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Requests are handled on{" "}
            <Link href="/pranajiva/samples" className="font-semibold underline">
              Free samples
            </Link>
            . The six requests from before campaigns are not counted in any campaign.
          </p>
          <EditToggle campaign={null} products={products} />
        </div>

        {campaigns.map((c) => {
          const rep = reports.get(c.id)!
          const left = c.totalCap === null ? null : Math.max(0, c.totalCap - c.reserved)
          return (
            <section key={c.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">{c.name}</h2>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATE_CHIP[c.state]}`}>
                      {c.state === "active" ? "Active" : c.state === "paused" ? "Paused" : "Closed"}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">ref {c.ref}</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-700">{liveNote(c)}</p>
                </div>
                <StateButtons campaign={c} />
              </div>

              <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-4">
                <div>
                  <dt className="font-semibold text-slate-500">Capacity</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {c.totalCap === null ? (
                      "No cap set"
                    ) : (
                      <>
                        <span className="text-lg font-bold tabular-nums">{left}</span> of {c.totalCap} left
                      </>
                    )}
                  </dd>
                  <dd className="text-[11px] text-slate-500">One cap shared by all its products. Declined or cancelled requests give their slot back.</dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-500">Daily cap</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {c.dailyCap === null ? "Not set. Needed before this can be switched on or changed." : `${c.reservedToday} of ${c.dailyCap} used today`}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-500">Dates (IST)</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {c.startsOn ?? "No start date"} → {c.endsOn ?? "no end date"}
                  </dd>
                  <dd className="text-[11px] text-slate-500">Conversion window {c.windowDays} days after delivery</dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-500">Products</dt>
                  <dd className="mt-0.5 text-slate-900">
                    {c.products.length ? c.products.map((h) => title.get(h) ?? h).join(", ") : "None selected"}
                  </dd>
                </div>
              </dl>
              {c.offerText && <p className="mt-3 max-w-2xl text-xs italic text-slate-600">“{c.offerText}”</p>}

              <Report lines={rep.byProduct} total={rep.total} title={title} />

              <div className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="font-semibold text-slate-500">Spend so far</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{formatPaise(rep.cost.spendPaise)}</p>
                  <p className="text-[11px] text-slate-500">
                    {rep.total.dispatched} sample(s) posted ×{" "}
                    {rep.cost.missing.length ? "the costs entered so far" : "cost per sample"}
                  </p>
                  {rep.cost.missing.length > 0 && (
                    <p className="mt-1 text-[11px] font-semibold text-amber-700">
                      Costs incomplete: {rep.cost.missing.join(", ")} not entered.
                    </p>
                  )}
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="font-semibold text-slate-500">New paying customers</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{rep.newCustomers}</p>
                  <p className="text-[11px] text-slate-500">First genuine paid order within the window after delivery</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="font-semibold text-slate-500">Acquisition cost</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
                    {rep.cost.acquisitionPaise === null ? "—" : formatPaise(rep.cost.acquisitionPaise)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {rep.cost.acquisitionPaise === null
                      ? "Blank until someone converts"
                      : `Spend ÷ ${rep.newCustomers} new paying customer(s)${rep.cost.missing.length ? " — costs incomplete" : ""}`}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-[11px] text-slate-400">
                Last changed {ist(c.updatedAt, "long")}
                {c.updatedBy ? ` by ${c.updatedBy}` : ""}
                {c.activatedAt ? ` · first switched on ${ist(c.activatedAt, "long")}` : ""}
                {c.pausedAt ? ` · last paused ${ist(c.pausedAt, "long")}` : ""}
                {c.closedAt ? ` · closed ${ist(c.closedAt, "long")}` : ""}
              </p>
              <div className="mt-3">
                <EditToggle campaign={c} products={products} />
              </div>
            </section>
          )
        })}

        <details className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
          <summary className="cursor-pointer font-semibold text-slate-800">How conversions are counted</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>A recipient is a verified mobile number. Their orders are found by the same verified customer or mobile, not the typed delivery phone.</li>
            <li>Only genuine paid orders count: payment confirmed, not cancelled, and not excluded as a test order in OPS. Unpaid COD orders count once their payment is confirmed.</li>
            <li>A <b>new customer</b> had no genuine paid order before requesting. They convert when their first genuine paid order is placed after delivery and within the campaign&apos;s window (default 30 days). Counted once.</li>
            <li><b>Existing customers</b> are shown separately (did they buy again within the window?) and never count towards acquisition cost.</li>
            <li><b>Overlapping campaigns:</b> if one number received samples from several campaigns, their first paid order is credited to the campaign whose sample was delivered most recently before that order (within its window), and to no other.</li>
            <li><b>Still has time:</b> new recipients, delivered, not yet bought, whose window is still open.</li>
            <li>Acquisition cost = (posted samples × cost per sample) ÷ new paying customers. Blank when nobody has converted.</li>
          </ul>
        </details>
      </div>
    </div>
  )
}

function Report({ lines, total, title }: { lines: ProductLine[]; total: ProductLine; title: Map<string, string> }) {
  if (!lines.length) return <p className="mt-4 text-xs text-slate-400">No requests yet.</p>
  const row = (l: ProductLine, name: string, bold = false) => (
    <tr key={name} className={bold ? "border-t border-slate-200 font-semibold" : ""}>
      <td className="py-1 pr-3 text-left">{name}</td>
      {[l.accepted, l.released, l.dispatched, l.delivered, l.newRecipients, l.convertedSampled, l.convertedAny, l.stillInWindow, l.existingRecipients, l.existingRepurchased].map((n, i) => (
        <td key={i} className="px-2 py-1 text-right tabular-nums">
          {n}
        </td>
      ))}
    </tr>
  )
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-xs text-slate-700">
        <thead className="text-[11px] text-slate-500">
          <tr>
            <th className="py-1 pr-3 text-left font-semibold">Product</th>
            {["Accepted", "Released", "Posted", "Delivered", "New recipients", "Bought sampled", "Bought any", "Still has time", "Existing customers", "Existing re-bought"].map((h) => (
              <th key={h} className="px-2 py-1 text-right font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => row(l, title.get(l.productHandle) ?? l.productHandle))}
          {lines.length > 1 && row(total, "All products", true)}
        </tbody>
      </table>
    </div>
  )
}
