"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { geoFreezeWeekly, geoSaveAlertSettings, geoSetAlertStatus } from "./report-actions"
import type { AlertThresholds } from "./report-types"

const btn = "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
const ghost = "rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-slate-300 disabled:opacity-50"
const box = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"

function Note({ r }: { r: { error?: string; ok?: string } | null }) {
  if (!r?.error && !r?.ok) return null
  return (
    <span role="status" className={`text-xs ${r.error ? "text-rose-700" : "text-emerald-700"}`}>
      {r.error ?? r.ok}
    </span>
  )
}

/** Freeze this week's report; any revision after the first asks why. */
export function FreezeWeekly({ siteId, revisions }: { siteId: string; revisions: number }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [reason, setReason] = useState("")
  const [r, setR] = useState<{ error?: string; ok?: string } | null>(null)
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const x = await geoFreezeWeekly(siteId, reason)
          setR(x)
          if (x.ok) {
            setReason("")
            router.refresh()
          }
        })
      }}
    >
      {revisions > 0 && (
        <label className="block min-w-[260px] flex-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Why freeze again</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} className={box} placeholder="e.g. recalculated after the Google import" />
        </label>
      )}
      <button type="submit" className={btn} disabled={pending || (revisions > 0 && !reason.trim())}>
        {pending ? "Freezing…" : "Freeze this report"}
      </button>
      <Note r={r} />
    </form>
  )
}

export function AlertActions({ siteId, id }: { siteId: string; id: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [note, setNote] = useState("")
  const [open, setOpen] = useState(false)
  const [r, setR] = useState<{ error?: string; ok?: string } | null>(null)
  const act = (status: "acknowledged" | "resolved") =>
    start(async () => {
      const x = await geoSetAlertStatus(siteId, id, status, note)
      setR(x)
      if (x.ok) router.refresh()
    })
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={ghost} disabled={pending} onClick={() => act("acknowledged")}>
        Acknowledge
      </button>
      {open ? (
        <>
          <input value={note} onChange={(e) => setNote(e.target.value)} className={`${box} mt-0 w-56`} placeholder="How it was resolved" />
          <button type="button" className={ghost} disabled={pending || !note.trim()} onClick={() => act("resolved")}>
            Resolve
          </button>
        </>
      ) : (
        <button type="button" className={ghost} onClick={() => setOpen(true)}>
          Resolve…
        </button>
      )}
      <Note r={r} />
    </div>
  )
}

const LABELS: Array<[keyof AlertThresholds, string, string]> = [
  ["priceMaxAgeDays", "Engine price older than", "days"],
  ["connectorLagDays", "Google/Bing data older than", "days"],
  ["crawlerSilentHours", "Crawler collector silent for", "hours"],
  ["crawlerDropPct", "AI-crawler visits drop by", "% vs their 4-week average"],
  ["crawlerMinWeekly", "…only when the average is at least", "visits a week"],
  ["seoScoreDrop", "SEO score falls by", "points in a day"],
  ["visibilityPoints", "Non-branded visibility moves by", "points over two weeks, same direction"],
]

/** The owner reviews the thresholds and turns alerts on. Shown in OPS only; nothing is sent anywhere. */
export function AlertSettingsForm({ siteId, enabled, thresholds }: { siteId: string; enabled: boolean; thresholds: AlertThresholds }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [t, setT] = useState(thresholds)
  const [on, setOn] = useState(enabled)
  const [r, setR] = useState<{ error?: string; ok?: string } | null>(null)
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const x = await geoSaveAlertSettings(siteId, on, t)
          setR(x)
          if (x.ok) router.refresh()
        })
      }}
    >
      <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
        {LABELS.map(([k, label, unit]) => (
          <label key={k} className="flex items-center gap-2 text-xs text-slate-700">
            <span className="min-w-[200px]">{label}</span>
            <input type="number" min={0} value={t[k]} onChange={(e) => setT({ ...t, [k]: Number(e.target.value) })} className={`${box} mt-0 w-20 tabular-nums`} />
            <span className="text-[11px] text-slate-500">{unit}</span>
          </label>
        ))}
      </div>
      <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
        Alerts on — checked hourly and listed here. No email, message or notification is sent.
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" className={btn} disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        <Note r={r} />
      </div>
    </form>
  )
}
