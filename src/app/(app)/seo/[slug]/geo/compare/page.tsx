import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../ui"
import { geoCompare, type CompareColumn, type Metrics, type Rate } from "../actions"
import { GeoNav, RateValue, ReconChip, usd } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Compare: the latest finished run of each API engine, and the latest capture session of each
 * consumer app, side by side. Read-only — nothing is sent.
 *
 * API engines and consumer apps are separate tables, branded and non-branded separate rows, and
 * there is no combined score. A column with nothing behind it says why (N/A, never 0%). Anything
 * that makes a column not like-for-like — a different question set, search not required, answers
 * not for India — is printed under it.
 */

type Row = [label: string, value: (m: Metrics) => Rate | number, hint?: string]

const MEASURED: Row[] = [
  ["Coverage", (m) => m.coverage, "Usable answers of those planned"],
  ["Searched the web", (m) => m.search, "Of answers where it is known"],
  ["Non-branded: brand recognised", (m) => m.nonBranded.mention],
  ["Non-branded: own site cited", (m) => m.nonBranded.citation],
  ["Branded: brand recognised", (m) => m.branded.mention],
  ["Branded: own site cited", (m) => m.branded.citation],
  ["Still to review", (m) => m.review, "Not counted as a mention until reviewed"],
  ["Name read as something else", (m) => m.otherMeaning],
  ["Brand not named", (m) => m.absent],
  ["Search required but not shown", (m) => m.protocolMismatch, "Kept, and left out of the rates"],
]

function Cell({ c, v }: { c: CompareColumn; v: (m: Metrics) => Rate | number }) {
  if (!c.metrics) return <span className="text-slate-400">N/A</span>
  const x = v(c.metrics)
  return typeof x === "number" ? <span className="tabular-nums">{x}</span> : <RateValue rate={x} />
}

function Grid({ title, note, columns, base, reference }: { title: string; note: string; columns: CompareColumn[]; base: string; reference: string | null }) {
  const th = "px-3 py-2 text-left align-bottom"
  const td = "px-3 py-2 align-top"
  const categories = [...new Set(columns.flatMap((c) => (c.metrics ? Object.keys(c.metrics.byCategory) : [])))].sort()
  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-xs font-bold text-slate-900">{title}</h3>
        <p className="text-[11px] text-slate-500">{note}</p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-xs">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className={`${th} w-56`}> </th>
              {columns.map((c) => (
                <th key={c.key} className={th}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr>
              <td className={`${td} text-slate-500`}>Run</td>
              {columns.map((c) => (
                <td key={c.key} className={td}>
                  {c.runId ? (
                    <Link href={`${base}/geo/runs/${c.runId}`} className="underline">
                      {when(c.at)}
                    </Link>
                  ) : (
                    <span className="text-slate-500">N/A — {c.reason}</span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <td className={`${td} text-slate-500`}>Model · search · market</td>
              {columns.map((c) => (
                <td key={c.key} className={`${td} text-slate-600`}>
                  {c.runId
                    ? c.kind === "api"
                      ? `${c.model} · search ${c.searchMode === "required" ? "required" : "engine decides"} · ${c.market}`
                      : "as shown in the app · location as the app chose"
                    : "—"}
                </td>
              ))}
            </tr>
            <tr>
              <td className={`${td} text-slate-500`}>Questions</td>
              {columns.map((c) => (
                <td key={c.key} className={`${td} text-slate-600`}>
                  {c.promptSet ?? "—"}
                  {c.promptSet && reference && c.promptSet !== reference && <p className="text-[10px] font-semibold text-amber-700">Not the same set as the baseline ({reference})</p>}
                </td>
              ))}
            </tr>
            {MEASURED.map(([label, v, hint]) => (
              <tr key={label}>
                <td className={td}>
                  <span className="font-semibold text-slate-800">{label}</span>
                  {hint && <span className="block text-[10px] text-slate-500">{hint}</span>}
                </td>
                {columns.map((c) => (
                  <td key={c.key} className={td}>
                    <Cell c={c} v={v} />
                  </td>
                ))}
              </tr>
            ))}
            {columns.some((c) => c.costs) && (
              <tr>
                <td className={td}>
                  <span className="font-semibold text-slate-800">Cost</span>
                  <span className="block text-[10px] text-slate-500">Recorded (cost-v1) · corrected (cost-v2), reconciled when a provider bill matches</span>
                </td>
                {columns.map((c) => (
                  <td key={c.key} className={`${td} tabular-nums`}>
                    {c.costs ? (
                      <>
                        {usd(c.costs.recordedV1)} · {usd(c.costs.provisionalV2)} <ReconChip r={c.costs.reconciliation} />
                      </>
                    ) : (
                      <span className="text-slate-400">{c.kind === "app" ? "none (by hand)" : "N/A"}</span>
                    )}
                  </td>
                ))}
              </tr>
            )}
            <tr>
              <td className={`${td} text-slate-500`}>Not like-for-like because</td>
              {columns.map((c) => (
                <td key={c.key} className={`${td} text-[11px] text-amber-800`}>
                  {c.limitations.length ? c.limitations.join(" ") : <span className="text-slate-400">—</span>}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {categories.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[760px] text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className={`${th} w-56`}>By category: recognised · cited</th>
                {columns.map((c) => (
                  <th key={c.key} className={th}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((cat) => (
                <tr key={cat}>
                  <td className={`${td} font-semibold capitalize text-slate-800`}>{cat}</td>
                  {columns.map((c) => {
                    const b = c.metrics?.byCategory[cat]
                    return (
                      <td key={c.key} className={td}>
                        {b ? (
                          <>
                            <RateValue rate={b.mention} />
                            <br />
                            <RateValue rate={b.citation} />
                          </>
                        ) : (
                          <span className="text-slate-400">N/A</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default async function GeoComparePage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const { columns, error } = await geoCompare(site.id)
  const api = (columns ?? []).filter((c) => c.kind === "api")
  const apps = (columns ?? []).filter((c) => c.kind === "app")
  const reference = api.find((c) => c.promptSet)?.promptSet ?? null

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="compare" />
      <section className="max-w-3xl space-y-1 text-xs text-slate-600">
        <h2 className="text-sm font-bold text-slate-900">Compare engines — {site.name}</h2>
        <p>
          The latest finished run of each engine, side by side, counted from the stored answers. There is no combined score: each line is its own measure, with its counts. N/A means
          there is nothing to count yet, never zero. Recommendation rates arrive with competitor analysis (stage 3).
        </p>
      </section>
      {error && <p className="text-xs text-rose-700">{error}</p>}
      {columns && (
        <>
          <Grid
            title="API engines"
            note="Each question sent through the provider's API, unchanged, with the same neutral instruction. Engines not yet connected show N/A with the reason."
            columns={api}
            base={base}
            reference={reference}
          />
          <Grid
            title="Consumer apps — captured by hand"
            note="What a person saw in the app, pasted as evidence. Never averaged with the API numbers; the model and location are whatever the app used."
            columns={apps}
            base={base}
            reference={null}
          />
        </>
      )}
    </div>
  )
}
