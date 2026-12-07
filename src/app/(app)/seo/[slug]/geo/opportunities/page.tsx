import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady, loadOpsPeople } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../ui"
import { geoOpportunities } from "../intel-actions"
import { GenerateButton, OppDecide } from "../intel-controls"
import { geoInterventions } from "../intervention-actions"
import { STATUS_LABEL as IV_STATUS, ivRef } from "../intervention-labels"
import type { InterventionsView } from "../intervention-types"
import { SOURCE_LABEL } from "../intel-labels"
import type { Opportunity } from "../intel-types"
import { AnswerLink, Chip, SafeLink } from "../intel-ui"
import { GeoNav } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Opportunities: recommended GEO tasks, each with the answers and citations behind it. Worked out
 * by rules from stored answers and the site's own page list — an existing page is improved before
 * a new one is proposed. External tasks (publishers, marketplaces, community) are hypotheses.
 * Owner approval only; nothing is written to the CMS or published.
 */

const GAP: Record<string, string> = {
  common_gap: "Common gap",
  provider_gap: "Provider-specific gap",
  citation_gap: "Citation gap",
  recognition_gap: "Recognition gap",
  authority_gap: "Authority gap",
  commercial_availability: "Commercial availability",
  geography: "Geography",
  unresolved_claim: "Unresolved claim",
}

const GAP_HINT: Record<string, string> = {
  common_gap: "Every engine that answered misses PranaJiva",
  provider_gap: "One engine names PranaJiva, another does not",
  citation_gap: "PranaJiva named, pranajiva.in not cited",
  recognition_gap: "The name is read as something else",
  authority_gap: "Competitors or other websites are consistently chosen instead",
}

const TARGET: Record<string, string> = {
  existing: "Improve an existing page",
  new: "New page",
  external: "Outside the website",
  technical: "Technical fix",
  unknown: "Site coverage unknown",
}

const STATUS: Record<string, [string, "slate" | "emerald" | "amber" | "rose"]> = {
  proposed: ["Proposed", "slate"],
  approved: ["Approved", "emerald"],
  deferred: ["Deferred", "amber"],
  rejected: ["Rejected", "rose"],
}

/** A week key (YYYY-MM-DD) as "7 Dec 2026"; the key is a calendar date, so no time zone shift. */
const day = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })

const engineOf = (a: { provider: string; mode: string }) => (/(API|app)$/.test(a.provider) ? a.provider : a.mode === "app" ? `${a.provider} app` : `${a.provider} API`)

function Card({ o, siteId, base, people, ivs }: { o: Opportunity; siteId: string; base: string; people: Record<string, string>; ivs: InterventionsView["byOpportunity"][string] }) {
  const [label, tone] = STATUS[o.status]
  const ev = o.evidence
  return (
    <li className={`space-y-2 py-4 ${o.current ? "" : "opacity-60"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={o.priority === 1 ? "rose" : o.priority === 2 ? "amber" : "slate"} title="1 = commercial PJ-07, composition PJ-11, conflicts, brand confusion">
          P{o.priority}
        </Chip>
        <Chip tone="sky" title={GAP_HINT[o.gapType]}>
          {GAP[o.gapType] ?? o.gapType}
        </Chip>
        <Chip tone="violet">{TARGET[o.targetKind] ?? o.targetKind}</Chip>
        <Chip tone={tone}>{label}</Chip>
        {!o.current && (
          <span className="text-[10px] font-semibold text-slate-500">
            {o.tracking?.clearedWindow
              ? `not found since the week of ${day(o.tracking.clearedWindow)}${o.tracking.clearedReason === "rules_changed" ? " (the rules that found it changed)" : " (the answers no longer show it)"}`
              : "no longer found by the latest analysis"}
          </span>
        )}
      </div>
      <h4 className="text-sm font-bold text-slate-900">{o.title}</h4>
      {o.tracking?.firstWindow && (
        <p className="text-[11px] text-slate-500" title={o.tracking.weekList.map((w) => `week of ${day(w)}`).join(", ")}>
          {o.tracking.weeks <= 1 ? `Found in 1 week — ${day(o.tracking.firstWindow)}` : `Found in ${o.tracking.weeks} weeks — first ${day(o.tracking.firstWindow)}, last ${day(o.tracking.lastWindow!)}`}
          {o.current && o.tracking.weeks > 1 ? " · persisting" : ""}
          {o.tracking.evidenceRecords > 1 ? ` · ${o.tracking.evidenceRecords} weekly evidence records kept` : ""}
        </p>
      )}
      {o.targetUrl && (
        <p className="text-[11px]">
          Target: <SafeLink href={o.targetUrl}>{o.targetUrl}</SafeLink>
        </p>
      )}
      <p className="text-xs text-slate-800">{o.action}</p>
      <p className="text-[11px] text-slate-600">
        <b>Why:</b> {o.rationale}
      </p>
      {o.humanCheck && (
        <p className="text-[11px] text-slate-600">
          <b>Check first:</b> {o.humanCheck}
        </p>
      )}
      <details className="text-[11px]">
        <summary className="cursor-pointer font-semibold text-slate-600">
          Evidence — {ev.answers.length} answer{ev.answers.length === 1 ? "" : "s"}
          {ev.sources.length ? `, ${ev.sources.length} website${ev.sources.length === 1 ? "" : "s"}` : ""}
          {ev.pages?.length ? `, ${ev.pages.length} page${ev.pages.length === 1 ? "" : "s"} of the site` : ""}
        </summary>
        <div className="mt-2 space-y-3 rounded-lg bg-slate-50 p-3">
          <ul className="space-y-1.5">
            {ev.answers.map((a) => (
              <li key={a.requestId}>
                <AnswerLink base={base} requestId={a.requestId} engine={engineOf(a)} promptKey={a.promptKey} />
                <span className="text-slate-500"> · brand verdict: {a.verdict ?? "not named"}</span>
                <div className="text-slate-600">“{a.excerpt}”</div>
              </li>
            ))}
          </ul>
          {ev.contrast && ev.contrast.length > 0 && (
            <div>
              <b className="text-slate-700">Answers that do name PranaJiva (for comparison)</b>
              <ul className="mt-1 space-y-1.5">
                {ev.contrast.map((a) => (
                  <li key={a.requestId}>
                    <AnswerLink base={base} requestId={a.requestId} engine={engineOf(a)} promptKey={a.promptKey} />
                    <div className="text-slate-600">“{a.excerpt}”</div>
                    {a.cited.length > 0 && (
                      <div className="text-slate-500">
                        Cited:{" "}
                        {a.cited.map((u, i) => (
                          <span key={u}>
                            {i ? ", " : ""}
                            <SafeLink href={u}>{u}</SafeLink>
                          </span>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {ev.sources.length > 0 && (
            <div>
              <b className="text-slate-700">Cited instead</b>
              <ul className="mt-1 space-y-0.5">
                {ev.sources.map((s) => (
                  <li key={s.host}>
                    {s.host} <span className="text-slate-500">({SOURCE_LABEL[s.label] ?? s.label}, {s.answers} answer{s.answers === 1 ? "" : "s"})</span>
                    {s.urls.map((u) => (
                      <div key={u} className="pl-3">
                        <SafeLink href={u}>{u}</SafeLink>
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {ev.competitors && ev.competitors.length > 0 && (
            <p>
              <b className="text-slate-700">Brands put forward:</b> {ev.competitors.map((c) => `${c.name} (${c.answers})`).join(", ")}
            </p>
          )}
          {ev.pages && ev.pages.length > 0 && (
            <div>
              <b className="text-slate-700">The site&apos;s pages checked</b>
              <ul className="mt-1 space-y-0.5">
                {ev.pages.map((p) => (
                  <li key={p.url}>
                    <SafeLink href={p.url}>{p.title ?? p.url}</SafeLink>
                    <span className="text-slate-500">
                      {" "}
                      — matched {p.matched.join(", ")}
                      {p.pageType ? ` · ${p.pageType} page` : ""}
                      {p.confidence != null ? ` · confidence ${Math.round(p.confidence * 100)}%` : ""}
                      {p.indexable ? "" : " · not indexable"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {ev.claims && ev.claims.length > 0 && (
            <ul className="space-y-1">
              {ev.claims.map((c) => (
                <li key={c.claimId}>
                  “{c.quote}” <span className="text-slate-500">— {c.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
      {o.decidedBy && (
        <p className="text-[11px] text-slate-500">
          {label} by {people[o.decidedBy] ?? "someone"} {when(o.decidedAt)}
          {o.decisionNote ? ` — ${o.decisionNote}` : ""}
        </p>
      )}
      <OppDecide siteId={siteId} id={o.id} status={o.status} />
      <p className="text-[11px] text-slate-600">
        {ivs?.length ? (
          <>
            Improvement{ivs.length === 1 ? "" : "s"}:{" "}
            {ivs.map((i, n) => (
              <span key={i.id}>
                {n ? ", " : ""}
                <Link href={`${base}/geo/opportunities/improvements/${i.id}`} className="font-semibold underline">
                  {ivRef(i.number)}
                </Link>{" "}
                ({IV_STATUS[i.status][0].toLowerCase()})
              </span>
            ))}{" "}
            ·{" "}
          </>
        ) : null}
        <Link href={`${base}/geo/opportunities/improvements/new?opp=${o.id}`} className="underline">
          Plan an improvement
        </Link>
      </p>
    </li>
  )
}

export default async function GeoOpportunitiesPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ status?: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const { status } = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const res = await geoOpportunities(site.id)
  const iv = await geoInterventions(site.id)
  const byOpp = iv.data?.byOpportunity ?? {}
  const openIvs = (iv.data?.interventions ?? []).filter((i) => i.status !== "closed").length
  const all = res.opportunities ?? []
  const shown = all.filter((o) => (status ? o.status === status : o.status === "proposed" || o.status === "approved"))
  const people = await loadOpsPeople(all.map((o) => o.decidedBy))
  const count = (s: string) => all.filter((o) => o.status === s).length
  const tabs: Array<[string | undefined, string]> = [
    [undefined, `Open (${count("proposed") + count("approved")})`],
    ["proposed", `Proposed (${count("proposed")})`],
    ["approved", `Approved (${count("approved")})`],
    ["deferred", `Deferred (${count("deferred")})`],
    ["rejected", `Rejected (${count("rejected")})`],
  ]

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="opportunities" />
      <nav className="flex flex-wrap gap-2 text-xs" aria-label="Opportunities and improvements">
        <span className="rounded-full border border-slate-900 bg-slate-900 px-3 py-1 font-semibold text-white">Opportunities</span>
        <Link href={`${base}/geo/opportunities/improvements`} className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-600">
          Improvements ({iv.error ? "not loaded" : openIvs})
        </Link>
      </nav>
      {/* A failed load is never drawn as an empty list: no zero counts, no "No tasks yet". */}
      {res.error ? (
        <div role="alert" className="space-y-1 rounded-xl border border-rose-200 bg-rose-50 p-5 text-xs text-rose-800">
          <p className="font-bold">The tasks could not be loaded. This is not an empty list.</p>
          <p>{res.error}</p>
          <p>Nothing was changed. Reload the page in a minute.</p>
        </div>
      ) : (
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-xs font-bold text-slate-900">Recommended GEO tasks</h3>
          <p className="text-[11px] text-slate-500">
            Each task links to the answers and citations behind it. Website tasks were checked against the site&apos;s own page list (from the SEO check) — an existing page is
            improved before a new one is suggested. Tasks outside the website are hypotheses about where engines look, never proof of cause, and never paid placement, fake
            reviews or outreach in PranaJiva&apos;s name. Approving a task records the decision; nothing is drafted or published from here.
          </p>
        </div>
        <GenerateButton siteId={site.id} />
        <nav className="flex flex-wrap gap-2" aria-label="Task status">
          {tabs.map(([s, l]) => (
            <a
              key={l}
              href={s ? `?status=${s}` : "?"}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${status === s ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600"}`}
            >
              {l}
            </a>
          ))}
        </nav>
        {shown.length === 0 && <p className="text-xs text-slate-500">{all.length ? "Nothing here." : "No tasks yet. Analyse the stored answers (Competitors), then find opportunities."}</p>}
        {/* The API baseline and consumer-app captures are separate measurements and are never mixed. */}
        {(
          [
            ["api", "API baseline", "From the OpenAI and Gemini API runs — the measurement."],
            ["app", "Consumer apps", "From answers captured by hand in the ChatGPT and Gemini apps — a separate, smaller sample, never combined with the API baseline."],
          ] as const
        ).map(([cohort, title, hint]) => {
          const list = shown.filter((o) => o.current && (o.evidence.cohort ?? (o.ruleKey.startsWith("app:") ? "app" : "api")) === cohort)
          if (!list.length) return null
          return (
            <div key={cohort} className="space-y-1 pt-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                {title} ({list.length}) <span className="font-normal normal-case tracking-normal text-slate-500">— {hint}</span>
              </h4>
              <ul className="divide-y divide-slate-100">
                {list.map((o) => (
                  <Card key={o.id} o={o} siteId={site.id} base={base} people={people} ivs={byOpp[o.id]} />
                ))}
              </ul>
            </div>
          )
        })}
        {shown.some((o) => !o.current) && (
          <details className="pt-2">
            <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wide text-slate-500">
              No longer found ({shown.filter((o) => !o.current).length}) <span className="font-normal normal-case tracking-normal">— earlier tasks the latest analysis does not produce; kept for the record</span>
            </summary>
            <ul className="divide-y divide-slate-100">
              {shown
                .filter((o) => !o.current)
                .map((o) => (
                  <Card key={o.id} o={o} siteId={site.id} base={base} people={people} ivs={byOpp[o.id]} />
                ))}
            </ul>
          </details>
        )}
      </section>
      )}
    </div>
  )
}
