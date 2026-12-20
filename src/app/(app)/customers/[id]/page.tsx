import Link from "next/link"
import { notFound } from "next/navigation"
import { SectionHeader, StatCard } from "../../pranajiva/_components/section"
import { customerTimeline, loadCustomers } from "@/lib/customers/data"
import { genuineOrders, realOrders, SEGMENTS, spentPaise, type SegmentKey } from "@/lib/customers/rules"
import { ist } from "@/lib/ist"
import { BrandChips, Panel, rupees } from "../parts"

export const dynamic = "force-dynamic"

const SHOWN: SegmentKey[] = ["never_ordered", "paying", "repeat", "cross_brand", "dormant", "sample", "sample_delivered", "sample_converted"]

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const everyone = await loadCustomers()
  const c = everyone.find((x) => x.id === id)
  if (!c) notFound()
  const timeline = await customerTimeline(c)
  const now = new Date()
  const groups = SHOWN.filter((k) => SEGMENTS[k].is(c, now))

  const facts: Array<[string, React.ReactNode]> = [
    ["Mobile", c.phone || "—"],
    ["Email", c.email || "Not given"],
    ["Place", c.pincode ? [c.district, c.state, c.pincode].filter(Boolean).join(", ") : "No address yet"],
    ["Brands used", <BrandChips key="b" brands={c.brands} />],
    ["Came from", "Not captured"],
    ["CrossFriend marketing", c.consent.crossfriend ? "Yes" : "No"],
    ["PranaJiva marketing", c.consent.pranajiva ? "Yes" : "No"],
  ]

  return (
    <div className="flex min-h-full flex-col">
      <SectionHeader
        title={c.name || c.phone || "Customer"}
        description={`Joined ${ist(c.joinedAt, "long")}. This page only shows information; nothing here can be changed.`}
        action={
          <Link href="/customers/all" className="text-sm font-semibold text-sky-700 hover:underline">
            All customers
          </Link>
        }
      />
      <div className="space-y-5 p-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Orders placed" value={realOrders(c).length} hint="Test orders not counted" />
          <StatCard label="Paid orders" value={genuineOrders(c).length} />
          <StatCard label="Total paid" value={rupees(spentPaise(c))} />
          <StatCard label="Samples asked for" value={c.samples.length} />
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[20rem_1fr]">
          <Panel title="Details">
            <dl className="space-y-2.5 text-sm">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-slate-500">{k}</dt>
                  <dd className="break-words text-slate-900">{v}</dd>
                </div>
              ))}
            </dl>
            {groups.length > 0 && (
              <p className="mt-4 flex flex-wrap gap-1.5">
                {groups.map((k) => (
                  <span key={k} title={SEGMENTS[k].meaning} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    {SEGMENTS[k].label}
                  </span>
                ))}
              </p>
            )}
          </Panel>

          <Panel title="Activity" note="Newest first. Sign-ins are kept for 90 days. Ritu tracker use and the text of enquiries are never shown.">
            <ol className="divide-y divide-slate-100">
              {timeline.map((t, i) => (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 text-sm">
                  <span className="min-w-0 text-slate-900">
                    {t.href ? (
                      <Link href={t.href} className="font-semibold text-sky-700 hover:underline">
                        {t.what}
                      </Link>
                    ) : (
                      t.what
                    )}
                    {t.detail && <span className="block text-xs text-slate-500">{t.detail}</span>}
                  </span>
                  <span className="whitespace-nowrap text-xs text-slate-500">{ist(t.at, "long")}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  )
}
