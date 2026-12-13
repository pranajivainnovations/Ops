import Link from "next/link"
import { notFound } from "next/navigation"

import { loadTeam } from "@/app/(app)/board/data"
import { getCurrentSession } from "@/lib/auth"
import { geoReady } from "@/lib/geo"
import { syncContentGaps, type GapCheck } from "@/lib/pranajiva/content-gaps-data"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { Chip } from "../intel-ui"
import { geoReadiness } from "../readiness-actions"
import { AddReadiness, EditReadiness, ReadinessHistory } from "../readiness-controls"
import { READINESS_LABEL, TODO_GROUPS, sortTodo, todoGroup, type ReadinessItem, type ReadinessStatus } from "../readiness-types"

export const dynamic = "force-dynamic"

/**
 * GEO Readiness & Pending Actions — one place for what is missing, incomplete, blocked or awaiting
 * someone. It consolidates and links; the screens it links to stay the source of truth (SEO Problems,
 * Opportunities, Improvements and the Team Board are not repeated here).
 */

const TONE: Record<ReadinessStatus, "slate" | "emerald" | "amber" | "rose" | "sky" | "violet"> = {
  blocked: "rose",
  pending: "amber",
  in_progress: "violet",
  scheduled: "sky",
  deferred: "slate",
  unknown: "sky",
  completed: "emerald",
}
const LABEL = READINESS_LABEL
/** Same order as the list below: actionable first, then waiting, planned, can't check, parked, done. */
const ORDER: ReadinessStatus[] = ["pending", "in_progress", "blocked", "scheduled", "unknown", "deferred", "completed"]

const linkOf = (base: string, l: string | null) => (!l ? null : l.startsWith("/") ? l : l.startsWith("?") ? `${base}${l}` : `${base}/${l}`)
const date = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
const since = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })

export default async function ReadinessPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ area?: string; priority?: string; status?: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const sp = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  /* Sprint 8 Phase C: PranaJiva content gaps are re-checked and recorded before the list is read. */
  let gaps: GapCheck | null = null
  if (site.slug === "pranajiva") {
    const session = await getCurrentSession()
    gaps = session?.userId
      ? await syncContentGaps(site.id, session.userId).catch((e) => {
          console.error(`[content-gaps] ${e instanceof Error ? e.message : e}`)
          return { checked: false, note: "Content gaps could not be checked just now. The items below are from the last check.", findings: [] }
        })
      : null
  }
  const [res, team] = await Promise.all([geoReadiness(site.id), loadTeam().catch(() => [])])
  const people = team.map((t: { id: string; name: string }) => ({ id: t.id, name: t.name }))
  const d = res.data

  const filter = { area: sp.area ?? "", priority: sp.priority ?? "", status: sp.status ?? "" }
  const href = (k: keyof typeof filter, v: string) => {
    const q = new URLSearchParams(Object.entries({ ...filter, [k]: filter[k] === v ? "" : v }).filter(([, x]) => x) as Array<[string, string]>)
    const s = q.toString()
    return `${base}/geo/readiness${s ? `?${s}` : ""}`
  }
  const items = sortTodo(
    (d?.items ?? []).filter(
      (i) => (!filter.area || i.area === filter.area) && (!filter.priority || String(i.priority) === filter.priority) && (!filter.status || i.status === filter.status)
    )
  )
  const groups = TODO_GROUPS.map((g) => ({ ...g, rows: items.filter((i) => todoGroup(i) === g.key) })).filter((g) => g.rows.length)
  const pill = (on: boolean) => `rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"}`

  return (
    <div className="space-y-5 p-6">
      <div>
        <h2 className="text-sm font-bold text-slate-900">To-do list</h2>
        <p className="text-xs text-slate-500">
          Decisions come first, then what can be done now — each with its next step. After that: what is waiting on someone, planned, can’t be checked yet, parked
          and done. Most statuses are worked out from the screen each item links to; the rest are kept by people. Every change is kept in
          its history.
        </p>
      </div>
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      {gaps && (
        <p className={`rounded-lg border px-3 py-2 text-[11px] ${gaps.checked ? "border-slate-200 bg-slate-50 text-slate-600" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
          {gaps.note} Content gaps are in the <b>Content</b> area: missing guides, ingredients without links, and live pages that differ from the approved links.
          Held pages show as parked; pages the last crawl did not cover show as can’t check yet.
        </p>
      )}
      {d && (
        <>
          <section className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
            {ORDER.map((s) => (
              <Link key={s} href={href("status", s)} className={pill(filter.status === s)}>
                {LABEL[s]} {d.summary[s]}
              </Link>
            ))}
            {d.overdue > 0 && <span className="text-[11px] font-semibold text-rose-700">{d.overdue} overdue</span>}
            <span className="ml-auto text-[11px] text-slate-500">
              {d.summary.completed} of {d.total} complete
            </span>
          </section>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Area</span>
            {d.areas.map((a) => (
              <Link key={a} href={href("area", a)} className={pill(filter.area === a)}>
                {a}
              </Link>
            ))}
            <span className="ml-3 mr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Priority</span>
            {["0", "1", "2"].map((p) => (
              <Link key={p} href={href("priority", p)} className={pill(filter.priority === p)}>
                P{p}
              </Link>
            ))}
            {(filter.area || filter.priority || filter.status) && (
              <Link href={`${base}/geo/readiness`} className="ml-2 text-[11px] underline">
                Clear filters
              </Link>
            )}
          </div>

          {groups.map((g) => (
            <section key={g.key} className="space-y-1.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                {g.label} <span className="font-semibold text-slate-400">{g.rows.length}</span>
              </h3>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {g.rows.map((i) => (
                  <Row key={i.id} i={i} base={base} siteId={site.id} people={people} />
                ))}
              </div>
            </section>
          ))}
          {!items.length && <p className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500">Nothing matches these filters.</p>}
          <AddReadiness siteId={site.id} people={people} />
        </>
      )}
    </div>
  )
}

function Row({ i, base, siteId, people }: { i: ReadinessItem; base: string; siteId: string; people: Array<{ id: string; name: string }> }) {
  const to = linkOf(base, i.link)
  return (
    <div id={i.id} className="scroll-mt-4 space-y-1.5 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={TONE[i.status]}>{LABEL[i.status]}</Chip>
        <span className="text-[11px] font-semibold text-slate-500">P{i.priority}</span>
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{i.area}</span>
        <span className="text-xs font-bold text-slate-900">{i.title}</span>
        {i.source === "manual" && <span className="text-[10px] text-slate-400">kept by people</span>}
        {to && (
          <Link href={to} className="ml-auto text-[11px] font-semibold underline">
            Open →
          </Link>
        )}
      </div>
      {i.status !== "completed" &&
        (i.nextAction ? (
          <p className="rounded-md bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-950">
            <b>Next step:</b> {i.nextAction}
          </p>
        ) : (
          <p className="rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
            <b>No next step yet</b> — add one under Edit details.
          </p>
        ))}
      <p className="text-xs text-slate-700">
        {i.statusDetail ?? "—"} <span className="text-slate-400">· since {since(i.statusSince)}</span>
      </p>
      <p className="text-[11px] text-slate-600">
        <b>Owner:</b> {i.owner?.name ?? "not assigned"}
        {" · "}
        <b>Due:</b> {i.dueOn ? <span className={i.overdue ? "font-semibold text-rose-700" : ""}>{date(i.dueOn)}{i.overdue ? " (overdue)" : ""}</span> : "—"}
        {i.board && (
          <>
            {" · "}
            <b>Board:</b>{" "}
            {"missing" in i.board && i.board.missing ? (
              <span className="text-rose-700">task not found</span>
            ) : (
              <a href="/board?view=tasks" className="underline">
                {i.board.body?.slice(0, 60)} {i.board.done ? "(done)" : ""}
                {i.board.assignee ? ` — ${i.board.assignee}` : ""}
              </a>
            )}
          </>
        )}
      </p>
      {i.note && <p className="text-[11px] text-slate-500">Note: {i.note}</p>}
      <details>
        <summary className="cursor-pointer text-[11px] font-semibold text-slate-500">Edit details</summary>
        <div className="mt-2 space-y-3">
          <EditReadiness siteId={siteId} item={i} people={people} />
          <ReadinessHistory siteId={siteId} itemId={i.id} />
        </div>
      </details>
    </div>
  )
}
