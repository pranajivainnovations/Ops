import Link from "next/link"

import { insightsReady, loadInsights, type ReelRow, type Totals } from "@/lib/pranajiva/instagram-insights"

import { gate } from "../_gate"
import { Chip } from "../_ui"
import { day, when } from "../_format"
import { CheckAccess, GetIdeas, RefreshNumbers } from "./controls"

export const dynamic = "force-dynamic"

/**
 * Our own Instagram numbers (from Meta's insights API), AI content ideas built from comments, our
 * numbers and the competitor watchlist, and the API access check that says what Meta allows.
 * Numbers refresh nightly at 9:20 AM and on "Refresh numbers".
 */

const n = (v: number | null | undefined) => (typeof v === "number" ? v.toLocaleString("en-IN") : "—")
const pct = (v: number | null) => (v == null || !isFinite(v) ? "—" : `${(v * 100).toFixed(1)}%`)

const TOTAL_CARDS: Array<{ key: string; label: string; hint: string }> = [
  { key: "views", label: "Views", hint: "Times your content was played or seen" },
  { key: "reach", label: "Accounts reached", hint: "Unique accounts that saw anything" },
  { key: "accounts_engaged", label: "Accounts engaged", hint: "Liked, commented, saved, shared or replied" },
  { key: "total_interactions", label: "Interactions", hint: "All likes, comments, saves, shares, replies" },
  { key: "shares", label: "Shares", hint: "The strongest reach signal" },
  { key: "saves", label: "Saves", hint: "People keeping it for later" },
  { key: "follows_and_unfollows", label: "Follows", hint: "Net new followers in the period" },
  { key: "profile_links_taps", label: "Link taps", hint: "Taps on the links in your profile" },
]

function Change({ now, before }: { now: number | null | undefined; before: number | null | undefined }) {
  if (typeof now !== "number" || typeof before !== "number" || before === 0) return null
  const c = (now - before) / before
  return (
    <span className={`text-[11px] font-semibold ${c >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
      {c >= 0 ? "▲" : "▼"} {Math.abs(c * 100).toFixed(0)}%
    </span>
  )
}

/** Meta reports online followers by hour in Pacific time; shown here in IST. */
function pacificToIst(hour: number): number {
  const now = new Date()
  const la = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", timeZoneName: "shortOffset" })
    .formatToParts(now)
    .find((p) => p.type === "timeZoneName")?.value
  const m = la?.match(/GMT([+-]\d+)/)
  const laOffset = m ? Number(m[1]) * 60 : -480
  const minutes = (hour * 60 - laOffset + 330 + 24 * 60) % (24 * 60)
  return minutes / 60
}

const hourLabel = (h: number) => {
  const whole = Math.floor(h)
  const mins = Math.round((h - whole) * 60)
  const suffix = whole < 12 ? "AM" : "PM"
  const h12 = whole % 12 === 0 ? 12 : whole % 12
  return `${h12}${mins ? `:${String(mins).padStart(2, "0")}` : ""} ${suffix}`
}

const SORTS: Record<string, { label: string; value: (r: ReelRow) => number }> = {
  views: { label: "Views", value: (r) => r.metrics.views ?? -1 },
  shares: { label: "Shares", value: (r) => r.metrics.shares ?? -1 },
  saved: { label: "Saves", value: (r) => r.metrics.saved ?? -1 },
  watch: { label: "Avg watch", value: (r) => r.metrics.ig_reels_avg_watch_time ?? -1 },
  comments: { label: "Comments", value: (r) => r.comments ?? -1 },
  newest: { label: "Newest", value: (r) => (r.postedAt ? Date.parse(r.postedAt) : 0) },
}

const keepRate = (r: ReelRow) => {
  const reach = r.metrics.reach
  if (!reach) return null
  return ((r.metrics.saved ?? 0) + (r.metrics.shares ?? 0)) / reach
}

export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const g = await gate()
  if ("screen" in g) return g.screen
  const { account } = g
  if (!(await insightsReady())) {
    return (
      <div className="p-6 text-xs text-slate-600">
        The Insights tables are not in this database yet. They arrive with backend migration 1729600000000-MetaInsights, which runs on the next backend deploy.
      </div>
    )
  }
  const sortKey = (await searchParams).sort ?? "views"
  const sort = SORTS[sortKey] ?? SORTS.views
  const data = await loadInsights(account.id)
  const cur = data.totals?.body.current ?? ({} as Totals)
  const prev = data.totals?.body.previous ?? ({} as Totals)
  const reels = [...data.reels].sort((a, b) => sort.value(b) - sort.value(a))
  const withViews = data.reels.filter((r) => typeof r.metrics.views === "number")
  const medianViews = withViews.length ? [...withViews].map((r) => r.metrics.views!).sort((a, b) => a - b)[Math.floor(withViews.length / 2)] : null
  const peakReach = Math.max(1, ...data.days.map((d) => d.reach ?? 0))
  const followersNow = [...data.days].reverse().find((d) => d.followers != null)?.followers ?? null
  const newFollowers30 = data.days.reduce((s, d) => s + (d.newFollowers ?? 0), 0)
  const online = data.audience?.body.onlineByPacificHour
  const bestHours = online
    ? online
        .map((v, h) => ({ v, ist: pacificToIst(h) }))
        .sort((a, b) => b.v - a.v)
        .slice(0, 3)
        .sort((a, b) => a.ist - b.ist)
    : []
  const ideas = data.ideas?.body
  const ideasRunning = data.ideasRunning

  return (
    <div className="space-y-8 p-6">
      {/* ── Refresh ─────────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-xs text-slate-500">
          Your numbers from Instagram, refreshed every morning at 9:20 AM.{" "}
          {data.reels[0]?.fetchedAt ? `Last loaded ${when(data.reels[0].fetchedAt)}.` : "Not loaded yet — press Refresh numbers."}
        </p>
        <RefreshNumbers accountId={account.id} />
      </div>

      {/* ── Last 28 days ─────────────────────────────────────────────────────────── */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Last 28 days</h2>
        {data.totals ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {TOTAL_CARDS.filter((c) => c.key in cur).map((c) => (
              <div key={c.key} className="rounded-xl border border-slate-200 bg-white p-4" title={c.hint}>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{c.label}</p>
                <p className="mt-1 flex items-baseline gap-2 text-2xl font-bold tabular-nums text-slate-900">
                  {n(cur[c.key])} <Change now={cur[c.key]} before={prev[c.key]} />
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">previous 28 days: {n(prev[c.key])}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No totals yet.</p>
        )}
        {data.days.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700">Accounts reached per day</p>
              <p className="text-[11px] text-slate-500">
                {followersNow != null ? `${n(followersNow)} followers now` : ""}
                {newFollowers30 ? ` · ${n(newFollowers30)} new in 30 days` : ""}
              </p>
            </div>
            <div className="mt-3 flex h-28 items-end gap-[3px]" role="img" aria-label="Daily reach, last 30 days">
              {data.days.map((d) => (
                <div
                  key={d.day}
                  title={`${day(d.day)}: ${n(d.reach)} reached${d.newFollowers != null ? `, ${d.newFollowers} new followers` : ""}`}
                  className="flex-1 rounded-t bg-slate-800/80 hover:bg-slate-900"
                  style={{ height: `${Math.max(2, ((d.reach ?? 0) / peakReach) * 100)}%` }}
                />
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-400">
              <span>{day(data.days[0].day)}</span>
              <span>{day(data.days[data.days.length - 1].day)}</span>
            </div>
          </div>
        )}
      </section>

      {/* ── Posts ────────────────────────────────────────────────────────────────── */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Your last {data.reels.length} posts</h2>
          <nav className="flex flex-wrap gap-1 text-[11px]" aria-label="Sort posts">
            Sort by:
            {Object.entries(SORTS).map(([k, s]) => (
              <Link
                key={k}
                href={`?sort=${k}`}
                className={`rounded px-1.5 font-semibold ${k === sortKey || (!SORTS[sortKey] && k === "views") ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"}`}
              >
                {s.label}
              </Link>
            ))}
          </nav>
        </div>
        <p className="text-[11px] text-slate-500">
          “Kept” = (saves + shares) ÷ accounts reached — the share of viewers who found it worth keeping or sending on, which is what
          Instagram rewards with more reach.{medianViews != null ? ` Your typical post gets ${n(medianViews)} views; green = twice that.` : ""}
        </p>
        {reels.length === 0 ? (
          <p className="text-xs text-slate-500">No post numbers yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[860px] text-xs">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Post</th>
                  <th className="px-3 py-2 text-right">Views</th>
                  <th className="px-3 py-2 text-right">Reached</th>
                  <th className="px-3 py-2 text-right">Avg watch</th>
                  <th className="px-3 py-2 text-right">Shares</th>
                  <th className="px-3 py-2 text-right">Saves</th>
                  <th className="px-3 py-2 text-right">Likes</th>
                  <th className="px-3 py-2 text-right">Comments</th>
                  <th className="px-3 py-2 text-right">Kept</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {reels.map((r) => {
                  const hot = medianViews && (r.metrics.views ?? 0) >= medianViews * 2
                  return (
                    <tr key={r.mediaId} className={hot ? "bg-emerald-50/60" : undefined}>
                      <td className="px-3 py-2">
                        <a href={r.permalink ?? undefined} target="_blank" rel="noreferrer" className="flex max-w-sm items-center gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {r.thumbnail ? <img src={r.thumbnail} alt="" className="h-10 w-7 shrink-0 rounded object-cover" /> : <span className="h-10 w-7 shrink-0 rounded bg-slate-100" />}
                          <span className="min-w-0">
                            <span className="line-clamp-1 text-slate-800">{r.caption || "No caption"}</span>
                            <span className="text-[10px] text-slate-400">
                              {r.productType === "REELS" ? "Reel" : r.mediaType === "CAROUSEL_ALBUM" ? "Carousel" : "Post"} · {when(r.postedAt)}
                              {r.error ? " · Meta gave no numbers for this post" : ""}
                            </span>
                          </span>
                        </a>
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">{n(r.metrics.views)}</td>
                      <td className="px-3 py-2 text-right">{n(r.metrics.reach)}</td>
                      <td className="px-3 py-2 text-right">
                        {typeof r.metrics.ig_reels_avg_watch_time === "number" ? `${(r.metrics.ig_reels_avg_watch_time / 1000).toFixed(1)}s` : "—"}
                      </td>
                      <td className="px-3 py-2 text-right">{n(r.metrics.shares)}</td>
                      <td className="px-3 py-2 text-right">{n(r.metrics.saved)}</td>
                      <td className="px-3 py-2 text-right">{n(r.likes ?? r.metrics.likes)}</td>
                      <td className="px-3 py-2 text-right">{n(r.comments ?? r.metrics.comments)}</td>
                      <td className="px-3 py-2 text-right">{pct(keepRate(r))}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Audience ─────────────────────────────────────────────────────────────── */}
      {data.audience && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Who follows you</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {bestHours.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Best times to post (IST)</p>
                <p className="mt-2 text-lg font-bold text-slate-900">{bestHours.map((b) => hourLabel(b.ist)).join(" · ")}</p>
                <p className="mt-1 text-[11px] text-slate-500">The hours most of your followers are online. Post 30–60 minutes before.</p>
              </div>
            )}
            {(["city", "age", "gender"] as const).map((k) =>
              data.audience!.body[k]?.length ? (
                <div key={k} className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{k === "city" ? "Top cities" : k === "age" ? "Age" : "Gender"}</p>
                  <ul className="mt-2 space-y-1">
                    {data.audience!.body[k]!.slice(0, 6).map((s) => {
                      const total = data.audience!.body[k]!.reduce((t, x) => t + x.value, 0)
                      return (
                        <li key={s.key} className="flex justify-between gap-2 text-xs">
                          <span className="truncate text-slate-700">{k === "gender" ? ({ F: "Women", M: "Men", U: "Not given" } as Record<string, string>)[s.key] ?? s.key : s.key}</span>
                          <span className="tabular-nums text-slate-500">{total ? `${Math.round((s.value / total) * 100)}%` : n(s.value)}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : null
            )}
          </div>
        </section>
      )}

      {/* ── Content ideas ────────────────────────────────────────────────────────── */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">What to make next</h2>
            <p className="text-[11px] text-slate-500">
              Claude reads what people ask in your comments, which of your posts did best, and what works for the accounts on the{" "}
              <Link href="/pranajiva/instagram/competitors" className="underline">
                Competitors
              </Link>{" "}
              list. Refresh the numbers first. One run costs a few rupees of AI.
            </p>
          </div>
          <GetIdeas accountId={account.id} running={ideasRunning} />
        </div>
        {!ideas ? (
          <p className="text-xs text-slate-500">No ideas yet.</p>
        ) : ideasRunning ? (
          <p className="text-xs text-slate-600">Preparing — started {when(ideas.startedAt)}. Refresh the page in a couple of minutes.</p>
        ) : ideas.status !== "done" ? (
          <p className="text-xs text-rose-700">The last run failed: {ideas.error ?? "it did not finish"}. Try again.</p>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] text-slate-400">
                {when(ideas.finishedAt)} · read {n(ideas.inputs?.comments)} comments, {n(ideas.inputs?.posts)} of your posts, {n(ideas.inputs?.competitorPosts)} competitor posts
              </p>
              <p className="mt-2 text-sm leading-relaxed text-slate-800">{ideas.summary}</p>
            </div>

            {!!ideas.next_reels?.length && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Next reels, best first</h3>
                <ol className="grid gap-3 md:grid-cols-2">
                  {ideas.next_reels.map((r, i) => (
                    <li key={i} className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-sm font-bold text-slate-900">{r.title}</p>
                      <p className="mt-1 text-xs italic text-slate-700">“{r.hook}”</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Chip>{r.format}</Chip>
                        <Chip tone="bg-sky-100 text-sky-800">{r.cta}</Chip>
                      </div>
                      <p className="mt-2 text-[11px] text-slate-500">{r.why}</p>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {!!ideas.audience_asks?.length && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">What people are asking for</h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full min-w-[640px] text-xs">
                    <tbody className="divide-y divide-slate-100">
                      {ideas.audience_asks.map((a, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 align-top font-semibold text-slate-900">{a.topic}</td>
                          <td className="px-3 py-2 align-top tabular-nums text-slate-500">~{a.approx_mentions}</td>
                          <td className="px-3 py-2 align-top text-slate-600">{a.sample_comments.map((c) => `“${c}”`).join("  ")}</td>
                          <td className="px-3 py-2 align-top text-slate-800">{a.reel_idea}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              {[
                { title: "What works for us", items: ideas.what_works_for_us ?? [] },
                { title: "What underperforms", items: ideas.what_underperforms ?? [] },
              ].map((block) =>
                block.items.length ? (
                  <div key={block.title} className="rounded-xl border border-slate-200 bg-white p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{block.title}</h3>
                    <ul className="mt-2 space-y-2">
                      {block.items.map((f, i) => (
                        <li key={i} className="text-xs">
                          <p className="font-semibold text-slate-800">{f.finding}</p>
                          <p className="text-[11px] text-slate-500">{f.evidence}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null
              )}
            </div>

            {!!ideas.competitor_patterns?.length && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">From competitors</h3>
                <ul className="mt-2 space-y-3">
                  {ideas.competitor_patterns.map((f, i) => (
                    <li key={i} className="text-xs">
                      <p className="font-semibold text-slate-800">{f.finding}</p>
                      <p className="text-[11px] text-slate-500">{f.evidence}</p>
                      <p className="mt-0.5 text-slate-700">For us: {f.how_we_adapt}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!!ideas.data_gaps?.length && (
              <p className="text-[11px] text-slate-500">Thin data: {ideas.data_gaps.join(" · ")}</p>
            )}
          </div>
        )}
      </section>

      {/* ── API access ───────────────────────────────────────────────────────────── */}
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">What Meta lets us read</h2>
          <p className="text-[11px] text-slate-500">
            Asks Meta for each kind of data with the stored token and shows exactly what it answered. Read-only; the token is never shown.
          </p>
        </div>
        <CheckAccess accountId={account.id} />
        {data.access ? (
          <div className="space-y-3">
            {data.access.body.needs.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                <p className="font-bold">Still needed</p>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {data.access.body.needs.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[720px] text-xs">
                <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Check</th>
                    <th className="px-3 py-2">Result</th>
                    <th className="px-3 py-2">Meta&apos;s answer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.access.body.checks.map((c) => (
                    <tr key={c.key}>
                      <td className="px-3 py-2 align-top font-semibold text-slate-800">{c.label}</td>
                      <td className="px-3 py-2 align-top">
                        <Chip tone={c.ok ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}>{c.ok ? "Works" : "Refused"}</Chip>
                      </td>
                      <td className="px-3 py-2 align-top text-slate-600">
                        {c.detail}
                        {c.error && (
                          <span className="mt-0.5 block text-[11px] text-slate-400">
                            Meta error {c.error.code ?? "?"}
                            {c.error.subcode ? `/${c.error.subcode}` : ""}: {c.error.message}
                          </span>
                        )}
                        {!c.ok && c.needs && <span className="mt-0.5 block text-[11px] font-semibold text-amber-800">{c.needs}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-400">
              Checked {when(data.access.at)} · {data.access.body.tokenType ?? "?"} token for {data.access.body.appName ?? "the app"} · permissions:{" "}
              {data.access.body.scopes.join(", ") || "not readable"}
            </p>
          </div>
        ) : (
          <p className="text-xs text-slate-500">Not checked yet.</p>
        )}
      </section>
    </div>
  )
}
