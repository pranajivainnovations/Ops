import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { Chip } from "../intel-ui"
import { geoTrendSnapshots, geoTrends } from "../measure-actions"
import { SnapshotButton } from "../measure-controls"
import type { Observation, Rate } from "../measure-types"
import { GeoNav, usd } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Trends (Sprint 3B): the official observations only — the designated baselines and the weekly
 * runs — per engine, week by week. Every figure is numerator / denominator; N/A means nothing could
 * be counted. Engines are never combined and there is no overall score. A change of model, question
 * set, locale or search policy is shown as a cohort break. 25 questions a week is a small sample:
 * look for patterns over several weeks, not one week's swing.
 */

function R({ r }: { r: Rate }) {
  if (r.den === 0) return <span className="text-slate-400" title="Nothing to count">N/A</span>
  return (
    <span className="tabular-nums">
      <b>{r.num}</b>/{r.den}
      <span className="text-slate-500"> ({r.pct}%)</span>
    </span>
  )
}

const ENGINE: Record<string, string> = { openai: "OpenAI API", gemini: "Gemini API" }

function Row({ o, base }: { o: Observation; base: string }) {
  const m = o.metrics
  return (
    <tr className="align-top">
      <td className="py-2 pr-3">
        <b>{o.window}</b>
        <div className="text-[11px] text-slate-500">
          {o.purpose} ·{" "}
          <Link href={`${base}/geo/runs/${o.runId}`} className="underline">
            run
          </Link>
        </div>
        {o.status !== "completed" && <Chip tone={o.status === "partial" ? "amber" : "rose"}>{o.status}</Chip>}
      </td>
      <td className="py-2 pr-3">
        <R r={m.coverage} />
        {Object.keys(m.gaps).length > 0 && <div className="text-[11px] text-slate-500">gaps: {Object.entries(m.gaps).map(([k, v]) => `${v} ${k}`).join(", ")}</div>}
        {o.fromRetry > 0 && <div className="text-[11px] text-slate-500">{o.fromRetry} from a retry</div>}
      </td>
      <td className="py-2 pr-3">
        <R r={m.search} />
      </td>
      <td className="py-2 pr-3">
        <R r={m.branded.mention} />
        <div className="text-[11px] text-slate-500">
          cited <R r={m.branded.citation} />
        </div>
      </td>
      <td className="py-2 pr-3">
        <R r={m.nonBranded.mention} />
        <div className="text-[11px] text-slate-500">
          cited <R r={m.nonBranded.citation} />
        </div>
        {(m.nonBranded.review > 0 || m.nonBranded.otherMeaning > 0) && (
          <div className="text-[11px] text-slate-500">
            {m.nonBranded.review} to review · {m.nonBranded.otherMeaning} other meaning
          </div>
        )}
      </td>
      <td className="py-2 pr-3">
        {o.intel ? (
          <>
            <R r={o.intel.recommendation.nonBranded} />
            <div className="text-[11px] text-slate-500">
              branded <R r={o.intel.recommendation.branded} />
            </div>
          </>
        ) : (
          <span className="text-slate-400">not analysed</span>
        )}
      </td>
      <td className="py-2 pr-3">
        {!o.intel ? (
          <span className="text-slate-400">—</span>
        ) : o.intel.share.approved === 0 ? (
          <span className="text-slate-400" title="Share counts approved competitors only">
            N/A — none approved
          </span>
        ) : o.intel.share.pct == null ? (
          <span className="text-slate-400">N/A</span>
        ) : (
          <span className="tabular-nums">
            {o.intel.share.pct}% <span className="text-[11px] text-slate-500">({o.intel.share.own} vs {o.intel.share.competitors})</span>
          </span>
        )}
      </td>
      <td className="py-2 pr-3 tabular-nums">
        {o.intel ? (
          <>
            {o.intel.claims.conflict} conflict · {o.intel.claims.needsReview} review
            <div className="text-[11px] text-slate-500">
              {o.intel.extractor}, facts v{o.intel.factSnapshotVersion ?? "—"}
              {o.intel.factBasis === "retrospective" ? " (retrospective)" : ""}
            </div>
          </>
        ) : (
          "—"
        )}
      </td>
      <td className="py-2 pr-3 tabular-nums">
        {usd(o.cost.held)}
        <div className="text-[11px] text-slate-500">{o.cost.reconciled ? "matches the bill" : "provisional"}</div>
      </td>
    </tr>
  )
}

export default async function GeoTrendsPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const [res, snaps] = await Promise.all([geoTrends(site.id), geoTrendSnapshots(site.id)])
  const t = res.data

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="trends" />
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      <section className="space-y-1 rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
        <h2 className="text-sm font-bold text-slate-900">Trends — official observations, per engine</h2>
        <p>
          Only the designated baselines and weekly runs are here. Smoke tests, explorations and retries are not measurements (a retry fills its original question&apos;s slot, once),
          and consumer-app captures are compared on their own in{" "}
          <Link href={`${base}/geo/compare`} className="underline">
            Compare
          </Link>
          . N/A means there was nothing to count — never zero visibility. With 25 questions a week, one week&apos;s change is not evidence on its own: look for the same direction
          over several weeks.
        </p>
        {t && (
          <p className="text-[11px] text-slate-500">
            Left out: {t.excluded.captures} capture session(s){t.excluded.other.map((x) => `, ${x.n} ${x.purpose}`).join("")}. Metrics {t.metricsVersion} · {t.version}.
          </p>
        )}
      </section>

      {t?.engines.map((e) => (
        <section key={e.provider} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-xs font-bold text-slate-900">{ENGINE[e.provider] ?? e.provider}</h3>
          {e.observations.some((o) => o.cohortBreak.length) && (
            <ul className="space-y-1 text-[11px] text-amber-800">
              {e.observations
                .filter((o) => o.cohortBreak.length)
                .map((o) => (
                  <li key={o.runId}>
                    Cohort break at {o.window}: {o.cohortBreak.join("; ")} — not directly comparable with earlier weeks.
                  </li>
                ))}
            </ul>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-xs">
              <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-1 pr-3">Week</th>
                  <th className="py-1 pr-3">Coverage</th>
                  <th className="py-1 pr-3">Searched</th>
                  <th className="py-1 pr-3">Branded: named</th>
                  <th className="py-1 pr-3">Non-branded: named</th>
                  <th className="py-1 pr-3">Recommended (non-branded)</th>
                  <th className="py-1 pr-3">Share vs approved competitors</th>
                  <th className="py-1 pr-3">Claims</th>
                  <th className="py-1 pr-3">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {e.observations.map((o) => (
                  <Row key={o.runId} o={o} base={base} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500">
            {e.observations[e.observations.length - 1]?.cohort.searchPolicy === "observed only (cannot be forced)"
              ? "This engine cannot be made to search; search is only observed. "
              : ""}
            Each figure links to its run; each answer, to its citations.
          </p>
        </section>
      ))}
      {t && !t.engines.length && <p className="text-xs text-slate-500">No baseline or weekly observation yet.</p>}

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-xs font-bold text-slate-900">Frozen reports</h3>
          <p className="text-[11px] text-slate-500">
            Freezing keeps this report exactly as it is, with every version it used. Recalculating later makes a new revision with a reason; earlier ones are never changed.
          </p>
        </div>
        <SnapshotButton siteId={site.id} hasEarlier={Boolean(snaps.snapshots?.length)} />
        {snaps.snapshots && snaps.snapshots.length > 0 && (
          <ul className="space-y-1 text-xs">
            {snaps.snapshots.map((s) => (
              <li key={s.id}>
                Revision {s.revision} · {new Date(s.asOf).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} ·{" "}
                <span className="text-slate-500">
                  {Object.entries(s.versions)
                    .map(([k, v]) => `${k} ${v ?? "—"}`)
                    .join(", ")}
                </span>
                {s.reason && <span className="text-slate-600"> — {s.reason}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-[11px] text-slate-500">
        How accurate are the rules on fresh answers?{" "}
        <Link href={`${base}/geo/accuracy`} className="underline">
          Independent accuracy check
        </Link>
        .
      </p>
    </div>
  )
}
