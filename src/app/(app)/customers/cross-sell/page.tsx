import Link from "next/link"
import { SectionHeader, StatCard } from "../../pranajiva/_components/section"
import { loadCustomers } from "@/lib/customers/data"
import { BRAND_LABEL, boughtTogether, CHANNEL_LABEL, CHANNELS, crossSell, genuineOrders, mayContact, refillDue } from "@/lib/customers/intel"
import { applyFilters, readFilters } from "@/lib/customers/rules"
import { CustomerTabs, dayLabel, FilterBar, listHref, Panel, Table, type Params } from "../parts"

export const dynamic = "force-dynamic"

const product = (h: string) => h.replace(/-/g, " ")

export default async function CrossSellPage({ searchParams }: { searchParams: Promise<Params> }) {
  const f = { ...readFilters(await searchParams), brand: null }
  const list = applyFilters(await loadCustomers(), f)
  const now = new Date()
  const { groups, audiences } = crossSell(list)
  const refill = refillDue(list, now)
  const pairs = boughtTogether(list).slice(0, 15)

  return (
    <div className="flex min-h-full flex-col">
      <SectionHeader
        title="Customers · Cross-selling"
        description="Who has bought from one brand and not the other, and who we are allowed to tell about it. Counts only: nothing is sent from here. Product names only, nothing about why someone bought."
      />
      <CustomerTabs active="cross-sell" f={f} />
      <div className="space-y-5 p-6">
        <FilterBar f={f} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard label="Bought from CrossFriend only" value={groups.crossfriend_only.length} />
          <StatCard label="Bought from PranaJiva only" value={groups.pranajiva_only.length} />
          <StatCard label="Bought from both" value={groups.both.length} href={listHref(f, "cross_brand")} />
        </div>

        <Panel
          title="Who each brand may contact"
          note="A person counts on a channel only if they said yes to that brand on that channel, or said yes to offers from its sister brand on that channel. The old sample-form tick did not name a channel, so it counts for none."
        >
          <div className="grid gap-5 lg:grid-cols-2">
            {audiences.map((a) => (
              <div key={a.target} className="space-y-2">
                <p className="text-sm font-semibold text-slate-900">
                  {a.label}: {a.prospects} people, {a.buyersOfOther} of them buyers of {BRAND_LABEL[a.target === "crossfriend" ? "pranajiva" : "crossfriend"]}
                </p>
                <Table
                  head={["Channel", "May contact", "Of them, buyers of the other brand"]}
                  empty="Nobody."
                  rows={a.byChannel.map((r) => [CHANNEL_LABEL[r.channel], r.all, r.buyersOfOther])}
                />
              </div>
            ))}
          </div>
        </Panel>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title="PranaJiva refills due" note="Last PranaJiva order 30 to 90 days ago, nothing since. The channel columns show whether PranaJiva may contact them.">
            <Table
              head={["Customer", "Last order", ...CHANNELS.map((c) => CHANNEL_LABEL[c])]}
              empty="Nobody is due a refill."
              rows={refill.map((c) => {
                const last = genuineOrders(c).filter((o) => o.brand === "pranajiva").at(-1)!
                return [
                  <Link key={c.id} href={`/customers/${c.id}`} className="font-semibold text-sky-700 hover:underline">
                    {c.name || c.phone || "No name"}
                  </Link>,
                  dayLabel(last.createdAt.slice(0, 10)),
                  ...CHANNELS.map((ch) => (mayContact(c, "pranajiva", ch) ? "Yes" : "—")),
                ]
              })}
            />
          </Panel>

          <Panel title="Bought together" note="Pairs of products in the same paid order. A starting point for bundles and suggestions.">
            <Table head={["Product", "With", "Orders"]} empty="No order has more than one product yet." rows={pairs.map((p) => [product(p.a), product(p.b), p.orders])} />
          </Panel>
        </div>
      </div>
    </div>
  )
}
