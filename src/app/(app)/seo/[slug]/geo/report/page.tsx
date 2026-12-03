import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../ui"
import { Chip } from "../intel-ui"
import { geoAlerts, geoWeekly, geoWeeklySnapshots } from "../report-actions"
import { AlertActions, AlertSettingsForm, FreezeWeekly } from "../report-controls"
import type { ConnectionState, Rate, SearchConnection, SearchWeek } from "../report-types"
import { GeoNav, usd } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Weekly report (Sprint 3F): one page that assembles what the detail screens already show — same
 * definitions, same evidence, linked back to them. N/A means nothing could be counted, never zero.
 * Alerts are listed here only; nothing is sent anywhere.
 */

function R({ r }: { r: Rate | undefined }) {
  if (!r || r.den === 0) return <span className="text-slate-400">N/A</span>
  return (
    <span className="tabular-nums">
      <b>{r.num}</b>/{r.den}
    </span>
  )
}

function Delta({ now, before }: { now: number; before: number | null | undefined }) {
  if (before == null) return <span className="text-slate-400"> (no earlier week)</span>
  const d = now - before
  return <span className={d > 0 ? "text-emerald-700" : d < 0 ? "text-rose-700" : "text-slate-500"}>{` (${d > 0 ? "+" : ""}${d} vs the week before)`}</span>
}

const SEV = { critical: "rose", warning: "amber", info: "sky" } as const
const CLASS_LABEL: Record<string, string> = {
  covered: "covered",
  authority_gap: "authority gap",
  indexing_issue: "indexing issue",
  unverified_match: "unverified match",
  missing_information: "missing information",
}

const CONNECTION: Record<ConnectionState, { text: string; tone: string }> = {
  ready: { text: "connected", tone: "bg-emerald-50 text-emerald-700" },
  awaiting_first_import: { text: "on, first import pending", tone: "bg-sky-50 text-sky-700" },
  off: { text: "import off", tone: "bg-slate-100 text-slate-600" },
  not_verified: { text: "site not verified", tone: "bg-amber-50 text-amber-700" },
  not_configured: { text: "not configured", tone: "bg-amber-50 text-amber-700" },
  failing: { text: "last import failed", tone: "bg-red-50 text-red-700" },
}

function Search({ label, s, c }: { label: string; s: SearchWeek | null; c?: SearchConnection }) {
  return (
    <p className="text-xs text-slate-700">
      <b>{label}</b>
      {c && (
        <span title={c.note} className={`ml-1 rounded px-1.5 py-0.5 text-[10px] ${CONNECTION[c.state].tone}`}>
          {CONNECTION[c.state].text}
        </span>
      )}
      :{" "}
      {s ? (
        <>
          7 final days to {s.through}: <b>{s.clicks}</b> clicks
          <Delta now={s.clicks} before={s.prevClicks} />, <b>{s.impressions}</b> impressions
          <Delta now={s.impressions} before={s.prevImpressions} />
        </>
      ) : (
        <span className="text-slate-400">N/A — no data imported</span>
      )}
    </p>
  )
}

export default async function GeoReportPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const [w, a, snaps] = await Promise.all([geoWeekly(site.id), geoAlerts(site.id), geoWeeklySnapshots(site.id)])
  if (w.error) return <p className="text-xs text-rose-700">{w.error}</p>
  const r = w.data!
  const section = "space-y-2 rounded-xl border border-slate-200 bg-white p-5"
  const h = "text-xs font-bold text-slate-900"
  return (
    <div className="space-y-5">
      <GeoNav base={base} active="report" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Weekly report</h2>
          <p className="text-xs text-slate-500">As of {when(r.asOf)}. Every figure comes from the detail screens it links to; N/A means nothing could be counted.</p>
        </div>
        <FreezeWeekly siteId={site.id} revisions={snaps.snapshots?.length ?? 0} />
      </div>

      {r.blockers.length > 0 && (
        <section className={`${section} border-amber-200 bg-amber-50/40`}>
          <h3 className={h}>What is holding things up</h3>
          <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-700">
            {r.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </section>
      )}

      <section className={section}>
        <h3 className={h}>
          AI answers —{" "}
          <Link href={`${base}/geo/trends`} className="underline">
            Trends
          </Link>
        </h3>
        {r.engines.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs">
              <thead className="text-left text-[10px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="py-1 pr-3">Engine</th>
                  <th className="py-1 pr-3">Observation</th>
                  <th className="py-1 pr-3">Answered</th>
                  <th className="py-1 pr-3">Branded named / cited</th>
                  <th className="py-1 pr-3">Non-branded named / cited</th>
                  <th className="py-1 pr-3">Previous non-branded</th>
                  <th className="py-1">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 align-top">
                {r.engines.map((e) => (
                  <tr key={e.provider}>
                    <td className="py-1.5 pr-3 font-semibold">{e.provider}</td>
                    <td className="py-1.5 pr-3">
                      {e.latest ? `${e.latest.window} (${e.latest.purpose})` : "N/A"}
                      {e.latest?.cohortBreak.length ? <div className="text-[10px] text-amber-700">not comparable: {e.latest.cohortBreak.join("; ")}</div> : null}
                    </td>
                    <td className="py-1.5 pr-3">
                      <R r={e.latest?.metrics.coverage} />
                    </td>
                    <td className="py-1.5 pr-3">
                      <R r={e.latest?.metrics.branded.mention} /> · <R r={e.latest?.metrics.branded.citation} />
                    </td>
                    <td className="py-1.5 pr-3">
                      <R r={e.latest?.metrics.nonBranded.mention} /> · <R r={e.latest?.metrics.nonBranded.citation} />
                    </td>
                    <td className="py-1.5 pr-3 text-slate-500">
                      {e.previous ? (
                        <>
                          {e.previous.window}: <R r={e.previous.metrics.nonBranded.mention} /> · <R r={e.previous.metrics.nonBranded.citation} />
                        </>
                      ) : (
                        "N/A — first observation"
                      )}
                    </td>
                    <td className="py-1.5">{e.latest ? `${usd(e.latest.cost.held)}${e.latest.cost.reconciled ? " (matches bill)" : " (provisional)"}` : "N/A"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-slate-500">N/A — no official observation yet.</p>
        )}
        {r.engines.map((e) =>
          e.sources ? (
            <p key={e.provider} className="text-[11px] text-slate-600">
              {e.provider} sources{e.sources.comparable ? "" : " (cohort changed — compare with care)"}: newly cited {e.sources.added.length ? e.sources.added.join(", ") : "none"}; no longer cited{" "}
              {e.sources.lost.length ? e.sources.lost.join(", ") : "none"}.
            </p>
          ) : null
        )}
        <p className="text-[11px] text-slate-500">
          Competitors:{" "}
          {r.competitors.approved ? (
            <Link href={`${base}/geo/competitors`} className="underline">
              {r.competitors.approved} approved — see Competitors
            </Link>
          ) : (
            "N/A — no competitor approved yet, so no competitive movement is measured."
          )}
        </p>
      </section>

      <section className={section}>
        <h3 className={h}>
          Questions and pages —{" "}
          <Link href={`${base}/geo/topics`} className="underline">
            Topics
          </Link>
        </h3>
        <p className="text-xs text-slate-700">
          {Object.entries(r.coverage.classes)
            .map(([k, v]) => `${v} ${CLASS_LABEL[k] ?? k}`)
            .join(" · ") || "N/A"}
          . Engine-reported searches recorded: {r.coverage.observedQueries || "none yet"}.
        </p>
        {r.coverage.gaps.length > 0 && (
          <p className="text-[11px] text-slate-500">
            Non-branded gaps: {r.coverage.gaps.map((g) => `${g.key} (${CLASS_LABEL[g.class]})`).join(", ")}.
          </p>
        )}
        <p className="text-xs text-slate-700">
          Fact review:{" "}
          <Link href={`${base}/geo/facts`} className="underline">
            {r.facts.conflicts} conflict(s), {r.facts.needReview} statement(s) needing review
          </Link>
          .
        </p>
      </section>

      <section className={section}>
        <h3 className={h}>
          Search engines —{" "}
          <Link href={`${base}?view=search`} className="underline">
            Search performance
          </Link>
        </h3>
        <Search label="Google" s={r.search.google} c={r.connections?.find((x) => x.source === "google")} />
        <Search label="Bing" s={r.search.bing} c={r.connections?.find((x) => x.source === "bing")} />
      </section>

      <section className={section}>
        <h3 className={h}>
          Crawlers and freshness —{" "}
          <Link href={`${base}?view=crawlers`} className="underline">
            AI crawlers
          </Link>{" "}
          ·{" "}
          <Link href={`${base}?view=freshness`} className="underline">
            Freshness
          </Link>
        </h3>
        <p className="text-xs text-slate-700">
          {r.crawlers.countingSince ? (
            <>
              Trusted AI-crawler visits, last 7 days: <b>{r.crawlers.recent}</b>
              <Delta now={r.crawlers.recent} before={r.crawlers.prev} />
              {r.crawlers.families.length ? ` — ${r.crawlers.families.map((f) => `${f.family} ${f.recent}`).join(", ")}` : ""}. Visits, not citations.
            </>
          ) : (
            <span className="text-slate-400">N/A — no crawler visits counted yet.</span>
          )}
        </p>
        <p className="text-xs text-slate-700">
          Freshness ({r.freshness.assessed} pages assessed): {r.freshness.stale} past review age, {r.freshness.unknownDate} with no known date, {r.freshness.recrawlPending} changed since
          Google last crawled, {r.freshness.dateWithoutChange} dated without a text change, {r.freshness.factsToReview} fact(s) to re-check.
        </p>
      </section>

      {r.improvements && (
        <section className={section}>
          <h3 className={h}>
            Improvements —{" "}
            <Link href={`${base}/geo/opportunities/improvements`} className="underline">
              {r.improvements.open} open
            </Link>
          </h3>
          {r.improvements.recentlyLive.length === 0 && r.improvements.followUps.length === 0 && r.improvements.outcomes.length === 0 ? (
            <p className="text-xs text-slate-500">No change has gone live in the last 28 days.</p>
          ) : (
            <ul className="space-y-1 text-xs text-slate-700">
              {r.improvements.recentlyLive.map((i) => (
                <li key={`l${i.number}`}>
                  IV-{i.number} {i.title} — live {when(i.implementedAt)}
                  {i.verified ? " · verified" : " · not verified yet"}
                </li>
              ))}
              {r.improvements.followUps.map((f) => (
                <li key={`f${f.number}`} className="text-amber-800">
                  IV-{f.number}: {f.items.join(", ")}
                </li>
              ))}
              {r.improvements.outcomes.map((o) => (
                <li key={`o${o.number}`}>
                  IV-{o.number} {o.milestone.replace("day", "")}-day comparison: {Object.entries(o.labels.geo).map(([p, l]) => `${p} ${l}`).join(", ") || "no AI comparison"}
                  {o.labels.search.google?.length ? ` · Google ${o.labels.search.google.join("/")}` : ""} — observed signals, not proof of cause
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className={section}>
        <h3 className={h}>
          Top proposals —{" "}
          <Link href={`${base}/geo/opportunities`} className="underline">
            Opportunities
          </Link>
        </h3>
        {r.proposals.length ? (
          <ol className="list-decimal space-y-0.5 pl-5 text-xs text-slate-700">
            {r.proposals.map((p) => (
              <li key={p.id}>
                <Chip tone={p.priority === 1 ? "rose" : p.priority === 2 ? "amber" : "slate"}>P{p.priority}</Chip> {p.title}{" "}
                <span className="text-slate-400">
                  ({p.status}
                  {p.weeks ? `, found ${p.weeks} week${p.weeks === 1 ? "" : "s"}` : ""}
                  {p.cohort === "app" ? ", consumer apps" : ""})
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-slate-500">None.</p>
        )}
      </section>

      <section className={section}>
        <h3 className={h}>Alerts</h3>
        {a.error ? (
          <p className="text-xs text-rose-700">{a.error}</p>
        ) : (
          <>
            {a.data!.settings.enabled ? (
              a.data!.alerts.length ? (
                <ul className="divide-y divide-slate-100">
                  {a.data!.alerts.map((x) => (
                    <li key={x.id} className={`flex flex-wrap items-center justify-between gap-2 py-2 text-xs ${x.status === "resolved" ? "opacity-60" : ""}`}>
                      <span>
                        <Chip tone={SEV[x.severity]}>{x.severity}</Chip> {x.title}{" "}
                        <span className="text-[11px] text-slate-400">
                          · {x.status} · first {when(x.firstSeen)}, last {when(x.lastSeen)}
                          {x.occurrences > 1 ? ` · seen ${x.occurrences}×` : ""}
                          {x.note ? ` · ${x.note}` : ""}
                        </span>
                      </span>
                      {x.status !== "resolved" && <AlertActions siteId={site.id} id={x.id} />}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-emerald-700">No alerts.</p>
              )
            ) : (
              <>
                <p className="text-xs text-slate-500">Alerts are off. With these thresholds they would show now:</p>
                {a.data!.preview?.length ? (
                  <ul className="space-y-0.5 text-xs text-slate-700">
                    {a.data!.preview.map((x) => (
                      <li key={x.key}>
                        <Chip tone={SEV[x.severity]}>{x.severity}</Chip> {x.title}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">Nothing.</p>
                )}
              </>
            )}
            <details className="pt-2">
              <summary className="cursor-pointer text-xs font-semibold text-slate-700">Thresholds and on/off</summary>
              <div className="pt-3">
                <AlertSettingsForm siteId={site.id} enabled={a.data!.settings.enabled} thresholds={a.data!.settings.thresholds} />
              </div>
            </details>
          </>
        )}
      </section>

      {snaps.snapshots && snaps.snapshots.length > 0 && (
        <section className={section}>
          <h3 className={h}>Frozen reports</h3>
          <ul className="text-[11px] text-slate-600">
            {snaps.snapshots.map((s) => (
              <li key={s.id}>
                Revision {s.revision} · {when(s.asOf)}
                {s.reason ? ` · ${s.reason}` : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
