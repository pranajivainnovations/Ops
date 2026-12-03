import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady, loadOpsPeople } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../../ui"
import { geoInterventions, geoProposals } from "../../intervention-actions"
import { ProposalActions } from "../../intervention-controls"
import { ACTION_LABEL, STATUS_LABEL, ivRef } from "../../intervention-labels"
import type { ActionType, InterventionStatus } from "../../intervention-types"
import { Chip } from "../../intel-ui"
import { GeoNav } from "../../ui"

export const dynamic = "force-dynamic"

/**
 * Improvements (Sprint 4): the changes PranaJiva decides to make about its opportunities, who owns
 * them, and where each one is. An opportunity is the weakness found; an improvement is the change.
 * Recording a change here never edits or publishes anything.
 */

const day = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—")
const short = (u: string) => u.replace(/^https?:\/\/(www\.)?[^/]+/, "") || "/"

export default async function ImprovementsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ status?: string; owner?: string; type?: string; priority?: string }>
}) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const f = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const res = await geoInterventions(site.id)
  const queue = await geoProposals(site.id)
  const all = res.data?.interventions ?? []
  const people = await loadOpsPeople(all.map((i) => i.ownerId))
  const shown = all.filter(
    (i) =>
      (f.status ? i.status === f.status : i.status !== "closed") &&
      (!f.owner || (f.owner === "none" ? !i.ownerId : i.ownerId === f.owner)) &&
      (!f.type || i.actionType === f.type) &&
      (!f.priority || String(i.priority) === f.priority)
  )
  const q = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ ...f, ...patch }).filter(([, v]) => v) as Array<[string, string]>)
    const s = p.toString()
    return s ? `?${s}` : "?"
  }
  const count = (s?: InterventionStatus) => all.filter((i) => (s ? i.status === s : i.status !== "closed")).length
  const pill = (on: boolean) => `rounded-full border px-3 py-1 text-[11px] font-semibold ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600"}`
  const owners = [...new Set(all.map((i) => i.ownerId).filter((x): x is string => !!x))]

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="opportunities" />
      <nav className="flex flex-wrap gap-2 text-xs" aria-label="Opportunities and improvements">
        <Link href={`${base}/geo/opportunities`} className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-600">
          Opportunities
        </Link>
        <span className="rounded-full border border-slate-900 bg-slate-900 px-3 py-1 font-semibold text-white">Improvements ({count()})</span>
      </nav>
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold text-slate-900">Improvements</h3>
            <p className="max-w-3xl text-[11px] text-slate-500">
              Each improvement is one change on one or more pages, linked to the opportunities it answers. Approving it freezes a baseline — what the AI answers, Google, Bing
              and the crawlers showed before anything changed. Status: proposed → approved → in progress → implemented → verified → closed. Nothing here edits the site or
              publishes; website changes are approved separately.
            </p>
          </div>
          <Link href={`${base}/geo/opportunities/improvements/new`} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
            New improvement
          </Link>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Status">
          <a href={q({ status: undefined })} className={pill(!f.status)}>
            Open ({count()})
          </a>
          {(Object.keys(STATUS_LABEL) as InterventionStatus[]).map((s) => (
            <a key={s} href={q({ status: s })} className={pill(f.status === s)}>
              {STATUS_LABEL[s][0]} ({count(s)})
            </a>
          ))}
        </div>
        <form className="flex flex-wrap items-center gap-2 text-xs" method="get">
          {f.status && <input type="hidden" name="status" value={f.status} />}
          <select name="priority" defaultValue={f.priority ?? ""} className="rounded-lg border border-slate-200 px-2 py-1">
            <option value="">Any priority</option>
            <option value="0">P0</option>
            <option value="1">P1</option>
            <option value="2">P2</option>
          </select>
          <select name="type" defaultValue={f.type ?? ""} className="rounded-lg border border-slate-200 px-2 py-1">
            <option value="">Any kind</option>
            {(Object.keys(ACTION_LABEL) as ActionType[]).map((k) => (
              <option key={k} value={k}>
                {ACTION_LABEL[k]}
              </option>
            ))}
          </select>
          <select name="owner" defaultValue={f.owner ?? ""} className="rounded-lg border border-slate-200 px-2 py-1">
            <option value="">Any owner</option>
            <option value="none">No owner</option>
            {owners.map((o) => (
              <option key={o} value={o}>
                {people[o] ?? "Someone"}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-lg border border-slate-200 px-2 py-1 font-semibold text-slate-700">
            Filter
          </button>
        </form>
        {shown.length === 0 ? (
          <p className="text-xs text-slate-500">{all.length ? "Nothing matches." : "No improvements yet. Start one from an opportunity, or with New improvement."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Ref</th>
                  <th className="py-2 pr-3">Improvement</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Owner · due</th>
                  <th className="py-2 pr-3">Baseline</th>
                  <th className="py-2">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 align-top">
                {shown.map((i) => {
                  const [label, tone] = STATUS_LABEL[i.status]
                  return (
                    <tr key={i.id}>
                      <td className="py-2 pr-3 font-semibold tabular-nums">
                        <Link href={`${base}/geo/opportunities/improvements/${i.id}`} className="underline">
                          {ivRef(i.number)}
                        </Link>
                      </td>
                      <td className="py-2 pr-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Chip tone={i.priority === 0 ? "rose" : i.priority === 1 ? "amber" : "slate"}>P{i.priority}</Chip>
                          <Chip tone="violet">{ACTION_LABEL[i.actionType]}</Chip>
                          <span className="font-semibold text-slate-900">{i.title}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {i.targets.length ? i.targets.map(short).join(", ") : "outside the website"} · {i.promptKeys.join(", ") || "no questions"} · {i.opportunities} opportunit
                          {i.opportunities === 1 ? "y" : "ies"}
                        </div>
                        {i.overlapsWith.length > 0 && (
                          <div className="text-[11px] text-amber-700">Open at the same time on the same page as {i.overlapsWith.map(ivRef).join(", ")} — their effects cannot be told apart.</div>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        <Chip tone={tone}>{label}</Chip>
                        {i.rolledBackAt && <div className="text-[11px] text-rose-700">rolled back</div>}
                      </td>
                      <td className="py-2 pr-3">
                        {i.ownerId ? (people[i.ownerId] ?? "Someone") : <span className="text-slate-400">—</span>}
                        <div className="text-[11px] text-slate-500">{day(i.targetDate)}</div>
                      </td>
                      <td className="py-2 pr-3 text-[11px]">
                        {i.baseline ? (
                          <>
                            {when(i.baseline.asOf)}
                            {i.baseline.retrospective && <div className="text-amber-700">retrospective</div>}
                          </>
                        ) : (
                          <span className="text-slate-400">not yet (frozen on approval)</span>
                        )}
                      </td>
                      <td className="py-2 text-[11px] text-slate-500 tabular-nums">{when(i.createdAt)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-xs font-bold text-slate-900">Review queue — proposed groups ({queue.data?.proposals.length ?? 0})</h3>
          <p className="max-w-3xl text-[11px] text-slate-500">
            The {queue.data?.opportunities ?? 0} current opportunities, grouped by page and kind of change. A proposal only: nothing is created, merged or approved until you review
            it — you can split a group, change the page or the kind of change on the next screen. API and consumer-app evidence stay counted separately. Ordered P0 (facts,
            findability) → P1 (purchase, ritual, ingredient, corporate) → P2.
            {queue.data?.alreadyLinked.length ? ` ${queue.data.alreadyLinked.length} opportunit${queue.data.alreadyLinked.length === 1 ? "y is" : "ies are"} already in an open improvement and not proposed again.` : ""}
          </p>
        </div>
        {queue.error && <p className="text-xs text-rose-700">{queue.error}</p>}
        <ul className="divide-y divide-slate-100">
          {(queue.data?.proposals ?? []).map((g) => (
            <li key={g.key} className="space-y-1.5 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Chip tone={g.priority === 0 ? "rose" : g.priority === 1 ? "amber" : "slate"}>P{g.priority}</Chip>
                <Chip tone="violet">{ACTION_LABEL[g.actionType]}</Chip>
                {g.noConfidentPage && <Chip tone="amber">No confident page — review existing pages first</Chip>}
                {g.sprint5 && <Chip tone="slate">Sprint 5 — confirm in Outside work</Chip>}
                {g.reuse && <Chip tone="sky">Same page and kind as {ivRef(g.reuse.number)}</Chip>}
                <span className="text-xs font-semibold text-slate-900">{g.title}</span>
              </div>
              <p className="text-[11px] text-slate-600">
                {g.target ? short(g.target) : "no page"} · {g.promptKeys.join(", ")} · {g.opportunities.length} opportunit{g.opportunities.length === 1 ? "y" : "ies"} (API {g.counts.api}, consumer apps {g.counts.app}) ·
                coverage: {g.brief.coverage.map((c) => `${c.key} ${c.class?.replace(/_/g, " ") ?? "—"}`).join(", ") || "—"}
              </p>
              {g.decisionNeeded && <p className="text-[11px] text-amber-700">{g.decisionNeeded}</p>}
              <details className="text-[11px]">
                <summary className="cursor-pointer font-semibold text-slate-600">Opportunities in this group</summary>
                <ul className="mt-1 space-y-0.5 text-slate-600">
                  {g.opportunities.map((o) => (
                    <li key={o.id}>
                      <b>{o.promptKeys.join(", ")}</b> {o.title} · {o.cohort === "app" ? "consumer app" : "API"} · {o.status} · found in {o.weeks || 1} week{o.weeks > 1 ? "s" : ""} · {o.answers} answer
                      {o.answers === 1 ? "" : "s"}
                    </li>
                  ))}
                </ul>
              </details>
              {g.sprint5 ? (
                <Link href={`${base}/geo/sources/outside`} className="text-[11px] font-semibold underline">
                  Split into outside work, by channel and action →
                </Link>
              ) : (
                <ProposalActions siteId={site.id} base={base} ids={g.opportunities.map((o) => o.id)} reuse={g.reuse} type={g.actionType} priority={g.priority} title={g.title} />
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
