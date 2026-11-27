import { insightsReady, loadCompetitors, loadOwnBenchmark, type CompetitorPost } from "@/lib/pranajiva/instagram-insights"

import { gate } from "../_gate"
import { Chip } from "../_ui"
import { when } from "../_format"
import { AddCompetitor, RefreshCompetitors, RemoveCompetitor } from "./controls"

export const dynamic = "force-dynamic"

/**
 * Public business and creator accounts we watch, read through Meta's Business Discovery API.
 * Meta shares followers and each post's likes and comments — never another account's reach, views
 * or watch time — so the comparison is engagement relative to audience size.
 */

const n = (v: number | null | undefined) => (typeof v === "number" ? v.toLocaleString("en-IN") : "—")
const DAY = 86_400_000

interface Row {
  key: string
  label: string
  followers: number | null
  postsPerWeek: number | null
  reelShare: number | null
  avgLikes: number | null
  avgComments: number | null
  rate: number | null
  top: CompetitorPost | null
}

/** The same yardstick for us and for them: their last 30 days of posts (or the last 12 if fewer). */
function summarise(key: string, label: string, followers: number | null, all: CompetitorPost[]): Row {
  const month = all.filter((p) => p.postedAt && Date.now() - Date.parse(p.postedAt) < 30 * DAY)
  const posts = month.length >= 3 ? month : all.slice(0, 12)
  const eng = (p: CompetitorPost) => (p.likes ?? 0) + (p.comments ?? 0)
  const avg = (f: (p: CompetitorPost) => number | null) => {
    const v = posts.map(f).filter((x): x is number => typeof x === "number")
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
  }
  const avgEng = avg((p) => (p.likes == null && p.comments == null ? null : eng(p)))
  return {
    key,
    label,
    followers,
    postsPerWeek: month.length ? (month.length / 30) * 7 : null,
    reelShare: posts.length ? posts.filter((p) => p.productType === "REELS").length / posts.length : null,
    avgLikes: avg((p) => p.likes),
    avgComments: avg((p) => p.comments),
    rate: followers && avgEng != null ? avgEng / followers : null,
    top: [...posts].sort((a, b) => eng(b) - eng(a))[0] ?? null,
  }
}

export default async function CompetitorsPage() {
  const g = await gate()
  if ("screen" in g) return g.screen
  const { account } = g
  if (!(await insightsReady())) {
    return (
      <div className="p-6 text-xs text-slate-600">
        The competitor tables are not in this database yet. They arrive with backend migration 1729600000000-MetaInsights, which runs on the next backend deploy.
      </div>
    )
  }
  const [list, own] = await Promise.all([loadCompetitors(account.id), loadOwnBenchmark(account.id)])
  const rows = [
    summarise("us", `@${account.username} (us)`, own.followers, own.posts),
    ...list.map((c) => summarise(c.id, `@${c.username}`, c.followers, c.posts)),
  ]
  const best = Math.max(0, ...rows.map((r) => r.rate ?? 0))

  /* Their standout posts: engagement well above their own normal, last 60 days. */
  const standouts = list
    .flatMap((c) => {
      const recent = c.posts.filter((p) => p.postedAt && Date.now() - Date.parse(p.postedAt) < 60 * DAY)
      const eng = (p: CompetitorPost) => (p.likes ?? 0) + (p.comments ?? 0)
      const sorted = [...recent].map(eng).sort((a, b) => a - b)
      const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0
      return recent.map((p) => ({ c, p, lift: median ? eng(p) / median : 0 }))
    })
    .filter((x) => x.lift >= 2)
    .sort((a, b) => b.lift - a.lift)
    .slice(0, 12)

  return (
    <div className="space-y-8 p-6">
      <section className="space-y-3">
        <p className="max-w-3xl text-xs text-slate-500">
          Add public <b>business or creator</b> accounts in your space. Meta shares their followers and each post&apos;s likes and comments
          (not their views, reach or watch time), refreshed every morning. Personal and private accounts cannot be read. Up to 30 accounts.
        </p>
        <AddCompetitor accountId={account.id} />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900">How we compare (last 30 days)</h2>
          {list.length > 0 && <RefreshCompetitors accountId={account.id} />}
        </div>
        <p className="text-[11px] text-slate-500">
          Engagement = average (likes + comments) per post ÷ followers. It is the fairest way to compare a small account with a big one.
          {own.followers == null ? " Our row fills in after “Refresh numbers” on the Insights tab." : ""}
        </p>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[900px] text-xs">
            <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Account</th>
                <th className="px-3 py-2 text-right">Followers</th>
                <th className="px-3 py-2 text-right">Posts / week</th>
                <th className="px-3 py-2 text-right">Reels</th>
                <th className="px-3 py-2 text-right">Avg likes</th>
                <th className="px-3 py-2 text-right">Avg comments</th>
                <th className="px-3 py-2 text-right">Engagement</th>
                <th className="px-3 py-2">Their best post</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {rows.map((r) => {
                const c = list.find((x) => x.id === r.key)
                return (
                  <tr key={r.key} className={r.key === "us" ? "bg-sky-50/60" : undefined}>
                    <td className="px-3 py-2 align-top">
                      {c ? (
                        <a href={`https://www.instagram.com/${c.username}/`} target="_blank" rel="noreferrer" className="font-semibold text-slate-900 hover:underline">
                          {r.label}
                        </a>
                      ) : (
                        <span className="font-semibold text-slate-900">{r.label}</span>
                      )}
                      {c?.note && <span className="block text-[11px] text-slate-500">{c.note}</span>}
                      {c?.lastError && <span className="block text-[11px] text-rose-700">{c.lastError}</span>}
                      {c?.lastFetchedAt && <span className="block text-[10px] text-slate-400">Read {when(c.lastFetchedAt)}</span>}
                    </td>
                    <td className="px-3 py-2 text-right align-top">{n(r.followers)}</td>
                    <td className="px-3 py-2 text-right align-top">{r.postsPerWeek == null ? "—" : r.postsPerWeek.toFixed(1)}</td>
                    <td className="px-3 py-2 text-right align-top">{r.reelShare == null ? "—" : `${Math.round(r.reelShare * 100)}%`}</td>
                    <td className="px-3 py-2 text-right align-top">{r.avgLikes == null ? "hidden" : n(Math.round(r.avgLikes))}</td>
                    <td className="px-3 py-2 text-right align-top">{n(r.avgComments == null ? null : Math.round(r.avgComments))}</td>
                    <td className="px-3 py-2 text-right align-top">
                      {r.rate == null ? (
                        "—"
                      ) : (
                        <Chip tone={r.rate === best && best > 0 ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}>{(r.rate * 100).toFixed(2)}%</Chip>
                      )}
                    </td>
                    <td className="max-w-xs px-3 py-2 align-top">
                      {r.top ? (
                        <a href={r.top.permalink ?? undefined} target="_blank" rel="noreferrer" className="block hover:underline">
                          <span className="line-clamp-2 text-slate-700">{r.top.caption || "No caption"}</span>
                          <span className="text-[10px] text-slate-400">
                            {n(r.top.likes)} likes · {n(r.top.comments)} comments{r.top.views != null ? ` · ${n(r.top.views)} views` : ""}
                          </span>
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2 text-right align-top">{c && <RemoveCompetitor accountId={account.id} competitorId={c.id} username={c.username} />}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Their standout posts, last 60 days</h2>
        <p className="text-[11px] text-slate-500">
          Posts that got at least twice their account&apos;s usual engagement. Look at the topic, the first line and the format — not to
          copy, but to see what this audience responds to. The “What to make next” ideas on the Insights tab use these too.
        </p>
        {standouts.length === 0 ? (
          <p className="text-xs text-slate-500">{list.length ? "Nothing stands out yet." : "Add accounts to see their standout posts."}</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {standouts.map(({ c, p, lift }) => (
              <a key={p.mediaId} href={p.permalink ?? undefined} target="_blank" rel="noreferrer" className="block rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-300">
                <div className="flex flex-wrap items-center gap-1">
                  <Chip>@{c.username}</Chip>
                  <Chip tone="bg-emerald-100 text-emerald-800">{lift.toFixed(1)}× their usual</Chip>
                  <span className="text-[10px] text-slate-400">
                    {p.productType === "REELS" ? "Reel" : p.mediaType === "CAROUSEL_ALBUM" ? "Carousel" : "Post"} · {when(p.postedAt)}
                  </span>
                </div>
                <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-xs text-slate-700">{p.caption || "No caption"}</p>
                <p className="mt-2 text-[11px] tabular-nums text-slate-500">
                  {n(p.likes)} likes · {n(p.comments)} comments{p.views != null ? ` · ${n(p.views)} views` : ""}
                </p>
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
