import Link from "next/link"
import { notFound } from "next/navigation"

import { loadTeam } from "@/app/(app)/board/data"
import { geoReady, loadOpsPeople } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../../../ui"
import { geoOpportunities } from "../../../intel-actions"
import { AnswerLink, Chip, SafeLink } from "../../../intel-ui"
import { geoExternalSteps } from "../../../authority-actions"
import { ExternalStepForm } from "../../../authority-controls"
import type { ExternalStepsData } from "../../../authority-types"
import { geoChecks, geoImpact, geoIntervention, geoOpenBoardTasks, geoRefs } from "../../../intervention-actions"
import { geoPresences } from "../../../presence-actions"
import { BaselineButton, DetailsForm, FreezeWindow, LinksPanel, ScopeForm, StatusActions, type Candidate } from "../../../intervention-controls"
import { ACTION_LABEL, STATUS_LABEL, ivRef } from "../../../intervention-labels"
import type { Checks, CheckState, ImpactView, ImpactWindow, Intervention, InterventionEvent, Label, LinkedOpportunity, Rate, SearchSource, Snapshot } from "../../../intervention-types"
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
  refs: "Links changed",
  evaluation: "Comparison frozen",
  external: "Outside step",
}

const OUTSIDE = new Set(["external_authority", "marketplace", "social"])
const STEP_LABEL: Record<string, string> = { contacted: "Contacted", replied: "Replied", agreed: "Agreed", declined: "Declined", published: "Published", follow_up: "Follow-up due", note: "Note" }

function Steps({ data }: { data: ExternalStepsData }) {
  if (!data.steps.length) return <p className="text-[11px] text-slate-500">No steps recorded yet.</p>
  return (
    <ol className="space-y-1.5 text-[11px] text-slate-700">
      {data.steps.map((s) => (
        <li key={s.id} className="border-l-2 border-slate-200 pl-3">
          <b>{STEP_LABEL[s.step] ?? s.step}</b> · {when(s.at)}
          {s.organisation ? ` · ${s.organisation}` : ""}
          {s.dueOn ? ` · due ${day(s.dueOn)}` : ""}
          {s.presence && (
            <span>
              {" "}
              · {s.presence.name ?? "register entry"}{" "}
              <Chip tone={s.presence.status === "verified" ? "emerald" : "amber"}>{s.presence.status === "verified" ? "verified in the register" : `not verified yet (${s.presence.status ?? "missing"})`}</Chip>
            </span>
          )}
          {s.evidenceUrl && (
            <span>
              {" "}
              · <SafeLink href={s.evidenceUrl}>evidence</SafeLink>
            </span>
          )}
          <div className="whitespace-pre-wrap text-slate-600">{s.note}</div>
        </li>
      ))}
    </ol>
  )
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


const LABEL: Record<Label, [string, "emerald" | "slate" | "rose" | "amber" | "sky"]> = {
  improved: ["improved observed signal", "emerald"],
  unchanged: ["unchanged", "slate"],
  worse: ["worse", "rose"],
  mixed: ["mixed", "amber"],
  insufficient: ["insufficient data", "slate"],
}
const STATE: Record<CheckState, [string, string]> = { pass: ["✓", "text-emerald-700"], fail: ["✗", "text-rose-700"], awaiting: ["…", "text-amber-700"], na: ["–", "text-slate-400"] }
const rate = (r: Rate | undefined | null) => (r && r.den ? `${r.num} of ${r.den}` : "—")

/** What should happen next, from the status and the evidence. */
function nextAction(iv: Intervention, checks: Checks | null, impact: ImpactView | null): string {
  switch (iv.status) {
    case "proposed":
      return iv.expectedOutcome ? "Approve it (freezes the baseline), or close it as withdrawn." : "Set the success signal, then approve."
    case "approved":
      return "Start the work through its linked task; record it here once it is live."
    case "in_progress":
      return "Record it as live once the change is published (date, what changed, revision)."
    case "implemented":
      return checks?.summary === "pass"
        ? "Automatic checks pass — confirm on the live page and mark verified."
        : checks?.summary === "fail"
          ? "An automatic check failed — fix the page, or verify with a reason if the check is wrong."
          : "Waiting for the next daily SEO check of the page; then verify."
    case "verified": {
      const next = impact?.windows.find((w) => !impact.frozen.some((f) => f.milestone === `day${w.window}`))
      if (!next?.due) return "All comparisons are in — review the outcome and close with a decision."
      return next.due > new Date().toISOString().slice(0, 10)
        ? `Wait for the ${next.window}-day comparison (window ends ${next.due}); then review the outcome and close.`
        : `The ${next.window}-day window is over — it freezes itself once the final search data is in (at most a week), or freeze it now below.`
    }
    case "closed":
      return `Closed — ${iv.closeDecision?.replace("_", " ") ?? "no decision recorded"}.`
  }
}

function Summary({ iv, people, checks, impact }: { iv: Intervention; people: Record<string, string>; checks: Checks | null; impact: ImpactView | null }) {
  const cell = "space-y-0.5"
  const k = "text-[10px] font-bold uppercase tracking-wide text-slate-500"
  return (
    <div className="grid gap-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-800 sm:grid-cols-2 lg:grid-cols-5">
      <div className={cell}>
        <p className={k}>Status</p>
        <Chip tone={STATUS_LABEL[iv.status][1]}>{STATUS_LABEL[iv.status][0]}</Chip>
      </div>
      <div className={cell}>
        <p className={k}>Owner</p>
        <p>{iv.ownerId ? (people[iv.ownerId] ?? "someone") : "none yet"}</p>
        <p className="text-[11px] text-slate-500">due {day(iv.targetDate)}</p>
      </div>
      <div className={`${cell} lg:col-span-2`}>
        <p className={k}>Success signal</p>
        <p>{iv.expectedOutcome ?? <span className="text-amber-700">not set</span>}</p>
      </div>
      <div className={cell}>
        <p className={k}>Live since</p>
        <p>{iv.implementedAt ? when(iv.implementedAt) : "—"}</p>
      </div>
      <div className="sm:col-span-2 lg:col-span-5">
        <p className={k}>Next</p>
        <p className="font-semibold">{nextAction(iv, checks, impact)}</p>
      </div>
    </div>
  )
}

/** Implemented → verified → indexed → cited: four separate facts, each with its own evidence. */
function Ladder({ iv, checks }: { iv: Intervention; checks: Checks | null }) {
  const st = checks?.stages
  const indexed = st?.indexed ?? []
  const items: Array<[string, boolean, string]> = [
    ["Implemented", Boolean(iv.implementedAt), iv.implementedAt ? `recorded live ${when(iv.implementedAt)}${iv.revision ? ` · ${iv.revision}` : ""}` : "not recorded"],
    [
      "Verified",
      Boolean(iv.verifiedAt),
      iv.verifiedAt ? `confirmed ${when(iv.verifiedAt)}` : checks?.summary ? `automatic checks: ${checks.summary === "pass" ? "pass" : checks.summary === "fail" ? "a check failed" : checks.summary === "awaiting" ? "awaiting the next crawl" : "n/a"}` : "—",
    ],
    [
      "Indexed",
      indexed.length > 0 && indexed.every((x) => x.state === "indexed_after_change"),
      indexed.length
        ? indexed.map((x) => (x.state === "indexed_after_change" ? `Google crawled it after the change (${when(x.lastCrawl)})` : x.state === "indexed_before_change" ? "indexed, last crawl before the change" : x.state === "not_indexed" ? `not indexed: ${x.coverage ?? ""}` : "no inspection since the change")).join("; ")
        : "—",
    ],
    ["Cited", Boolean(st?.cited.at), st?.cited.at ? `exact page cited by ${st.cited.provider} on ${when(st.cited.at)}` : (st?.cited.note ?? "—")],
  ]
  return (
    <ol className="grid gap-2 text-[11px] sm:grid-cols-4">
      {items.map(([name, done, detail]) => (
        <li key={name} className={`rounded-lg border p-2 ${done ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200"}`}>
          <p className={`font-bold ${done ? "text-emerald-800" : "text-slate-500"}`}>
            {done ? "✓ " : ""}
            {name}
          </p>
          <p className="text-slate-600">{detail}</p>
        </li>
      ))}
    </ol>
  )
}

/** Before and after, side by side: the baseline, then each window (frozen if frozen, else worked out now). */
function BeforeAfter({ impact, siteId, id }: { impact: ImpactView; siteId: string; id: string }) {
  const win = (n: number): { w: ImpactWindow; frozen: boolean } => {
    const f = [...impact.frozen].reverse().find((x) => x.milestone === `day${n}`)
    return f ? { w: f.body, frozen: true } : { w: impact.windows.find((x) => x.window === n)!, frozen: false }
  }
  const cols = [7, 14, 28].map((n) => ({ n, ...win(n) }))
  const first = cols[0].w
  const providers = [...new Set(cols.flatMap((c) => (c.w.geo ?? []).map((g) => g.provider)))]
  const urls = (first.search?.google.pages ?? []).map((p) => p.url)
  const Cell = ({ label, text, why }: { label: Label; text: string; why?: string | null }) => (
    <td className="px-2 py-1.5 align-top">
      <div>{text}</div>
      <Chip tone={LABEL[label][1]} title={why ?? undefined}>
        {LABEL[label][0]}
      </Chip>
    </td>
  )
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[11px] tabular-nums">
          <thead className="text-[10px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-2 py-1">Signal</th>
              <th className="px-2 py-1">Before</th>
              {cols.map((c) => (
                <th key={c.n} className="px-2 py-1">
                  After {c.n} days {c.frozen ? "· frozen" : `· due ${c.w.due ?? "—"}`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {providers.map((p) => {
              const g = (c: (typeof cols)[number]) => c.w.geo?.find((x) => x.provider === p)
              const before = cols.map(g).find((x) => x?.before)?.before ?? null
              return (
                <tr key={p}>
                  <td className="px-2 py-1.5 align-top">
                    <b>{p === "openai" ? "OpenAI" : p === "gemini" ? "Gemini" : p} API</b> — exact page cited · named · cites site
                  </td>
                  <td className="px-2 py-1.5 align-top">{before ? `${rate(before.citesTarget)} · ${rate(before.brandNamed)} · ${rate(before.citesOwnSite)}` : "—"}</td>
                  {cols.map((c) => {
                    const x = g(c)
                    return x ? <Cell key={c.n} label={x.label} text={x.after ? `${rate(x.after.citesTarget)} · ${rate(x.after.brandNamed)} · ${rate(x.after.citesOwnSite)}` : "—"} why={x.why} /> : <td key={c.n} className="px-2 py-1.5">—</td>
                  })}
                </tr>
              )
            })}
            {(["google", "bing"] as const).flatMap((src) =>
              urls.map((u) => {
                const pg = (c: (typeof cols)[number]) => c.w.search?.[src].pages.find((x) => x.url === u)
                return (
                  <tr key={`${src}${u}`}>
                    <td className="px-2 py-1.5 align-top">
                      <b>{src === "google" ? "Google" : "Bing"}</b> {short(u)} — impressions · clicks
                    </td>
                    <td className="px-2 py-1.5 align-top text-slate-500">equal window before each →</td>
                    {cols.map((c) => {
                      const x = pg(c)
                      return x ? <Cell key={c.n} label={x.label} text={`${x.before.impressions}→${x.after.impressions} · ${x.before.clicks}→${x.after.clicks}`} why={x.why} /> : <td key={c.n} className="px-2 py-1.5">—</td>
                    })}
                  </tr>
                )
              })
            )}
            {urls.map((u) => {
              const ga = (c: (typeof cols)[number]) => c.w.analytics?.pages.find((x) => x.url === u)
              return (
                <tr key={`ga4${u}`}>
                  <td className="px-2 py-1.5 align-top">
                    <b>GA4 landing sessions</b> {short(u)} — sessions · engaged · key events
                  </td>
                  <td className="px-2 py-1.5 align-top text-slate-500">equal window before each →</td>
                  {cols.map((c) => {
                    const x = ga(c)
                    if (!c.w.analytics) return <td key={c.n} className="px-2 py-1.5 align-top text-slate-400">{c.frozen ? "not measured when frozen" : "—"}</td>
                    return x ? (
                      <Cell
                        key={c.n}
                        label={x.label}
                        text={`${x.before.sessions}→${x.after.sessions} · ${x.before.engagedSessions}→${x.after.engagedSessions} · ${x.before.keyEvents}→${x.after.keyEvents}${x.after.aiAssistantSessions ? ` (AI Assistant ${x.before.aiAssistantSessions}→${x.after.aiAssistantSessions})` : ""}`}
                        why={x.why}
                      />
                    ) : (
                      <td key={c.n} className="px-2 py-1.5">—</td>
                    )
                  })}
                </tr>
              )
            })}
            {urls.map((u) => {
              const pg = (c: (typeof cols)[number]) => c.w.pages?.find((x) => x.url === u)
              return (
                <tr key={`crawl${u}`}>
                  <td className="px-2 py-1.5 align-top">
                    <b>Verified crawler visits</b> {short(u)}
                  </td>
                  <td className="px-2 py-1.5 align-top text-slate-500">equal window before each →</td>
                  {cols.map((c) => {
                    const x = pg(c)
                    return x ? <Cell key={c.n} label={x.crawlerVisits.label} text={`${x.crawlerVisits.before}→${x.crawlerVisits.after}`} /> : <td key={c.n} className="px-2 py-1.5">—</td>
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {(first.blockers?.length ?? 0) > 0 && <p className="text-[11px] text-amber-700">{first.blockers!.join(" ")}</p>}
      {(first.overlaps?.length ?? 0) > 0 && <p className="text-[11px] text-amber-700">Overlapping on these pages: {first.overlaps!.map((o) => `${ivRef(o.number)} ${o.title}`).join(", ")} — effects cannot be told apart.</p>}
      <p className="text-[10px] text-slate-500">
        {first.note} AI answers: the 1st, 2nd and 4th weekly observation after the change against the frozen baseline. Search: equal final-day windows either side of the go-live day,
        which is left out. GA4: sessions that began on the page, same windows; downstream observations, never credited to the change. Consumer-app captures since the change: {first.consumerAppCapturesSinceChange ?? 0} (a separate sample, not compared here).
      </p>
      <div className="flex flex-wrap gap-3">
        {cols.map((c) =>
          c.w.due && new Date().toISOString().slice(0, 10) >= c.w.due ? <FreezeWindow key={c.n} siteId={siteId} id={id} window={c.n} frozen={c.frozen} /> : null
        )}
      </div>
    </div>
  )
}

function ChecksPanel({ checks }: { checks: Checks }) {
  if (!checks.live) return <p className="text-[11px] text-slate-500">{checks.note}</p>
  return (
    <div className="space-y-2 text-[11px]">
      {(checks.pages ?? []).map((p) => (
        <div key={p.url}>
          <p className="font-semibold text-slate-700">
            {short(p.url)} <span className="font-normal text-slate-500">· last checked {when(p.checkedAt)}</span>
          </p>
          <ul className="ml-3 space-y-0.5">
            {Object.entries(p.checks).map(([k, c]) => (
              <li key={k}>
                <span className={STATE[c.state][1]}>{STATE[c.state][0]}</span> {k}: {c.detail}
              </li>
            ))}
            {p.cms.map((c) => (
              <li key={c.id}>
                <span className={STATE[c.state][1]}>{STATE[c.state][0]}</span> CMS: {c.detail}
              </li>
            ))}
            <li className="text-slate-500">IndexNow: {p.indexNow ? `submitted ${when(p.indexNow.at)} (${p.indexNow.ok ? "accepted" : "refused"}) — a submission is not indexing` : "no submission since the change"}</li>
          </ul>
        </div>
      ))}
      {(checks.deploys?.length ?? 0) > 0 && <p className="text-slate-600">Recorded website changes: {checks.deploys!.map((d) => `${d.kind} ${d.value}`).join(", ")}</p>}
      <p className="text-[10px] text-slate-500">From the daily SEO check, page fingerprints, the sitemap, the CMS and IndexNow — no extra crawl and no forced recrawl.</p>
    </div>
  )
}

function BriefPanel({ iv }: { iv: Intervention }) {
  const b = iv.brief
  if (!b || !Object.keys(b).length) return <p className="text-[11px] text-slate-500">{iv.plan ? `Plan: ${iv.plan}` : "No brief (created before briefs existed)."}</p>
  const list = (title: string, xs?: string[]) =>
    xs?.length ? (
      <div>
        <p className="font-semibold text-slate-700">{title}</p>
        <ul className="ml-4 list-disc">
          {xs.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </div>
    ) : null
  return (
    <div className="space-y-2 text-[11px] text-slate-700">
      {b.decisionNeeded && <p className="text-amber-700">{b.decisionNeeded}</p>}
      {iv.plan && (
        <p className="whitespace-pre-line">
          <b>Plan:</b> {iv.plan}
        </p>
      )}
      {b.intents?.map((x) => (
        <p key={x.key}>
          <b>{x.key}</b> “{x.question}” — intent: {x.intent.replace(/_/g, " ")}
          {b.coverage?.find((c) => c.key === x.key) ? ` · coverage: ${b.coverage.find((c) => c.key === x.key)!.class?.replace(/_/g, " ") ?? "—"}` : ""}
        </p>
      ))}
      {b.benefit && (
        <p>
          <b>What a reader gains:</b> {b.benefit}
        </p>
      )}
      {b.external && (
        <p>
          <b>Outside work:</b> channel {b.external.channel || "—"} · useful to: {b.external.audience || "—"} · signal: {b.external.signal || "—"}
        </p>
      )}
      {b.evidence && (
        <p className="text-slate-500">
          Evidence: {b.evidence.opportunities} opportunit{b.evidence.opportunities === 1 ? "y" : "ies"}, {b.evidence.answers} answers ({Object.entries(b.evidence.byCohort).map(([k, v]) => `${k === "app" ? "consumer app" : "API"} ${v}`).join(", ")})
        </p>
      )}
      {list("Editorial requirements", b.editorial)}
      {list("Validation checklist", b.checklist)}
      {list("Outcome signals", b.metrics)}
    </div>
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
  const live = Boolean(iv.implementedAt)
  const outside = OUTSIDE.has(iv.actionType)
  const [refs, checksRes, impactRes, openTasks, stepsRes, presRes] = await Promise.all([
    geoRefs(site.id, iv.id),
    live ? geoChecks(site.id, iv.id) : Promise.resolve({ data: undefined }),
    live ? geoImpact(site.id, iv.id) : Promise.resolve({ data: undefined }),
    geoOpenBoardTasks(),
    outside ? geoExternalSteps(site.id, iv.id) : Promise.resolve({ data: undefined, error: undefined }),
    outside ? geoPresences(site.id) : Promise.resolve({ data: undefined }),
  ])
  const presences = (presRes.data?.entries ?? []).filter((e) => e.status !== "retired").map((e) => ({ id: e.id, name: e.displayName, status: e.status }))
  const checks = checksRes.data ?? null
  const impact = impactRes.data ?? null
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
        <Summary iv={iv} people={people} checks={checks} impact={impact} />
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
          · Questions: {iv.promptKeys.join(", ") || "none"}
        </p>
        {iv.overlapsWith.length > 0 && (
          <p className="text-[11px] text-amber-700">
            {iv.overlapsWith.map(ivRef).join(", ")} {iv.overlapsWith.length === 1 ? "is" : "are"} open on the same page at the same time. Any change in the numbers cannot be
            credited to one of them alone.
          </p>
        )}
        {iv.implementedAt && (
          <p className="text-[11px] text-slate-700">
            <b>What changed:</b> {iv.changeSummary} · pages: {iv.affectedUrls.map(short).join(", ") || "—"}
            {iv.rolledBackAt ? ` · rolled back ${when(iv.rolledBackAt)}` : ""}
          </p>
        )}
        <Ladder iv={iv} checks={checks} />
        <StatusActions siteId={site.id} iv={iv} />
      </section>

      {impact && (
        <section className={section}>
          <h4 className={h}>Before and after</h4>
          <BeforeAfter impact={impact} siteId={site.id} id={iv.id} />
        </section>
      )}

      <details className={section} open={iv.status === "approved" || iv.status === "in_progress"}>
        <summary className={`${h} cursor-pointer`}>Brief and links — where the work happens</summary>
        <BriefPanel iv={iv} />
        {refs.data ? <LinksPanel siteId={site.id} id={iv.id} refs={refs.data} people={team} openTasks={openTasks} presences={outside ? presences : []} /> : <p className="text-xs text-rose-700">{refs.error}</p>}
      </details>

      {outside && (
        <details className={section} open={iv.status === "approved" || iv.status === "in_progress" || iv.status === "implemented"}>
          <summary className={`${h} cursor-pointer`}>
            Outside steps ({stepsRes.data?.steps.length ?? 0}){stepsRes.data?.followUp?.overdue ? " — follow-up overdue" : ""}
          </summary>
          {stepsRes.data ? <Steps data={stepsRes.data} /> : <p className="text-xs text-rose-700">{stepsRes.error}</p>}
          {["approved", "in_progress", "implemented", "verified"].includes(iv.status) ? (
            <ExternalStepForm siteId={site.id} id={iv.id} presences={presences} />
          ) : (
            <p className="text-[11px] text-slate-500">Steps can be recorded once the improvement is approved.</p>
          )}
          <p className="text-[10px] text-slate-500">
            Verified needs the published page in the{" "}
            <Link href={`${base}/geo/sources/presence`} className="underline">
              register
            </Link>
            , verified there. Nothing is sent from OPS.
          </p>
        </details>
      )}

      {checks && (
        <details className={section} open={iv.status === "implemented"}>
          <summary className={`${h} cursor-pointer`}>Is it on the live page — automatic checks ({checks.summary ?? "n/a"})</summary>
          <ChecksPanel checks={checks} />
        </details>
      )}

      <details className={section}>
        <summary className={`${h} cursor-pointer`}>Opportunities it answers ({opportunities.filter((o) => !o.unlinkedAt).length})</summary>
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
      </details>

      <details className={section} open={iv.status === "approved" || iv.status === "proposed"}>
        <summary className={`${h} cursor-pointer`}>Baseline — before the change {latest ? `(frozen ${when(latest.asOf)}${latest.retrospective ? ", retrospective" : ""})` : "(not frozen yet)"}</summary>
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
            Evidence also frozen at verification ({when(verification.asOf)}), with the automatic checks.
          </p>
        )}
      </details>

      <details className={section}>
        <summary className={`${h} cursor-pointer`}>Details and scope</summary>
        <DetailsForm siteId={site.id} iv={iv} people={team} />
        <ScopeForm siteId={site.id} iv={iv} linked={opportunities} candidates={candidates} />
      </details>

      <details className={section}>
        <summary className={`${h} cursor-pointer`}>History ({events.length})</summary>
        <History events={events} people={people} />
      </details>
    </div>
  )
}
