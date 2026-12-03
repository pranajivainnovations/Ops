import Link from "next/link"

import { MARKET_LABEL, type BrandEntity, type Market, type RequestState, type RunStatus } from "@/lib/geo"

import type { Metrics, Rate, RunCosts } from "./actions"

/** Display pieces shared by the GEO screens. Server-safe (no hooks). */

export const usd = (v: number | null | undefined) => (v == null ? "—" : `$${v.toFixed(Math.abs(v) < 1 ? 4 : 2)}`)

export function GeoNav({
  base,
  active,
}: {
  base: string
  active: "overview" | "readiness" | "impact" | "keywords" | "trends" | "schedule" | "accuracy" | "compare" | "competitors" | "sources" | "facts" | "opportunities" | "topics" | "report" | "questions" | "settings" | "run" | "answer"
}) {
  const tabs: Array<[typeof active, string, string]> = [
    ["overview", "Overview & runs", `${base}/geo`],
    ["readiness", "Readiness", `${base}/geo/readiness`],
    ["impact", "Business Impact", `${base}/geo/impact`],
    ["keywords", "Keywords", `${base}/geo/keywords`],
    ["trends", "Trends", `${base}/geo/trends`],
    ["schedule", "Schedule", `${base}/geo/schedule`],
    ["compare", "Compare", `${base}/geo/compare`],
    ["competitors", "Competitors", `${base}/geo/competitors`],
    ["sources", "Sources", `${base}/geo/sources`],
    ["facts", "Fact review", `${base}/geo/facts`],
    ["opportunities", "Opportunities", `${base}/geo/opportunities`],
    ["topics", "Topics", `${base}/geo/topics`],
    ["report", "Weekly report", `${base}/geo/report`],
    ["questions", "Questions", `${base}/geo/questions`],
    ["settings", "Settings", `${base}/geo/settings`],
  ]
  return (
    <nav className="flex flex-wrap items-center gap-2" aria-label="GEO sections">
      <Link href={base} className="mr-2 text-xs font-semibold text-slate-500 hover:text-slate-800">
        ← SEO health
      </Link>
      {tabs.map(([k, label, href]) => (
        <Link
          key={k}
          href={href}
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            k === active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}

const RUN: Record<RunStatus, [string, string]> = {
  queued: ["Queued", "bg-slate-100 text-slate-700 ring-slate-200"],
  running: ["Running", "bg-sky-50 text-sky-800 ring-sky-200"],
  completed: ["Completed", "bg-emerald-50 text-emerald-800 ring-emerald-200"],
  partial: ["Partly answered", "bg-amber-50 text-amber-800 ring-amber-200"],
  failed: ["No answers", "bg-rose-50 text-rose-800 ring-rose-200"],
  cancelled: ["Cancelled", "bg-slate-100 text-slate-600 ring-slate-200"],
  budget_blocked: ["Stopped by budget", "bg-rose-50 text-rose-800 ring-rose-200"],
}

const REQ: Record<RequestState, [string, string]> = {
  queued: ["Waiting", "bg-slate-100 text-slate-700 ring-slate-200"],
  running: ["Sending", "bg-sky-50 text-sky-800 ring-sky-200"],
  retry_wait: ["Retrying soon", "bg-amber-50 text-amber-800 ring-amber-200"],
  succeeded: ["Answered", "bg-emerald-50 text-emerald-800 ring-emerald-200"],
  partial: ["Cut short", "bg-amber-50 text-amber-800 ring-amber-200"],
  refused: ["Declined", "bg-amber-50 text-amber-800 ring-amber-200"],
  failed: ["Failed", "bg-rose-50 text-rose-800 ring-rose-200"],
  skipped: ["Not sent", "bg-slate-100 text-slate-600 ring-slate-200"],
  cancelled: ["Cancelled", "bg-slate-100 text-slate-600 ring-slate-200"],
  uncertain: ["Outcome unknown", "bg-rose-50 text-rose-800 ring-rose-200"],
}

const chip = "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset"

export const RunChip = ({ status }: { status: RunStatus }) => <span className={`${chip} ${RUN[status][1]}`}>{RUN[status][0]}</span>
export const StateChip = ({ state }: { state: RequestState }) => <span className={`${chip} ${REQ[state][1]}`}>{REQ[state][0]}</span>
export const stateLabel = (s: string) => REQ[s as RequestState]?.[0] ?? s

/** A rate with its counts. N/A when there is nothing to divide by — never 0%. */
export function RateValue({ rate }: { rate: Rate }) {
  return (
    <span className="tabular-nums">
      <b className="text-slate-900">{rate.pct == null ? "N/A" : `${rate.pct}%`}</b>
      <span className="ml-1 text-[11px] text-slate-500">
        {rate.num} of {rate.den}
      </span>
    </span>
  )
}

export function Yes({ value }: { value: boolean | null }) {
  if (value == null) return <span className="text-slate-400">—</span>
  return value ? <span className="font-semibold text-emerald-700">Yes</span> : <span className="text-slate-500">No</span>
}

/** The brand verdict for one answer. "Review" and "Other meaning" never count as mentions. */
export function BrandVerdict({ entity, keyword }: { entity: BrandEntity | null; keyword: boolean | null }) {
  if (keyword == null && entity == null) return <span className="text-slate-400">—</span>
  if (entity === "brand") return <span className="font-semibold text-emerald-700">Yes</span>
  if (entity === "other") return <span className="text-amber-700" title="The name appears, but means something else">Other meaning</span>
  if (entity === "unclear") return <span className="font-semibold text-rose-700" title="Not counted until reviewed">Review</span>
  return <span className="text-slate-500">No</span>
}

/**
 * What sits behind a set of numbers: the counts that are never folded into a rate, and which
 * calculation produced them, as of when.
 */
export function MetricsNote({ m }: { m: Metrics }) {
  const parts = [
    m.review ? `${m.review} to review` : null,
    m.otherMeaning ? `${m.otherMeaning} another meaning` : null,
    m.absent ? `${m.absent} not naming the brand` : null,
    m.protocolMismatch ? `${m.protocolMismatch} did not search although required (left out of the rates)` : null,
    m.marketElsewhere ? `${m.marketElsewhere} not for India` : null,
  ].filter(Boolean)
  return (
    <p className="text-[11px] text-slate-500">
      {parts.length ? `${parts.join(" · ")}. ` : ""}
      Counted by {m.version}, as of {new Date(m.asOf).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.
    </p>
  )
}

export function MarketChip({ market }: { market: Market | null }) {
  if (!market) return <span className="text-slate-400">—</span>
  const tone = market === "in" ? "text-emerald-700" : market === "elsewhere" ? "font-semibold text-amber-700" : "text-slate-500"
  return <span className={tone}>{MARKET_LABEL[market]}</span>
}

/** A run's cost, every figure labelled for what it is. Nothing here is the provider's bill. */
export function CostLines({ c }: { c: RunCosts }) {
  return (
    <div className="space-y-0.5 tabular-nums">
      <p>
        Reserved before sending: <b>{usd(c.reserved)}</b> · counted against the budget now: <b>{usd(c.held)}</b>
      </p>
      {c.metered > 0 && (
        <p>
          Recorded by OPS (cost-v1): <b>{usd(c.recordedV1)}</b> · without the search block counted twice (cost-v2): <b>{usd(c.provisionalV2)}</b>{" "}
          <ReconChip r={c.reconciliation} />
        </p>
      )}
      <p className="text-[11px] text-slate-500">
        {c.metered} answers with metered usage{c.unmetered ? `, ${c.unmetered} without (their reservation is kept as the cost)` : ""} · {c.inputTokens.toLocaleString("en-IN")} input +{" "}
        {c.outputTokens.toLocaleString("en-IN")} output tokens · {c.searchCalls} {c.searchCalls === 1 ? "search" : "searches"}.{" "}
        {c.reconciliation.status === "reconciled"
          ? `Matches the provider's bill of $${c.reconciliation.billed} (${c.reconciliation.matched}).`
          : `${c.reconciliation.reason ?? ""} Provider bills go under Settings → Billing reconciliation.`}{" "}
        The budget keeps counting cost-v1 until the price is marked as confirmed; reservations are unchanged.
      </p>
    </div>
  )
}

/** Whether a provider bill confirms OPS's calculated cost. Unmatched stays provisional. */
export function ReconChip({ r }: { r: { status: "reconciled" | "provisional"; matched: string | null; reason: string | null } }) {
  return r.status === "reconciled" ? (
    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200" title={`Matches the provider's bill (${r.matched})`}>
      Reconciled
    </span>
  ) : (
    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200" title={r.reason ?? ""}>
      Provisional
    </span>
  )
}
