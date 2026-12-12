import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../ui"
import { Chip } from "../intel-ui"
import { geoAlerts, geoWeekly, geoWeeklySnapshots } from "../report-actions"
import { AlertActions, AlertSettingsForm, FreezeWeekly } from "../report-controls"
import type { ExternalAuthority } from "../authority-types"
import type { KeywordWeek } from "../keyword-types"
import type { BusinessWeek, ConnectionState, Rate, SearchConnection, SearchWeek } from "../report-types"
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

      {r.readiness && (
        <section className={section}>
          <h3 className={h}>
            Readiness —{" "}
            <Link href={`${base}/geo/readiness`} className="underline">
              {r.readiness.summary.completed} of {r.readiness.total} complete
            </Link>
          </h3>
          <p className="text-[11px] text-slate-500">
            {r.readiness.summary.blocked} blocked · {r.readiness.summary.pending} pending · {r.readiness.summary.in_progress ?? 0} in progress · {r.readiness.summary.scheduled} scheduled · {r.readiness.summary.deferred} deferred{r.readiness.summary.unknown ? ` · ${r.readiness.summary.unknown} unknown` : ""}
          </p>
          {r.readiness.newUnresolved.length === 0 && r.readiness.overdue.length === 0 ? (
            <p className="text-xs text-slate-500">No new unresolved dependency this week.</p>
          ) : (
            <ul className="space-y-0.5 text-xs text-slate-700">
              {r.readiness.newUnresolved.map((i) => (
                <li key={`n${i.id}`}>
                  <span className={i.status === "blocked" ? "font-semibold text-rose-700" : "font-semibold text-amber-800"}>{i.status === "blocked" ? "Blocked" : "New"}</span> P{i.priority} {i.area}: {i.title}
                  {i.detail ? ` — ${i.detail}` : ""}
                  {i.owner ? ` · ${i.owner}` : ""}
                </li>
              ))}
              {r.readiness.overdue.map((i) => (
                <li key={`o${i.id}`} className="text-rose-700">
                  Overdue since {i.dueOn}: {i.area} — {i.title}
                  {i.owner ? ` · ${i.owner}` : ""}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {r.businessImpact && <BusinessImpactSection b={r.businessImpact} base={base} section={section} h={h} />}

      {r.keywordContent && <KeywordSection k={r.keywordContent} base={base} section={section} h={h} />}

      {r.externalAuthority && <ExternalAuthoritySection a={r.externalAuthority} base={base} section={section} h={h} />}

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

const BUCKET: Record<string, string> = {
  official: "PranaJiva's own",
  commercial: "Marketplaces and stockists",
  partner: "Partners",
  independent: "Independent",
  paid: "Paid / sponsored",
  unrelated: "Unrelated",
  unknown: "Not decided",
}
const nn = (v: number | null) => (v === null ? "N/A" : v.toLocaleString("en-IN"))
const counts = (o: Record<string, number>) =>
  Object.entries(o)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${v} ${k.replace(/_/g, " ")}`)
    .join(" · ") || "none"

/** Sprint 5E — outside authority, shown as separate counts. There is deliberately no overall score. */
function ExternalAuthoritySection({ a, base, section, h }: { a: ExternalAuthority; base: string; section: string; h: string }) {
  const m = a.independentMentions
  const v = a.sourceVisibility
  const sub = "text-[11px] font-semibold text-slate-700"
  const p = "text-xs text-slate-700"
  return (
    <section className={section}>
      <h3 className={h}>
        Outside authority —{" "}
        <Link href={`${base}/geo/sources/presence`} className="underline">
          register
        </Link>
        {" · "}
        <Link href={`${base}/geo/sources/content`} className="underline">
          content
        </Link>
        {" · "}
        <Link href={`${base}/geo/sources/outside`} className="underline">
          outside work
        </Link>
      </h3>
      <p className="text-[11px] text-slate-500">Separate counts, not a score. Paid, partner, unrelated and undecided entries are never counted as independent.</p>

      <div className="space-y-1">
        <p className={sub}>Presence register</p>
        <ul className="space-y-0.5 text-xs text-slate-700">
          {Object.entries(a.presence)
            .filter(([, b]) => b.total > 0)
            .map(([k, b]) => (
              <li key={k}>
                {BUCKET[k] ?? k}: {b.total} — {counts(b.byStatus)}
                {Object.keys(b.verifiedFreshness).length ? ` · verified: ${counts(b.verifiedFreshness)}` : ""}
              </li>
            ))}
          {!Object.values(a.presence).some((b) => b.total > 0) && <li className="text-slate-500">Nothing registered yet.</li>}
        </ul>
      </div>

      <div className="space-y-1">
        <p className={sub}>Independent mentions</p>
        <p className={p}>
          {m.verified} verified across {m.sources} source{m.sources === 1 ? "" : "s"} · links to the site: {m.linking.yes} yes, {m.linking.no} no, {m.linking.unknown} not checked
          {m.paidVerified ? ` · ${m.paidVerified} paid left out` : ""}
          {m.undecidedExcluded ? ` · ${m.undecidedExcluded} undecided left out` : ""}
        </p>
        {m.recent.length > 0 && (
          <ul className="space-y-0.5 text-[11px] text-slate-600">
            {m.recent.map((x) => (
              <li key={x.id}>
                <Link href={`${base}/geo/sources/presence/${x.id}`} className="underline">
                  {x.name}
                </Link>{" "}
                — first seen {when(x.firstObservedAt)}
                {x.publishedOn ? ` · published ${x.publishedOn}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-1">
        <p className={sub}>Cited in AI answers</p>
        <p className="text-[11px] text-slate-500">
          API: {v.denominators.api.citing} of {v.denominators.api.answers} answers cite any source
          {v.denominators.app.answers ? ` · app (separate): ${v.denominators.app.citing} of ${v.denominators.app.answers}` : ""}
          {v.runs.length ? ` · ${v.runs.map((r) => r.label).join(", ")}` : ""}
        </p>
        {v.entries.length ? (
          <ul className="space-y-0.5 text-xs text-slate-700">
            {v.entries.map((e) => (
              <li key={e.id}>
                {e.name} ({BUCKET[e.bucket] ?? e.bucket}, {e.host}): {e.apiCitedAnswers} API answer{e.apiCitedAnswers === 1 ? "" : "s"}
                {e.appCitedAnswers ? `, ${e.appCitedAnswers} app` : ""} · exact page {e.exactPageCitedAnswers}
                {e.domainOnlyPages ? ` · ${e.domainOnlyPages} domain-only` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-500">No registered entry has been cited yet.</p>
        )}
        <p className="text-[11px] text-slate-500">{v.note}</p>
      </div>

      <div className="space-y-1">
        <p className={sub}>Topic coverage</p>
        <p className={p}>
          {a.topics.withOwnContent} of {a.topics.questions} questions have linked PranaJiva content · {a.topics.withVerifiedIndependentMention} have a verified independent mention
        </p>
        {a.topics.nothingLinked.length > 0 && <p className="text-[11px] text-slate-500">Nothing linked yet: {a.topics.nothingLinked.join(", ")}</p>}
        <p className="text-[11px] text-slate-500">{a.topics.note}</p>
      </div>

      <div className="space-y-1">
        <p className={sub}>Listing consistency</p>
        <p className={p}>
          {a.consistency.entriesChecked} checked, {a.consistency.entriesNeverChecked} never checked · {counts(a.consistency.fields)}
        </p>
      </div>

      <div className="space-y-1">
        <p className={sub}>Own channels (posts published in the window)</p>
        <ul className="space-y-0.5 text-xs text-slate-700">
          {a.channels.map((c) => (
            <li key={c.platform}>
              <span className="capitalize">{c.platform}</span>: {nn(c.postsLast7Days)} posts in 7 days, {nn(c.postsLast28Days)} in 28 · views {nn(c.viewsOfPostsLast28Days)} · interactions {nn(c.interactionsOfPostsLast28Days)}
              {c.statsAsOf ? ` · stats as of ${when(c.statsAsOf)}` : ""}
              {c.note ? <span className="text-slate-500"> — {c.note}</span> : null}
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-1">
        <p className={sub}>Outside work</p>
        <p className={p}>
          {counts(a.interventions.byStatus)} · published: {a.interventions.published.verified} verified, {a.interventions.published.awaitingVerification} awaiting verification
        </p>
        {a.interventions.followUpsDue.length > 0 && (
          <ul className="space-y-0.5 text-xs text-amber-800">
            {a.interventions.followUpsDue.map((f) => (
              <li key={`${f.interventionId}${f.dueOn}`}>
                <Link href={`${base}/geo/opportunities/improvements/${f.interventionId}`} className="underline">
                  IV-{f.number}
                </Link>{" "}
                {f.title} — follow up {f.overdue ? "overdue since" : "on"} {f.dueOn}
              </li>
            ))}
          </ul>
        )}
      </div>

      {a.notes.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-slate-500">
          {a.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </section>
  )
}

const BI_STATE: Record<BusinessWeek["state"], string> = {
  not_connected: "Not connected",
  blocked: "Blocked",
  off: "Import off",
  failing: "Last import failed",
  no_data: "No data yet",
  connected: "Measured",
}

/** 6E — Business Impact for the last 7 complete GA4 days. Same views as GEO → Business Impact. */
function BusinessImpactSection({ b, base, section, h }: { b: BusinessWeek; base: string; section: string; h: string }) {
  const g = b.ga4
  const num = (v: number | null | undefined) => (v == null ? "N/A" : v.toLocaleString("en-IN"))
  const inr = (v: number | null | undefined) => (v == null ? "N/A" : `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`)
  const vs = (p: number | null) => (p == null ? "no earlier data" : `before ${p.toLocaleString("en-IN")}`)
  const p = "text-xs text-slate-700"
  return (
    <section className={section}>
      <h3 className={h}>
        Business impact —{" "}
        <Link href={`${base}/geo/impact?days=7`} className="underline">
          details
        </Link>{" "}
        <Chip tone={b.state === "connected" ? "emerald" : b.state === "failing" || b.state === "blocked" ? "rose" : "slate"}>{BI_STATE[b.state]}</Chip>
      </h3>
      {b.note && <p className="text-[11px] text-amber-700">{b.note}</p>}
      {g ? (
        <>
          <p className="text-[11px] text-slate-500">
            GA4, {g.window.from} to {g.window.to} (complete days{g.coverage && !g.coverage.complete ? `; data for ${g.coverage.daysWithData} of ${g.coverage.daysExpected} days` : ""}).
          </p>
          <p className={p}>
            <b>{num(g.sessions.current)}</b> sessions ({vs(g.sessions.previous)}) · {g.users ? `${num(g.users.totalUsers)} users` : "users N/A"} · Organic Search {num(g.organicSearch.sessions)} · Organic Social{" "}
            {num(g.organicSocial.sessions)}
          </p>
          <p className={p}>
            AI Assistant: <b>{num(g.aiAssistant.sessions)}</b>
            {g.aiAssistant.sources.length ? ` (${g.aiAssistant.sources.map((s) => `${s.provider ?? s.source} ${s.sessions}`).join(", ")})` : g.aiAssistant.observed === false ? " — none observed" : ""}
            {g.aiElsewhere.length ? ` · AI tools in other channels, not added: ${g.aiElsewhere.map((e) => `${e.source} ${e.sessions}`).join(", ")}` : ""}
          </p>
          {g.provisional && (
            <p className="text-[11px] text-slate-500">
              Provisional {g.provisional.from} to {g.provisional.to}: {num(g.provisional.site.sessions)} sessions, {num(g.provisional.ai.sessions)} AI Assistant — not added above.
            </p>
          )}
          {g.landingPages.length > 0 && (
            <p className={p}>
              Top landing pages:{" "}
              {g.landingPages.map((l, i) => (
                <span key={l.path}>
                  {i > 0 && " · "}
                  <span className="font-mono text-[11px]">{l.path}</span> {num(l.sessions)}
                  {l.aiSessions ? ` (AI ${l.aiSessions})` : ""}
                  {l.improvements.length ? ` [${l.improvements.map((n) => `IV-${n}`).join(", ")}]` : ""}
                </span>
              ))}
            </p>
          )}
          <p className={p}>
            Shopping events: {g.shopping.filter((e) => e.current > 0).map((e) => `${e.event} ${e.current}`).join(" · ") || "none"} · Corporate enquiries:{" "}
            {g.leads?.state === "instrumented" ? num(g.leads.current) : "not measured yet (N/A)"} · GA4 measured {num(g.measured?.purchases)} purchase(s), {inr(g.measured?.revenue)}
          </p>
        </>
      ) : (
        <p className="text-xs text-slate-500">GA4 figures: N/A — {BI_STATE[b.state].toLowerCase()}.</p>
      )}
      {b.ops.orders && (
        <p className={p}>
          OPS orders{b.ops.window ? ` ${b.ops.comparedFrom ?? b.ops.window.from} to ${b.ops.window.to}` : ""}: <b>{num(b.ops.orders.placed.orders)}</b> placed ({inr(b.ops.orders.placed.valueInr)}),{" "}
          {num(b.ops.orders.cancelled.orders)} cancelled, {num(b.ops.orders.collected.orders)} collected ({inr(b.ops.orders.collected.valueInr)}); COD {num(b.ops.orders.cod.orders)} · prepaid{" "}
          {num(b.ops.orders.prepaid.orders)}
          {b.ops.orders.excludedTests ? ` · ${b.ops.orders.excludedTests} test order(s) left out` : ""}
          {b.ops.difference ? ` · difference from GA4: ${b.ops.difference.orders} order(s), ${inr(b.ops.difference.valueInr)}` : ""}
        </p>
      )}
      {(b.improvementsWithGa4?.length ?? 0) > 0 && (
        <p className={p}>Improvements with GA4 outcomes: {b.improvementsWithGa4!.map((i) => `IV-${i.number} ${i.milestone}: ${i.ga4.join("/")}`).join(" · ")}</p>
      )}
      <ul className="list-disc space-y-0.5 pl-4 text-[10px] text-slate-500">
        {[...(g?.notes ?? []), ...(b.ops.notes ?? [])].map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </section>
  )
}

/** 6F: what search showed this week, what is waiting for a decision, and which improvements came from it. */
function KeywordSection({ k, base, section, h }: { k: KeywordWeek; base: string; section: string; h: string }) {
  const num = (v: number | null | undefined) => (v == null ? "N/A" : v.toLocaleString("en-IN"))
  const p = "text-xs text-slate-700"
  return (
    <section className={section}>
      <h3 className={h}>
        Keywords &amp; content —{" "}
        <Link href={`${base}/geo/keywords`} className="underline">
          details
        </Link>
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {k.engines.map((e) =>
          e.state === "no data" ? (
            <p key={e.engine} className={p}>
              <strong>{e.engine === "google" ? "Google" : "Bing"}</strong>: no final search data imported.
            </p>
          ) : (
            <div key={e.engine} className="space-y-1">
              <p className={p}>
                <strong>{e.engine === "google" ? "Google" : "Bing"}</strong> {e.window.from} to {e.window.to}: {num(e.totals.clicks)} clicks, {num(e.totals.impressions)} impressions
                {e.coverage.daysWithData < 7 ? ` (data for ${e.coverage.daysWithData} of 7 days)` : ""}.
              </p>
              {e.newQueries.length > 0 && <p className="text-[11px] text-slate-600">New queries: {e.newQueries.map((q) => `${q.query} (${num(q.impressions)})`).join(", ")}</p>}
              {e.watchMoves.length > 0 && (
                <p className="text-[11px] text-slate-600">Watched phrases moving: {e.watchMoves.map((q) => `${q.query} ${q.status} (${num(q.previous)} → ${num(q.impressions)})`).join(", ")}</p>
              )}
            </div>
          )
        )}
      </div>
      <p className={p}>
        {k.watchlist} watched phrase{k.watchlist === 1 ? "" : "s"} · {k.openCandidates} observed candidate{k.openCandidates === 1 ? "" : "s"} awaiting a decision · {k.contentGaps} quer
        {k.contentGaps === 1 ? "y" : "ies"} with no confident page · {k.linkSuggestions == null ? "internal links not crawled yet" : `${k.linkSuggestions} linking idea${k.linkSuggestions === 1 ? "" : "s"}`}
      </p>
      {k.seasonalAhead && k.seasonalAhead.length > 0 && (
        <p className="text-[11px] text-slate-600">
          Coming up (Ritucharya calendar, planned):{" "}
          {k.seasonalAhead.map((m) => `${new Date(`${m.from}T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" })} — ${m.hinduMonths.join(" / ")}, ${m.ritu} (${m.undecided} of ${m.ideas} ideas undecided)`).join("; ")}
        </p>
      )}
      {k.reviewCandidates.length > 0 && (
        <ul className="list-disc pl-4 text-[11px] text-slate-600">
          {k.reviewCandidates.map((c) => (
            <li key={c.phrase + c.kind}>
              {c.phrase} — {c.kind}
              {c.engine ? ` (${c.engine === "google" ? "Google" : "Bing"})` : ""}: {c.why}
            </li>
          ))}
        </ul>
      )}
      {k.improvements.length > 0 && <p className="text-[11px] text-slate-600">Improvements from search: {k.improvements.map((i) => `IV-${i.number} ${i.phrase} (${i.status})`).join(", ")}</p>}
      {k.caveats.length > 0 && <p className="text-[11px] text-amber-700">{k.caveats.join(" ")}</p>}
    </section>
  )
}
