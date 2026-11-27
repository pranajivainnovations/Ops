"use client"

import { useState, useTransition } from "react"

import { addCompetitor, refreshCompetitors, removeCompetitor, type Result } from "../actions"
import { box, danger, ghost, Note, primary } from "../_ui"

export function AddCompetitor({ accountId }: { accountId: string }) {
  const [pending, start] = useTransition()
  const [handle, setHandle] = useState("")
  const [note, setNote] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const r = await addCompetitor(accountId, handle, note)
          setResult(r)
          if (!r.error && !/Not added/.test(r.ok ?? "")) {
            setHandle("")
            setNote("")
          }
        })
      }}
    >
      <label className="block w-72">
        <span className="text-[11px] font-semibold text-slate-500">Handles or profile links — one, or a pasted list</span>
        <textarea
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          placeholder={"kapiva_official\nsatvicmovement"}
          rows={3}
          className={box}
          required
        />
      </label>
      <label className="block w-64">
        <span className="text-[11px] font-semibold text-slate-500">Why we watch them (optional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ayurveda D2C, big on reels" className={box} maxLength={300} />
      </label>
      <button type="submit" disabled={pending || !handle.trim()} className={primary}>
        {pending ? "Reading their accounts…" : "Add to watchlist"}
      </button>
      <Note result={result} />
    </form>
  )
}

export function RefreshCompetitors({ accountId }: { accountId: string }) {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <div className="flex items-center gap-3">
      <Note result={result} />
      <button type="button" disabled={pending} className={ghost} onClick={() => start(async () => setResult(await refreshCompetitors(accountId)))}>
        {pending ? "Refreshing…" : "Refresh all"}
      </button>
    </div>
  )
}

export function RemoveCompetitor({ accountId, competitorId, username }: { accountId: string; competitorId: string; username: string }) {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        className={danger}
        onClick={() => {
          if (confirm(`Stop watching @${username}? Their saved posts are removed too.`)) start(async () => setResult(await removeCompetitor(accountId, competitorId)))
        }}
      >
        {pending ? "Removing…" : "Remove"}
      </button>
      {result?.error && <Note result={result} />}
    </span>
  )
}
