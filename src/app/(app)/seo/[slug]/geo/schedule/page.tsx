import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady, loadOpsPeople } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../ui"
import { Chip } from "../intel-ui"
import { geoSchedule } from "../measure-actions"
import { DisableSchedule, EnableSchedule, ScheduleForm } from "../measure-controls"
import { GeoNav, usd } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Schedule (Sprint 3A): one weekly observation per engine, off until enabled. Shows exactly what the
 * dispatcher will check, what the next weeks will hold against the budget (simulated with the real
 * reservations), and what happened each week — sent, blocked, skipped or missed, with the reason.
 */

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
const STATE: Record<string, [string, "slate" | "emerald" | "amber" | "rose" | "sky" | "violet"]> = {
  claimed: ["Claimed", "sky"],
  waiting: ["Waiting", "amber"],
  dispatched: ["Running", "sky"],
  completed: ["Completed", "emerald"],
  partial: ["Partial", "amber"],
  failed: ["Failed", "rose"],
  cancelled: ["Cancelled", "slate"],
  budget_blocked: ["Budget blocked", "amber"],
  blocked: ["Blocked", "rose"],
  skipped: ["Skipped", "slate"],
  missed: ["Missed", "rose"],
}
const PROJ: Record<string, [string, "slate" | "emerald" | "amber" | "rose" | "sky" | "violet"]> = {
  ok: ["Fits", "emerald"],
  budget_blocked: ["Would be budget-blocked", "amber"],
  run_cap: ["Above the per-run cap", "rose"],
  sent: ["Sent", "sky"],
  settled: ["Done", "slate"],
}
const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })

export default async function GeoSchedulePage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const res = await geoSchedule(site.id)
  const v = res.data
  const s = v?.schedule ?? null
  const people = await loadOpsPeople([s?.createdBy ?? null, s?.enabledBy ?? null])
  const p = v?.projection ?? null
  const models: Record<string, string> = { openai: "gpt-4.1-mini", gemini: "gemini-3.5-flash-lite" }

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="schedule" />
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}

      <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-700">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-bold text-slate-900">Weekly observation</h2>
          {s?.enabled ? <Chip tone="emerald">On</Chip> : <Chip tone="slate">Off</Chip>}
          {s && <span className="text-slate-500">version {s.version}</span>}
        </div>
        {!s && <p>No schedule yet. Nothing is sent on a schedule until one is saved and enabled.</p>}
        {s && (
          <>
            <p>
              Every <b>{WEEKDAYS[s.spec.weekday - 1]}</b> at <b>{s.spec.localTime}</b> India time; the window stays open {s.spec.windowHours} hours and a week that closes without a run is
              recorded as missed, never caught up. Engines run one after another — {s.scope.engines.map((e) => `${e.provider} ${e.model}`).join(", then ")} —{" "}
              {s.scope.questions.length} questions once each.
            </p>
            {s.disabledReason && <p className="text-rose-700">Off: {s.disabledReason}</p>}
            {s.enabled && (
              <p>
                Enabled by {people[s.enabledBy ?? ""] ?? "someone"} {when(s.enabledAt)}. Next due: <b>{v?.nextDue ? ist(v.nextDue.start) : "—"}</b>
                {v?.lastRun && ` · last run: week of ${v.lastRun.window} (${v.lastRun.provider})`}
                {v?.lastSuccess && ` · last success: week of ${v.lastSuccess.window} (${v.lastSuccess.provider})`}
              </p>
            )}
          </>
        )}
      </section>

      {s && v && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-xs font-bold text-slate-900">Checked before each run (as of now, for the week of {v.nextWindow.key})</h3>
          <ul className="space-y-1 text-xs">
            {v.readiness.map((r) => (
              <li key={r.provider} className="flex flex-wrap items-start gap-2">
                <Chip tone={r.kind === "ok" ? "emerald" : r.kind === "budget" ? "amber" : r.kind === "duplicate" ? "slate" : "rose"}>
                  {r.provider}: {r.kind === "ok" ? "ready" : r.kind === "budget" ? "budget short" : r.kind === "duplicate" ? "week already observed" : "blocked"}
                </Chip>
                <span className="text-slate-600">
                  reserves {usd(r.maxCost)}
                  {r.reasons.length ? ` — ${r.reasons.join(" ")}` : ""}
                  {r.warnings.length ? ` (${r.warnings.join(" ")})` : ""}
                </span>
              </li>
            ))}
          </ul>
          {s.scope.engines.some((e) => e.provider === "gemini") && !v.geminiBilled && (
            <p className="text-xs text-amber-800">
              Weekly Gemini runs can only be enabled after a Gemini bill is entered (
              <Link href={`${base}/geo/settings`} className="underline">
                Settings → Bills
              </Link>
              ), so its cost is reconciled, not only assumed.
            </p>
          )}
          {!s.enabled && !s.supersededAt && <EnableSchedule siteId={site.id} schedule={s} />}
          {s.enabled && <DisableSchedule siteId={site.id} />}
        </section>
      )}

      {p && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h3 className="text-xs font-bold text-slate-900">Budget — the next five weeks</h3>
            <p className="text-[11px] text-slate-500">
              Simulated with the real reservation sequence: each engine, in order, reserves its full maximum on top of everything the month already holds ({usd(p.currentHeld)} now,
              of {usd(p.monthlyCap)}: finished costs, open reservations, uncertain charges and AI extraction). If that passes the cap the week is blocked for that engine — it is never
              split or moved. Afterwards only its expected cost stays held.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs tabular-nums">
              <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-1 pr-3">Week</th>
                  <th className="py-1 pr-3">Engine</th>
                  <th className="py-1 pr-3">Outcome</th>
                  <th className="py-1 pr-3 text-right">Held before</th>
                  <th className="py-1 pr-3 text-right">Reservation</th>
                  <th className="py-1 pr-3 text-right">Peak</th>
                  <th className="py-1 pr-3 text-right">Held after</th>
                  <th className="py-1 pr-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {p.rows.map((r) => (
                  <tr key={`${r.window}-${r.provider}`}>
                    <td className="py-1.5 pr-3">{r.window}</td>
                    <td className="py-1.5 pr-3">{r.provider}</td>
                    <td className="py-1.5 pr-3">
                      <Chip tone={PROJ[r.status][1]}>{PROJ[r.status][0]}</Chip>
                    </td>
                    <td className="py-1.5 pr-3 text-right">{usd(r.heldBefore)}</td>
                    <td className="py-1.5 pr-3 text-right">{usd(r.reservation)}</td>
                    <td className="py-1.5 pr-3 text-right">{usd(r.heldPeak)}</td>
                    <td className="py-1.5 pr-3 text-right">{usd(r.heldAfter)}</td>
                    <td className="py-1.5 pr-3 text-slate-500">{r.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="list-disc space-y-0.5 pl-5 text-[11px] text-slate-500">
            {p.expected.map((e) => (
              <li key={e.provider}>
                {e.provider}: expected {usd(e.cost)} a week — {e.basis}.
              </li>
            ))}
            {p.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-xs font-bold text-slate-900">{s ? "Change the schedule" : "Set up the schedule"}</h3>
          <p className="text-[11px] text-slate-500">
            OpenAI and Gemini only, the {s?.scope.questions.length ?? 25} active questions as they are worded today, once each. A change is saved as a new version (switched off) so
            the trend shows it as a cohort break.
          </p>
        </div>
        {v && <ScheduleForm siteId={site.id} current={s} defaults={v.defaults} models={models} />}
      </section>

      {v && v.dispatches.length > 0 && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-xs font-bold text-slate-900">Week by week</h3>
          <ul className="divide-y divide-slate-100 text-xs">
            {v.dispatches.map((d) => (
              <li key={d.id} className="flex flex-wrap items-start gap-2 py-2">
                <span className="w-24 font-semibold text-slate-800">{d.window}</span>
                <span className="w-16">{d.provider}</span>
                <Chip tone={STATE[d.state]?.[1] ?? "slate"}>{STATE[d.state]?.[0] ?? d.state}</Chip>
                {d.runId && (
                  <Link href={`${base}/geo/runs/${d.runId}`} className="underline">
                    run
                  </Link>
                )}
                {d.runCost != null && <span className="tabular-nums text-slate-500">{usd(d.runCost)}</span>}
                <span className="text-slate-500">v{d.version}</span>
                {d.reason && <span className="basis-full pl-24 text-[11px] text-slate-600">{d.reason}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
