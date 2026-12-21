import { SectionHeader, StatCard } from "../../pranajiva/_components/section"
import { loadCustomers } from "@/lib/customers/data"
import { revenueByOrderSource, revenueSummary, timeToFirstPurchase } from "@/lib/customers/intel"
import { applyFilters, readFilters } from "@/lib/customers/rules"
import { CustomerTabs, FilterBar, Panel, pct, rupees, Table, type Params } from "../parts"

export const dynamic = "force-dynamic"

const days = (d: number | null) => (d === null ? "—" : d < 1 ? "Same day" : `${Math.round(d)} day${Math.round(d) === 1 ? "" : "s"}`)

export default async function RevenuePage({ searchParams }: { searchParams: Promise<Params> }) {
  const f = readFilters(await searchParams)
  const list = applyFilters(await loadCustomers(), f)
  const sum = revenueSummary(list, f.brand)
  const by = revenueByOrderSource(list, f.brand)
  const ttfp = timeToFirstPurchase(list, f.brand)
  const topBucket = Math.max(1, ...ttfp.buckets.map((b) => b.count))

  return (
    <div className="flex min-h-full flex-col">
      <SectionHeader
        title="Customers · Revenue"
        description="Genuine orders only: paid, not cancelled, not excluded as a test. Net revenue is the amount payable minus refunds recorded. Each order is counted once, under the visit that placed it."
      />
      <CustomerTabs active="revenue" f={f} />
      <div className="space-y-5 p-6">
        <FilterBar f={f} />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Net revenue" value={rupees(sum.netPaise)} hint={`${sum.orders} genuine order${sum.orders === 1 ? "" : "s"}`} />
          <StatCard label="Average order value" value={sum.aovPaise === null ? "—" : rupees(sum.aovPaise)} />
          <StatCard label="First purchase" value={pct(sum.buyers, sum.customers)} hint={`${sum.buyers} of ${sum.customers} customers have bought`} />
          <StatCard label="Repeat purchase" value={pct(sum.repeatBuyers, sum.buyers)} hint={`${sum.repeatBuyers} of ${sum.buyers} buyers bought again`} />
        </div>

        <Panel
          title="Genuine orders by channel"
          note="The visit that placed each order. First purchases: how many of those orders were the customer's first. Assists: orders where this source brought the visitor earlier (within 30 days); listed for context and never added to the totals. Not captured: no analytics consent, or placed before capture began on 13 Dec 2026."
        >
          <Table
            head={["Channel", "Orders", "First purchases", "Net revenue", "Average order", "Share of revenue", "Assists"]}
            empty="No genuine orders in these dates."
            rows={by.rows.map((r) => [r.label, r.orders, r.firstPurchases, rupees(r.netPaise), r.orders ? rupees(Math.round(r.netPaise / r.orders)) : "—", pct(r.netPaise, by.netPaise), r.assists])}
            foot={["Total", by.orders, by.rows.reduce((n, r) => n + r.firstPurchases, 0), rupees(by.netPaise), by.orders ? rupees(Math.round(by.netPaise / by.orders)) : "—", "100%", "—"]}
          />
        </Panel>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title="Time to first purchase" note="From joining to the first genuine order, for customers who have bought.">
            <div className="mb-3 grid grid-cols-2 gap-3">
              <StatCard label="Typical (median)" value={days(ttfp.medianDays)} hint={`${ttfp.buyers} buyer${ttfp.buyers === 1 ? "" : "s"}`} />
              <StatCard label="After a sample arrived" value={days(ttfp.afterSample.medianDays)} hint={`${ttfp.afterSample.buyers} sample customer${ttfp.afterSample.buyers === 1 ? "" : "s"} bought`} />
            </div>
            <ul className="space-y-1.5">
              {ttfp.buckets.map((b) => (
                <li key={b.key} className="grid grid-cols-[7rem_1fr_3.5rem] items-center gap-2 text-sm">
                  <span className="text-slate-700">{b.label}</span>
                  <span className="h-2 rounded-full bg-slate-100">
                    <span className="block h-2 rounded-full bg-sky-600" style={{ width: `${(b.count / topBucket) * 100}%` }} />
                  </span>
                  <span className="text-right tabular-nums">
                    <b>{b.count}</b> <span className="text-xs text-slate-500">{pct(b.count, ttfp.buyers)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Customer acquisition cost" note="Cost per new customer for each channel, once spending is recorded.">
            <p className="text-sm text-slate-700">No spending is recorded for any channel yet, so this cannot be worked out. Free samples are the only cost on record; their numbers are on the Sample conversion screen.</p>
          </Panel>
        </div>
      </div>
    </div>
  )
}
