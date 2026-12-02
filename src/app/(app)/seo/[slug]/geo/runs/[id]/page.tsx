import Link from "next/link"
import { notFound } from "next/navigation"

import { APP_LABEL, geoReady, loadGeoRun, loadOpsPeople, type GeoRequestRow, type GeoRun, type RunConfigView, type RunPrompt } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { RefreshWhileRunning } from "../../../../controls"
import { when } from "../../../../ui"
import { geoCosts, geoMetrics } from "../../actions"
import { CancelRun, CloseCapture, RunPanel } from "../../controls"
import { RunPurposeForm } from "../../measure-controls"
import { BrandVerdict, CostLines, GeoNav, MarketChip, MetricsNote, RateValue, RunChip, StateChip, Yes, usd } from "../../ui"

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
  if (run.trigger === "capture") return <CaptureSession site={site} base={base} run={run} config={config} prompts={data.prompts} requests={requests} />
  const active = run.status === "queued" || run.status === "running"
  const [{ metrics, error }, { costs }] = await Promise.all([
    active ? Promise.resolve({ metrics: null, error: null }) : geoMetrics(site.id, run.id),
    active ? Promise.resolve({ costs: null }) : geoCosts(site.id, run.id),
  ])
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
            {run.purpose && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${run.purpose === "baseline" || run.purpose === "weekly" ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-slate-100 text-slate-600 ring-slate-200"}`}
                title={run.purpose === "baseline" || run.purpose === "weekly" ? "An official observation — in Trends" : "Not a measurement — not in Trends"}
              >
                {run.purpose}
                {run.observationWindow ? ` · week of ${run.observationWindow}` : ""}
              </span>
            )}
            {run.trigger === "retry" && run.retryOf && (
              <Link href={`${base}/geo/runs/${run.retryOf}`} className="text-[11px] font-normal text-slate-500 underline">
                retry of an earlier run
              </Link>
            )}
          </h2>
          <p className="tabular-nums">
            {config.provider} · {config.model} · {run.planned} {run.planned === 1 ? "request" : "requests"} · cost held <b>{run.cost == null ? "—" : usd(run.cost)}</b> of {usd(run.maxCost)} reserved
          </p>
          {costs && <CostLines c={costs} />}
          <p className="tabular-nums">
            Price used ({config.price?.key}): ${config.price?.input}/M input · ${config.price?.output}/M output · ${config.price?.perSearchCall} per 1k searches
            {config.price?.searchBlockTokens ? ` + ${config.price.searchBlockTokens} input tokens per search` : ""} · checked {config.price?.checkedOn}
          </p>
          <p>
            Limits: {config.maxOutputTokens} output tokens, {config.maxSearchCalls} searches, {Math.round(config.timeoutMs / 1000)} s timeout, {config.maxAttempts} attempts on
            rate limits · country {config.country} · caps {usd(config.runCapUsd)} per run, {usd(config.monthlyCapUsd)} per month
          </p>
          <p>
            Web search: {config.searchNotForceable ? "observed only — this engine cannot be made to search" : config.searchMode === "required" ? "required" : "engine decides"}
          </p>
          {config.capabilities && (
            <p className="text-[11px] text-slate-500">
              Engine limits (docs read {config.capabilities.checkedOn}): location {config.capabilities.location};{" "}
              {config.capabilities.searchCeilingEnforced ? "searches capped per answer" : "searches cannot be capped"};{" "}
              {config.capabilities.searchCountReported ? "billed searches reported" : "billed searches not reported (charged at the assumed maximum)"};{" "}
              {config.capabilities.citationIdentity === "domain" ? "sources identified by domain (redirect links kept, never opened)" : "sources identified by URL"}.
            </p>
          )}
          <p className="text-[11px] text-slate-500">
            Instruction ({config.instruction?.version}): “{config.instruction?.text}”
          </p>
          {run.finishedAt && <p className="text-[11px] text-slate-500">Finished {when(run.finishedAt)}</p>}
          {run.trigger !== "retry" && run.purpose != null && (
            <div className="space-y-1 pt-1">
              <p className="text-[11px] text-slate-500">
                Purpose: only baseline and weekly runs are measurements (Trends, Competitors, Opportunities). Changing it is recorded with your reason.
              </p>
              <RunPurposeForm siteId={site.id} runId={run.id} purpose={run.purpose} window={run.observationWindow} />
            </div>
          )}
        </div>
        {active && <CancelRun siteId={site.id} runId={run.id} />}
      </section>

      {error && <p className="text-xs text-rose-700">{error}</p>}
      {metrics && (
        <section className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Coverage</p>
            <RateValue rate={metrics.coverage} />
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Searched the web</p>
            <RateValue rate={metrics.search} />
            {metrics.searchUnknown > 0 && <p className="text-[11px] text-slate-500">{metrics.searchUnknown} unknown</p>}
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
            {(metrics.review > 0 || metrics.otherMeaning > 0) && (
              <p className="mt-1 text-[11px] text-slate-500">
                {metrics.review > 0 && <b className="text-rose-700">{metrics.review} to review. </b>}
                {metrics.otherMeaning > 0 && `${metrics.otherMeaning} used the name in another meaning.`}
              </p>
            )}
          </div>
          <div className="sm:col-span-2 lg:col-span-5">
            <MetricsNote m={metrics} />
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
              <th className="px-3 py-2">Searched</th>
              <th className="px-3 py-2">Brand</th>
              <th className="px-3 py-2">Site cited</th>
              <th className="px-3 py-2" title="Distinct cited URLs (every occurrence) · retrieved by the search but never cited">Cited · retrieved only</th>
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
                  <Yes value={r.searchObserved} />
                  {r.protocolMismatch && (
                    <p className="text-[10px] font-semibold text-amber-700" title="Search was required but this answer shows none. It is kept, and left out of the rates.">
                      required, not shown
                    </p>
                  )}
                </td>
                <td className="px-3 py-2">
                  <BrandVerdict entity={r.brandEntity} keyword={r.brandMentioned} />
                </td>
                <td className="px-3 py-2">{r.brandMentioned == null ? <span className="text-slate-400">—</span> : <Yes value={r.citesOwn} />}</td>
                <td className="px-3 py-2 text-slate-600">
                  {r.citedUrls}
                  {r.inline > r.citedUrls ? ` (${r.inline}×)` : ""} · {r.retrievedOnly}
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

/** A capture session: one consumer app, answers pasted by hand. Its numbers are never mixed with API runs. */
async function CaptureSession({
  site,
  base,
  run,
  config,
  prompts,
  requests,
}: {
  site: { id: string; name: string }
  base: string
  run: GeoRun
  config: RunConfigView
  prompts: RunPrompt[]
  requests: GeoRequestRow[]
}) {
  const app = APP_LABEL[config.provider] ?? config.provider
  const live = requests.filter((r) => r.state !== "cancelled")
  const voided = requests.filter((r) => r.state === "cancelled")
  const open = run.status === "running"
  const { metrics, error } = live.length ? await geoMetrics(site.id, run.id) : { metrics: null, error: null }
  const answered = live.filter((r) => r.state !== "skipped")
  const people = await loadOpsPeople([run.createdBy])
  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="run" />
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
        <div className="space-y-1">
          <h2 className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
            {app} app — captured by hand <RunChip status={open ? "running" : run.status} />
          </h2>
          <p className="tabular-nums">
            Started {when(run.createdAt)} by {people[run.createdBy ?? ""] ?? "someone"} · {answered.length} of {prompts.length} questions captured
            {live.length > answered.length ? `, ${live.length - answered.length} with no usable answer` : ""} · nothing sent, nothing spent
          </p>
          {config.note && <p>Session: {config.note}</p>}
          <p className="text-[11px] text-slate-500">
            Consumer-app answers are reported on their own — never averaged with API runs. Each answer is analysed exactly like an API answer.
          </p>
        </div>
        {open && <CloseCapture siteId={site.id} runId={run.id} />}
      </section>

      {error && <p className="text-xs text-rose-700">{error}</p>}
      {metrics && (
        <section className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Captured</p>
            <RateValue rate={metrics.coverage} />
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Searched the web</p>
            <RateValue rate={metrics.search} />
            {metrics.searchUnknown > 0 && <p className="text-[11px] text-slate-500">{metrics.searchUnknown} couldn&apos;t tell</p>}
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
            {(metrics.review > 0 || metrics.otherMeaning > 0) && (
              <p className="mt-1 text-[11px] text-slate-500">
                {metrics.review > 0 && <b className="text-rose-700">{metrics.review} to review. </b>}
                {metrics.otherMeaning > 0 && `${metrics.otherMeaning} used the name in another meaning.`}
              </p>
            )}
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <MetricsNote m={metrics} />
          </div>
        </section>
      )}

      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[900px] text-xs">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Question</th>
              <th className="px-3 py-2">Captured</th>
              <th className="px-3 py-2">Model shown</th>
              <th className="px-3 py-2">Searched</th>
              <th className="px-3 py-2">Brand</th>
              <th className="px-3 py-2">Site cited</th>
              <th className="px-3 py-2">Sources</th>
              <th className="px-3 py-2">For India?</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 align-top tabular-nums">
            {prompts.map((p) => {
              const r = live.find((x) => x.key === p.key)
              return (
                <tr key={p.key}>
                  <td className="max-w-md px-3 py-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-800">
                      {p.key} v{p.version}
                    </span>
                    <span className="ml-1 text-[10px] font-semibold uppercase text-slate-400">{p.branded ? "branded" : ""}</span>
                    <p className="text-slate-600">{p.text}</p>
                  </td>
                  {r && r.state === "skipped" ? (
                    <td colSpan={7} className="px-3 py-2 text-slate-600">
                      <Link href={`${base}/geo/answers/${r.id}`} className="font-semibold text-slate-800 underline-offset-2 hover:underline">
                        No usable answer
                      </Link>{" "}
                      — {r.error?.replace(/^No usable answer:\s*/, "")} <span className="text-[11px] text-slate-500">(a coverage gap, not zero visibility)</span>
                    </td>
                  ) : r ? (
                    <>
                      <td className="whitespace-nowrap px-3 py-2">
                        <Link href={`${base}/geo/answers/${r.id}`} className="font-semibold text-slate-800 underline-offset-2 hover:underline">
                          {when(r.observedAt)}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{r.model}</td>
                      <td className="px-3 py-2">
                        <Yes value={r.searchObserved} />
                      </td>
                      <td className="px-3 py-2">
                        <BrandVerdict entity={r.brandEntity} keyword={r.brandMentioned} />
                      </td>
                      <td className="px-3 py-2">
                        <Yes value={r.citesOwn} />
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {r.sourcesStatus === "incomplete" ? (
                          <span className="text-amber-700">incomplete</span>
                        ) : r.sourcesStatus === "none" ? (
                          "none shown"
                        ) : (
                          `${r.citedUrls} cited`
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <MarketChip market={r.market} />
                      </td>
                    </>
                  ) : (
                    <td colSpan={7} className="px-3 py-2">
                      {open ? (
                        <Link href={`${base}/geo/runs/${run.id}/capture?key=${p.key}`} className="font-semibold text-sky-700 underline">
                          Capture answer →
                        </Link>
                      ) : (
                        <span className="text-slate-400">Not captured</span>
                      )}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      {voided.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 text-[11px] text-slate-600">
          <h3 className="text-xs font-bold text-slate-900">Voided captures ({voided.length})</h3>
          <ul className="mt-1 space-y-0.5">
            {voided.map((r) => (
              <li key={r.id}>
                <Link href={`${base}/geo/answers/${r.id}`} className="font-mono underline">
                  {r.key}
                </Link>{" "}
                — {r.error}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
