import { notFound } from "next/navigation"

import { geoReady, loadOpsPeople } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../ui"
import { geoClaims, geoFacts } from "../intel-actions"
import { ClaimReview, FactForm, FactsToolbar } from "../intel-controls"
import type { ClaimRow, FactRow } from "../intel-types"
import { AnswerLink, Chip, SafeLink, ScopeLine } from "../intel-ui"
import { GeoNav } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Fact review: what AI answers say about PranaJiva, checked against an approved, frozen snapshot
 * of PranaJiva's facts. "Conflict" only when an approved fact says otherwise; anything about
 * health, regulation or certification without documents is for a person to judge, never marked
 * false automatically. Answers older than the snapshot are labelled "retrospectively reviewed".
 */

const VERDICT: Record<string, [string, "rose" | "amber" | "emerald" | "slate"]> = {
  conflict: ["Conflicts with approved facts", "rose"],
  needs_review: ["Needs review", "amber"],
  consistent: ["Consistent", "emerald"],
  not_a_claim: ["Not a claim", "slate"],
}

const STATUS: Record<string, [string, "emerald" | "amber" | "slate"]> = {
  verified: ["Verified", "emerald"],
  needs_evidence: ["Needs evidence", "amber"],
  retired: ["Retired", "slate"],
}

function ClaimItem({ c, siteId, base, people }: { c: ClaimRow; siteId: string; base: string; people: Record<string, string> }) {
  const [label, tone] = VERDICT[c.verdict] ?? [c.verdict, "slate"]
  return (
    <li className="space-y-1.5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={tone}>{label}</Chip>
        {c.severity === "high" && <Chip tone="rose">high</Chip>}
        <span className="text-[11px] font-semibold text-slate-700">{c.claimType}</span>
        {c.foundBy === "ai" && (
          <Chip tone="amber" title="Found by the optional AI extractor; judged by the same fact rules">
            AI-proposed
          </Chip>
        )}
        <span className="text-[11px] text-slate-500">
          <AnswerLink base={base} requestId={c.requestId} engine={c.engine} promptKey={c.promptKey} />
          {c.factBasis === "retrospective" ? " · checked against a retrospectively reviewed snapshot" : ""}
        </span>
      </div>
      <blockquote className="border-l-2 border-slate-300 pl-3 text-xs text-slate-800">“{c.quote}”</blockquote>
      <p className="text-[11px] text-slate-600">
        {c.reason}
        {c.factKey ? (
          <span className="text-slate-500">
            {" "}
            (fact {c.factKey}
            {c.factValue ? ` = ${c.factValue}` : ""}
            {c.snapshotVersion ? `, snapshot v${c.snapshotVersion}` : ""})
          </span>
        ) : null}
      </p>
      {c.review ? (
        <p className="text-[11px] text-slate-600">
          Reviewed by {people[c.review.by] ?? "someone"} {when(c.review.at)}: <b>{VERDICT[c.review.verdict]?.[0] ?? c.review.verdict}</b> — {c.review.rationale}
          {c.review.evidenceUrl && (
            <>
              {" "}
              · <SafeLink href={c.review.evidenceUrl}>evidence</SafeLink>
            </>
          )}
          {c.autoVerdict !== c.review.verdict ? <span className="text-slate-400"> (rule said: {VERDICT[c.autoVerdict]?.[0] ?? c.autoVerdict})</span> : null}
        </p>
      ) : null}
      <details className="text-xs">
        <summary className="cursor-pointer text-[11px] font-semibold text-slate-500">{c.review ? "Review again" : "Review"}</summary>
        <div className="mt-2">
          <ClaimReview siteId={siteId} claimId={c.id} />
        </div>
      </details>
    </li>
  )
}

function FactItem({ f, siteId, people }: { f: FactRow; siteId: string; people: Record<string, string> }) {
  const [label, tone] = STATUS[f.status]
  return (
    <li className="py-2">
      <details>
        <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-xs">
          <Chip tone={tone}>{label}</Chip>
          <b className="text-slate-900">{f.label}</b>
          <span className="text-slate-700">{f.value}</span>
          {f.scope && <span className="text-[11px] text-slate-500">— {f.scope}</span>}
          <span className="text-[10px] text-slate-400">
            {f.key}
            {f.asOf ? ` · as of ${f.asOf}` : ""} · {f.origin === "catalogue" ? "live catalogue" : f.updatedBy === "seed" ? "seeded" : `edited by ${people[f.updatedBy ?? ""] ?? "someone"}`}
          </span>
        </summary>
        <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-3">
          {(f.sourceUrl || f.sourceNote) && (
            <p className="text-[11px] text-slate-600">
              Source: {f.sourceUrl && <SafeLink href={f.sourceUrl}>{f.sourceUrl}</SafeLink>} {f.sourceNote}
            </p>
          )}
          <FactForm siteId={siteId} fact={f} />
        </div>
      </details>
    </li>
  )
}

export default async function GeoFactsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ all?: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const { all } = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const [fr, cr] = await Promise.all([geoFacts(site.id), geoClaims(site.id)])
  const facts = fr.data
  const claims = cr.data
  const people = await loadOpsPeople([
    ...(facts?.facts ?? []).map((f) => f.updatedBy),
    ...(facts?.snapshots ?? []).map((s) => s.approvedBy),
    ...(claims?.claims ?? []).map((c) => c.review?.by ?? null),
  ])
  const list = claims?.claims ?? []
  const open = list.filter((c) => c.verdict === "conflict" || (c.verdict === "needs_review" && c.severity === "high"))
  const rest = list.filter((c) => !open.includes(c))
  const products = (facts?.facts ?? []).filter((f) => f.type === "product")
  const company = (facts?.facts ?? []).filter((f) => f.type !== "product")
  const latest = facts?.snapshots[0]

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="facts" />
      {(fr.error || cr.error) && <p className="text-xs text-rose-700">{fr.error ?? cr.error}</p>}

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-xs font-bold text-slate-900">Claims to review first ({open.length})</h3>
          <span className="text-[11px] text-slate-500">Conflicts with approved facts, and high-severity claims (health, certification, testing) that need a person.</span>
        </div>
        {claims && <ScopeLine runs={claims.runs} base={base} withFacts />}
        {!latest && <p className="text-xs text-amber-700">No fact snapshot is approved yet, so no claims have been checked. Review the facts below, approve a snapshot, then analyse again (Competitors → Analyse stored answers).</p>}
        {latest && !list.length && <p className="text-xs text-slate-500">No claims found yet. Analyse the stored answers after approving the snapshot.</p>}
        <ul className="divide-y divide-slate-100">
          {open.map((c) => (
            <ClaimItem key={c.id} c={c} siteId={site.id} base={base} people={people} />
          ))}
        </ul>
        {rest.length > 0 && (
          <details open={all === "1"}>
            <summary className="cursor-pointer text-[11px] font-semibold text-slate-600">Other claims ({rest.length}) — consistent, low severity or already reviewed</summary>
            <ul className="divide-y divide-slate-100">
              {rest.map((c) => (
                <ClaimItem key={c.id} c={c} siteId={site.id} base={base} people={people} />
              ))}
            </ul>
          </details>
        )}
      </section>

      {facts && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h3 className="text-xs font-bold text-slate-900">PranaJiva&apos;s facts</h3>
            <p className="text-[11px] text-slate-500">
              Claims are checked against the latest approved snapshot, never against this list directly, so editing a fact cannot change an earlier judgement. Seven years is
              the practice, not the company: the company was incorporated on 27 March 2026 and pranajiva.in launched in 2026. Certifications, lab testing and named people
              stay “needs evidence” until documents are recorded here — no clinical qualification is ever inferred.
            </p>
            <p className="mt-1 text-[11px] text-slate-600">
              {latest ? (
                <>
                  Latest snapshot: <b>v{latest.version}</b>, {latest.facts} facts, approved by {people[latest.approvedBy] ?? "someone"} {when(latest.approvedAt)}
                  {latest.note ? ` — ${latest.note}` : ""}.
                </>
              ) : (
                "No snapshot approved yet."
              )}{" "}
              {facts.changedSinceSnapshot ? <b className="text-amber-700">The facts have changed since — approve a new snapshot to use them.</b> : null}
            </p>
          </div>
          <FactsToolbar siteId={site.id} changed={facts.changedSinceSnapshot} />
          <ul className="divide-y divide-slate-100">
            {company.map((f) => (
              <FactItem key={f.id} f={f} siteId={site.id} people={people} />
            ))}
          </ul>
          <details>
            <summary className="cursor-pointer text-[11px] font-semibold text-slate-600">Products from the live catalogue ({products.length})</summary>
            <ul className="divide-y divide-slate-100">
              {products.map((f) => (
                <FactItem key={f.id} f={f} siteId={site.id} people={people} />
              ))}
            </ul>
          </details>
          <details>
            <summary className="cursor-pointer text-[11px] font-semibold text-slate-600">Add a fact</summary>
            <div className="mt-2 rounded-lg bg-slate-50 p-3">
              <FactForm siteId={site.id} />
            </div>
          </details>
        </section>
      )}
    </div>
  )
}
