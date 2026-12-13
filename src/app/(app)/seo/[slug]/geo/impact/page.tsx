import Link from "next/link"
import { notFound } from "next/navigation"

import { loadOpsPeople } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { ga4Status, loadAcquisition, loadAttribution, loadConversions, loadExclusions, loadReconciliation } from "../../../ga4-actions"
import OrdersBySource from "./orders-by-source"
import { ExcludeOrderForm, RestoreOrder } from "../../../ga4-controls"
import type { Coverage, LandingLinks, Sums } from "../../../ga4-types"
import { Ga4ConsentNote } from "../../../ga4-consent-note"
import { Chip } from "../intel-ui"
import { GeoNav } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Business Impact (Sprint 6B–6C): what GA4 measured and what OPS orders say, side by side and never
 * mixed. Visits from AI tools are GA4's own "AI Assistant" channel; nothing here claims that an AI
 * answer caused a visit or an order.
 */

const DAYS = [7, 28, 90] as const
const n = (v: number | null | undefined) => (v == null ? "N/A" : v.toLocaleString("en-IN"))
const inr = (v: number | null | undefined) => (v == null ? "N/A" : `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`)
const pct = (v: number | null | undefined) => (v == null ? "N/A" : `${(v * 100).toFixed(1)}%`)
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
const span = (a: string, b: string) => `${day(a)} – ${day(b)}`
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })

function Change({ now, before }: { now: number; before: number | null }) {
  if (before === null) return <span className="text-slate-400" title="GA4 was not collecting in the earlier period">no earlier data</span>
  if (!before) return <span className="text-slate-400">{now ? "new" : "—"}</span>
  const d = (now - before) / before
  return <span className={d > 0 ? "text-emerald-700" : d < 0 ? "text-rose-700" : "text-slate-500"}>{`${d > 0 ? "+" : ""}${(d * 100).toFixed(0)}%`}</span>
}

function CoverageNote({ c, label }: { c?: Coverage; label: string }) {
  if (!c) return null
  const notes: string[] = []
  if (!c.complete) notes.push(`${label} has data for ${c.daysWithData} of ${c.daysExpected} days`)
  if (c.thresholded) notes.push("GA4 withheld some rows to protect privacy (thresholding), so small numbers may be missing")
  if (c.otherRowLoss) notes.push("GA4 grouped some rows as “(other)”")
  if (c.sampled) notes.push("GA4 sampled this data")
  return notes.length ? <p className="text-[11px] text-amber-700">{notes.join(" · ")}.</p> : null
}

const COLS: Array<[keyof Sums, string, (v: number | null) => string]> = [
  ["sessions", "Sessions", n],
  ["engagementRate", "Engaged", pct],
  ["keyEvents", "Key events", n],
  ["ecommercePurchases", "Purchases", n],
  ["purchaseRevenue", "GA4 revenue", inr],
]

function LinkedWork({ links, base }: { links: LandingLinks | null; base: string }) {
  if (!links) return <span className="text-slate-400">—</span>
  const parts: React.ReactNode[] = []
  for (const i of links.improvements)
    parts.push(
      <Link key={i.id} href={`${base}/geo/opportunities/improvements/${i.id}`} className="font-semibold underline">
        IV-{i.number}
      </Link>
    )
  if (links.opportunities.length)
    parts.push(
      <Link key="opp" href={`${base}/geo/opportunities`} className="underline">
        {links.opportunities.length} opportunit{links.opportunities.length === 1 ? "y" : "ies"}
      </Link>
    )
  if (links.citations) parts.push(<span key="cit">cited in {links.citations} AI answer{links.citations === 1 ? "" : "s"}</span>)
  if (!parts.length) return <span className="text-slate-400">{links.seoPage ? "crawled page; no GEO work yet" : "—"}</span>
  return <span className="flex flex-wrap gap-x-2">{parts}</span>
}

export default async function ImpactPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ days?: string }> }) {
  if (!(await monitorReady())) notFound()
  const { slug } = await params
  const sp = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const days = DAYS.includes(Number(sp.days) as (typeof DAYS)[number]) ? Number(sp.days) : 28
  const [st, acq, conv, rec, exc, attr] = await Promise.all([ga4Status(site.id), loadAcquisition(site.id, days), loadConversions(site.id, days), loadReconciliation(site.id, days), loadExclusions(site.id), loadAttribution(site.id, days)])
  const people = await loadOpsPeople((exc.data ?? []).flatMap((e) => [e.excludedBy, e.restoredBy])).catch(() => ({}) as Record<string, string>)
  const a = acq.data
  const c = conv.data
  const r = rec.data
  const state = st.data?.status.state

  return (
    <div className="space-y-5 p-6">
      <GeoNav base={base} active="impact" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Business impact</h2>
          <p className="max-w-3xl text-xs text-slate-500">
            How people arrive and what they do (Google Analytics 4), beside what was actually ordered (OPS). The two are kept apart: GA4 only sees visitors who allowed analytics, and OPS
            is the record of orders. Visits are observed, not caused — an AI answer mentioning PranaJiva is not proof of any visit here.
          </p>
          <div className="mt-2 max-w-3xl">
            <Ga4ConsentNote />
          </div>
        </div>
        <nav className="flex gap-1.5" aria-label="Period">
          {DAYS.map((d) => (
            <Link
              key={d}
              href={`${base}/geo/impact?days=${d}`}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${d === days ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"}`}
            >
              {d} days
            </Link>
          ))}
        </nav>
      </div>

      <OrdersBySource view={attr.data} error={attr.error} />

      {state !== "ready" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          {state === "not_configured"
            ? "Google Analytics is not connected yet. Enter the GA4 property ID under"
            : state === "failing"
              ? "The last GA4 import failed. Details under"
              : "GA4 is not importing yet. Check access and turn the import on under"}{" "}
          <Link href={`${base}?view=search`} className="font-semibold underline">
            SEO health → Search performance
          </Link>
          . OPS order figures below work without it.
        </p>
      )}
      {acq.error && <p className="text-xs text-rose-700">{acq.error}</p>}

      {/* ── Acquisition ─────────────────────────────────────────────────────────── */}
      {a?.window && a.site && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h3 className="text-xs font-bold text-slate-900">How people arrive</h3>
            <p className="text-[11px] text-slate-500">
              {span(a.window.from, a.window.to)} (complete days only)
              {a.site.previous ? `, compared with ${span(a.window.prevFrom, a.window.prevTo)}` : ""}.
              {a.trackingSince && a.trackingSince > a.window.from && ` GA4 began collecting on ${day(a.trackingSince)}; earlier days were not tracked and are not counted as zero.`}
            </p>
            <CoverageNote c={a.coverage} label="This period" />
            {a.site.previous && <CoverageNote c={a.previousCoverage} label="The period before" />}
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {COLS.map(([k, label, f]) => (
              <div key={k} className="rounded-lg border border-slate-100 p-3">
                <p className="text-[10px] uppercase tracking-wide text-slate-500">{label}</p>
                <p className="text-sm font-bold tabular-nums text-slate-900">{f(a.site!.current[k])}</p>
                {k !== "engagementRate" && (
                  <p className="text-[10px]">
                    <Change now={a.site!.current[k] as number} before={a.site!.previous ? (a.site!.previous[k] as number) : null} /> <span className="text-slate-400">vs before</span>
                  </p>
                )}
              </div>
            ))}
            <div className="rounded-lg border border-slate-100 p-3">
              <p className="text-[10px] uppercase tracking-wide text-slate-500">Users</p>
              <p className="text-sm font-bold tabular-nums text-slate-900">{n(a.users?.totalUsers)}</p>
              <p className="text-[10px] text-slate-400">GA4&rsquo;s own total for the period</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-xs">
              <thead className="text-left text-[10px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="py-1 pr-2">Channel (GA4)</th>
                  {COLS.map(([k, label]) => (
                    <th key={k} className="py-1 pr-2 text-right">
                      {label}
                    </th>
                  ))}
                  <th className="py-1 text-right">Sessions vs before</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {(a.channels ?? []).map((ch) => (
                  <tr key={ch.name} className={ch.ai ? "bg-violet-50/60" : undefined}>
                    <td className="py-1 pr-2 font-semibold text-slate-800">{ch.name}</td>
                    {COLS.map(([k, , f]) => (
                      <td key={k} className="py-1 pr-2 text-right">
                        {f(ch.current[k])}
                      </td>
                    ))}
                    <td className="py-1 text-right">
                      <Change now={ch.current.sessions} before={ch.previous ? ch.previous.sessions : null} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {a.provisional && (
            <p className="rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">
              <b>Provisional, since then ({span(a.provisional.from, a.provisional.to)}):</b> {n(a.provisional.site.sessions)} sessions. GA4 may still revise these days; they
              are not added to the period above.
            </p>
          )}
        </section>
      )}

      {/* ── AI Assistant ────────────────────────────────────────────────────────── */}
      {a?.window && a.ai && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-bold text-slate-900">Visits from AI assistants</h3>
            <Chip tone="violet">GA4 channel “AI Assistant”</Chip>
          </div>
          {a.ai.native ? (
            <p className="text-xs text-slate-700">
              <b>{n(a.ai.native.sessions)}</b> sessions, {pct(a.ai.native.engagementRate)} engaged, {n(a.ai.native.ecommercePurchases)} purchases measured by GA4.
            </p>
          ) : (
            <p className="text-xs text-slate-500">No sessions in GA4&rsquo;s AI Assistant channel in this period (final days).</p>
          )}
          {a.provisional && a.provisional.ai.sessions > 0 && (
            <p className="text-[11px] text-violet-800">
              Provisional, {span(a.provisional.from, a.provisional.to)}: <b>{n(a.provisional.ai.sessions)}</b> AI Assistant sessions (
              {a.provisional.ai.sources.map((s) => `${s.provider ?? s.source} ${s.sessions}`).join(", ")}). Shown apart until GA4 finalises these days.
            </p>
          )}
          {a.ai.sources.length > 0 && (
            <ul className="text-[11px] text-slate-600">
              {a.ai.sources.map((s) => (
                <li key={s.source + s.medium}>
                  <b className="text-slate-800">{s.provider ?? "Unrecognised"}</b> · {s.source} / {s.medium} · {n(s.sessions)} sessions
                </li>
              ))}
            </ul>
          )}
          {a.ai.elsewhere.length > 0 && (
            <div className="text-[11px] text-slate-600">
              <p className="font-semibold text-slate-700">AI tools GA4 put in another channel (shown apart, not added above)</p>
              <ul>
                {a.ai.elsewhere.map((e) => (
                  <li key={e.channel + e.source}>
                    {e.provider} · {e.source} in {e.channel} · {n(e.sessions)} sessions
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ul className="list-disc space-y-0.5 pl-4 text-[10px] text-slate-500">
            {(a.notes ?? []).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Landing pages ───────────────────────────────────────────────────────── */}
      {a?.window && (a.landingPages ?? []).length > 0 && (
        <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-xs font-bold text-slate-900">Where visits start</h3>
          <p className="text-[11px] text-slate-500">
            Linked work is what already exists for the page — the crawled page, GEO opportunities, improvements and AI answers that cited it. The visits are not credited to any of them.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-xs">
              <thead className="text-left text-[10px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="py-1 pr-2">Landing page</th>
                  <th className="py-1 pr-2 text-right">Sessions</th>
                  <th className="py-1 pr-2 text-right">From AI assistants</th>
                  <th className="py-1 pr-2 text-right">Engaged</th>
                  <th className="py-1 pr-2 text-right">Purchases</th>
                  <th className="py-1">Linked work</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {a.landingPages!.slice(0, 25).map((p) => (
                  <tr key={p.path}>
                    <td className="max-w-[340px] break-all py-1 pr-2 font-mono text-[11px]">
                      {p.path}
                      {!p.inInventory && <span className="ml-1 font-sans text-[10px] text-amber-700">(not in the crawled pages)</span>}
                    </td>
                    <td className="py-1 pr-2 text-right">{n(p.current.sessions)}</td>
                    <td className="py-1 pr-2 text-right">{n(p.aiSessions)}</td>
                    <td className="py-1 pr-2 text-right">{pct(p.current.engagementRate)}</td>
                    <td className="py-1 pr-2 text-right">{n(p.current.ecommercePurchases)}</td>
                    <td className="py-1 text-[11px] text-slate-600">
                      <LinkedWork links={p.links} base={base} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ── Conversions ─────────────────────────────────────────────────────────── */}
      {c?.window && c.stages && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h3 className="text-xs font-bold text-slate-900">What visitors do</h3>
            <p className="text-[11px] text-slate-500">Event counts from GA4, {span(c.window.from, c.window.to)}. Counts, not people, and not an ordered funnel.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-4">
            {c.stages.map((s) => (
              <div key={s.key}>
                <p className="text-[11px] font-semibold text-slate-700">{s.label}</p>
                {s.key === "lead" && c.lead?.state === "not_instrumented" ? (
                  <p className="text-[11px] text-slate-500">Not measured yet — enquiries send no analytics event until the storefront change ships.</p>
                ) : (
                  <ul className="text-[11px] tabular-nums text-slate-600">
                    {s.events.map((e) => (
                      <li key={e.event}>
                        <span className="font-mono">{e.event}</span> · <b>{n(e.current)}</b> <Change now={e.current} before={e.previous} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-600">
            Ratios of counts:{" "}
            {(c.countRatios ?? []).map((x, i) => (
              <span key={x.to}>
                {i > 0 && " · "}
                {x.to} per {x.of} {pct(x.value)}
              </span>
            ))}
          </p>
          <ul className="list-disc space-y-0.5 pl-4 text-[10px] text-slate-500">
            {(c.notes ?? []).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Orders and reconciliation ───────────────────────────────────────────── */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-xs font-bold text-slate-900">Orders: GA4 beside OPS</h3>
          <p className="text-[11px] text-slate-500">Never forced to match. OPS is the record of orders; GA4 is what the website measured.</p>
        </div>
        {rec.error && <p className="text-xs text-rose-700">{rec.error}</p>}
        {r?.window && r.ops ? (
          <>
            <p className="text-[11px] text-slate-500">
              {span(r.comparedFrom ?? r.window.from, r.window.to)}, by day in {r.ops.timeZone}.
              {r.comparedFrom && r.comparedFrom > r.window.from && ` The ${days}-day period starts ${day(r.window.from)}, but GA4 only began collecting on ${day(r.comparedFrom)}.`}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-xs tabular-nums">
                <thead className="text-left text-[10px] uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="py-1 pr-2"> </th>
                    <th className="py-1 pr-2 text-right">Orders</th>
                    <th className="py-1 text-right">Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-1 pr-2 font-semibold text-slate-800">GA4 purchases (measured)</td>
                    <td className="py-1 pr-2 text-right">{r.ga4 ? n(r.ga4.purchases) : "N/A"}</td>
                    <td className="py-1 text-right">{r.ga4 ? inr(r.ga4.revenueInr) : "N/A"}</td>
                  </tr>
                  {(
                    [
                      ["OPS placed", r.ops.placed],
                      ["  of which cancelled", r.ops.cancelled],
                      ["  of which refunded", r.ops.refunded],
                      ["OPS collected", r.ops.collected],
                      ["OPS cash on delivery", r.ops.cod],
                      ["OPS prepaid (Razorpay)", r.ops.prepaid],
                    ] as const
                  ).map(([label, t]) => (
                    <tr key={label}>
                      <td className={`py-1 pr-2 ${label.startsWith(" ") ? "pl-4 text-slate-500" : "font-semibold text-slate-800"}`}>{label.trim()}</td>
                      <td className="py-1 pr-2 text-right">{n(t.orders)}</td>
                      <td className="py-1 text-right">{inr(t.valueInr)}</td>
                    </tr>
                  ))}
                  {r.opsBeforeTracking && (
                    <tr className="text-slate-500">
                      <td className="py-1 pr-2">
                        OPS orders before GA4 began ({span(r.opsBeforeTracking.from, r.opsBeforeTracking.to)}) — not compared
                      </td>
                      <td className="py-1 pr-2 text-right">{n(r.opsBeforeTracking.placed.orders)}</td>
                      <td className="py-1 text-right">{inr(r.opsBeforeTracking.placed.valueInr)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <ul className="list-disc space-y-0.5 pl-4 text-[10px] text-slate-500">
              {(r.notes ?? []).map((x) => (
                <li key={x}>{x}</li>
              ))}
              {Object.entries(r.ops.definitions).map(([k, v]) => (
                <li key={k}>{v}</li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-xs text-slate-500">N/A — orders could not be read.</p>
        )}
      </section>

      {/* ── Test orders ─────────────────────────────────────────────────────────── */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-xs font-bold text-slate-900">Test orders left out of OPS totals</h3>
          <p className="text-[11px] text-slate-500">
            Only orders a person marks here are left out, each with a reason. Cancelled orders are never assumed to be tests. Restoring keeps both records. GA4 history is not changed.
          </p>
        </div>
        <ExcludeOrderForm siteId={site.id} />
        {exc.error && <p className="text-xs text-rose-700">{exc.error}</p>}
        {(exc.data ?? []).length ? (
          <ul className="divide-y divide-slate-100 text-[11px] text-slate-600">
            {exc.data!.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-2 py-1.5">
                <b className="text-slate-800">#{e.displayId}</b>
                {e.order && (
                  <span>
                    {inr(e.order.payablePaise / 100)} · {e.order.method === "cod" ? "COD" : "Razorpay"} · {e.order.status} · placed {dayOf(e.order.placedAt)}
                  </span>
                )}
                <span>
                  — “{e.reason}” · {people[e.excludedBy] ?? "someone"}, {dayOf(e.excludedAt)}
                </span>
                {e.restoredAt ? (
                  <Chip tone="slate">
                    restored by {people[e.restoredBy ?? ""] ?? "someone"}: {e.restoreNote}
                  </Chip>
                ) : (
                  <RestoreOrder siteId={site.id} exclusionId={e.id} displayId={e.displayId} />
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-500">None excluded.</p>
        )}
      </section>
    </div>
  )
}
