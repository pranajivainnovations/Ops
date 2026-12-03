import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { geoSourceReview } from "../../intel-actions"
import { SourceLabelSelect } from "../../intel-controls"
import { AFFILIATION_LABEL, SOURCE_LABEL } from "../../intel-labels"
import type { ReviewRow } from "../../intel-types"
import { AnswerLink, Chip } from "../../intel-ui"
import { GeoNav } from "../../ui"
import { SourcesTabs } from "../tabs"

export const dynamic = "force-dynamic"

/**
 * Sprint 5A review list: websites engines cite (natively) on non-branded questions where PranaJiva
 * is not named, ranked by citation frequency, topical relevance, business value and whether a
 * legitimate route exists. Kept in separate groups: independent sources, directories, partners,
 * marketplaces (commercial), social platforms, websites still to label, and competitors (to learn
 * from — never to approach). From stored answers only; a review, not a task list.
 */

const GROUP: Record<string, { title: string; hint: string }> = {
  independent: { title: "Independent publishers, educators and institutions", hint: "Where something genuinely useful could be offered to an editor or educator." },
  listing: { title: "Directories and business listings", hint: "Where an accurate entry may be accepted." },
  partner: { title: "Partners and events", hint: "Organisations PranaJiva worked with, which may publish their own account." },
  marketplace: { title: "Marketplaces (commercial)", hint: "A channel decision for the owner — a listing is never an endorsement." },
  social: { title: "Social and video platforms", hint: "Where PranaJiva can publish its own useful content." },
  unlabelled: { title: "Not labelled yet", hint: "Label these first: what kind of website, and who it belongs to." },
  competitor: { title: "Competitors — to learn from, not to approach", hint: "What they publish that engines cite. Never an outreach target." },
}

function Row({ r, base, siteId }: { r: ReviewRow; base: string; siteId: string }) {
  return (
    <tr>
      <td className="py-2 pr-3">
        <Link href={`${base}/geo/sources/site/${encodeURIComponent(r.host)}`} className="font-semibold text-slate-900 underline">
          {r.host}
        </Link>
        {r.competitor && (
          <span className="ml-2">
            <Chip tone="rose">{r.competitor}</Chip>
          </span>
        )}
        <p className="mt-1 text-[11px] text-slate-600">{r.why}</p>
        {r.putForward.length > 0 && <p className="text-[11px] text-slate-500">Put forward in the same answers: {r.putForward.join(", ")}</p>}
        <details className="mt-1 text-[11px] text-slate-500">
          <summary className="cursor-pointer">Answers ({r.answers.length})</summary>
          {r.answers.map((a, i) => (
            <span key={a.requestId}>
              {i ? ", " : ""}
              <AnswerLink base={base} requestId={a.requestId} engine={a.engine} promptKey={a.promptKey} />
            </span>
          ))}
        </details>
      </td>
      <td className="py-2 pr-3">
        <SourceLabelSelect siteId={siteId} host={r.host} value={r.label} set={r.labelSet} affiliation={r.affiliation} affiliationSet={r.affiliationSet} />
        <div className="mt-1 text-[10px] text-slate-500">
          {SOURCE_LABEL[r.label] ?? r.label} · {AFFILIATION_LABEL[r.affiliation] ?? r.affiliation}
        </div>
      </td>
      <td className="py-2 pr-3 font-bold tabular-nums">{r.apiAnswers}</td>
      <td className="py-2 pr-3 tabular-nums">{r.appAnswers || "—"}</td>
      <td className="py-2 pr-3 text-[11px]">
        {r.questions.join(", ")}
        <div className="text-slate-500">{r.categories.join(", ")}</div>
      </td>
      <td className="py-2 pr-3 tabular-nums" title={`frequency ${r.parts.frequency} + relevance ${r.parts.relevance} + business value ${r.parts.value} + route ${r.parts.route}`}>
        {r.score ? <b>{r.score}</b> : <span className="text-slate-400">—</span>}
        <div className="text-[10px] text-slate-500">
          {r.parts.frequency}·{r.parts.relevance}·{r.parts.value}·{r.parts.route}
        </div>
      </td>
      <td className="py-2 pr-3 text-[11px] text-slate-500">{r.firstCited ? (r.firstCited === r.lastCited ? r.firstCited : `${r.firstCited} → ${r.lastCited}`) : "—"}</td>
    </tr>
  )
}

export default async function SourceReviewPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const res = await geoSourceReview(site.id)
  const d = res.data

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="sources" />
      <SourcesTabs base={base} active="review" />
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      {d && (
        <>
          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-[11px] text-slate-600">
            <h3 className="text-xs font-bold text-slate-900">How this list is made</h3>
            <p>
              Evidence: native citations in answers to non-branded questions where PranaJiva is not named — {d.eligible.api} API answer{d.eligible.api === 1 ? "" : "s"} and {d.eligible.app} app answer
              {d.eligible.app === 1 ? "" : "s"} ({d.runs.map((r) => `${r.label} ${r.window}`).join(", ")}). Retrieved-only pages and map links are not counted. API and app answers are shown separately.
            </p>
            <p>
              Score = frequency (2 × answers + questions + extra engines) + relevance (PranaJiva&apos;s own topics: 0–2) + business value (buying and corporate questions: 0–3) + route (is there a legitimate way in for this kind of website: 0–3). Shown as
              frequency·relevance·value·route. No third-party domain-authority score is used.
            </p>
            <p>A cited website is a hint about where engines look. Being mentioned there would not guarantee visibility. Nothing here contacts anyone or creates a task.</p>
          </section>

          {d.top.length > 0 && (
            <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-xs font-bold text-slate-900">Top to review</h3>
              <ol className="list-decimal space-y-1 pl-5 text-[11px] text-slate-700">
                {d.top.map((r) => (
                  <li key={r.host}>
                    <Link href={`${base}/geo/sources/site/${encodeURIComponent(r.host)}`} className="font-semibold underline">
                      {r.host}
                    </Link>{" "}
                    <span className="text-slate-500">
                      ({GROUP[r.group]?.title ?? r.group}, score {r.score})
                    </span>{" "}
                    — {r.why}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {d.groups
            .filter((g) => g.rows.length > 0)
            .map((g) => (
              <section key={g.group} className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="text-xs font-bold text-slate-900">
                  {GROUP[g.group]?.title ?? g.group} ({g.rows.length})
                </h3>
                <p className="text-[11px] text-slate-500">{GROUP[g.group]?.hint}</p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-xs">
                    <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="py-1 pr-3">Website</th>
                        <th className="py-1 pr-3">Label</th>
                        <th className="py-1 pr-3">API answers</th>
                        <th className="py-1 pr-3">App answers</th>
                        <th className="py-1 pr-3">Questions</th>
                        <th className="py-1 pr-3">Score</th>
                        <th className="py-1 pr-3">Seen</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 align-top">
                      {g.rows.map((r) => (
                        <Row key={r.host} r={r} base={base} siteId={site.id} />
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
        </>
      )}
    </div>
  )
}
