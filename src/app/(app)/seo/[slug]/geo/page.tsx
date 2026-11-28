import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady, loadGeoRuns, type GeoSettings } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { RefreshWhileRunning } from "../../controls"
import { when } from "../../ui"
import { geoMetrics, geoPreview } from "./actions"
import { RunPanel } from "./controls"
import { GeoNav, RateValue, RunChip, stateLabel, usd } from "./ui"

export const dynamic = "force-dynamic"

/**
 * GEO Intelligence — does a web-searching AI engine, asked a customer's question with no hint of
 * the brand, mention the brand and cite its site? Every answer is kept; the numbers below are
 * counted from them, one run at a time (one provider and model per run).
 */
export default async function GeoOverview({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`

  if (!(await geoReady()))
    return (
      <div className="space-y-6 p-6">
        <GeoNav base={base} active="overview" />
        <p className="text-xs text-slate-500">The GEO tables are not installed yet (backend migration 1730000000000-GeoEngine).</p>
      </div>
    )

  const geo = ((site.settings as Record<string, unknown>).geo ?? {}) as GeoSettings
  const [runs, status] = await Promise.all([loadGeoRuns(site.id), geoPreview(site.id, {})])
  const latest = runs.find((r) => !["queued", "running"].includes(r.status) && r.trigger === "manual")
  const metrics = latest ? await geoMetrics(site.id, latest.id) : null
  const active = runs.some((r) => r.status === "queued" || r.status === "running")
  const p = status.preview

  return (
    <div className="space-y-6 p-6">
      <RefreshWhileRunning running={active} />
      <GeoNav base={base} active="overview" />

      <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="max-w-2xl space-y-1 text-xs text-slate-600">
          <h2 className="text-sm font-bold text-slate-900">GEO Intelligence — {site.name}</h2>
          <p>
            {geo.enabled ? (
              <b className="text-emerald-700">On</b>
            ) : (
              <b className="text-slate-700">Off</b>
            )}{" "}
            · {geo.provider ?? "—"} · {geo.model ?? "—"} · questions asked as written, with web search on, and no brand context.
          </p>
          {p && (
            <p className="tabular-nums">
              This month: <b>{usd(p.monthHeld)}</b> held of {usd(p.monthlyCap)} · per run up to {usd(p.runCap)} · price checked {p.priceCheckedOn ?? "—"}
            </p>
          )}
          {p && !p.ok && (
            <ul className="list-disc space-y-0.5 pl-5 text-rose-700">
              {p.blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          {status.error && <p className="text-rose-700">{status.error}</p>}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-bold text-slate-900">
          Latest run{" "}
          {latest && (
            <span className="font-normal text-slate-500">
              — {when(latest.createdAt)} · {latest.provider} {latest.model} ·{" "}
              <Link href={`${base}/geo/runs/${latest.id}`} className="underline">
                answers
              </Link>
            </span>
          )}
        </h3>
        {!latest && <p className="text-xs text-slate-500">No finished run yet.</p>}
        {metrics?.error && <p className="text-xs text-rose-700">{metrics.error}</p>}
        {metrics?.metrics && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Coverage</p>
              <p className="mt-1">
                <RateValue rate={metrics.metrics.coverage} />
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Usable answers of those planned.
                {Object.keys(metrics.metrics.gaps).length > 0 &&
                  ` Not usable: ${Object.entries(metrics.metrics.gaps)
                    .map(([k, v]) => `${v} ${stateLabel(k).toLowerCase()}`)
                    .join(", ")}.`}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Non-branded: brand mentioned</p>
              <p className="mt-1">
                <RateValue rate={metrics.metrics.nonBranded.mention} />
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Questions that do not name {site.name}. The number that matters.</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Non-branded: site cited</p>
              <p className="mt-1">
                <RateValue rate={metrics.metrics.nonBranded.citation} />
              </p>
              <p className="mt-1 text-[11px] text-slate-500">An inline citation to an own domain. Retrieved-but-not-cited pages do not count.</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Branded questions</p>
              <p className="mt-1">
                Mentioned <RateValue rate={metrics.metrics.branded.mention} />
              </p>
              <p>
                Cited <RateValue rate={metrics.metrics.branded.citation} />
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Recognition when asked by name — reported apart.</p>
            </div>
          </div>
        )}
        <p className="text-[11px] text-slate-500">
          API answers can differ from what the ChatGPT app shows the same question. N/A means there was nothing to count, not zero.
        </p>
      </section>

      <RunPanel siteId={site.id} base={base} title="Run now" />

      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[720px] text-xs">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Started</th>
              <th className="px-3 py-2">How</th>
              <th className="px-3 py-2">Engine</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Answered</th>
              <th className="px-3 py-2 text-right">Cost (held)</th>
              <th className="px-3 py-2 text-right">Max reserved</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {runs.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-slate-500">
                  No runs yet.
                </td>
              </tr>
            )}
            {runs.map((r) => {
              const answered = (r.counts.succeeded ?? 0) + (r.counts.partial ?? 0)
              return (
                <tr key={r.id}>
                  <td className="whitespace-nowrap px-3 py-2">
                    <Link href={`${base}/geo/runs/${r.id}`} className="font-semibold text-slate-800 underline-offset-2 hover:underline">
                      {when(r.createdAt)}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-slate-500">{r.trigger === "retry" ? "Retry" : r.trigger === "schedule" ? "Scheduled" : "By hand"}</td>
                  <td className="px-3 py-2 text-slate-600">
                    {r.provider} · {r.model}
                  </td>
                  <td className="px-3 py-2">
                    <RunChip status={r.status} />
                  </td>
                  <td className="px-3 py-2">
                    {answered} / {r.planned}
                  </td>
                  <td className="px-3 py-2 text-right">{r.cost == null ? "—" : usd(r.cost)}</td>
                  <td className="px-3 py-2 text-right text-slate-500">{usd(r.maxCost)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
    </div>
  )
}
