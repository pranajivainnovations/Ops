import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSearchPerformance } from "@/lib/seo/search"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { geoInterventions } from "../geo/intervention-actions"
import { ivRef } from "../geo/intervention-labels"
import { geoTrends } from "../geo/measure-actions"
import { geoReadiness } from "../geo/readiness-actions"
import { READINESS_LABEL, sortTodo, todoGroup, type ReadinessItem } from "../geo/readiness-types"

export const dynamic = "force-dynamic"

/**
 * Search & AI → Start here: the three questions people open this section with — what needs me,
 * how are we doing, what changed — answered from data the other screens already load. It stores
 * nothing and changes nothing; every figure links to the screen it comes from.
 */

const ist = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })
const num = (v: number) => v.toLocaleString("en-IN")
const linkOf = (base: string, l: string | null) => (!l ? null : l.startsWith("/") ? l : l.startsWith("?") ? `${base}${l}` : `${base}/${l}`)

function Change({ now, before }: { now: number; before: number | null }) {
  if (before == null || before === 0) return null
  const pct = Math.round(((now - before) / before) * 100)
  return <span className={`ml-1 text-xs font-semibold ${pct >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{pct >= 0 ? `+${pct}%` : `${pct}%`}</span>
}

function Figure({ label, children, note, href }: { label: string; children: React.ReactNode; note: string; href: string }) {
  return (
    <Link href={href} className="block rounded-lg p-2 -m-2 hover:bg-slate-50">
      <span className="block text-[11px] font-semibold text-slate-500">{label}</span>
      <span className="mt-0.5 block text-xl font-bold tabular-nums text-slate-900">{children}</span>
      <span className="block text-[11px] text-slate-500">{note}</span>
    </Link>
  )
}

export default async function StartHere({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const geoOn = await geoReady()

  const [readiness, search, trends, improvements] = await Promise.all([
    geoOn ? geoReadiness(site.id) : Promise.resolve({ data: undefined }),
    loadSearchPerformance(site.id).catch(() => null),
    geoOn ? geoTrends(site.id) : Promise.resolve({ data: undefined }),
    geoOn ? geoInterventions(site.id) : Promise.resolve({ data: undefined }),
  ])

  // Same order as the To-do list: decisions, then what can be done now, then what waits on someone.
  const open: ReadinessItem[] = sortTodo((readiness.data?.items ?? []).filter((i) => ["decide", "do", "waiting"].includes(todoGroup(i))))
  const google = search?.sources.google
  const bing = search?.sources.bing
  const engines = (trends.data?.engines ?? [])
    .map((e) => ({ provider: e.provider, obs: e.observations.find((o) => o.runId === e.latestValid) ?? null }))
    .filter((e) => e.obs)
  const counts = site.lastDone?.counts ?? {}
  const recent = (improvements.data?.interventions ?? [])
    .filter((i) => i.implementedAt)
    .sort((a, b) => (b.implementedAt! > a.implementedAt! ? 1 : -1))
    .slice(0, 4)

  return (
    <div className="grid items-start gap-4 p-6 lg:grid-cols-3">
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Needs your action</h2>
          <Link href={`${base}/geo/readiness`} className="text-xs font-semibold text-emerald-800 underline">
            To-do list ({open.length})
          </Link>
        </div>
        {!geoOn || readiness.data === undefined ? (
          <p className="text-xs text-slate-500">The to-do list could not be read just now.</p>
        ) : open.length === 0 ? (
          <p className="text-xs text-emerald-800">Nothing open. Well done.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {open.slice(0, 5).map((i) => {
              const href = linkOf(base, i.link) ?? `${base}/geo/readiness`
              return (
                <li key={i.id} className="space-y-1 py-2.5">
                  <span className="inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-inset ring-amber-200">
                    {todoGroup(i) === "decide" ? "Decision needed" : READINESS_LABEL[i.status]}
                    {i.overdue ? " · overdue" : ""}
                  </span>
                  <Link href={href} className="block text-sm font-semibold text-slate-900 hover:underline">
                    {i.title}
                  </Link>
                  <span className="block text-xs text-slate-700">
                    <b>Next step:</b> {i.nextAction ?? "none yet — add one in the To-do list"}
                  </span>
                  <span className="block text-[11px] text-slate-500">{i.owner ? i.owner.name : "No owner yet"}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-bold text-slate-900">How we are doing</h2>
        <div className="grid grid-cols-2 gap-4">
          <Figure label="Google clicks, 28 days" href={`${base}?view=search`} note={google?.last28 ? `${num(google.last28.impressions)} times shown` : "Google not connected"}>
            {google?.last28 ? (
              <>
                {num(google.last28.clicks)}
                <Change now={google.last28.clicks} before={google.prev28?.clicks ?? null} />
              </>
            ) : (
              "—"
            )}
          </Figure>
          <Figure label="Bing clicks, 28 days" href={`${base}?view=search`} note={bing?.last28 ? `${num(bing.last28.impressions)} times shown` : "Bing not connected"}>
            {bing?.last28 ? (
              <>
                {num(bing.last28.clicks)}
                <Change now={bing.last28.clicks} before={bing.prev28?.clicks ?? null} />
              </>
            ) : (
              "—"
            )}
          </Figure>
          {engines.length ? (
            engines.map(({ provider, obs }) => (
              <Figure
                key={provider}
                label={`AI answers that mention us (${provider === "openai" ? "OpenAI" : provider === "gemini" ? "Gemini" : provider})`}
                href={`${base}/geo/runs/${obs!.runId}`}
                note={`Questions that don’t name us · week of ${obs!.window}`}
              >
                {obs!.metrics.nonBranded.mention.num} of {obs!.metrics.nonBranded.mention.den}
              </Figure>
            ))
          ) : (
            <Figure label="AI answers that mention us" href={`${base}/geo`} note="No weekly AI check yet">
              —
            </Figure>
          )}
          <Figure label="Site problems" href={base} note={site.lastDone?.finishedAt ? `Daily check, ${ist(site.lastDone.finishedAt)}` : "Not checked yet"}>
            <span className="text-rose-700">{counts.error ?? 0}</span>
            <span className="text-sm font-semibold text-slate-500"> errors · </span>
            <span className="text-amber-700">{counts.warning ?? 0}</span>
            <span className="text-sm font-semibold text-slate-500"> warnings</span>
          </Figure>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">What changed lately</h2>
          <Link href={`${base}/geo/opportunities/improvements`} className="text-xs font-semibold text-emerald-800 underline">
            All improvements
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="text-xs text-slate-500">No improvements have gone live yet.</p>
        ) : (
          <ol className="space-y-2.5">
            {recent.map((i) => (
              <li key={i.id} className="flex gap-3 text-xs">
                <span className="w-14 shrink-0 text-slate-500">{ist(i.implementedAt!)}</span>
                <Link href={`${base}/geo/opportunities/improvements/${i.id}`} className="text-slate-800 hover:underline">
                  <b>{ivRef(i.number)}</b> {i.title}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
