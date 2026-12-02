import { notFound } from "next/navigation"

import { geoReady, loadOpsPeople } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../ui"
import { geoAiList, geoCompetitors } from "../intel-actions"
import { AiExtractPanel, AnalyseButton, CompetitorForm, CompetitorStatus, DiscoveredActions } from "../intel-controls"
import { CATEGORY_LABEL, KIND_GROUPS } from "../intel-labels"
import type { CompetitorMeta, CompetitorRow, ShareRow } from "../intel-types"
import { AnswerLink, Chip, ScopeLine } from "../intel-ui"
import { GeoNav } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Competitors: who AI answers put forward instead of PranaJiva, from the stored answers (rules, no
 * AI call). Measured competitors (approved by a person) are the only ones in share of voice;
 * candidates and newly discovered names are shown beside it with their evidence, never counted.
 */

const STATUS: Record<string, [string, "emerald" | "amber" | "slate" | "rose"]> = {
  active: ["Measured", "emerald"],
  to_verify: ["To verify", "amber"],
  inactive: ["Not measured", "slate"],
  rejected: ["Rejected", "rose"],
}

function ShareTable({ rows }: { rows: ShareRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-xs">
        <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
          <tr>
            <th className="py-1 pr-3">Questions</th>
            <th className="py-1 pr-3">Answers</th>
            <th className="py-1 pr-3">PranaJiva named · put forward</th>
            <th className="py-1 pr-3">Measured competitors named (answers)</th>
            <th className="py-1 pr-3" title="PranaJiva's answer-level mentions ÷ (PranaJiva's + every measured competitor's)">
              Share of voice
            </th>
            <th className="py-1 pr-3" title="Candidates are not approved yet: shown, never in the share">
              Candidate mentions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 align-top tabular-nums">
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="py-1.5 pr-3 font-semibold text-slate-800">{r.label}</td>
              <td className="py-1.5 pr-3">{r.answers}</td>
              <td className="py-1.5 pr-3">
                {r.own.mentioned} · {r.own.recommended}
              </td>
              <td className="py-1.5 pr-3">
                {r.competitors.length ? (
                  r.competitors.map((c) => (
                    <span key={c.id} className="mr-2 inline-block">
                      {c.name} <b>{c.mentioned}</b>
                      {c.recommended ? <span className="text-slate-500"> ({c.recommended} put forward{c.ranks.length ? `, rank ${c.ranks.join("/")}` : ""})</span> : null}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </td>
              <td className="py-1.5 pr-3 font-bold">{r.share == null ? <span className="font-normal text-slate-400">N/A — nobody named</span> : `${r.share}%`}</td>
              <td className="py-1.5 pr-3 text-slate-500">{r.candidateMentions}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CompetitorCard({ c, siteId, base, meta, people }: { c: CompetitorRow; siteId: string; base: string; meta: CompetitorMeta | undefined; people: Record<string, string> }) {
  const [label, tone] = STATUS[c.status]
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-sm text-slate-900">{c.name}</b>
        <Chip tone={tone}>{label}</Chip>
        {c.category && <Chip tone="sky">{CATEGORY_LABEL[c.category] ?? c.category}</Chip>}
        <span className="text-[11px] text-slate-500">
          {c.domains.length ? c.domains.join(", ") : "no verified website"}
          {c.aliases.length ? ` · also “${c.aliases.join("”, “")}”` : ""}
        </span>
      </div>
      <p className="text-[11px] text-slate-600">
        In the latest analysis: named in <b>{c.mentionedAnswers}</b> answer{c.mentionedAnswers === 1 ? "" : "s"}, put forward in <b>{c.recommendedAnswers}</b>
        {c.citedOnlyAnswers ? `, its site cited without the name in ${c.citedOnlyAnswers}` : ""}
        {c.engines.length ? ` · ${c.engines.join(", ")}` : ""}
        {c.prompts.length ? ` · ${c.prompts.join(", ")}` : ""}
        {meta?.firstSeen ? ` · first seen ${when(meta.firstSeen)}` : ""}
        {meta?.approvedBy ? ` · approved by ${people[meta.approvedBy] ?? "someone"} ${when(meta.approvedAt)}` : ""}
      </p>
      {c.quotes.length > 0 && (
        <ul className="space-y-1 border-l-2 border-slate-200 pl-3 text-[11px] text-slate-600">
          {c.quotes.map((q, i) => (
            <li key={i}>
              “{q.quote}” — <AnswerLink base={base} requestId={q.requestId} engine={q.engine} promptKey={q.promptKey} />
            </li>
          ))}
        </ul>
      )}
      {meta?.evidence && <p className="whitespace-pre-line text-[11px] text-slate-500">{meta.evidence}</p>}
      <details className="text-xs">
        <summary className="cursor-pointer text-[11px] font-semibold text-slate-500">Edit or change status</summary>
        <div className="mt-2 space-y-3 rounded-lg bg-slate-50 p-3">
          <CompetitorStatus siteId={siteId} id={c.id} status={c.status} />
          <CompetitorForm siteId={siteId} c={{ ...c, evidence: meta?.evidence ?? "" }} />
        </div>
      </details>
    </li>
  )
}

export default async function GeoCompetitorsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ run?: string; show?: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const { run, show } = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const [res, ai] = await Promise.all([geoCompetitors(site.id, run && /^[0-9a-f-]{36}$/i.test(run) ? run : undefined), geoAiList(site.id)])
  const d = res.data
  const extractions = ai.extractions ?? []
  const people = d ? await loadOpsPeople(Object.values(d.meta).flatMap((m) => [m.approvedBy, m.updatedBy])) : {}
  const order = ["active", "to_verify", "inactive", "rejected"]
  const list = (d?.competitors ?? []).filter((c) => show === "rejected" || c.status !== "rejected")
  list.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.mentionedAnswers - a.mentionedAnswers || a.name.localeCompare(b.name))
  const rejected = (d?.competitors ?? []).filter((c) => c.status === "rejected").length

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="competitors" />
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      {d && (
        <>
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900">Observations analysed</h3>
              <span className="text-[11px] text-slate-500">
                Per engine the latest baseline or weekly observation (with its retries), per app the latest capture. Competitor roster v{d.rosterVersion ?? "—"}.
              </span>
            </div>
            <ScopeLine runs={d.runs} base={base} />
            <p className="text-[11px] text-slate-500">
              A finished weekly observation is analysed automatically and its tasks refreshed (free; no AI is called). The button re-runs the same analysis by hand — for example after the competitor list or the fact snapshot changes.
            </p>
            <AnalyseButton siteId={site.id} />
          </section>

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <div>
              <h3 className="text-xs font-bold text-slate-900">Share of voice</h3>
              <p className="text-[11px] text-slate-500">
                Counted per answer: an answer naming PranaJiva and two competitors counts once for each. Only competitors a person approved (“Measured”) are in the share;
                with none approved, the share is PranaJiva against nobody and says N/A. “Put forward” means a list item or an explicit recommendation — a citation alone never
                is. Ranks appear only when the answer is a numbered list.
              </p>
            </div>
            {d.shares.map((s) => (
              <div key={s.run.runId} className="space-y-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  {s.run.label}
                  {s.run.fromRetry ? (
                    <span className="ml-2 font-normal normal-case text-slate-500">
                      {s.run.fromRetry} answer{s.run.fromRetry === 1 ? "" : "s"} from a retry, counted in place of the failed attempt
                    </span>
                  ) : null}
                  {s.rosterChanged && <span className="ml-2 font-semibold normal-case text-amber-700">The competitor list changed since this analysis — analyse again to count it.</span>}
                </h4>
                {s.rows.length ? <ShareTable rows={s.rows} /> : <p className="text-xs text-slate-500">Not analysed yet.</p>}
              </div>
            ))}
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <div>
              <h3 className="text-xs font-bold text-slate-900">Newly discovered names ({d.discovered.length})</h3>
              <p className="text-[11px] text-slate-500">
                Names found in answers to product, corporate and competitor questions that are not on the list yet: list items, and sentences such as “brands such
              as …”, “try …” or “… offers …”. Provider-reported — not verified, never
                approved automatically. A website hint is a cited site whose address contains the name; check the brand&apos;s own site before relying on it.
              </p>
            </div>
            {d.discovered.length === 0 ? (
              <p className="text-xs text-slate-500">Nothing new{d.runs.some((r) => r.analysisId) ? "" : " — analyse the stored answers first"}.</p>
            ) : (
              KIND_GROUPS.map((g) => {
                const list = d.discovered.filter((n) => (n.marketplace ? "marketplace" : (n.suggestedKind ?? "unknown")) === g.key)
                if (!list.length) return null
                return (
              <div key={g.key} className="space-y-1">
                <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  {g.label} ({list.length}) <span className="font-normal normal-case tracking-normal text-slate-500">— {g.hint}</span>
                </h4>
              <ul className="divide-y divide-slate-100">
                {list.map((n) => (
                  <li key={n.name} className="space-y-1.5 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="text-sm text-slate-900">{n.name}</b>
                      {n.marketplace && <Chip tone="violet">marketplace</Chip>}
                      {n.foundBy.map((f) => (
                        <Chip key={f} tone={f === "ai" ? "amber" : "slate"} title={f === "ai" ? "Proposed by the optional AI extractor — verify it" : f === "list" ? "A list item in the answer" : "An ordinary sentence in the answer"}>
                          {f === "ai" ? "AI-proposed" : f === "list" ? "from a list" : "from a sentence"}
                        </Chip>
                      ))}
                      <span className="text-[11px] text-slate-500">
                        {n.answers} answer{n.answers === 1 ? "" : "s"} · {n.engines.join(", ")} · {n.prompts.join(", ")}
                        {n.domainHints.length ? ` · website hint: ${n.domainHints.join(", ")}` : ""}
                      </span>
                    </div>
                    <ul className="space-y-0.5 border-l-2 border-slate-200 pl-3 text-[11px] text-slate-600">
                      {n.quotes.map((q, i) => (
                        <li key={i}>
                          “{q.quote}” — <AnswerLink base={base} requestId={q.requestId} engine={q.engine} promptKey={q.promptKey} />
                        </li>
                      ))}
                    </ul>
                    <DiscoveredActions siteId={site.id} name={n.name} marketplace={n.marketplace} suggested={n.suggestedKind} />
                  </li>
                ))}
              </ul>
              </div>
                )
              })
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <div>
              <h3 className="text-xs font-bold text-slate-900">Optional AI extraction</h3>
              <p className="text-[11px] text-slate-500">
                A paid second pass over stored answers that proposes names and claims the rules may miss. Off unless switched on in Settings; each extraction is previewed with its
                maximum cost and confirmed. What it finds is labelled “AI-proposed” and never enters share of voice or any measurement. Every quote it returns must appear word
                for word in the stored answer, or it is dropped.
              </p>
            </div>
            <AiExtractPanel siteId={site.id} runs={d.runs} />
            {extractions.length > 0 && (
              <ul className="space-y-0.5 text-[11px] text-slate-600 tabular-nums">
                {extractions.map((x) => (
                  <li key={x.id}>
                    {when(x.createdAt)} · {x.model} · {x.status} · {x.succeeded}/{x.answers} answers · cost {x.cost == null ? "pending" : `$${x.cost.toFixed(4)}`} (reserved up to $
                    {x.maxCost.toFixed(4)}){x.rejectedItems ? ` · ${x.rejectedItems} item(s) dropped: quote not found in the answer` : ""}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900">Competitors and candidates ({list.length})</h3>
              <a href={show === "rejected" ? "?" : "?show=rejected"} className="text-[11px] font-semibold text-slate-500 underline">
                {show === "rejected" ? "Hide rejected" : `Show rejected (${rejected})`}
              </a>
            </div>
            <p className="text-[11px] text-slate-500">
              To approve one: open its own website, confirm what it sells and that it is the brand the answers mean (not a marketplace listing or a similar name), record
              that in the note, then choose “Approve — measure it”. Changing an approved brand&apos;s name or website sends it back to verify.
            </p>
            <ul className="divide-y divide-slate-100">
              {list.map((c) => (
                <CompetitorCard key={c.id} c={c} siteId={site.id} base={base} meta={d.meta[c.id]} people={people} />
              ))}
            </ul>
            <details className="text-xs">
              <summary className="cursor-pointer text-[11px] font-semibold text-slate-600">Add a brand to verify</summary>
              <div className="mt-2 rounded-lg bg-slate-50 p-3">
                <CompetitorForm siteId={site.id} />
              </div>
            </details>
          </section>
        </>
      )}
    </div>
  )
}
