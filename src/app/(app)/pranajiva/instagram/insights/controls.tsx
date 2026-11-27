"use client"

import { useState, useTransition } from "react"

import { accessCheck, refreshInsights, startIdeas, type Result } from "../actions"
import { box, ghost, Note, primary } from "../_ui"

export function RefreshNumbers({ accountId }: { accountId: string }) {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={pending} className={primary} onClick={() => start(async () => setResult(await refreshInsights(accountId)))}>
        {pending ? "Loading numbers from Instagram…" : "Refresh numbers"}
      </button>
      <Note result={result} />
    </div>
  )
}

export function GetIdeas({ accountId, running }: { accountId: string; running: boolean }) {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending || running}
        className={primary}
        onClick={() => start(async () => setResult(await startIdeas(accountId)))}
      >
        {running ? "Preparing…" : pending ? "Starting…" : "Get new ideas"}
      </button>
      <Note result={result} />
    </div>
  )
}

export function CheckAccess({ accountId }: { accountId: string }) {
  const [pending, start] = useTransition()
  const [handle, setHandle] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="block w-64">
        <span className="text-[11px] font-semibold text-slate-500">Public account to test Business Discovery on (optional)</span>
        <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="e.g. kapiva.in" className={box} />
      </label>
      <button type="button" disabled={pending} className={ghost} onClick={() => start(async () => setResult(await accessCheck(accountId, handle.trim() || undefined)))}>
        {pending ? "Asking Meta…" : "Check API access"}
      </button>
      <Note result={result} />
    </div>
  )
}
