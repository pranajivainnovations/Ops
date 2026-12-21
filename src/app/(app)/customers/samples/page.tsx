import Link from "next/link"
import { SectionHeader, StatCard } from "../../pranajiva/_components/section"
import { loadCustomers } from "@/lib/customers/data"
import { qrScans } from "@/lib/customers/intel-data"
import { purchasesAfterScan, qrEngagement, sampleFunnel } from "@/lib/customers/intel"
import { applyFilters, readFilters, sampleConversion } from "@/lib/customers/rules"
import { campaignReports, listCampaigns, sampleCampaignsReady } from "@/lib/pranajiva/sample-campaigns"
import { CustomerTabs, FilterBar, listHref, Panel, pct, rupees, Table, type Params } from "../parts"

export const dynamic = "force-dynamic"

export default async function SamplesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const f = { ...readFilters(await searchParams), brand: "pranajiva" as const }
  const [everyone, qr, ready] = await Promise.all([loadCustomers(), qrScans(), sampleCampaignsReady()])
  const list = applyFilters(everyone, f)
  const funnel = sampleFunnel(list)
  const conversion = sampleConversion(list, new Date())
  const engagement = qrEngagement(qr.scans, funnel.posted)
  const afterScan = purchasesAfterScan(list, qr.tokens)
  const campaigns = ready ? await listCampaigns() : []
  const reports = campaigns.length ? await campaignReports(campaigns) : null

  return (
    <div className="flex min-h-full flex-col">
      <SectionHeader
        title="Customers · Sample conversion"
        description="PranaJiva free samples, from request to first purchase. A sale counts only when the customer's first PranaJiva order came after their sample arrived."
      />
      <CustomerTabs active="samples" f={f} />
      <div className="space-y-5 p-6">
        <FilterBar f={f} />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard label="Requested" value={funnel.requested} href={listHref(f, "sample")} />
          <StatCard label="Posted" value={funnel.posted} hint={pct(funnel.posted, funnel.requested)} href={listHref(f, "sample_posted")} />
          <StatCard label="Delivered" value={funnel.delivered} hint={pct(funnel.delivered, funnel.posted)} href={listHref(f, "sample_delivered")} />
          <StatCard label="Bought after delivery" value={funnel.bought} hint={pct(funnel.bought, funnel.delivered)} href={listHref(f, "sample_converted")} />
          <StatCard label="Revenue from them" value={rupees(funnel.netPaise)} hint="Net, their PranaJiva orders after the sample arrived" />
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title="Bought within 7, 15, 30 and 60 days of delivery" note="Only customers whose sample arrived at least that long ago are counted, so recent deliveries do not lower the rate. People who had bought before asking are left out.">
            <Table
              head={["Within", "Due", "Bought", "Rate", "Still waiting"]}
              empty="No samples delivered yet."
              rows={conversion.some((c) => c.due || c.waiting) ? conversion.map((c) => [`${c.days} days`, c.due, c.bought, pct(c.bought, c.due), c.waiting]) : []}
            />
          </Panel>

          <Panel
            title="Printed QR codes"
            note="Counted on our server when a QR is scanned: no cookies, nothing about the person. Previews, crawlers and scans before the parcel was posted are left out. Unique is an estimate, one per phone per day."
          >
            <div className="grid grid-cols-2 gap-3">
              <StatCard label="Parcels scanned" value={engagement.parcelsScanned} hint={`of ${engagement.parcelsPosted} posted (${pct(engagement.parcelsScanned, engagement.parcelsPosted)})`} />
              <StatCard label="Scans" value={engagement.scans} hint={`About ${engagement.estimatedUnique} unique, ${engagement.repeat} repeat`} />
              <StatCard label="Purchases after a scan" value={afterScan.orders} hint={`${rupees(afterScan.netPaise)} net. Only visitors who accepted analytics cookies`} />
              <StatCard label="Left out" value={engagement.automated + engagement.internal} hint={`${engagement.automated} previews or bots, ${engagement.internal} before posting (our own testing)`} tone="muted" />
            </div>
          </Panel>
        </div>

        <Panel title="Campaign economics" note="From each campaign's own report: spend is the cost per sample entered on the campaign, times samples posted. Cost per new customer appears once someone has bought.">
          <Table
            head={["Campaign", "Posted", "Delivered", "New paying customers", "Spend", "Cost per new customer"]}
            empty="No sample campaigns yet."
            rows={campaigns.map((c) => {
              const r = reports?.get(c.id)
              return [
                <Link key={c.id} href={`/pranajiva/sample-campaigns/${c.id}`} className="font-semibold text-sky-700 hover:underline">
                  {c.name}
                </Link>,
                r?.total.dispatched ?? 0,
                r?.total.delivered ?? 0,
                r?.newCustomers ?? 0,
                r ? `${rupees(r.cost.spendPaise)}${r.cost.missing.length ? " (some costs not entered)" : ""}` : "—",
                r?.cost.acquisitionPaise != null ? rupees(r.cost.acquisitionPaise) : "No buyer yet",
              ]
            })}
          />
        </Panel>
      </div>
    </div>
  )
}
