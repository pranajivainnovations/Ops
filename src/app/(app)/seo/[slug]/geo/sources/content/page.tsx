import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../../ui"
import { geoDistribution } from "../../authority-actions"
import { AcceptSuggestion, LinkAsset, ProposeIdea, Unlink } from "../../authority-controls"
import type { ContentAsset } from "../../authority-types"
import { Chip, SafeLink } from "../../intel-ui"
import { GeoNav } from "../../ui"
import { SourcesTabs } from "../tabs"

export const dynamic = "force-dynamic"

/**
 * Sprint 5C — content distribution. PranaJiva's published content (imported Instagram and Facebook
 * posts, Knowledge articles, YouTube/LinkedIn entries of the register) linked to the questions,
 * Research topics, pages and products it is about. Stats are read where they already live, per
 * platform, with their date; nothing is added up across platforms. Nothing is posted from here.
 */

const PLATFORM: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", linkedin: "LinkedIn", cms: "Knowledge article" }
const SCRIPT: Record<string, string> = { latin: "Latin script", devanagari: "Devanagari", mixed: "Latin + Devanagari", unknown: "—" }
const OWN: Record<string, string> = { official: "PranaJiva's own", independent: "Independent", paid: "Sponsored / affiliate / gifted", partner: "Partner", commercial: "Commercial", unrelated: "Same name, other organisation", unknown: "Not decided" }
const IDEA: Record<string, string> = { video_for_article: "Article, no video", article_for_video: "Video, no article", map_first: "Nothing linked yet" }
const fmt = (n: number) => n.toLocaleString("en-IN")

function Stats({ a }: { a: ContentAsset }) {
  if (!a.stats.length) return <span className="text-slate-400">{a.statsNote ?? "—"}</span>
  const pick = ["views", "reach", "likes", "comments", "saved", "shares"]
  return (
    <span title={a.stats.map((s) => `${s.label}: ${fmt(s.value)}`).join("\n")}>
      {a.stats
        .filter((s) => pick.includes(s.key))
        .sort((x, y) => pick.indexOf(x.key) - pick.indexOf(y.key))
        .map((s) => `${s.key} ${fmt(s.value)}`)
        .join(" · ")}
      {a.statsAt && <span className="block text-[10px] text-slate-400">as of {when(a.statsAt)}</span>}
    </span>
  )
}

export default async function ContentPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ platform?: string; linked?: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const { platform, linked } = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const res = await geoDistribution(site.id)
  const d = res.data
  const questions = (d?.questions ?? []).map((q) => ({ key: q.key, text: q.text }))
  const assets = (d?.assets ?? []).filter((a) => (!platform || a.platform === platform) && (linked === "no" ? a.links.length === 0 : linked === "yes" ? a.links.length > 0 : true))

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="sources" />
      <SourcesTabs base={base} active="content" />
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      {d && (
        <>
          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Platforms</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-xs">
                <tbody className="divide-y divide-slate-100 align-top">
                  {d.platforms.map((p) => (
                    <tr key={p.platform}>
                      <td className="py-1.5 pr-3 font-semibold">
                        <a href={`?platform=${p.platform}`} className="underline">
                          {PLATFORM[p.platform] ?? p.platform}
                        </a>
                      </td>
                      <td className="py-1.5 pr-3 tabular-nums">{p.items} item{p.items === 1 ? "" : "s"}</td>
                      <td className="py-1.5 pr-3">{p.connected ? <Chip tone="emerald">imported</Chip> : <Chip tone="slate">manual / not connected</Chip>}</td>
                      <td className="py-1.5 pr-3">{p.statsAvailable ? "stats imported" : <span className="text-slate-400">stats not available</span>}</td>
                      <td className="py-1.5 pr-3 text-[11px] text-slate-500">{p.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {d.followers.length > 0 && (
              <p className="text-[11px] text-slate-600">
                Followers: {d.followers.map((f) => `${PLATFORM[f.platform] ?? f.platform} ${f.followers != null ? fmt(f.followers) : "n/a"} (${f.day})`).join(" · ")}. Each platform counts its own followers; they are not added together.
              </p>
            )}
            {d.unavailable.map((u) => (
              <p key={u.source} className="text-[11px] text-amber-700">
                {u.source === "cms" ? "Knowledge articles could not be read" : u.source}: {u.reason} — shown as unavailable, not as none.
              </p>
            ))}
            <p className="text-[11px] text-slate-500">
              {d.totals.assets} items, {d.totals.linked} linked to something ({d.totals.links} links). A social view is not an AI citation, and not every post is indexed by search engines.
            </p>
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Questions and what is linked to them</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-xs">
                <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-1 pr-3">Question</th>
                    <th className="py-1 pr-3">Articles</th>
                    <th className="py-1 pr-3">Own videos</th>
                    <th className="py-1 pr-3">Posts</th>
                    <th className="py-1 pr-3">Independent</th>
                    <th className="py-1 pr-3">Idea</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 align-top tabular-nums">
                  {d.questions
                    .filter((q) => !q.branded)
                    .map((q) => {
                      const idea = d.ideas.find((i) => i.promptKey === q.key)
                      return (
                        <tr key={q.key}>
                          <td className="py-1.5 pr-3">
                            <b>{q.key}</b> <span className="text-slate-600">{q.text}</span>
                            {q.page && (
                              <div className="text-[11px]">
                                <SafeLink href={q.page}>{q.page.replace(/^https?:\/\/[^/]+/, "")}</SafeLink>
                              </div>
                            )}
                          </td>
                          <td className="py-1.5 pr-3">{q.counts.articles || "—"}</td>
                          <td className="py-1.5 pr-3">{q.counts.videos || "—"}</td>
                          <td className="py-1.5 pr-3">{q.counts.posts || "—"}</td>
                          <td className="py-1.5 pr-3">{q.counts.independent || "—"}</td>
                          <td className="py-1.5 pr-3 text-[11px]">
                            {idea ? (
                              <>
                                <Chip tone={idea.kind === "map_first" ? "slate" : "amber"}>{IDEA[idea.kind]}</Chip>
                                {idea.kind !== "map_first" && (
                                  <div className="mt-1">
                                    <ProposeIdea siteId={site.id} base={base} idea={idea} />
                                  </div>
                                )}
                              </>
                            ) : (
                              <Chip tone="emerald">article and video</Chip>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500">
              Map existing content first. An idea becomes a proposed improvement only when someone proposes it; health statements need review, and no treatment promises. Publishing stays manual, through
              the usual channels.
            </p>
          </section>

          {d.linkSuggestions.length > 0 && (
            <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-xs font-bold text-slate-900">Suggested links ({d.linkSuggestions.length})</h3>
              <p className="text-[11px] text-slate-500">Content and a question share distinctive words. A hint only — check that the content really answers the question before linking.</p>
              <ul className="space-y-1 text-[11px]">
                {d.linkSuggestions.map((s) => (
                  <li key={`${s.assetKey}-${s.promptKey}`} className="flex flex-wrap items-center gap-2">
                    <span className="max-w-xl truncate text-slate-700">{s.assetTitle}</span>
                    <span className="text-slate-500">shares “{s.shared.join(", ")}” with {s.promptKey}</span>
                    <AcceptSuggestion siteId={site.id} assetKind={s.assetKind} assetKey={s.assetKey} promptKey={s.promptKey} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900">
                Content ({assets.length}){platform ? ` — ${PLATFORM[platform] ?? platform}` : ""}
              </h3>
              <div className="flex gap-3 text-[11px]">
                <Link href={`${base}/geo/sources/content`} className="underline">
                  All
                </Link>
                <a href={`?linked=no${platform ? `&platform=${platform}` : ""}`} className="underline">
                  Not linked yet
                </a>
                <a href={`?linked=yes${platform ? `&platform=${platform}` : ""}`} className="underline">
                  Linked
                </a>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-xs">
                <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-1 pr-3">Content</th>
                    <th className="py-1 pr-3">Platform · format</th>
                    <th className="py-1 pr-3">Published</th>
                    <th className="py-1 pr-3">Stats (this platform&apos;s definitions)</th>
                    <th className="py-1 pr-3">About</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 align-top">
                  {assets.slice(0, 200).map((a) => (
                    <tr key={`${a.kind}-${a.key}`}>
                      <td className="max-w-md py-2 pr-3">
                        <div className="line-clamp-2 text-slate-800">{a.title}</div>
                        <div className="text-[11px]">
                          <SafeLink href={a.url}>{a.url ? "open" : "no public link"}</SafeLink>
                          <span className="text-slate-400"> · {SCRIPT[a.script] ?? a.script.replace("language:", "")}</span>
                          <span className="text-slate-400"> · {OWN[a.ownership] ?? a.ownership}</span>
                        </div>
                      </td>
                      <td className="py-2 pr-3 text-[11px]">
                        {PLATFORM[a.platform] ?? a.platform} · {a.format}
                      </td>
                      <td className="py-2 pr-3 text-[11px] text-slate-600">{a.publishedAt ? when(a.publishedAt) : "—"}</td>
                      <td className="py-2 pr-3 text-[11px]">
                        <Stats a={a} />
                      </td>
                      <td className="py-2 pr-3 text-[11px]">
                        <ul className="space-y-0.5">
                          {a.links.map((l) => (
                            <li key={l.id}>
                              <span className="text-slate-500">{l.targetKind}:</span> {l.targetKind === "question" ? l.targetKey : l.targetLabel ?? l.targetKey}
                              <Unlink siteId={site.id} linkId={l.id} />
                            </li>
                          ))}
                        </ul>
                        <LinkAsset siteId={site.id} assetKind={a.kind} assetKey={a.key} questions={questions} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {assets.length > 200 && <p className="text-[11px] text-slate-500">Showing the newest 200; filter by platform to see the rest.</p>}
            <p className="text-[11px] text-slate-500">
              YouTube and LinkedIn videos are added in{" "}
              <Link href={`${base}/geo/sources/presence/new?channel=youtube`} className="underline">
                External presence
              </Link>{" "}
              as “content” entries (public link only — no connection, so no stats).
            </p>
          </section>
        </>
      )}
    </div>
  )
}
