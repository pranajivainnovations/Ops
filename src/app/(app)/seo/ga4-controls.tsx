"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { btn, ghost } from "./controls"
import { checkGa4, excludeTestOrder, importGa4Now, restoreTestOrder, saveGa4, setGa4, uploadGa4Csv } from "./ga4-actions"

interface Result {
  error?: string
  ok?: string
}

const box = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"

function Note({ result }: { result: Result | null }) {
  if (!result?.error && !result?.ok) return null
  return (
    <span className={`text-xs ${result.error ? "text-rose-700" : "text-emerald-700"}`} role="status">
      {result.error ?? result.ok}
    </span>
  )
}

function useAct() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  const act = (fn: () => Promise<Result>) =>
    start(async () => {
      setResult(await fn())
      router.refresh()
    })
  return { pending, result, act }
}

/** Property / stream / measurement IDs. Saving a different property turns the import off until it is checked again. */
export function Ga4SettingsForm({ siteId, propertyId, streamId, measurementId }: { siteId: string; propertyId: string | null; streamId: string | null; measurementId: string | null }) {
  const { pending, result, act } = useAct()
  const [f, setF] = useState({ propertyId: propertyId ?? "", streamId: streamId ?? "", measurementId: measurementId ?? "" })
  return (
    <form
      className="grid gap-3 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault()
        act(() => saveGa4(siteId, f))
      }}
    >
      <label className="text-[11px] font-semibold text-slate-600">
        Property ID (number)
        <input className={box} inputMode="numeric" value={f.propertyId} onChange={(e) => setF({ ...f, propertyId: e.target.value })} placeholder="e.g. 412345678" />
      </label>
      <label className="text-[11px] font-semibold text-slate-600">
        Web stream ID (optional)
        <input className={box} inputMode="numeric" value={f.streamId} onChange={(e) => setF({ ...f, streamId: e.target.value })} placeholder="Admin → Data streams" />
      </label>
      <label className="text-[11px] font-semibold text-slate-600">
        Measurement ID (optional)
        <input className={box} value={f.measurementId} onChange={(e) => setF({ ...f, measurementId: e.target.value })} placeholder="G-XXXXXXXXXX" />
      </label>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
        <button type="submit" className={btn} disabled={pending || !f.propertyId.trim()}>
          {pending ? "Saving…" : "Save"}
        </button>
        <Note result={result} />
      </div>
    </form>
  )
}

export function Ga4Controls({ siteId, configured, enabled, canEnable }: { siteId: string; configured: boolean; enabled: boolean; canEnable: boolean }) {
  const { pending, result, act } = useAct()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={ghost} disabled={pending || !configured} onClick={() => act(() => checkGa4(siteId))}>
        {pending ? "Working…" : "Check access"}
      </button>
      <button
        type="button"
        className={enabled ? ghost : btn}
        disabled={pending || (!enabled && !canEnable)}
        title={!enabled && !canEnable ? "Check access first; the import turns on only after a passing check." : undefined}
        onClick={() => {
          if (enabled ? confirm("Turn off the daily GA4 import? Imported data is kept.") : true) act(() => setGa4(siteId, !enabled))
        }}
      >
        {enabled ? "Turn off daily import" : "Turn on daily import"}
      </button>
      {enabled && (
        <button type="button" className={ghost} disabled={pending} onClick={() => act(() => importGa4Now(siteId))}>
          Import now
        </button>
      )}
      <Note result={result} />
    </div>
  )
}

/** A dated manual file, only when the API cannot be used. Columns must be the report's API names. */
export function Ga4CsvUpload({ siteId, reports }: { siteId: string; reports: Array<{ key: string; columns: string }> }) {
  const { pending, result, act } = useAct()
  const [report, setReport] = useState(reports[0]?.key ?? "site")
  const [note, setNote] = useState("")
  const [file, setFile] = useState<File | null>(null)
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-[11px] font-semibold text-slate-600">Upload a GA4 export instead (only if the API is unavailable)</summary>
      <form
        className="mt-2 grid gap-2 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (!file) return
          act(async () => uploadGa4Csv(siteId, report, await file.text(), note))
        }}
      >
        <label className="text-[11px] font-semibold text-slate-600">
          Report
          <select className={box} value={report} onChange={(e) => setReport(e.target.value)}>
            {reports.map((r) => (
              <option key={r.key} value={r.key}>
                {r.key}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[11px] font-semibold text-slate-600">
          Where it comes from
          <input className={box} value={note} onChange={(e) => setNote(e.target.value)} placeholder="GA4 Explore export, 3 Dec" />
        </label>
        <label className="text-[11px] font-semibold text-slate-600">
          CSV file
          <input className={box} type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <p className="text-[10px] text-slate-500 sm:col-span-3">Columns, in this order: {reports.find((r) => r.key === report)?.columns}</p>
        <div className="flex items-center gap-2 sm:col-span-3">
          <button type="submit" className={ghost} disabled={pending || !file || !note.trim()}>
            {pending ? "Uploading…" : "Upload"}
          </button>
          <Note result={result} />
        </div>
      </form>
    </details>
  )
}

/** Mark one order as a test. Never automatic: a cancelled order is not assumed to be a test. */
export function ExcludeOrderForm({ siteId }: { siteId: string }) {
  const { pending, result, act } = useAct()
  const [id, setId] = useState("")
  const [reason, setReason] = useState("")
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (confirm(`Leave order #${id} out of OPS totals as a test order?`)) act(() => excludeTestOrder(siteId, Number(id), reason))
      }}
    >
      <label className="text-[11px] font-semibold text-slate-600">
        Order #
        <input className={`${box} w-28`} inputMode="numeric" value={id} onChange={(e) => setId(e.target.value.replace(/\D/g, ""))} />
      </label>
      <label className="min-w-[260px] flex-1 text-[11px] font-semibold text-slate-600">
        Why it is a test
        <input className={box} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="COD test placed by the team on 28 Nov" />
      </label>
      <button type="submit" className={ghost} disabled={pending || !id || !reason.trim()}>
        Exclude as test
      </button>
      <Note result={result} />
    </form>
  )
}

export function RestoreOrder({ siteId, exclusionId, displayId }: { siteId: string; exclusionId: string; displayId: number }) {
  const { pending, result, act } = useAct()
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        className="text-[11px] font-semibold text-slate-600 underline disabled:opacity-50"
        disabled={pending}
        onClick={() => {
          const note = prompt(`Why should order #${displayId} count again?`)
          if (note?.trim()) act(() => restoreTestOrder(siteId, exclusionId, note))
        }}
      >
        Restore
      </button>
      <Note result={result} />
    </span>
  )
}
