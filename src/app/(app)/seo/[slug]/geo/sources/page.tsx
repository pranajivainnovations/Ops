import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { geoSources } from "../intel-actions"
import { SourceLabelSelect } from "../intel-controls"
import { AFFILIATION_LABEL, SOURCE_LABEL } from "../intel-labels"
import type { SourceCohort } from "../intel-types"
import { AnswerLink, Chip, SafeLink, ScopeLine } from "../intel-ui"
import { GeoNav } from "../ui"
import { SourcesTabs } from "./tabs"

export const dynamic = "force-dynamic"

/**
 * Sources: which websites the engines cite for PranaJiva's questions, counted in distinct answers.
 * "Cited" is a native citation in the answer; "retrieved only" is a page the search returned that
 * the answer did not cite (a set difference). Since Sprint 5:
 *   - the API benchmark and the consumer apps are separate cohorts, each with its own denominator;
 *   - map, search and directions links are navigation, kept apart and never counted as sources;
 *   - a Gemini redirect is a domain-only observation (told apart by title, never guessed);
 *   - another organisation with the same name is identity confusion, shown on its own.
 * Pages are shown as stored; OPS never fetches them.
 */

function CohortLine({ name, c, label, base }: { name: string; c: SourceCohort; label?: string; base: string }) {
  if (!c.answers) return <p className="text-[11px] text-slate-500">{name}: no answers in scope.</p>
  return (
    <p className="text-[11px] text-slate-600">
      <b>{name}</b> ({c.runs.join(" + ")}): {c.citingAnswers} of {c.answers} answers cite at least one website. By kind (answers citing at least one):{" "}
      {c.labels.length
        ? c.labels.map((l, i) => (
            <span key={l.label}>
              {i ? " · " : ""}
              <a href={label === l.label ? `${base}/geo/sources` : `?label=${l.label}`} className={`underline ${label === l.label ? "font-bold" : ""}`}>
                {SOURCE_LABEL[l.label] ?? l.label} {l.answers}
              </a>
            </span>
          ))
        : "none"}
      . By who it belongs to: {c.affiliations.map((a) => `${AFFILIATION_LABEL[a.affiliation] ?? a.affiliation} ${a.answers}`).join(" · ") || "none"}.
    </p>
  )
}

export default async function GeoSourcesPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ run?: string; label?: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const { run, label } = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const res = await geoSources(site.id, run && /^[0-9a-f-]{36}$/i.test(run) ? run : undefined)
  const d = res.data
  const hosts = (d?.hosts ?? []).filter((h) => (!label || h.label === label) && h.label !== "navigation" && (h.citedAnswers + h.retrievedOnlyAnswers + h.app.citedAnswers + h.app.retrievedOnlyAnswers + h.textLinkAnswers > 0))

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="sources" />
      <SourcesTabs base={base} active="websites" />
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      {d && (
        <>
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Answers covered</h3>
            <ScopeLine runs={d.runs} base={base} />
            <CohortLine name="API benchmark" c={d.cohorts.api} label={label} base={base} />
            <CohortLine name="Consumer apps" c={d.cohorts.app} base={base} />
            <p className="text-[11px] text-slate-500">
              The two are separate measurements and are never added together. Map and search links ({d.navigation.answers} answer{d.navigation.answers === 1 ? "" : "s"}
              {d.navigation.hosts.length ? `: ${d.navigation.hosts.map((h) => h.host).join(", ")}` : ""}) are navigation, not sources, and are left out of every count. Labels in italics are suggestions by rule; confirming one records it.
            </p>
          </section>

          <section id="identity" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/40 p-5">
            <h3 className="text-xs font-bold text-slate-900">Identity confusion — other organisations with the same name</h3>
            {d.identity.hosts.length || d.identity.mentions.length ? (
              <>
                <ul className="space-y-1 text-[11px] text-slate-700">
                  {d.identity.hosts.map((h) => (
                    <li key={h.host}>
                      <Link href={`${base}/geo/sources/site/${encodeURIComponent(h.host)}`} className="font-semibold underline">
                        {h.host}
                      </Link>
                      {h.sameNameAs ? ` (${h.sameNameAs})` : " (look-alike of PranaJiva's name — review)"} — cited in {h.citedAnswers} API answer{h.citedAnswers === 1 ? "" : "s"}
                      {h.appCitedAnswers ? ` and ${h.appCitedAnswers} app answer${h.appCitedAnswers === 1 ? "" : "s"}` : ""}
                      {h.retrievedOnlyAnswers ? `, retrieved only in ${h.retrievedOnlyAnswers} more` : ""} · questions {h.prompts.join(", ")}
                      {h.firstCited ? ` · seen ${h.firstCited}${h.lastCited !== h.firstCited ? ` to ${h.lastCited}` : ""}` : ""}
                    </li>
                  ))}
                  {d.identity.mentions.map((m) => (
                    <li key={m.name}>
                      Answers naming <b>{m.name}</b>: {m.api} API, {m.app} app.
                    </li>
                  ))}
                </ul>
                <p className="text-[11px] text-slate-500">Not competitors and never authority targets. They stay in the evidence of recognition tasks, where an engine reads PranaJiva as someone else.</p>
              </>
            ) : (
              <p className="text-[11px] text-slate-500">None in the answers covered.</p>
            )}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">
              Websites ({hosts.length}){label ? ` — ${SOURCE_LABEL[label] ?? label}` : ""}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-xs">
                <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-1 pr-3">Website</th>
                    <th className="py-1 pr-3">Kind · belongs to</th>
                    <th className="py-1 pr-3" title="API answers that cite it natively">
                      API cited
                    </th>
                    <th className="py-1 pr-3" title="Retrieved by the search but not cited in that answer">
                      Retrieved only
                    </th>
                    <th className="py-1 pr-3" title="Consumer-app answers that list it — a separate cohort">
                      App cited
                    </th>
                    <th className="py-1 pr-3">Seen</th>
                    <th className="py-1 pr-3">Engines · questions</th>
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
                            {h.label === "name_clash" && (
                              <span className="ml-2">
                                <Chip tone="amber">{h.sameNameAs ?? "look-alike"}</Chip>
                              </span>
                            )}
                          </summary>
                          <div className="mt-2 space-y-2 text-[11px]">
                            <ul className="space-y-1">
                              {h.pages.map((p) => (
                                <li key={p.key}>
                                  <SafeLink href={p.href}>{p.title ? `${p.title} — ` : ""}{p.key}</SafeLink>
                                  {p.domainOnly && (
                                    <span className="ml-1">
                                      <Chip tone="slate" title="Gemini gives a redirect link: the domain and title are known, the exact page is not">
                                        domain only
                                      </Chip>
                                    </span>
                                  )}
                                  <span className="text-slate-500">
                                    {" "}
                                    · API cited in {p.citedAnswers}
                                    {p.occurrences > p.citedAnswers ? ` (${p.occurrences} links)` : ""}
                                    {p.retrievedOnlyAnswers ? ` · retrieved only in ${p.retrievedOnlyAnswers}` : ""}
                                    {p.appCitedAnswers ? ` · app ${p.appCitedAnswers}` : ""}
                                  </span>
                                </li>
                              ))}
                            </ul>
                            <p className="text-slate-500">
                              Answers:{" "}
                              {h.answers
                                .filter((a) => !a.navigation)
                                .map((a, i) => (
                                  <span key={a.requestId}>
                                    {i ? ", " : ""}
                                    <AnswerLink base={base} requestId={a.requestId} engine={a.engine} promptKey={a.promptKey} />
                                    {a.cited ? "" : " (retrieved)"}
                                  </span>
                                ))}
                            </p>
                            <Link href={`${base}/geo/sources/site/${encodeURIComponent(h.host)}`} className="font-semibold underline">
                              Website detail, history and register →
                            </Link>
                          </div>
                        </details>
                      </td>
                      <td className="py-2 pr-3">
                        <SourceLabelSelect siteId={site.id} host={h.host} value={h.label} set={h.labelSet} affiliation={h.affiliation} affiliationSet={h.affiliationSet} />
                      </td>
                      <td className="py-2 pr-3 font-bold">
                        {h.citedAnswers}
                        {h.citationOccurrences > h.citedAnswers ? <span className="font-normal text-slate-500"> ({h.citationOccurrences}×)</span> : null}
                      </td>
                      <td className="py-2 pr-3">{h.retrievedOnlyAnswers}</td>
                      <td className="py-2 pr-3">{h.app.citedAnswers || "—"}</td>
                      <td className="py-2 pr-3 text-[11px] text-slate-500">{h.firstCited ? (h.firstCited === h.lastCited ? h.firstCited : `${h.firstCited} → ${h.lastCited}`) : "—"}</td>
                      <td className="py-2 pr-3 text-[11px]">
                        {h.byEngine.map((e) => `${e.engine} ${e.citedAnswers}`).join(", ")}
                        <div className="text-slate-500">{h.prompts.join(", ")}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500">
              Where engines look is a hint about authority, not proof of cause. The Review list ranks the websites cited where PranaJiva is missing; Opportunities turns them into tasks to assess.
            </p>
          </section>
        </>
      )}
    </div>
  )
}
