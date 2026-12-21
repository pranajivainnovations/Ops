import Link from "next/link"
import { SectionHeader, StatCard } from "../pranajiva/_components/section"
import { dashboardExtras, loadCustomers } from "@/lib/customers/data"
import {
  applyFilters, BRAND_LABEL, countBy, istDay, ordersToCheck, readFilters, sampleConversion, sampleDemand, segment, SEGMENTS, trend,
  type Customer, type Filters, type SegmentKey,
} from "@/lib/customers/rules"
import { CustomerTabs, dashboardHref, dayLabel, FilterFields, listHref, Panel, pct, Ranked, rupees, type Params } from "./parts"

export const dynamic = "force-dynamic"

/** The night 100 samples went in fifteen minutes. These are the people to win over first. */
const RUSH: Filters = { from: "2026-12-18", to: "2026-12-18", brand: null }

const PATHS: Array<{ title: string; steps: SegmentKey[] }> = [
  { title: "From sample to sale (PranaJiva)", steps: ["all", "sample", "sample_posted", "sample_delivered", "sample_converted"] },
  { title: "From joining to buying again", steps: ["all", "ordered", "paying", "repeat", "cross_brand"] },
]

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const f = readFilters(await searchParams)
  const now = new Date()
  const [everyone, extra] = await Promise.all([loadCustomers(), dashboardExtras()])
  const list = applyFilters(everyone, f)
  const size = (k: SegmentKey, l: Customer[] = list) => segment(l, k, now).length
  const card = (k: SegmentKey, hint?: string) => <StatCard key={k} label={SEGMENTS[k].label} value={size(k)} hint={hint ?? SEGMENTS[k].meaning} href={listHref(f, k)} />

  const rush = applyFilters(everyone, RUSH)
  const rushAsked = size("sample", rush)
  const today = istDay(now)
  const back = (n: number) => istDay(new Date(now.getTime() - n * 86_400_000))
  const quick: Array<[string, Partial<Filters>]> = [
    ["All time", { brand: f.brand }],
    ["Last 7 days", { from: back(6), to: today, brand: f.brand }],
    ["Last 30 days", { from: back(29), to: today, brand: f.brand }],
    ["18 Dec sample rush", { from: RUSH.from, to: RUSH.to, brand: f.brand }],
  ]

  const { by, bars } = trend(list, f, now)
  const top = Math.max(1, ...bars.map((b) => b.count))
  const barLabel = (b: { from: string; to: string }) => (b.from === b.to ? dayLabel(b.from) : `${dayLabel(b.from)} to ${dayLabel(b.to)}`)

  const places = [
    { title: "States", field: "state" as const, ...countBy(list, (c) => c.state) },
    { title: "Cities and districts", field: "district" as const, ...countBy(list, (c) => c.district) },
    { title: "Pincodes", field: "pincode" as const, ...countBy(list, (c) => c.pincode) },
  ]
  const located = list.length - places[2].unknown
  const demand = sampleDemand(list)
  const conversion = sampleConversion(list, now)
  const check = ordersToCheck(everyone, extra.internalNumbers)

  return (
    <div className="flex min-h-full flex-col">
      <SectionHeader
        title="Customers"
        description="Everyone with an account, across both brands. One mobile number is one person. Test orders are left out everywhere. Click any number to see the people behind it."
      />
      <CustomerTabs active="overview" f={f} />
      <div className="space-y-5 p-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <form className="flex flex-wrap items-end gap-3">
            <FilterFields f={f} />
            <button className="rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700">Show</button>
          </form>
          <p className="mt-3 flex flex-wrap gap-2">
            {quick.map(([label, q]) => {
              const on = (q.from ?? null) === f.from && (q.to ?? null) === f.to
              return (
                <Link
                  key={label}
                  href={dashboardHref(q)}
                  aria-current={on ? "true" : undefined}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${on ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
                >
                  {label}
                </Link>
              )
            })}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {card("all", f.from || f.to ? "Joined in these dates" : undefined)}
          {card("never_ordered")}
          {card("ordered")}
          {card("paying")}
          {card("sample")}
          {card("repeat")}
          {card("dormant")}
          {card("consent", `Customers. Of all ${extra.requests} sample requests ever made, ${extra.requestsOptedIn} (${pct(extra.requestsOptedIn, extra.requests)}) said yes`)}
        </div>

        <Panel
          title="18 Dec sample rush"
          note="People who joined on 18 Dec 2026 and asked for a free sample. Always shown in full, whatever dates are picked above."
        >
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {(["sample", "sample_posted", "sample_delivered", "sample_converted", "consent"] as const).map((k) => (
              <StatCard key={k} label={SEGMENTS[k].label} value={size(k, rush)} hint={k === "sample" ? undefined : `${pct(size(k, rush), rushAsked)} of those who asked`} href={listHref(RUSH, k)} />
            ))}
          </div>
        </Panel>

        <div className="grid gap-5 lg:grid-cols-2">
          {PATHS.map((p) => (
            <Panel key={p.title} title={p.title} note="Percentages are of everyone in the first row.">
              <Ranked
                rows={p.steps.map((k) => ({ key: k, label: k === "all" ? "Registered" : SEGMENTS[k].label, count: size(k), href: listHref(f, k) }))}
                total={list.length}
                empty="Nobody in these dates."
              />
            </Panel>
          ))}
        </div>

        <Panel title={`New customers per ${by}`} note="Hover for the count. Click a bar to see who joined.">
          {bars.length ? (
            <>
              <p className="text-xs tabular-nums text-slate-500">Highest: {top}</p>
              <div className="mt-1 flex h-40 items-end gap-0.5 border-b border-slate-300">
                {bars.map((b) => (
                  <Link
                    key={b.from}
                    href={listHref({ ...f, from: b.from, to: b.to })}
                    aria-label={`${barLabel(b)}: ${b.count} joined`}
                    className="group relative flex h-full min-w-0 flex-1 items-end justify-center hover:bg-slate-50"
                  >
                    <span className="w-full max-w-6 rounded-t bg-sky-600 group-hover:bg-sky-700" style={{ height: b.count ? `max(3px, ${(b.count / top) * 100}%)` : 0 }} />
                    <span className="pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white group-hover:block group-focus-visible:block">
                      <b>{b.count}</b> · {barLabel(b)}
                    </span>
                  </Link>
                ))}
              </div>
              <p className="mt-1 flex justify-between text-xs text-slate-500">
                <span>{dayLabel(bars[0].from)}</span>
                <span>{dayLabel(bars[bars.length - 1].to)}</span>
              </p>
              <details className="mt-2 text-xs text-slate-600">
                <summary className="cursor-pointer font-semibold">Show as a table</summary>
                <table className="mt-2">
                  <tbody>
                    {bars.filter((b) => b.count).map((b) => (
                      <tr key={b.from}>
                        <td className="pr-6">{barLabel(b)}</td>
                        <td className="text-right tabular-nums">{b.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </>
          ) : (
            <p className="text-xs text-slate-500">Nobody joined in these dates.</p>
          )}
        </Panel>

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Which brand they use" note="From sign-ins, orders, samples and cake designs. Which site someone joined on first is not recorded yet.">
            <Ranked
              rows={(["pranajiva_only", "crossfriend_only", "both_brands", "brand_unknown"] as const)
                .filter((k) => k !== "brand_unknown" || size(k))
                .map((k) => ({ key: k, label: SEGMENTS[k].label, count: size(k), href: listHref(f, k) }))}
              total={list.length}
              empty="Nobody in these dates."
            />
          </Panel>
          <Panel title="Samples asked for, by product" note="People, not requests. Someone who asked for two products counts under both.">
            <Ranked
              rows={demand.map((d) => ({ key: d.key, label: extra.titles.get(d.key) ?? d.key.replace(/-/g, " "), count: d.count, href: listHref(f, "sample", { product: d.key }) }))}
              total={size("sample")}
              empty="No sample requests here."
            />
          </Panel>
        </div>

        <Panel title="Do samples lead to sales?" note="Counted from the day the sample arrived to the first paid PranaJiva order. People who had bought before asking are left out. A rate uses only people whose full period has passed.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[30rem] text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-1.5 font-semibold">Within</th>
                  <th className="text-right font-semibold">Period passed</th>
                  <th className="text-right font-semibold">Bought</th>
                  <th className="text-right font-semibold">Rate</th>
                  <th className="text-right font-semibold">Still waiting</th>
                </tr>
              </thead>
              <tbody className="tabular-nums text-slate-700">
                {conversion.map((c) => (
                  <tr key={c.days} className="border-t border-slate-100">
                    <td className="py-1.5">{c.days} days</td>
                    <td className="text-right">{c.due}</td>
                    <td className="text-right">{c.bought}</td>
                    <td className="text-right font-bold text-slate-900">{c.due ? pct(c.bought, c.due) : "Too early"}</td>
                    <td className="text-right">{c.waiting}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="grid gap-5 lg:grid-cols-3">
          {places.map((p) => (
            <Panel key={p.field} title={p.title} note={`${p.rows.length > 10 ? `Top 10 of ${p.rows.length}. ` : ""}${located} of ${list.length} customers have given an address.`}>
              <Ranked
                rows={p.rows.slice(0, 10).map((r) => ({ key: r.key, label: r.key, count: r.count, href: listHref(f, "all", { [p.field]: r.key }) }))}
                total={located}
                empty="No addresses yet."
              />
            </Panel>
          ))}
        </div>

        {check.length > 0 && (
          <Panel title="Orders that may be tests" note="Suggestions only. These still count as customer orders until someone excludes them on the Business impact screen.">
            <ul className="divide-y divide-slate-100 text-sm text-slate-700">
              {check.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                  <span>
                    <Link href={`/customers/${o.customerId}`} className="font-semibold text-sky-700 hover:underline">
                      {BRAND_LABEL[o.brand]} #{o.displayId}
                    </Link>{" "}
                    · {rupees(o.payablePaise)} · {o.genuine ? "counted as a sale" : "not counted as a sale"}
                    <span className="block text-xs text-slate-500">{o.why}</span>
                  </span>
                  <Link href={`/seo/${o.brand}/geo/impact`} className="text-xs font-semibold text-sky-700 hover:underline">
                    Exclude it on Business impact
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        <p className="text-xs text-slate-500">
          Where customers came from (advert, search, YouTube, landing page): <b>not captured</b> for anyone so far. Ritu tracker information is never shown or used here.
        </p>
      </div>
    </div>
  )
}
