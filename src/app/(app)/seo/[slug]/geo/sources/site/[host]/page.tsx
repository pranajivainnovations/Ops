import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../../../ui"
import { geoSourceDetail } from "../../../intel-actions"
import { SourceLabelSelect } from "../../../intel-controls"
import { AFFILIATION_LABEL, SOURCE_LABEL } from "../../../intel-labels"
import { ivRef } from "../../../intervention-labels"
import { CHANNEL_LABEL, STATUS_LABEL, STATUS_TONE } from "../../../presence-labels"
import { AnswerLink, Chip, SafeLink } from "../../../intel-ui"
import { GeoNav } from "../../../ui"
import { SourcesTabs } from "../../tabs"

export const dynamic = "force-dynamic"

/** One cited website: counts per cohort and engine, when it was seen, its labels over time, register entries, opportunities and improvements. */
export default async function SourceDetailPage({ params }: { params: Promise<{ slug: string; host: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug, host: raw } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const host = decodeURIComponent(raw)
  const res = await geoSourceDetail(site.id, host)
  const d = res.data
  const s = d?.source

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="sources" />
      <SourcesTabs base={base} active="websites" />
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      {d && (
        <>
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-slate-900">{d.host}</h2>
            {s ? (
              <>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                  <SourceLabelSelect siteId={site.id} host={s.host} value={s.label} set={s.labelSet} affiliation={s.affiliation} affiliationSet={s.affiliationSet} />
                  {s.competitor && <Chip tone="rose">Competitor: {s.competitor}</Chip>}
                  {s.sameNameAs && <Chip tone="amber">Same name: {s.sameNameAs}</Chip>}
                </div>
                <dl className="grid gap-2 text-[11px] sm:grid-cols-4">
                  <div>
                    <dt className="text-slate-500">API cited in</dt>
                    <dd className="text-base font-bold tabular-nums">{s.citedAnswers}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">API retrieved only</dt>
                    <dd className="text-base font-bold tabular-nums">{s.retrievedOnlyAnswers}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">App cited in (separate cohort)</dt>
                    <dd className="text-base font-bold tabular-nums">{s.app.citedAnswers}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Map / search links only</dt>
                    <dd className="text-base font-bold tabular-nums">{s.navigationAnswers}</dd>
                  </div>
                </dl>
                <p className="text-[11px] text-slate-600">By engine: {s.byEngine.map((e) => `${e.engine} — cited ${e.citedAnswers}, retrieved only ${e.retrievedOnlyAnswers}`).join(" · ") || "—"}</p>
              </>
            ) : (
              <p className="text-[11px] text-slate-500">Not cited in the answers currently covered.</p>
            )}
            <p className="text-[11px] text-slate-600">
              First and last cited across all baseline, weekly and app observations: {d.history ? `${d.history.first} → ${d.history.last} (${d.history.windows.length} observation week${d.history.windows.length === 1 ? "" : "s"})` : "never natively cited"}. These are dates our
              system observed a citation, not publication dates.
            </p>
          </section>

          {s && (
            <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-xs font-bold text-slate-900">Pages and answers</h3>
              <ul className="space-y-1 text-[11px]">
                {s.pages.map((p) => (
                  <li key={p.key}>
                    <SafeLink href={p.href}>{p.title ? `${p.title} — ` : ""}{p.key}</SafeLink>
                    {p.domainOnly && <span className="ml-1 text-slate-500">(domain only)</span>}
                    <span className="text-slate-500">
                      {" "}
                      · API {p.citedAnswers}
                      {p.retrievedOnlyAnswers ? ` · retrieved only ${p.retrievedOnlyAnswers}` : ""}
                      {p.appCitedAnswers ? ` · app ${p.appCitedAnswers}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-slate-500">
                {s.answers
                  .filter((a) => !a.navigation)
                  .map((a, i) => (
                    <span key={a.requestId}>
                      {i ? ", " : ""}
                      <AnswerLink base={base} requestId={a.requestId} engine={a.engine} promptKey={a.promptKey} />
                      {a.cited ? "" : " (retrieved)"}
                    </span>
                  ))}
              </p>
            </section>
          )}

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">External presence on this website</h3>
            {d.presences.length ? (
              <ul className="space-y-1 text-[11px]">
                {d.presences.map((p) => (
                  <li key={p.id}>
                    <Link href={`${base}/geo/sources/presence/${p.id}`} className="font-semibold underline">
                      {p.displayName}
                    </Link>{" "}
                    <Chip tone={STATUS_TONE[p.status] ?? "slate"}>{STATUS_LABEL[p.status] ?? p.status}</Chip>{" "}
                    <span className="text-slate-500">
                      {CHANNEL_LABEL[p.channel] ?? p.channel} · {AFFILIATION_LABEL[p.affiliation] ?? p.affiliation}
                      {p.lookalike ? " · possible look-alike" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-slate-500">None recorded.</p>
            )}
            <Link href={`${base}/geo/sources/presence/new?url=${encodeURIComponent(s?.pages.find((p) => p.href)?.href ?? `https://${d.host}/`)}`} className="text-[11px] font-semibold underline">
              Record a presence or mention on {d.host} →
            </Link>
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Opportunities and improvements</h3>
            {d.opportunities.length ? (
              <ul className="space-y-1 text-[11px]">
                {d.opportunities.map((o) => (
                  <li key={o.id}>
                    <span className="font-semibold">{o.title}</span> <span className="text-slate-500">({o.status})</span>
                    {o.improvements.map((iv) => (
                      <Link key={iv.id} href={`${base}/geo/opportunities/improvements/${iv.id}`} className="ml-2 underline">
                        {ivRef(iv.number)}
                      </Link>
                    ))}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-slate-500">No current opportunity names this website.</p>
            )}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Label history</h3>
            {d.labelHistory.length ? (
              <ul className="space-y-1 text-[11px] text-slate-600">
                {d.labelHistory.map((l, i) => (
                  <li key={i}>
                    {when(l.at)} — {SOURCE_LABEL[String(l.after?.label)] ?? String(l.after?.label ?? "")}
                    {l.after?.affiliation ? ` · ${AFFILIATION_LABEL[String(l.after.affiliation)] ?? String(l.after.affiliation)}` : ""}
                    {l.before ? ` (was ${SOURCE_LABEL[String(l.before.label)] ?? String(l.before.label)})` : ""}
                    {l.note ? ` — ${l.note}` : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-slate-500">No label set by a person yet; the label shown is a suggestion by rule.</p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
