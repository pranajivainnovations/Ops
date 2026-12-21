import { SectionHeader, StatCard } from "../../pranajiva/_components/section"
import { loadCustomers } from "@/lib/customers/data"
import { captureSince } from "@/lib/customers/intel-data"
import { acquisitionByChannel, acquisitionSource, acquisitionTrend, organicOrPaid, type Model, type Period } from "@/lib/customers/intel"
import { applyFilters, readFilters } from "@/lib/customers/rules"
import { ist } from "@/lib/ist"
import { CustomerTabs, FilterBar, GROUPS, GroupLegend, groupOf, INPUT, Panel, pct, rupees, Table, type Params } from "../parts"

export const dynamic = "force-dynamic"

export default async function AcquisitionPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams
  const f = readFilters(p)
  const model: Model = p.model === "latest" ? "latest" : "first"
  const by: Period = p.by === "day" || p.by === "month" ? p.by : "week"
  const [everyone, since] = await Promise.all([loadCustomers(), captureSince()])
  const list = applyFilters(everyone, f)

  const rows = acquisitionByChannel(list, f.brand, model)
  const sources = list.map((c) => acquisitionSource(c, f.brand, model))
  const kind = { organic: 0, paid: 0, unattributed: 0 }
  for (const s of sources) kind[organicOrPaid(s)]++
  const seo = sources.filter((s) => s.cls === "search").length
  const geo = sources.filter((s) => s.cls === "ai").length
  const captured = sources.filter((s) => s.cls !== "not_captured").length
  const registered = rows.reduce((n, r) => n + r.registrations, 0)
  const sampled = rows.reduce((n, r) => n + r.samples, 0)
  const bought = rows.reduce((n, r) => n + r.buyers, 0)
  const trend = acquisitionTrend(list, f.brand, by, model)
  const top = Math.max(1, ...trend.map((t) => t.total))

  return (
    <div className="flex min-h-full flex-col">
      <SectionHeader
        title="Customers · Acquisition"
        description="Where customers came from, and what they went on to do. Each customer is counted once. Sources are recorded only for visitors who accepted analytics cookies; everyone else is Not captured, never guessed."
      />
      <CustomerTabs active="acquisition" f={f} />
      <div className="space-y-5 p-6">
        <FilterBar f={f}>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
            Credit
            <select name="model" defaultValue={model} className={INPUT}>
              <option value="first">First visit (first touch)</option>
              <option value="latest">Visit that signed them up</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
            Trend by
            <select name="by" defaultValue={by} className={INPUT}>
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
          </label>
        </FilterBar>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Customers" value={list.length} hint={`${captured} with a recorded source (${pct(captured, list.length)})`} />
          <StatCard label="Search (SEO)" value={seo} hint={`${pct(seo, list.length)} of customers`} />
          <StatCard label="AI assistants (GEO)" value={geo} hint={`${pct(geo, list.length)} of customers`} />
          <StatCard label="Organic · Paid" value={`${kind.organic} · ${kind.paid}`} hint={`${kind.unattributed} unknown or not captured. Paid only when the link says so (utm_medium)`} />
        </div>

        <Panel
          title="Customers by source"
          note={`Registration: signed up with source capture on. Sample and Bought: what those customers went on to do. Revenue is net of refunds, genuine orders only, each customer's orders under their one acquisition source. ${since ? `Capture for sign-ups and samples began ${ist(since, "long")}; customers before that show Not captured.` : "Capture for sign-ups and samples has not started yet, so everyone shows Not captured."}`}
        >
          <Table
            head={["Source", "Customers", "Registered", "Asked for a sample", "Bought", "Sample rate", "Purchase rate", "Net revenue"]}
            empty="Nobody in these dates."
            rows={rows.map((r) => [r.label, r.customers, r.registrations, r.samples, r.buyers, pct(r.samples, r.customers), pct(r.buyers, r.customers), rupees(r.netPaise)])}
            foot={["Total", list.length, registered, sampled, bought, pct(sampled, list.length), pct(bought, list.length), rupees(rows.reduce((n, r) => n + r.netPaise, 0))]}
          />
        </Panel>

        <Panel title={`New customers by ${by}`} note="Each bar is the customers who joined in that period, coloured by how they first came.">
          <GroupLegend />
          {trend.length ? (
            <ol className="mt-3 space-y-1">
              {trend.map((t) => (
                <li key={t.period} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2 text-xs">
                  <span className="text-slate-600">{t.period}</span>
                  <span className="flex h-3 overflow-hidden rounded-sm bg-slate-100" style={{ width: `${(t.total / top) * 100}%` }}>
                    {GROUPS.map(([g, label, color]) => {
                      const n = Object.entries(t.by).filter(([cls]) => groupOf(cls) === g).reduce((a, [, v]) => a + (v ?? 0), 0)
                      return n ? <span key={g} title={`${label}: ${n}`} className={`${color} border-r-2 border-white last:border-r-0`} style={{ width: `${(n / t.total) * 100}%` }} /> : null
                    })}
                  </span>
                  <span className="text-right font-semibold tabular-nums text-slate-900">{t.total}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-xs text-slate-500">Nobody in these dates.</p>
          )}
        </Panel>
      </div>
    </div>
  )
}
