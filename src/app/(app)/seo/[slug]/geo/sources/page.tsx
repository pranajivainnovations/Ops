import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { geoSources } from "../intel-actions"
import { SourceLabelSelect } from "../intel-controls"
import { SOURCE_LABEL } from "../intel-labels"
import { AnswerLink, Chip, SafeLink, ScopeLine } from "../intel-ui"
import { GeoNav } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Sources: which websites the engines cite for PranaJiva's questions, counted in answers.
 * "Cited" is a native citation in the answer; "retrieved only" is a page the search returned that
 * the answer did not cite (a set difference — a cited page is never also counted there). Pages
 * are shown as stored; OPS never fetches them. Gemini's links are per-answer redirects, so its
 * pages are told apart by domain and title.
 */

export default async function GeoSourcesPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ run?: string; label?: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const { run, label } = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const res = await geoSources(site.id, run && /^[0-9a-f-]{36}$/i.test(run) ? run : undefined)
  const d = res.data
  const hosts = (d?.hosts ?? []).filter((h) => !label || h.label === label)

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="sources" />
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      {d && (
        <>
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Answers covered</h3>
            <ScopeLine runs={d.runs} base={base} />
            <p className="text-[11px] text-slate-600">
              {d.citingAnswers} of {d.answers} answers cite at least one website. By kind of website (answers citing at least one):{" "}
              {d.labels.length
                ? d.labels.map((l, i) => (
                    <span key={l.label}>
                      {i ? " · " : ""}
                      <a href={label === l.label ? "?" : `?label=${l.label}`} className={`underline ${label === l.label ? "font-bold" : ""}`}>
                        {SOURCE_LABEL[l.label] ?? l.label} {l.answers}
                      </a>
                    </span>
                  ))
                : "none"}
              . Labels in italics are suggestions by rule; choosing one confirms it.
            </p>
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">
              Websites ({hosts.length}){label ? ` — ${SOURCE_LABEL[label] ?? label}` : ""}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-xs">
                <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-1 pr-3">Website</th>
                    <th className="py-1 pr-3">Kind</th>
                    <th className="py-1 pr-3" title="Answers that cite it natively">
                      Cited in
                    </th>
                    <th className="py-1 pr-3" title="Retrieved by the search but not cited in that answer">
                      Retrieved only
                    </th>
                    <th className="py-1 pr-3">Engines</th>
                    <th className="py-1 pr-3">Questions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 align-top tabular-nums">
                  {hosts.map((h) => (
                    <tr key={h.host}>
                      <td className="py-2 pr-3">
                        <details>
                          <summary className="cursor-pointer font-semibold text-slate-900">
                            {h.host}
                            {h.competitor && (
                              <span className="ml-2">
                                <Chip tone="rose">{h.competitor}</Chip>
                              </span>
                            )}
                          </summary>
                          <div className="mt-2 space-y-2 text-[11px]">
                            <ul className="space-y-1">
                              {h.pages.map((p) => (
                                <li key={p.key}>
                                  <SafeLink href={p.href}>{p.title ? `${p.title} — ` : ""}{p.href ? p.key : p.key}</SafeLink>
                                  <span className="text-slate-500">
                                    {" "}
                                    · cited in {p.citedAnswers}
                                    {p.occurrences > p.citedAnswers ? ` (${p.occurrences} citations)` : ""}
                                    {p.retrievedOnlyAnswers ? ` · retrieved only in ${p.retrievedOnlyAnswers}` : ""}
                                  </span>
                                </li>
                              ))}
                            </ul>
                            <p className="text-slate-500">
                              Answers:{" "}
                              {h.answers.map((a, i) => (
                                <span key={a.requestId}>
                                  {i ? ", " : ""}
                                  <AnswerLink base={base} requestId={a.requestId} engine={a.engine} promptKey={a.promptKey} />
                                  {a.cited ? "" : " (retrieved)"}
                                </span>
                              ))}
                            </p>
                          </div>
                        </details>
                      </td>
                      <td className="py-2 pr-3">
                        <SourceLabelSelect siteId={site.id} host={h.host} value={h.label} set={h.labelSet} />
                      </td>
                      <td className="py-2 pr-3 font-bold">
                        {h.citedAnswers}
                        {h.citationOccurrences > h.citedAnswers ? <span className="font-normal text-slate-500"> ({h.citationOccurrences}×)</span> : null}
                      </td>
                      <td className="py-2 pr-3">{h.retrievedOnlyAnswers}</td>
                      <td className="py-2 pr-3 text-[11px]">{h.engines.join(", ")}</td>
                      <td className="py-2 pr-3 text-[11px]">{h.prompts.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500">
              Where engines look is a hint about authority, not proof of cause. Opportunities turns the websites cited where PranaJiva is missing into tasks to assess.
            </p>
          </section>
        </>
      )}
    </div>
  )
}
