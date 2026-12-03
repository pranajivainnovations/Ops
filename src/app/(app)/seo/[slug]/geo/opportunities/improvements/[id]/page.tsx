import Link from "next/link"
import { notFound } from "next/navigation"

import { loadTeam } from "@/app/(app)/board/data"
import { geoReady, loadOpsPeople } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../../../ui"
import { geoOpportunities } from "../../../intel-actions"
import { AnswerLink, Chip, SafeLink } from "../../../intel-ui"
import { geoIntervention } from "../../../intervention-actions"
import { BaselineButton, DetailsForm, ScopeForm, StatusActions, type Candidate } from "../../../intervention-controls"
import { ACTION_LABEL, STATUS_LABEL, ivRef } from "../../../intervention-labels"
import type { InterventionEvent, LinkedOpportunity, SearchSource, Snapshot } from "../../../intervention-types"
import { GeoNav } from "../../../ui"

export const dynamic = "force-dynamic"

/**
 * One improvement: what it changes and why, its status, the frozen baseline (what was known before
 * the change), and every decision in order. Nothing here edits the website or publishes.
 */

const section = "space-y-3 rounded-xl border border-slate-200 bg-white p-5"
const h = "text-xs font-bold text-slate-900"
const day = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—")
const short = (u: string) => u.replace(/^https?:\/\/(www\.)?[^/]+/, "") || "/"
const NAME: Record<string, string> = { openai: "OpenAI", gemini: "Gemini", chatgpt: "ChatGPT" }
const engine = (p: string, cohort: string) => `${NAME[p] ?? p} ${cohort === "app" ? "app" : "API"}`
const yes = (v: boolean | null) => (v == null ? "—" : v ? "yes" : "no")

const EVENT: Record<string, string> = {
  created: "Created",
  status: "Status",
  scope: "Scope changed",
  details: "Details edited",
  baseline: "Baseline frozen",
  snapshot: "Evidence frozen",
  rollback: "Rolled back",
  reopened: "Reopened",
  note: "Note",
}

function Opps({ list, base }: { list: LinkedOpportunity[]; base: string }) {
  return (
    <ul className="space-y-1 text-[11px] text-slate-700">
      {list.map((o) => (
        <li key={o.id} className={o.unlinkedAt ? "text-slate-400 line-through" : ""}>
          <b>{o.promptKeys.join(", ")}</b> {o.title}{" "}
          <span className="text-slate-500">
            · P{o.priority} · decision: {o.status}
            {o.current ? "" : " · no longer found by the latest analysis"}
            {o.unlinkedAt ? ` · unlinked ${when(o.unlinkedAt)}` : ""}
          </span>{" "}
          <Link href={`${base}/geo/opportunities?status=${o.status}`} className="underline">
            open
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Search({ label, s }: { label: string; s: SearchSource }) {
  if (!s.available) return <p className="text-[11px] text-slate-500">{label}: N/A — {s.reason}</p>
  return (
    <div className="space-y-1">
      <p className="text-[11px] text-slate-600">
        <b>{label}</b> — final days through {day(s.finalThrough)}. {s.note}
      </p>
      <div className="overflow-x-auto">
        <table className="text-left text-[11px] tabular-nums">
          <thead className="text-[10px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="pr-4">Page</th>
              <th className="pr-4">Days</th>
              <th className="pr-4">Clicks</th>
              <th className="pr-4">Impressions</th>
              <th className="pr-4">CTR</th>
              <th>Avg position</th>
            </tr>
          </thead>
          <tbody>
            {s.pages.flatMap((p) =>
              (["d28", "d14", "d7"] as const).map((k) => {
                const w = p.windows[k]
                return (
                  <tr key={`${p.url}${k}`}>
                    <td className="pr-4">{k === "d28" ? short(p.url) : ""}</td>
                    <td className="pr-4">
                      {k.slice(1)} (impressions on {w.daysWithData})
                    </td>
                    <td className="pr-4">{w.clicks}</td>
                    <td className="pr-4">{w.impressions}</td>
                    <td className="pr-4">{w.ctr == null ? "—" : `${(w.ctr * 100).toFixed(1)}%`}</td>
                    <td>{w.position ?? "—"}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
      {s.pages.some((p) => p.topQueries?.length) && (
        <details className="text-[11px]">
          <summary className="cursor-pointer font-semibold text-slate-600">Top searches for these pages (28 days)</summary>
          <ul className="mt-1 space-y-0.5">
            {s.pages.flatMap((p) =>
              (p.topQueries ?? []).map((q) => (
                <li key={`${p.url}|${q.query}`}>
                  “{q.query}” <span className="text-slate-500">— {q.impressions} impressions, {q.clicks} clicks · {short(p.url)}</span>
                </li>
              ))
            )}
          </ul>
        </details>
      )}
    </div>
  )
}

function Baseline({ s, base }: { s: Snapshot; base: string }) {
  const b = s.body
  return (
    <div className="space-y-4">
      <p className="text-[11px] text-slate-600">
        Revision {s.revision} · data as of {when(s.asOf)}
        {s.retrospective && <span className="font-semibold text-amber-700"> · retrospective — reconstructed after the change from data dated before it</span>} · captured {when(s.createdAt)}
        {s.reason ? ` · ${s.reason}` : ""} · <span title={s.sha256}>fingerprint {s.sha256.slice(0, 10)}</span>
      </p>
      <div className="space-y-2">
        <h5 className="text-[11px] font-bold uppercase tracking-wide text-slate-600">AI answers</h5>
        {!b.geo.observations.length && <p className="text-[11px] text-slate-500">{b.geo.note}</p>}
        {b.geo.observations.map((o) => (
          <div key={o.runId} className="space-y-1">
            <p className="text-[11px] text-slate-700">
              <b>{engine(o.provider, o.cohort)}</b> · {o.cohort === "app" ? `captured by hand ${when(o.at)}` : `${o.model} · week of ${o.window ?? "—"}`} · {o.counts.answers} of {o.counts.planned} answers usable: named{" "}
              <b>{o.counts.brandNamed}</b>, cites the site <b>{o.counts.citesOwnSite}</b>, cites the exact page <b>{o.counts.citesTarget}</b>
              {o.counts.ownDomainOnly ? `, site named behind a redirect (page unknown) ${o.counts.ownDomainOnly}` : ""}
            </p>
            <ul className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-slate-500">
              {o.answers.map((a) => (
                <li key={a.requestId}>
                  <AnswerLink base={base} requestId={a.requestId} engine={engine(o.provider, o.cohort)} promptKey={`${a.promptKey} v${a.promptVersion}`} />
                  {a.usable ? ` named ${yes(a.brandNamed)} · page ${a.citesTarget ? "cited" : a.ownDomainOnly ? "domain only" : "not cited"}` : ` · ${a.state} (not counted)`}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {b.geo.observations.length > 0 && <p className="text-[10px] text-slate-500">{b.geo.note} Counts, not percentages: these samples are small.</p>}
      </div>
      <div className="space-y-2">
        <h5 className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Search engines</h5>
        <Search label="Google" s={b.search.google} />
        <Search label="Bing" s={b.search.bing} />
      </div>
      <div className="space-y-2">
        <h5 className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Pages</h5>
        {!b.pages.length && <p className="text-[11px] text-slate-500">No page target (work outside the website).</p>}
        {b.pages.map((p) => (
          <div key={p.url} className="text-[11px] text-slate-700">
            <SafeLink href={p.url}>{short(p.url)}</SafeLink>
            <ul className="ml-3 list-disc pl-3 text-slate-600">
              <li>
                SEO check (current when captured): {p.check ? `${p.check.status ?? "—"} · ${p.check.inSitemap ? "in sitemap" : "not in sitemap"} · ${p.check.words ?? "—"} words · checked ${when(p.check.checkedAt)}` : "not in the page inventory"}
              </li>
              <li>
                Text version in effect: {p.contentVersion ? `${p.contentVersion.sha256.slice(0, 10)} since ${when(p.contentVersion.since)}` : "none recorded before this date"}
                {p.contentVersion?.trackedSince ? ` (fingerprints kept since ${when(p.contentVersion.trackedSince)})` : ""}
              </li>
              <li>
                Google index: {p.googleIndex ? `${p.googleIndex.coverage ?? p.googleIndex.verdict ?? "—"} · inspected ${when(p.googleIndex.inspectedAt)} · last crawl ${when(p.googleIndex.lastCrawl)}` : "not inspected before this date"}
              </li>
              <li>IndexNow (current state): {p.indexNow ? `${p.indexNow.state ?? "—"} · last sent ${when(p.indexNow.lastSent)}` : "not tracked"} — a submission is not indexing</li>
              <li>
                Verified crawler visits {day(p.crawlers.window.from)}–{day(p.crawlers.window.to)}:{" "}
                {p.crawlers.verifiedVisits.length ? p.crawlers.verifiedVisits.map((c) => `${c.family} ${c.visits} (last ${day(c.lastDay)})`).join(", ") : "none"} — a visit is not a citation
              </li>
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}

function History({ events, people }: { events: InterventionEvent[]; people: Record<string, string> }) {
  return (
    <ol className="space-y-1.5 text-[11px] text-slate-700">
      {events.map((e, i) => (
        <li key={i}>
          <span className="text-slate-500 tabular-nums">{when(e.at)}</span> · <b>{EVENT[e.kind] ?? e.kind}</b>
          {e.from || e.to ? ` ${e.from ? STATUS_LABEL[e.from as keyof typeof STATUS_LABEL]?.[0] ?? e.from : ""}${e.from && e.to ? " → " : ""}${e.to ? STATUS_LABEL[e.to as keyof typeof STATUS_LABEL]?.[0] ?? e.to : ""}` : ""} · {people[e.actor] ?? "someone"}
          {e.note ? <span className="text-slate-600"> — {e.note}</span> : ""}
          {e.kind === "status" && e.after && "changeSummary" in e.after ? <div className="pl-4 text-slate-500">Changed: {String(e.after.changeSummary)}</div> : null}
        </li>
      ))}
    </ol>
  )
}

export default async function ImprovementPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug, id } = await params
  const site = await loadSite(slug)
  if (!site || !/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const base = `/seo/${site.slug}`
  const res = await geoIntervention(site.id, id)
  if (!res.data) {
    return (
      <div className="space-y-6 p-6">
        <GeoNav base={base} active="opportunities" />
        <p className="text-xs text-rose-700">{res.error ?? "Not found."}</p>
      </div>
    )
  }
  const { intervention: iv, opportunities, events, snapshots } = res.data
  const [label, tone] = STATUS_LABEL[iv.status]
  const people = await loadOpsPeople([iv.ownerId, ...events.map((e) => e.actor)])
  const team = await loadTeam().catch(() => [])
  const opps = await geoOpportunities(site.id)
  const candidates: Candidate[] = (opps.opportunities ?? [])
    .filter((o) => o.current && o.status !== "rejected")
    .map((o) => ({ id: o.id, title: o.title, promptKeys: o.promptKeys, targetUrl: o.targetUrl, cohort: (o.evidence.cohort ?? (o.ruleKey.startsWith("app:") ? "app" : "api")) as "api" | "app", status: o.status }))
  const baselines = snapshots.filter((s) => s.milestone === "baseline")
  const latest = baselines.at(-1)
  const verification = snapshots.filter((s) => s.milestone === "verification").at(-1)
  const beforeChange = ["proposed", "approved", "in_progress"].includes(iv.status)

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="opportunities" />
      <section className={section}>
        <Link href={`${base}/geo/opportunities/improvements`} className="text-[11px] font-semibold text-slate-500 underline">
          ← Improvements
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold tabular-nums text-slate-500">{ivRef(iv.number)}</span>
          <Chip tone={iv.priority === 0 ? "rose" : iv.priority === 1 ? "amber" : "slate"}>P{iv.priority}</Chip>
          <Chip tone="violet">{ACTION_LABEL[iv.actionType]}</Chip>
          <Chip tone={tone}>{label}</Chip>
          {iv.rolledBackAt && <Chip tone="rose">Rolled back {when(iv.rolledBackAt)}</Chip>}
        </div>
        <h3 className="text-sm font-bold text-slate-900">{iv.title}</h3>
        <p className="text-[11px] text-slate-600">
          {iv.targets.length ? (
            <>
              Pages:{" "}
              {iv.targets.map((u, i) => (
                <span key={u}>
                  {i ? ", " : ""}
                  <SafeLink href={u}>{short(u)}</SafeLink>
                </span>
              ))}
            </>
          ) : (
            "Outside the website — no page target."
          )}{" "}
          · Questions: {iv.promptKeys.join(", ") || "none"} · Owner: {iv.ownerId ? (people[iv.ownerId] ?? "someone") : "none yet"} · Due: {day(iv.targetDate)}
        </p>
        {iv.overlapsWith.length > 0 && (
          <p className="text-[11px] text-amber-700">
            {iv.overlapsWith.map(ivRef).join(", ")} {iv.overlapsWith.length === 1 ? "is" : "are"} open on the same page at the same time. Any change in the numbers cannot be
            credited to one of them alone.
          </p>
        )}
        <p className="text-xs text-slate-800">
          <b>Success signal:</b> {iv.expectedOutcome ?? <span className="text-amber-700">not set — needed before approval</span>}
        </p>
        {iv.plan && <p className="whitespace-pre-line text-xs text-slate-700">{iv.plan}</p>}
        {iv.implementedAt && (
          <div className="rounded-lg bg-slate-50 p-3 text-[11px] text-slate-700">
            <b>Live since {when(iv.implementedAt)}</b>
            {iv.revision ? ` · revision ${iv.revision}` : ""} · pages: {iv.affectedUrls.map(short).join(", ") || "—"}
            <div>{iv.changeSummary}</div>
            <div className="text-slate-500">
              {iv.verifiedAt ? `Verified ${when(iv.verifiedAt)}.` : "Not verified yet."} Live, verified, indexed and cited are separate: verification only confirms the change is on the page.
            </div>
          </div>
        )}
        <StatusActions siteId={site.id} iv={iv} />
      </section>

      <section className={section}>
        <h4 className={h}>Opportunities it answers</h4>
        {(["api", "app"] as const).map((c) => {
          const list = opportunities.filter((o) => o.cohort === c)
          if (!list.length) return null
          return (
            <div key={c}>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{c === "api" ? "API baseline" : "Consumer apps — separate sample, never combined"}</p>
              <Opps list={list} base={base} />
            </div>
          )
        })}
        {!opportunities.length && <p className="text-[11px] text-slate-500">None linked.</p>}
        <p className="text-[10px] text-slate-500">The opportunities keep their own decisions and weekly tracking; this improvement never changes them.</p>
      </section>

      <section className={section}>
        <h4 className={h}>Baseline — before the change</h4>
        {latest ? <Baseline s={latest} base={base} /> : <p className="text-[11px] text-slate-500">Not frozen yet. It is frozen automatically on approval.</p>}
        {baselines.length > 1 && (
          <details className="text-[11px]">
            <summary className="cursor-pointer font-semibold text-slate-600">Earlier baseline revisions ({baselines.length - 1}, kept)</summary>
            <ul className="mt-1 space-y-0.5">
              {baselines.slice(0, -1).map((s) => (
                <li key={s.id}>
                  Revision {s.revision} · as of {when(s.asOf)} · {s.reason ?? ""} · fingerprint {s.sha256.slice(0, 10)}
                </li>
              ))}
            </ul>
          </details>
        )}
        {beforeChange && iv.status !== "proposed" && <BaselineButton siteId={site.id} id={iv.id} has={Boolean(latest)} />}
        {verification && (
          <p className="text-[11px] text-slate-600">
            Evidence also frozen at verification ({when(verification.asOf)}). Comparisons after 7, 14 and 28 days come with the impact stage.
          </p>
        )}
      </section>

      <section className={section}>
        <h4 className={h}>Details</h4>
        <DetailsForm siteId={site.id} iv={iv} people={team} />
      </section>

      <section className={section}>
        <h4 className={h}>Scope</h4>
        <ScopeForm siteId={site.id} iv={iv} linked={opportunities} candidates={candidates} />
      </section>

      <section className={section}>
        <h4 className={h}>History</h4>
        <History events={events} people={people} />
      </section>
    </div>
  )
}
