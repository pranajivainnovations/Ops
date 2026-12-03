import Link from "next/link"
import { notFound } from "next/navigation"

import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { Chip } from "../intel-ui"
import { loadClusters, loadContentMap, loadDecay, loadDiscover, loadGaps, loadLinks, loadOverlap, loadPerformance, loadWatchlist } from "../keyword-actions"
import { AddWatchForm, ConfirmCluster, ResearchImport, RetireCluster, ReviewCandidate, WatchEditor } from "../keyword-controls"
import type { Figures, Intent, Language, PerformanceRow, WindowPerf } from "../keyword-types"
import { GeoNav } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Keyword & Content (Sprint 6F). Google and Bing are shown apart, never added together. Impressions are how
 * often PranaJiva appeared — not how many people searched. Every suggestion is for a person to decide;
 * nothing is published or changed on the site from here.
 */

type Tab = "performance" | "discover" | "watchlist" | "content"
const TABS: Array<[Tab, string]> = [
  ["performance", "Performance"],
  ["discover", "Discover"],
  ["watchlist", "Watchlist"],
  ["content", "Content map"],
]
const LANG: Record<Language, string> = { en: "English", hi: "Hindi", hinglish: "Hinglish", mixed: "Mixed", unknown: "Unknown" }
const INTENT: Record<Intent, string> = { informational: "Informational", commercial: "Commercial", transactional: "Transactional", navigational: "Navigational", b2b: "Corporate / B2B", unknown: "Unknown" }
const STATUS_TONE: Record<string, "emerald" | "rose" | "sky" | "slate" | "amber"> = { rising: "emerald", falling: "rose", new: "sky", steady: "slate", "low data": "amber", "no comparison": "slate" }

const n = (v: number | null | undefined) => (v == null ? "N/A" : v.toLocaleString("en-IN"))
const pct = (v: number | null | undefined) => (v == null ? "N/A" : `${(v * 100).toFixed(1)}%`)
const pos = (v: number | null | undefined) => (v == null ? "N/A" : v.toFixed(1))
const day = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—")
const path = (u: string) => {
  try {
    return new URL(u).pathname
  } catch {
    return u
  }
}
const inputCls = "rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800"

function PageLink({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className="break-all text-sky-800 underline decoration-sky-200 hover:decoration-sky-600">
      {path(url)}
    </a>
  )
}

function Notes({ notes }: { notes?: string[] }) {
  if (!notes?.length) return null
  return (
    <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-slate-500">
      {notes.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  )
}

function Was({ now, before }: { now: number; before: Figures | null }) {
  if (!before) return <span className="text-slate-400">no earlier data</span>
  if (!before.impressions) return <span className="text-sky-700">new</span>
  const d = (now - before.impressions) / before.impressions
  return <span className={d > 0 ? "text-emerald-700" : d < 0 ? "text-rose-700" : "text-slate-500"}>{`was ${n(before.impressions)}`}</span>
}

export default async function KeywordsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  if (!(await monitorReady())) notFound()
  const { slug } = await params
  const sp = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const tab: Tab = (TABS.map(([k]) => k) as string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "performance"
  const href = (t: Tab) => `${base}/geo/keywords?tab=${t}`

  return (
    <div className="space-y-5 p-6">
      <GeoNav base={base} active="keywords" />
      <div className="space-y-1">
        <h2 className="text-sm font-bold text-slate-900">Keywords &amp; content</h2>
        <p className="max-w-3xl text-xs text-slate-500">
          What people searched when PranaJiva appeared in Google and Bing, which page answers it, and what to look at next. Google and Bing are kept apart. Impressions show
          PranaJiva&apos;s own visibility — not how many people searched — and no search volume, difficulty or rank is estimated. Suggestions are for you to decide; nothing changes on
          the site from here.
        </p>
      </div>
      <nav className="flex flex-wrap gap-1.5" aria-label="Keyword views">
        {TABS.map(([k, label]) => (
          <Link
            key={k}
            href={href(k)}
            className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${k === tab ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {tab === "performance" && <Performance siteId={site.id} base={base} sp={sp} />}
      {tab === "discover" && <Discover siteId={site.id} base={base} sp={sp} />}
      {tab === "watchlist" && <Watchlist siteId={site.id} base={base} archived={sp.archived === "1"} />}
      {tab === "content" && <Content siteId={site.id} />}
    </div>
  )
}

/* ── Performance ─────────────────────────────────────────────────────────────────────────────── */

async function Performance({ siteId, base, sp }: { siteId: string; base: string; sp: Record<string, string | undefined> }) {
  const opts = {
    engine: sp.engine === "bing" ? "bing" : "google",
    days: [7, 28, 90].includes(Number(sp.days)) ? Number(sp.days) : 28,
    state: sp.state === "fresh" ? "fresh" : "final",
    intent: sp.intent ?? "",
    language: sp.language ?? "",
    branded: sp.branded ?? "",
    topic: sp.topic ?? "",
    watchlistOnly: sp.watched === "1",
  }
  const { data: p, error } = await loadPerformance(siteId, opts)
  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <form className="flex flex-wrap items-end gap-2" action={`${base}/geo/keywords`}>
        <input type="hidden" name="tab" value="performance" />
        <Select name="engine" value={opts.engine} options={[["google", "Google"], ["bing", "Bing"]]} label="Engine" />
        <Select name="days" value={String(opts.days)} options={[["7", "7 days"], ["28", "28 days"], ["90", "90 days"]]} label="Period" />
        <Select name="state" value={opts.state} options={[["final", "Final days"], ["fresh", "Provisional days"]]} label="Data" />
        <Select name="intent" value={opts.intent} options={[["", "Any intent"], ...(Object.entries(INTENT) as Array<[string, string]>)]} label="Intent" />
        <Select name="language" value={opts.language} options={[["", "Any language"], ...(Object.entries(LANG) as Array<[string, string]>)]} label="Language" />
        <Select name="branded" value={opts.branded} options={[["", "Branded and not"], ["no", "Non-branded"], ["yes", "Branded"]]} label="Brand" />
        <label className="text-[11px] font-semibold text-slate-600">
          Topic or word
          <input name="topic" defaultValue={opts.topic} className={`${inputCls} mt-1 block w-36`} />
        </label>
        <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
          <input type="checkbox" name="watched" value="1" defaultChecked={opts.watchlistOnly} /> Watchlist only
        </label>
        <button type="submit" className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">
          Show
        </button>
      </form>
      {error && <p className="text-xs text-rose-700">{error}</p>}
      {p && !p.window && <p className="text-xs text-amber-800">{p.note}</p>}
      {p?.window && (
        <>
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-xs text-slate-700">
            <span>
              <strong>{p.engine === "google" ? "Google" : "Bing"}</strong> · {day(p.window.from)} – {day(p.window.to)}
              {p.window.prevFrom && p.coverage?.previousDaysWithData ? ` vs ${day(p.window.prevFrom)} – ${day(p.window.prevTo)}` : ""}
            </span>
            {p.coverage && p.coverage.daysExpected != null && p.coverage.daysWithData < p.coverage.daysExpected && (
              <span className="text-amber-700">
                data for {p.coverage.daysWithData} of {p.coverage.daysExpected} days
              </span>
            )}
            {p.totals && (
              <span title={p.totals.note}>
                Site total: {n(p.totals.clicks)} clicks · {n(p.totals.impressions)} impressions · CTR {pct(p.totals.ctr)}
              </span>
            )}
            <span className="text-slate-500">{p.queryCount} queries</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wide text-slate-500">
                <tr className="border-b border-slate-100">
                  <th className="py-2 pr-3">Query</th>
                  <th className="pr-3 text-right">Clicks</th>
                  <th className="pr-3 text-right">Impressions</th>
                  <th className="pr-3 text-right">CTR</th>
                  <th className="pr-3 text-right">Avg. position</th>
                  <th className="pr-3">Change</th>
                  <th className="pr-3">Intent · language</th>
                  <th className="pr-3">Landing pages</th>
                  <th>Last seen</th>
                </tr>
              </thead>
              <tbody>
                {p.rows.map((r) => (
                  <QueryRow key={r.normalized} r={r} />
                ))}
              </tbody>
            </table>
          </div>
          {!p.rows.length && <p className="text-xs text-slate-500">No queries match these filters in this period.</p>}
          <Notes notes={p.notes} />
        </>
      )}
    </section>
  )
}

function QueryRow({ r }: { r: PerformanceRow }) {
  return (
    <tr className="border-b border-slate-50 align-top">
      <td className="py-2 pr-3">
        <span className="font-semibold text-slate-900">{r.queries[0]}</span>
        {r.queries.length > 1 && <span className="block text-[10px] text-slate-400">also reported as {r.queries.slice(1).join(", ")}</span>}
        <span className="mt-0.5 flex flex-wrap gap-1">
          {r.branded && <Chip tone="violet">branded</Chip>}
          {r.watch && <Chip tone="sky">watched</Chip>}
          {r.topic && (
            <Chip tone="slate" title={r.topic.text}>
              {r.topic.key}
            </Chip>
          )}
        </span>
      </td>
      <td className="pr-3 text-right tabular-nums">{n(r.clicks)}</td>
      <td className="pr-3 text-right tabular-nums">{n(r.impressions)}</td>
      <td className="pr-3 text-right tabular-nums">{pct(r.ctr)}</td>
      <td className="pr-3 text-right tabular-nums">{pos(r.position)}</td>
      <td className="pr-3">
        <Chip tone={STATUS_TONE[r.status] ?? "slate"}>{r.status}</Chip>
        <span className="block text-[10px]">
          <Was now={r.impressions} before={r.previous} />
        </span>
      </td>
      <td className="pr-3">
        <span title={r.corrected ? `Suggested: ${INTENT[r.intentSuggested]} · ${LANG[r.languageSuggested]} (corrected by a person)` : "Suggested by rule"}>
          {INTENT[r.intent]} · {LANG[r.language]}
          {r.corrected && <span className="text-[10px] text-slate-400"> (corrected)</span>}
        </span>
      </td>
      <td className="pr-3">
        {r.pages.length ? (
          r.pages.map((pg) => (
            <span key={pg.url} className="block">
              <PageLink url={pg.url} /> <span className="text-[10px] text-slate-400">{n(pg.impressions)}</span>
            </span>
          ))
        ) : (
          <span className="text-slate-400">not reported</span>
        )}
      </td>
      <td className="whitespace-nowrap">{day(r.lastObserved)}</td>
    </tr>
  )
}

function Select({ name, value, options, label }: { name: string; value: string; options: Array<[string, string]>; label: string }) {
  return (
    <label className="text-[11px] font-semibold text-slate-600">
      {label}
      <select name={name} defaultValue={value} className={`${inputCls} mt-1 block`}>
        {options.map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )
}

/* ── Discover (on demand) ────────────────────────────────────────────────────────────────────── */

const SOURCE: Record<string, [string, "emerald" | "sky" | "amber" | "slate"]> = {
  observed_search: ["Observed in search", "emerald"],
  observed_ai: ["Observed in AI search", "sky"],
  owner_supplied: ["Owner-supplied", "amber"],
  internal_suggested: ["Suggested", "slate"],
}

async function Discover({ siteId, base, sp }: { siteId: string; base: string; sp: Record<string, string | undefined> }) {
  const run = sp.run === "1"
  const opts = { seed: sp.seed ?? "", topic: sp.topic ?? "", language: sp.language ?? "", intent: sp.intent ?? "", days: [7, 28, 90].includes(Number(sp.days)) ? Number(sp.days) : 28 }
  const res = run ? await loadDiscover(siteId, opts) : null
  const d = res?.data
  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <p className="text-xs text-slate-600">
          Runs only when you press Discover. It reads what is already stored — Google and Bing queries, AI tools&apos; own search queries from the benchmark, GEO questions, page titles and
          any research you imported. No paid tool, no scraping. Seasonal ideas for the coming months come from the{" "}
          <a href="https://pranajiva.in/downloads/ritucharya-2027.pdf" target="_blank" rel="noreferrer" className="underline">
            PranaJiva 2027 Ritucharya calendar
          </a>{" "}
          — planned seasonality, not a measured trend.
        </p>
        <form className="flex flex-wrap items-end gap-2" action={`${base}/geo/keywords`}>
          <input type="hidden" name="tab" value="discover" />
          <input type="hidden" name="run" value="1" />
          <label className="text-[11px] font-semibold text-slate-600">
            Seed word (optional)
            <input name="seed" defaultValue={opts.seed} className={`${inputCls} mt-1 block w-40`} placeholder="e.g. reetha" />
          </label>
          <label className="text-[11px] font-semibold text-slate-600">
            Topic (optional)
            <input name="topic" defaultValue={opts.topic} className={`${inputCls} mt-1 block w-32`} />
          </label>
          <Select name="language" value={opts.language} options={[["", "Any language"], ...(Object.entries(LANG) as Array<[string, string]>)]} label="Language" />
          <Select name="intent" value={opts.intent} options={[["", "Any intent"], ...(Object.entries(INTENT) as Array<[string, string]>)]} label="Intent" />
          <Select name="days" value={String(opts.days)} options={[["7", "7 days"], ["28", "28 days"], ["90", "90 days"]]} label="Compare" />
          <button type="submit" className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">
            Discover
          </button>
        </form>
      </section>
      {res?.error && <p className="text-xs text-rose-700">{res.error}</p>}
      {d && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-700">
            {d.total} candidate{d.total === 1 ? "" : "s"}
            {d.total > d.candidates.length ? `, first ${d.candidates.length} shown` : ""}.
          </p>
          <ul className="divide-y divide-slate-100">
            {d.candidates.map((c) => (
              <li key={c.key} className="grid gap-3 py-3 lg:grid-cols-[1fr_300px]">
                <div className="space-y-1">
                  <p className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-900">{c.phrase}</span>
                    <Chip tone={SOURCE[c.source][1]}>{SOURCE[c.source][0]}</Chip>
                    <Chip tone="slate">{c.kind}</Chip>
                    {c.branded && <Chip tone="violet">branded</Chip>}
                    {c.review && <Chip tone="emerald">{c.review.decision}</Chip>}
                  </p>
                  <p className="text-[11px] text-slate-600">{c.why}</p>
                  {c.observed && (
                    <p className="text-[11px] tabular-nums text-slate-600">
                      {n(c.observed.clicks)} clicks · {n(c.observed.impressions)} impressions · CTR {pct(c.observed.ctr)} · position {pos(c.observed.position)}
                      {c.observed.previousImpressions != null && ` · before ${n(c.observed.previousImpressions)}`}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-400">
                    {c.provenance} · {INTENT[c.intent]} · {LANG[c.language]} · confidence {c.confidence}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Best page:{" "}
                    {c.targetPage ? (
                      <>
                        <PageLink url={c.targetPage.url} /> <span className="text-[10px] text-slate-400">({c.targetPage.confidence === "high" ? "clear match" : "possible match"})</span>
                      </>
                    ) : (
                      <span className="text-slate-400">no confident match — review</span>
                    )}
                  </p>
                  {c.review?.note && <p className="text-[10px] text-slate-500">Decision note: {c.review.note}</p>}
                  {c.review?.interventionId && (
                    <Link href={`${base}/geo/opportunities/improvements/${c.review.interventionId}`} className="text-[11px] font-semibold underline">
                      Open the improvement
                    </Link>
                  )}
                </div>
                <ReviewCandidate siteId={siteId} c={c} />
              </li>
            ))}
          </ul>
          <Notes notes={d.notes} />
        </section>
      )}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-xs font-bold text-slate-900">Add your own research (optional)</h3>
        <p className="text-[11px] text-slate-500">
          A Google Trends or Keyword Planner export you downloaded yourself. It stays labelled with its source, period and region: a Trends index is relative interest (0–100), not a
          monthly volume, and neither is mixed with Search Console figures.
        </p>
        <ResearchImport siteId={siteId} />
      </section>
    </div>
  )
}

/* ── Watchlist ───────────────────────────────────────────────────────────────────────────────── */

function Fig({ w }: { w: WindowPerf | undefined }) {
  if (!w || !("current" in w)) return <span className="text-slate-400">no data</span>
  if (!w.current) return <span className="text-slate-400">not seen</span>
  return (
    <span className="tabular-nums">
      {n(w.current.impressions)} impr · {n(w.current.clicks)} clicks · pos {pos(w.current.position)}
      <span className="block text-[10px] text-slate-400">{w.previous ? `before: ${n(w.previous.impressions)} impr` : "no earlier data"}</span>
    </span>
  )
}

async function Watchlist({ siteId, base, archived }: { siteId: string; base: string; archived: boolean }) {
  const { data, error } = await loadWatchlist(siteId, archived)
  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-xs font-bold text-slate-900">Watch a phrase</h3>
        <AddWatchForm siteId={siteId} />
      </section>
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-900">Watched phrases</h3>
          <Link href={`${base}/geo/keywords?tab=watchlist${archived ? "" : "&archived=1"}`} className="text-[11px] font-semibold text-slate-600 underline">
            {archived ? "Hide archived" : "Show archived"}
          </Link>
        </div>
        {error && <p className="text-xs text-rose-700">{error}</p>}
        {data && !data.items.length && <p className="text-xs text-slate-500">Nothing is watched yet. Add a phrase above, or press Watch on a candidate in Discover.</p>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-100">
                <th className="py-2 pr-3">Phrase</th>
                <th className="pr-3">Google · 7 days</th>
                <th className="pr-3">Google · 28 days</th>
                <th className="pr-3">Google · 90 days</th>
                <th className="pr-3">Bing · 28 days</th>
                <th className="pr-3">Preferred page</th>
                <th>Seen</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((w) => (
                <tr key={w.id} className="border-b border-slate-50 align-top">
                  <td className="py-2 pr-3">
                    <span className="font-semibold text-slate-900">{w.phrase}</span>
                    <span className="mt-0.5 flex flex-wrap gap-1">
                      <Chip tone="slate">P{w.priority}</Chip>
                      <Chip tone="slate">{INTENT[w.intent]}</Chip>
                      <Chip tone="slate">{LANG[w.language]}</Chip>
                      {w.branded && <Chip tone="violet">branded</Chip>}
                      {w.status === "archived" && <Chip tone="amber">archived</Chip>}
                    </span>
                    {w.aliases.length > 0 && <span className="block text-[10px] text-slate-400">variants: {w.aliases.map((a) => a.phrase).join(", ")}</span>}
                    {w.goal && <span className="block text-[10px] text-slate-500">Goal: {w.goal}</span>}
                    {w.status === "active" && <WatchEditor siteId={siteId} id={w.id} language={w.language} intent={w.intent} priority={w.priority} preferredUrl={w.preferredUrl} aliases={w.aliases} />}
                  </td>
                  <td className="pr-3">
                    <Fig w={w.performance.google["7"]} />
                  </td>
                  <td className="pr-3">
                    <Fig w={w.performance.google["28"]} />
                  </td>
                  <td className="pr-3">
                    <Fig w={w.performance.google["90"]} />
                  </td>
                  <td className="pr-3">
                    <Fig w={w.performance.bing["28"]} />
                  </td>
                  <td className="pr-3">{w.preferredUrl ? <PageLink url={w.preferredUrl} /> : <span className="text-slate-400">—</span>}</td>
                  <td className="whitespace-nowrap text-[11px]">
                    {w.firstObserved ? (
                      <>
                        {day(w.firstObserved)} – {day(w.lastObserved)}
                      </>
                    ) : (
                      <span className="text-slate-400" title={w.availability}>
                        not seen yet
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-500">“Not seen” means Google or Bing did not report the phrase for PranaJiva in that period — not that nobody searched it.</p>
      </section>
    </div>
  )
}

/* ── Content map, groups, links, decay, overlap, competitor gaps ─────────────────────────────── */

async function Content({ siteId }: { siteId: string }) {
  const [map, cl, links, decay, overlap, gaps] = await Promise.all([loadContentMap(siteId), loadClusters(siteId), loadLinks(siteId), loadDecay(siteId), loadOverlap(siteId), loadGaps(siteId)])
  const section = "space-y-3 rounded-xl border border-slate-200 bg-white p-5"
  const h = "text-xs font-bold text-slate-900"
  const err = (e?: string) => (e ? <p className="text-xs text-rose-700">{e}</p> : null)
  return (
    <div className="space-y-4">
      <section className={section}>
        <h3 className={h}>Keyword → page</h3>
        {err(map.error)}
        {map.data && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wide text-slate-500">
                <tr className="border-b border-slate-100">
                  <th className="py-2 pr-3">Query</th>
                  <th className="pr-3 text-right">Google impr.</th>
                  <th className="pr-3 text-right">Bing impr.</th>
                  <th className="pr-3">Best matching page</th>
                  <th className="pr-3">Where the engine sent people</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {map.data.rows.map((r) => (
                  <tr key={r.normalized} className="border-b border-slate-50 align-top">
                    <td className="py-2 pr-3">
                      <span className="font-semibold text-slate-900">{r.phrase}</span>
                      <span className="block text-[10px] text-slate-400">
                        {INTENT[r.intent]} · {LANG[r.language]}
                        {r.question ? ` · ${r.question.key}` : ""}
                        {r.watched ? " · watched" : ""}
                      </span>
                    </td>
                    <td className="pr-3 text-right tabular-nums">{n(r.engines.google?.impressions ?? null)}</td>
                    <td className="pr-3 text-right tabular-nums">{n(r.engines.bing?.impressions ?? null)}</td>
                    <td className="pr-3">
                      {r.preferredUrl ? (
                        <span>
                          <PageLink url={r.preferredUrl} /> <span className="text-[10px] text-slate-400">(preferred)</span>
                        </span>
                      ) : r.suggested.length ? (
                        r.suggested.map((s) => (
                          <span key={s.url} className="block">
                            <PageLink url={s.url} /> <span className="text-[10px] text-slate-400">{s.confidence === "high" ? "clear" : "possible"}</span>
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="pr-3">
                      {r.landing.length ? (
                        r.landing.map((l) => (
                          <span key={l.url} className="block">
                            <PageLink url={l.url} /> <span className="text-[10px] text-slate-400">{n(l.impressions)}</span>
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400">not reported</span>
                      )}
                    </td>
                    <td>
                      <Chip tone={r.mismatch ? "amber" : r.status.startsWith("no confident") ? "amber" : "slate"}>{r.mismatch ? "lands elsewhere — review" : r.status}</Chip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Notes notes={map.data?.notes} />
      </section>

      <section className={section}>
        <h3 className={h}>Topic groups</h3>
        {err(cl.error)}
        {cl.data && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-slate-600">Confirmed</p>
              {!cl.data.confirmed.length && <p className="text-xs text-slate-500">None yet.</p>}
              {cl.data.confirmed.map((c) => (
                <div key={c.id} className="space-y-1 rounded-lg border border-slate-100 p-3">
                  <p className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    {c.name} {c.status === "retired" && <Chip tone="amber">retired</Chip>}
                  </p>
                  <p className="text-[11px] text-slate-600">{c.members.join(" · ")}</p>
                  <p className="text-[10px] text-slate-400">
                    90 days: Google {n(c.impressions.google)} · Bing {n(c.impressions.bing)} impressions{c.hubUrl ? ` · hub ${path(c.hubUrl)}` : ""}
                  </p>
                  {c.status === "confirmed" && (
                    <>
                      <ConfirmCluster siteId={siteId} name={c.name} members={c.members} topicKey={c.topicKey} hubUrl={c.hubUrl} label="Edit" />
                      <RetireCluster siteId={siteId} id={c.id} />
                    </>
                  )}
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-slate-600">Suggested (not saved until confirmed)</p>
              {!cl.data.suggestions.length && <p className="text-xs text-slate-500">No groups suggested from the current queries.</p>}
              {cl.data.suggestions.map((s) => (
                <div key={s.name + s.basis} className="space-y-1 rounded-lg border border-dashed border-slate-200 p-3">
                  <p className="text-xs font-semibold text-slate-900">{s.name}</p>
                  <p className="text-[10px] text-slate-400">{s.basis}</p>
                  <p className="text-[11px] text-slate-600">{s.members.join(" · ")}</p>
                  <ConfirmCluster siteId={siteId} name={s.name} members={s.members} topicKey={s.topicKey} hubUrl={null} />
                </div>
              ))}
            </div>
          </div>
        )}
        <Notes notes={cl.data?.notes} />
      </section>

      <section className={section}>
        <h3 className={h}>Internal linking ideas</h3>
        {err(links.error)}
        {links.data && !links.data.available && <p className="text-xs text-slate-500">{links.data.note}</p>}
        {links.data?.available && (
          <>
            <p className="text-[11px] text-slate-500">
              {n(links.data.links)} internal links from the crawl of {links.data.crawledAt ? new Date(links.data.crawledAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "—"}.
            </p>
            <ul className="divide-y divide-slate-100">
              {links.data.suggestions.map((s) => (
                <li key={s.target} className="space-y-1 py-2 text-xs">
                  <p>
                    Link to <PageLink url={s.target} /> <span className="text-[10px] text-slate-400">({s.inboundLinks} links in now · {n(s.searchImpressions28d)} Google impressions, 28 days)</span>
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Suggested anchor: “{s.anchor}” <span className="text-slate-400">— {s.anchorBasis}</span>
                  </p>
                  <p className="text-[11px] text-slate-600">
                    From:{" "}
                    {s.from.map((f, i) => (
                      <span key={f.url}>
                        {i > 0 && ", "}
                        <PageLink url={f.url} />
                      </span>
                    ))}
                  </p>
                </li>
              ))}
            </ul>
            {!links.data.suggestions.length && <p className="text-xs text-slate-500">No linking gaps found among related pages.</p>}
          </>
        )}
        <Notes notes={links.data?.notes} />
      </section>

      <section className={section}>
        <h3 className={h}>Possible decay (Google, 28 vs 28 days)</h3>
        {err(decay.error)}
        {decay.data && !decay.data.available && <p className="text-xs text-slate-500">{decay.data.note}</p>}
        {decay.data?.available && (
          <>
            {!decay.data.pages.length && <p className="text-xs text-slate-500">No page lost a material share of its impressions.</p>}
            <ul className="divide-y divide-slate-100">
              {decay.data.pages.map((p) => (
                <li key={p.url} className="space-y-0.5 py-2 text-xs">
                  <p>
                    <PageLink url={p.url} /> <Chip tone="amber">{p.label}</Chip>
                  </p>
                  <p className="text-[11px] tabular-nums text-slate-600">
                    {n(p.before.impressions)} → {n(p.after.impressions)} impressions ({(p.change * 100).toFixed(0)}%) · clicks {n(p.before.clicks)} → {n(p.after.clicks)}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Whole site {p.context.siteChange == null ? "N/A" : `${(p.context.siteChange * 100).toFixed(0)}%`}
                    {p.context.season ? ` · season ${p.context.season.before === p.context.season.after ? p.context.season.after : `${p.context.season.before} → ${p.context.season.after}`}` : ""}
                    {p.context.season?.note ? ` (${p.context.season.note})` : ""}
                    {p.context.contentChanged ? ` · page text changed ${day(p.context.contentChanged)}` : ""}
                    {p.context.index ? ` · Google index: ${p.context.index.coverage ?? p.context.index.verdict}` : ""}
                    {p.context.note ? ` · ${p.context.note}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
        <Notes notes={decay.data?.notes} />
      </section>

      <section className={section}>
        <h3 className={h}>Review overlapping search intent</h3>
        {err(overlap.error)}
        {overlap.data && !overlap.data.available && <p className="text-xs text-slate-500">{overlap.data.note}</p>}
        {overlap.data?.available && !overlap.data.queries.length && <p className="text-xs text-slate-500">No query is spread across several pages.</p>}
        <ul className="divide-y divide-slate-100">
          {overlap.data?.queries.map((q) => (
            <li key={q.query} className="space-y-0.5 py-2 text-xs">
              <p className="font-semibold text-slate-900">{q.query}</p>
              {q.pages.map((p) => (
                <p key={p.url} className="text-[11px] tabular-nums text-slate-600">
                  <PageLink url={p.url} /> — {n(p.impressions)} impressions · position {pos(p.position)}
                  {q.intended && path(q.intended) === path(p.url) ? " (preferred)" : ""}
                </p>
              ))}
            </li>
          ))}
        </ul>
        <Notes notes={overlap.data?.notes} />
      </section>

      <section className={section}>
        <h3 className={h}>Where approved competitors are cited</h3>
        {err(gaps.error)}
        {gaps.data && !gaps.data.available && <p className="text-xs text-slate-500">{gaps.data.note}</p>}
        {gaps.data?.available && !gaps.data.gaps.length && <p className="text-xs text-slate-500">No approved competitor was cited in the collected answers.</p>}
        <ul className="divide-y divide-slate-100">
          {gaps.data?.gaps.map((g) => (
            <li key={g.question.key} className="space-y-0.5 py-2 text-xs">
              <p>
                <span className="font-semibold text-slate-900">{g.question.key}</span> {g.question.text}{" "}
                <Chip tone={g.ownSiteCited ? "emerald" : g.ourPage ? "sky" : "amber"}>{g.status}</Chip>
              </p>
              <p className="text-[11px] text-slate-600">{g.competitors.map((c) => `${c.name} (${c.answers} answer${c.answers === 1 ? "" : "s"})`).join(", ")}</p>
              {g.ourPage && (
                <p className="text-[11px] text-slate-600">
                  Our page: <PageLink url={g.ourPage.url} />
                </p>
              )}
              {g.quotes.map((q) => (
                <p key={q} className="border-l-2 border-slate-200 pl-2 text-[11px] italic text-slate-500">
                  {q}
                </p>
              ))}
            </li>
          ))}
        </ul>
        <Notes notes={gaps.data?.notes} />
      </section>
    </div>
  )
}
