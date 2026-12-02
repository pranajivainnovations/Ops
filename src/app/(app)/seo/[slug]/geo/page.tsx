import Link from "next/link"
import { notFound } from "next/navigation"

import { APP_LABEL, geoReady, loadGeoRuns, loadLatestCaptures, type GeoSettings } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { RefreshWhileRunning } from "../../controls"
import { when } from "../../ui"
import { geoMetrics, geoPreview, type Metrics } from "./actions"
import { geoTrends } from "./measure-actions"
import { CaptureStart, RunPanel } from "./controls"
import { GeoNav, MetricsNote, RateValue, RunChip, stateLabel, usd } from "./ui"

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
  const [runs, status, captures, trends] = await Promise.all([loadGeoRuns(site.id), geoPreview(site.id, {}), loadLatestCaptures(site.id), geoTrends(site.id)])
  /* Per engine, the latest VALID observation (a baseline or weekly run with usable answers; retries
     counted in their slots) — the same definition as Trends. A newer failed run, a smoke test or an
     exploration never replaces it, and engines are never mixed in one figure. */
  const latestByEngine = (trends.data?.engines ?? [])
    .map((e) => ({ provider: e.provider, obs: e.observations.find((o) => o.runId === e.latestValid) ?? null, newer: e.observations.filter((o) => e.latestValid && o.at > (e.observations.find((x) => x.runId === e.latestValid)?.at ?? "")) }))
    .filter((e) => e.obs)
  const appMetrics = await Promise.all(captures.map(async (c) => ({ run: c, m: (await geoMetrics(site.id, c.id)).metrics })))
  const active = runs.some((r) => r.mode === "api" && (r.status === "queued" || r.status === "running"))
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

      {trends.error && <p className="text-xs text-rose-700">{trends.error}</p>}
      {!latestByEngine.length && (
        <section className="space-y-1">
          <h3 className="text-xs font-bold text-slate-900">Latest API observation</h3>
          <p className="text-xs text-slate-500">No baseline or weekly observation yet. Smoke tests and explorations are not measurements.</p>
        </section>
      )}
      {latestByEngine.map(({ provider, obs, newer }) => {
        /* The observation carries the same metrics-v2 shape the run page uses (slots resolved). */
        const metrics = { metrics: obs!.metrics as unknown as Metrics }
        return (
      <section key={provider} className="space-y-3">
        <h3 className="text-xs font-bold text-slate-900">
          {provider === "openai" ? "OpenAI" : provider === "gemini" ? "Gemini" : provider} API — latest observation{" "}
          <span className="font-normal text-slate-500">
            — week of {obs!.window} · {obs!.purpose} · {String(obs!.cohort.model)} ·{" "}
            <Link href={`${base}/geo/runs/${obs!.runId}`} className="underline">
              answers
            </Link>
            {obs!.fromRetry ? ` · ${obs!.fromRetry} answered by a retry` : ""}
            {newer.length ? ` · a newer observation (${newer.map((n) => `${n.window}, ${n.status}`).join("; ")}) had no usable answers` : ""}
          </span>
        </h3>
        {metrics.metrics && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Searched the web</p>
              <p className="mt-1">
                <RateValue rate={metrics.metrics.search} />
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Answers where the engine searched before answering{metrics.metrics.searchUnknown ? ` (${metrics.metrics.searchUnknown} unknown)` : ""}.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Non-branded: brand mentioned</p>
              <p className="mt-1">
                <RateValue rate={metrics.metrics.nonBranded.mention} />
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Recognised as {site.name} the brand, in questions that do not name it.
                {metrics.metrics.nonBranded.review ? ` ${metrics.metrics.nonBranded.review} need review.` : ""}
                {metrics.metrics.nonBranded.otherMeaning ? ` ${metrics.metrics.nonBranded.otherMeaning} used the word in another meaning.` : ""}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Non-branded: site cited</p>
              <p className="mt-1">
                <RateValue rate={metrics.metrics.nonBranded.citation} />
              </p>
              <p className="mt-1 text-[11px] text-slate-500">An inline citation to an own domain. Retrieved-but-not-cited pages do not count.</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Branded questions (API)</p>
              <p className="mt-1">
                Mentioned <RateValue rate={metrics.metrics.branded.mention} />
              </p>
              <p>
                Cited <RateValue rate={metrics.metrics.branded.citation} />
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Recognition when asked by name — reported apart.
                {metrics.metrics.branded.otherMeaning ? ` ${metrics.metrics.branded.otherMeaning} read the name as something else.` : ""}
                {metrics.metrics.branded.review ? ` ${metrics.metrics.branded.review} need review.` : ""}
              </p>
            </div>
          </div>
        )}
        {metrics.metrics && <MetricsNote m={metrics.metrics} />}
      </section>
        )
      })}
      <p className="text-[11px] text-slate-500">
        These are API numbers only, one engine at a time. What the ChatGPT, Gemini or other apps show is under “Consumer apps” below, counted separately. N/A means there was
        nothing to count, not zero. Week-by-week figures are under{" "}
        <Link href={`${base}/geo/trends`} className="underline">
          Trends
        </Link>
        .
      </p>

      <RunPanel siteId={site.id} base={base} title="Run now" />

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-xs font-bold text-slate-900">Consumer apps — answers captured by hand</h3>
          <p className="text-[11px] text-slate-500">
            What a customer actually sees in ChatGPT, Gemini, Perplexity, Claude or Copilot. Reported on their own; never averaged with the API numbers above.
          </p>
        </div>
        {appMetrics.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-xs">
              <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-1 pr-3">App</th>
                  <th className="py-1 pr-3">Latest session</th>
                  <th className="py-1 pr-3">Captured</th>
                  <th className="py-1 pr-3">Non-branded mentioned</th>
                  <th className="py-1 pr-3">Non-branded cited</th>
                  <th className="py-1 pr-3">Branded recognised</th>
                  <th className="py-1 pr-3">Still to review</th>
                  <th className="py-1 pr-3">Not for India</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {appMetrics.map(({ run: c, m }) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-3 font-semibold text-slate-800">{APP_LABEL[c.provider] ?? c.provider}</td>
                    <td className="py-2 pr-3">
                      <Link href={`${base}/geo/runs/${c.id}`} className="underline">
                        {when(c.createdAt)}
                      </Link>{" "}
                      {c.status === "running" && <span className="text-[11px] text-sky-700">open</span>}
                    </td>
                    {m ? (
                      <>
                        <td className="py-2 pr-3">
                          <RateValue rate={m.coverage} />
                        </td>
                        <td className="py-2 pr-3">
                          <RateValue rate={m.nonBranded.mention} />
                        </td>
                        <td className="py-2 pr-3">
                          <RateValue rate={m.nonBranded.citation} />
                        </td>
                        <td className="py-2 pr-3">
                          <RateValue rate={m.branded.mention} />
                        </td>
                        <td className="py-2 pr-3">{m.review ? <b className="text-rose-700">{m.review}</b> : <span className="text-slate-400">0</span>}</td>
                        <td className="py-2 pr-3">
                          {m.marketElsewhere ? <b className="text-amber-700">{m.marketElsewhere}</b> : <span className="text-slate-400">0</span>}
                          {m.marketUnknown ? <span className="ml-1 text-[11px] text-slate-500">({m.marketUnknown} not recorded)</span> : null}
                        </td>
                      </>
                    ) : (
                      <td colSpan={6} className="py-2 pr-3 text-slate-400">
                        Nothing captured yet
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <CaptureStart siteId={site.id} base={base} />
      </section>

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
                  <td className="px-3 py-2 text-slate-500">
                    {r.trigger === "capture" ? "Captured from app" : r.trigger === "retry" ? "Retry" : r.trigger === "schedule" ? "Scheduled" : "By hand"}
                  </td>
                  <td className="px-3 py-2 text-slate-600">{r.mode === "app" ? `${APP_LABEL[r.provider] ?? r.provider} app` : `${r.provider} · ${r.model}`}</td>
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
