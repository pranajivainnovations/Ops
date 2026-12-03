import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadKnowledgeBase } from "@/lib/pranajiva/knowledge-base"
import type { TopicRow } from "@/lib/pranajiva/parse"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { geoOpportunities } from "../intel-actions"
import { Chip } from "../intel-ui"
import { geoCoverage } from "../report-actions"
import type { CoverageClass, QuestionCoverage } from "../report-types"
import { GeoNav } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Topics (Sprint 3C): for each benchmark question, what the engines searched for, which Google/Bing
 * queries point to it, the best existing page and what is missing — linked to the existing
 * Opportunities and to the research topics already in Content Topics (the 432, consumer-relevant
 * only). Nothing here creates pages or content; gaps are proposals in Opportunities.
 */

const CLASS: Record<CoverageClass, [string, "emerald" | "amber" | "rose" | "slate" | "sky", string]> = {
  covered: ["Covered", "emerald", "A good, indexed page, and AI answers cite pranajiva.in for this question."],
  authority_gap: ["Authority gap", "amber", "A good, indexed page exists, yet no engine cites the site for this question. Content alone may not be the issue."],
  indexing_issue: ["Indexing issue", "rose", "The best page cannot be found: not 200, noindex, outside the sitemap, or not indexed by Google."],
  unverified_match: ["Unverified match", "sky", "Only a weak match: decide whether the page really answers the question."],
  missing_information: ["Missing information", "slate", "No existing page answers this question."],
}
const INTENT: Record<QuestionCoverage["intent"], string> = {
  brand: "Brand",
  product_purchase: "Product purchase",
  ingredient_comparison: "Ingredient comparison",
  ritual: "Ritual",
  corporate_workshop: "Corporate workshop",
  gifting: "Gifting",
}

const STOP = new Set(
  "a an the and or of for to in on at by with from is are be can how what which where who why do does it this that your you my i about into than their them our use used using traditional ayurvedic ayurveda herbal brand brands indian india product products offer buy difference between".split(
    " "
  )
)
const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w))
  )

/** Research topics sharing the question's rarer words (title counts double). Consumer-relevant topics only. */
function relatedTopics(q: QuestionCoverage, topics: TopicRow[]): TopicRow[] {
  const consumer = topics.filter((t) => (t.consumerRelevant ?? "").trim().toUpperCase().startsWith("Y"))
  const tw = consumer.map((t) => ({ t, title: words(t.title), desc: words(t.description ?? "") }))
  const df = new Map<string, number>()
  for (const x of tw) for (const w of new Set([...x.title, ...x.desc])) df.set(w, (df.get(w) ?? 0) + 1)
  const qw = words([q.text, ...q.observed.flatMap((o) => o.queries), ...q.search.map((s) => s.query)].join(" "))
  return tw
    .map((x) => {
      const shared = [...qw].filter((w) => x.title.has(w) || x.desc.has(w))
      const score = shared.reduce((n, w) => n + (x.title.has(w) ? 2 : 1) * Math.log(1 + consumer.length / (df.get(w) ?? 1)), 0)
      const rare = shared.some((w) => (df.get(w) ?? 0) <= 5)
      return { t: x.t, score, ok: shared.length >= 2 || rare }
    })
    .filter((x) => x.ok && x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.t)
}

function Observed({ q }: { q: QuestionCoverage }) {
  return (
    <ul className="space-y-0.5 text-[11px] text-slate-600">
      {q.observed.map((o) => (
        <li key={o.provider}>
          <b className="text-slate-700">{o.provider}:</b>{" "}
          {o.status === "na" ? (
            <span className="text-slate-400">N/A — answered before searches were recorded</span>
          ) : o.status === "not_reported" ? (
            <span className="text-slate-400">not reported by the engine</span>
          ) : o.queries.length ? (
            o.queries.map((s) => (
              <span key={s} className="mr-1.5 inline-block rounded bg-slate-100 px-1.5 py-0.5">
                {s}
              </span>
            ))
          ) : (
            "no searches"
          )}
        </li>
      ))}
    </ul>
  )
}

export default async function GeoTopicsPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const [cov, opps, kb] = await Promise.all([geoCoverage(site.id), geoOpportunities(site.id), loadKnowledgeBase().catch(() => null)])
  const topics = kb?.topics?.topics ?? null
  const tasksFor = (key: string) => (opps.opportunities ?? []).filter((o) => o.current && o.promptKeys.includes(key) && !o.ruleKey.startsWith("app:"))
  const strip = (u: string) => u.replace(site.baseUrl.replace(/\/$/, ""), "") || "/"
  return (
    <div className="space-y-5">
      <GeoNav base={base} active="topics" />
      <div>
        <h2 className="text-sm font-bold text-slate-900">Topics — questions, searches and pages</h2>
        <p className="max-w-4xl text-xs text-slate-500">
          For each benchmark question: what the AI engines searched for (as they reported it — never guessed), which Google and Bing searches point to it, the best page on the site,
          and what is missing. Gaps are tasks in Opportunities; related research topics come from Content Topics. A missing citation is not proof of missing content.
        </p>
      </div>
      {cov.error ? (
        <p className="text-xs text-rose-700">{cov.error}</p>
      ) : (
        <>
          <p className="text-[11px] text-slate-500">
            Observations: {cov.data!.observations.map((o) => `${o.label} ${o.window}`).join(" · ") || "none yet"}. Pages with headings and text from the daily crawl:{" "}
            {cov.data!.pagesWithContent} of {cov.data!.pages}
            {cov.data!.pagesWithContent === 0 ? " (filled by the next daily check)" : ""}. Content Topics:{" "}
            {topics ? `${topics.length} research topics` : "not reachable from this server — related topics are not shown"}.
          </p>
          <div className="flex flex-wrap gap-2 text-[11px]">
            {(Object.keys(CLASS) as CoverageClass[]).map((c) => (
              <span key={c} title={CLASS[c][2]}>
                <Chip tone={CLASS[c][1]}>
                  {CLASS[c][0]} {cov.data!.questions.filter((q) => q.class === c).length}
                </Chip>
              </span>
            ))}
          </div>
          <ul className="space-y-3">
            {cov.data!.questions.map((q) => {
              const tasks = tasksFor(q.key)
              const related = topics ? relatedTopics(q, topics) : []
              return (
                <li key={q.key} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-xs text-slate-900">{q.key}</b>
                    <span className="text-xs text-slate-800">{q.text}</span>
                    <Chip tone="slate">{INTENT[q.intent]}</Chip>
                    {q.branded && <Chip tone="violet">branded</Chip>}
                    <span title={CLASS[q.class][2]}>
                      <Chip tone={CLASS[q.class][1]}>{CLASS[q.class][0]}</Chip>
                    </span>
                  </div>
                  <div className="grid gap-3 lg:grid-cols-3">
                    <div>
                      <h4 className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">What the engines searched</h4>
                      <Observed q={q} />
                      <h4 className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Google / Bing searches (28 days)</h4>
                      {q.search.length ? (
                        <ul className="text-[11px] text-slate-600">
                          {q.search.slice(0, 6).map((s) => (
                            <li key={s.source + s.query}>
                              {s.query} <span className="text-slate-400">· {s.source === "google" ? "Google" : "Bing"} {s.impressions} impr., {s.clicks} clicks</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-slate-400">N/A — none matched (or no search data imported yet)</p>
                      )}
                    </div>
                    <div>
                      <h4 className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Best page</h4>
                      {q.page ? (
                        <p className="text-[11px] text-slate-700">
                          <a href={q.page.url} target="_blank" rel="noreferrer" className="font-mono underline">
                            {strip(q.page.url)}
                          </a>{" "}
                          · confidence {q.page.confidence}
                          {!q.page.strong && " (weak)"} · matched {q.page.matched.join(", ")}
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-400">None — no page answers it.</p>
                      )}
                      {q.indexing && <p className="text-[11px] text-rose-700">Cannot be found: {q.indexing}</p>}
                      <p className="text-[11px] text-slate-500">
                        Cited by: {q.citedBy.length ? q.citedBy.join(", ") : "no engine"} ({q.answered} answer{q.answered === 1 ? "" : "s"})
                      </p>
                      {q.queryPages.some((x) => x.url && x.url !== q.page?.url) && (
                        <p className="text-[11px] text-slate-500">
                          Searches that point elsewhere:{" "}
                          {q.queryPages
                            .filter((x) => x.url && x.url !== q.page?.url)
                            .slice(0, 3)
                            .map((x) => `“${x.query}” → ${strip(x.url!)}`)
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                    <div>
                      <h4 className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Tasks in Opportunities</h4>
                      {tasks.length ? (
                        <ul className="text-[11px]">
                          {tasks.slice(0, 4).map((t) => (
                            <li key={t.id}>
                              <Link href={`${base}/geo/opportunities`} className="underline">
                                P{t.priority} · {t.title}
                              </Link>{" "}
                              <span className="text-slate-400">({t.status})</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-slate-400">None</p>
                      )}
                      <h4 className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Related research topics</h4>
                      {related.length ? (
                        <ul className="text-[11px]">
                          {related.map((t) => (
                            <li key={t.key}>
                              <Link href={`/pranajiva/topics?q=${encodeURIComponent(t.title)}`} className="underline">
                                {t.title}
                              </Link>{" "}
                              <span className="text-slate-400">
                                ({t.priority ?? "no priority"}
                                {t.blog ? ", blog written" : ""})
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-slate-400">{topics ? "None found" : "N/A"}</p>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          {cov.data!.unmatchedSearch.length > 0 && (
            <section className="space-y-1 rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="text-xs font-bold text-slate-900">Searches that match no benchmark question</h3>
              <p className="text-[11px] text-slate-500">How people also find the site — candidates for new questions or topics, for a person to judge. Not added anywhere automatically.</p>
              <ul className="columns-1 text-[11px] text-slate-600 sm:columns-2">
                {cov.data!.unmatchedSearch.map((s) => (
                  <li key={s.source + s.query}>
                    {s.query} <span className="text-slate-400">· {s.source === "google" ? "Google" : "Bing"} {s.impressions} impr.</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
