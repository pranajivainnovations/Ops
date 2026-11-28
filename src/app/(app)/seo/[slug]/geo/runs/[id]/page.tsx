import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady, loadGeoRun } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { RefreshWhileRunning } from "../../../../controls"
import { when } from "../../../../ui"
import { geoMetrics } from "../../actions"
import { CancelRun, RunPanel } from "../../controls"
import { GeoNav, RateValue, RunChip, StateChip, Yes, usd } from "../../ui"

export const dynamic = "force-dynamic"

/** One run: what it was set up with, what it found, and every request with its answer. */
export default async function GeoRunPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug, id } = await params
  const site = await loadSite(slug)
  if (!site || !/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const data = await loadGeoRun(site.id, id)
  if (!data) notFound()
  const { run, config, requests } = data
  const base = `/seo/${site.slug}`
  const active = run.status === "queued" || run.status === "running"
  const { metrics, error } = active ? { metrics: null, error: null } : await geoMetrics(site.id, run.id)
  const retryable = requests.filter((r) => ["failed", "uncertain", "skipped", "cancelled"].includes(r.state))
  const uncertain = requests.filter((r) => r.state === "uncertain")

  return (
    <div className="space-y-6 p-6">
      <RefreshWhileRunning running={active} />
      <GeoNav base={base} active="run" />

      <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
        <div className="space-y-1">
          <h2 className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
            Run of {when(run.createdAt)} <RunChip status={run.status} />
            {run.trigger === "retry" && run.retryOf && (
              <Link href={`${base}/geo/runs/${run.retryOf}`} className="text-[11px] font-normal text-slate-500 underline">
                retry of an earlier run
              </Link>
            )}
          </h2>
          <p className="tabular-nums">
            {config.provider} · {config.model} · {run.planned} {run.planned === 1 ? "request" : "requests"} · cost held <b>{run.cost == null ? "—" : usd(run.cost)}</b> of {usd(run.maxCost)} reserved
          </p>
          <p className="tabular-nums">
            Price used ({config.price?.key}): ${config.price?.input}/M input · ${config.price?.output}/M output · ${config.price?.perSearchCall} per 1k searches
            {config.price?.searchBlockTokens ? ` + ${config.price.searchBlockTokens} input tokens per search` : ""} · checked {config.price?.checkedOn}
          </p>
          <p>
            Limits: {config.maxOutputTokens} output tokens, {config.maxSearchCalls} searches, {Math.round(config.timeoutMs / 1000)} s timeout, {config.maxAttempts} attempts on
            rate limits · country {config.country} · caps {usd(config.runCapUsd)} per run, {usd(config.monthlyCapUsd)} per month
          </p>
          <p className="text-[11px] text-slate-500">
            Instruction ({config.instruction?.version}): “{config.instruction?.text}”
          </p>
          {run.finishedAt && <p className="text-[11px] text-slate-500">Finished {when(run.finishedAt)}</p>}
        </div>
        {active && <CancelRun siteId={site.id} runId={run.id} />}
      </section>

      {error && <p className="text-xs text-rose-700">{error}</p>}
      {metrics && (
        <section className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Coverage</p>
            <RateValue rate={metrics.coverage} />
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Non-branded mentioned / cited</p>
            <p>
              <RateValue rate={metrics.nonBranded.mention} />
            </p>
            <p>
              <RateValue rate={metrics.nonBranded.citation} />
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Branded mentioned / cited</p>
            <p>
              <RateValue rate={metrics.branded.mention} />
            </p>
            <p>
              <RateValue rate={metrics.branded.citation} />
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">All usable answers</p>
            <p>
              Mentioned <RateValue rate={metrics.mention} />
            </p>
            <p>
              Cited <RateValue rate={metrics.citation} />
            </p>
          </div>
        </section>
      )}

      {uncertain.length > 0 && (
        <p className="max-w-3xl rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          {uncertain.length} {uncertain.length === 1 ? "request was" : "requests were"} sent but no answer came back. The provider may have billed {uncertain.length === 1 ? "it" : "them"}, so the full
          reservation stays counted against this month. {uncertain.length === 1 ? "It is" : "They are"} never retried automatically; a retry below is a new run with its own budget.
        </p>
      )}

      {!active && retryable.length > 0 && (
        <RunPanel siteId={site.id} base={base} retryOf={run.id} title={`Retry the ${retryable.length} ${retryable.length === 1 ? "request" : "requests"} without an answer`} />
      )}

      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[820px] text-xs">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Question</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Brand named</th>
              <th className="px-3 py-2">Site cited</th>
              <th className="px-3 py-2">Citations / sources</th>
              <th className="px-3 py-2 text-right">Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 align-top tabular-nums">
            {requests.map((r) => (
              <tr key={r.id}>
                <td className="max-w-md px-3 py-2">
                  <Link href={`${base}/geo/answers/${r.id}`} className="font-mono text-[11px] font-semibold text-slate-800 underline-offset-2 hover:underline">
                    {r.key} v{r.version}
                    {r.replicate > 1 ? ` #${r.replicate}` : ""}
                  </Link>
                  <span className="ml-1 text-[10px] font-semibold uppercase text-slate-400">{r.branded ? "branded" : ""}</span>
                  <p className="text-slate-600">{r.text}</p>
                  {r.error && <p className="mt-0.5 text-[11px] text-rose-700">{r.error}</p>}
                </td>
                <td className="px-3 py-2">
                  <StateChip state={r.state} />
                  {r.attempts > 1 && <span className="ml-1 text-[11px] text-slate-500">{r.attempts} tries</span>}
                </td>
                <td className="px-3 py-2">
                  <Yes value={r.brandMentioned} />
                </td>
                <td className="px-3 py-2">{r.brandMentioned == null ? <span className="text-slate-400">—</span> : <Yes value={r.citesOwn} />}</td>
                <td className="px-3 py-2 text-slate-600">
                  {r.inline} / {r.sources}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  {r.actualCost != null ? usd(r.actualCost) : <span className="text-slate-500">held {usd(r.reservedCost)}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
