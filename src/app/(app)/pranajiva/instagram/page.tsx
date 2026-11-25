import Link from "next/link"

import { EmptyRow, StatCard } from "../_components/section"
import { loadCampaigns, loadCounts, loadOverview } from "@/lib/pranajiva/instagram"

import { gate } from "./_gate"
import { CATEGORY_LABEL, day, describeTriggers, OUTCOME_LABEL, SOURCE_LABEL, when } from "./_format"

export const dynamic = "force-dynamic"

const MODE_LABEL: Record<string, string> = {
  manual: "Manual — AI reads and sorts, people write every reply",
  approve: "AI drafts, a person approves each reply",
  auto: "AI replies on its own to safe comments; the rest wait for approval",
}

export default async function InstagramOverview() {
  const g = await gate()
  if ("screen" in g) return g.screen
  const { account } = g

  const [o, counts, campaigns] = await Promise.all([
    loadOverview(account.id, account.igUserId),
    loadCounts(account.id),
    loadCampaigns(account.id),
  ])
  const peak = Math.max(1, ...o.daily.map((d) => Math.max(d.comments, d.dms + d.replies)))
  const lastDelivery = o.events.length ? o.events.reduce((a, e) => (e.last > a ? e.last : a), o.events[0].last) : null
  const repliesTotal = o.sources.reduce((a, s) => a + s.n, 0)

  return (
    <div>
      {(account.status === "expired" || account.lastError || !account.pageId || !account.webhookSubscribed) && (
        <div className="mx-6 mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <p className="font-bold">
            {account.status === "expired"
              ? "Meta stopped accepting the token — nothing is being sent."
              : !account.pageId
              ? "No Facebook Page linked — DMs cannot be sent until it is."
              : !account.webhookSubscribed
              ? "The app is not installed on the Page — comments may not arrive."
              : "Last problem"}
          </p>
          {account.lastError && <p className="mt-1">{account.lastError}</p>}
          <Link href="/pranajiva/instagram/settings" className="mt-2 inline-block font-semibold underline">
            Fix it in Settings
          </Link>
        </div>
      )}

      <div className="grid gap-3 p-6 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Waiting for you"
          value={counts.approval + counts.human}
          href="/pranajiva/instagram/inbox"
          hint={`${counts.approval} to approve · ${counts.human} need a person`}
        />
        <StatCard label="Comments, 7 days" value={o.totals.comments7} hint={lastDelivery ? `Last webhook ${when(lastDelivery)}` : "No webhook received yet"} />
        <StatCard label="DMs sent, 7 days" value={o.totals.dms7} hint={`${o.totals.replies7} public replies · ${o.totals.messages7} DMs received`} />
        <StatCard
          label="Failed, 7 days"
          value={o.totals.failed7}
          tone={o.totals.failed7 ? "default" : "muted"}
          hint={o.totals.queued ? `${o.totals.queued} in the queue now` : "Queue empty"}
        />
      </div>

      <div className="space-y-8 px-6 pb-10">
        <section className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
          <p>
            <span className="font-semibold text-slate-900">@{account.username}</span> · AI{" "}
            {account.aiEnabled ? "on" : "off"} · {MODE_LABEL[account.replyMode] ?? account.replyMode}.{" "}
            <Link href="/pranajiva/instagram/settings" className="font-semibold underline">
              Change
            </Link>
          </p>
        </section>

        <section>
          <h2 className="text-sm font-bold text-slate-900">Last 14 days</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            <span className="mr-3 inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-slate-300" /> Comments received</span>
            <span className="mr-3 inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-500" /> DMs sent</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-sky-500" /> Public replies</span>
          </p>
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex h-32 min-w-[520px] items-end gap-2">
              {o.daily.map((d) => (
                <div key={d.date} className="flex h-full flex-1 items-end gap-0.5" title={`${day(d.date)}: ${d.comments} comments, ${d.dms} DMs, ${d.replies} replies`}>
                  {[
                    [d.comments, "bg-slate-300"],
                    [d.dms, "bg-emerald-500"],
                    [d.replies, "bg-sky-500"],
                  ].map(([v, c], i) => (
                    <div key={i} className={`flex-1 rounded-t ${c}`} style={{ height: v ? `${Math.max(4, ((v as number) / peak) * 100)}%` : "2px", opacity: v ? 1 : 0.3 }} />
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-2 flex min-w-[520px] justify-between text-[11px] text-slate-400">
              <span>{day(o.daily[0].date)}</span>
              <span>Today</span>
            </div>
          </div>
        </section>

        <section>
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900">Campaigns</h2>
            <Link href="/pranajiva/instagram/campaigns" className="text-xs font-semibold text-slate-700 underline">
              Manage
            </Link>
          </div>
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            {campaigns.length === 0 ? (
              <EmptyRow>No campaigns yet.</EmptyRow>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Campaign</th>
                    <th className="px-4 py-2 font-semibold">Trigger</th>
                    <th className="px-4 py-2 text-right font-semibold">Matched</th>
                    <th className="px-4 py-2 text-right font-semibold">7 days</th>
                    <th className="px-4 py-2 text-right font-semibold">DMs sent</th>
                    <th className="px-4 py-2 text-right font-semibold">Replies</th>
                    <th className="px-4 py-2 text-right font-semibold">DM success</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((c) => {
                    const tried = c.stats.dmSent + c.stats.dmFailed
                    return (
                      <tr key={c.id} className="border-b border-slate-50 last:border-0">
                        <td className="px-4 py-2">
                          <Link href={`/pranajiva/instagram/campaigns/${c.id}`} className="font-semibold text-slate-900 hover:underline">
                            {c.name}
                          </Link>
                          <span className={`ml-2 text-[11px] ${c.status === "active" ? "text-emerald-700" : "text-slate-400"}`}>
                            {c.status === "active" ? "Live" : "Paused"}
                          </span>
                        </td>
                        <td className="max-w-[260px] truncate px-4 py-2 text-slate-500" title={describeTriggers(c.triggers)}>{describeTriggers(c.triggers)}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{c.stats.matched}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{c.stats.matched7}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{c.stats.dmSent}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{c.stats.replies}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{tried ? `${Math.round((c.stats.dmSent / tried) * 100)}%` : "—"}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {o.months.length > 0 && (
          <section>
            <h2 className="text-sm font-bold text-slate-900">By month</h2>
            <p className="mt-0.5 text-xs text-slate-500">From the nightly summary, which is kept after the detailed history is deleted (180 days).</p>
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Month</th>
                    <th className="px-4 py-2 text-right font-semibold">Comments</th>
                    <th className="px-4 py-2 text-right font-semibold">DMs sent</th>
                    <th className="px-4 py-2 text-right font-semibold">Public replies</th>
                    <th className="px-4 py-2 text-right font-semibold">DMs received</th>
                  </tr>
                </thead>
                <tbody>
                  {o.months.map((m) => (
                    <tr key={m.month} className="border-b border-slate-50 last:border-0">
                      <td className="px-4 py-2 text-slate-800">{new Date(m.month + "-01T00:00:00+05:30").toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{m.comments}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{m.dms}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{m.replies}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{m.messages}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <div className="grid gap-8 lg:grid-cols-3">
          <section>
            <h2 className="text-sm font-bold text-slate-900">What people commented, 30 days</h2>
            <div className="mt-3 rounded-xl border border-slate-200 bg-white">
              {o.categories.length === 0 ? (
                <EmptyRow>Nothing read by the AI yet.</EmptyRow>
              ) : (
                <table className="w-full text-xs">
                  <tbody>
                    {o.categories.map((c) => (
                      <tr key={c.category} className="border-b border-slate-50 last:border-0">
                        <td className="px-4 py-2 text-slate-800">{CATEGORY_LABEL[c.category] ?? c.category}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{c.n}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
          <section>
            <h2 className="text-sm font-bold text-slate-900">Who wrote the public replies, 30 days</h2>
            <div className="mt-3 rounded-xl border border-slate-200 bg-white">
              {repliesTotal === 0 ? (
                <EmptyRow>No public replies yet.</EmptyRow>
              ) : (
                <table className="w-full text-xs">
                  <tbody>
                    {o.sources.map((s) => (
                      <tr key={s.source} className="border-b border-slate-50 last:border-0">
                        <td className="px-4 py-2 text-slate-800">{SOURCE_LABEL[s.source] ?? s.source}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{s.n}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-slate-400">{Math.round((s.n / repliesTotal) * 100)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
          <section>
            <h2 className="text-sm font-bold text-slate-900">What Meta delivered, 7 days</h2>
            <div className="mt-3 rounded-xl border border-slate-200 bg-white">
              {o.events.length === 0 ? (
                <EmptyRow>No deliveries yet. If a test comment does not show up here, the webhook is not reaching us.</EmptyRow>
              ) : (
                <table className="w-full text-xs">
                  <tbody>
                    {o.events.map((e) => (
                      <tr key={e.outcome} className="border-b border-slate-50 last:border-0">
                        <td className="px-4 py-2 text-slate-800">{OUTCOME_LABEL[e.outcome] ?? e.outcome}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{e.count}</td>
                        <td className="whitespace-nowrap px-4 py-2 text-right text-slate-400">{when(e.last)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
