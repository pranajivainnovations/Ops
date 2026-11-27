"use client"

import { useState, useTransition } from "react"

import { inboxReread, type Result } from "../actions"
import { ghost, Note } from "../_ui"

/**
 * Shown when some open comments were never read by the AI — the key was wrong, Claude was down,
 * or the daily limit ran out. One click sends them all through the full reading again, campaigns
 * included, exactly as if they had just arrived.
 */
export function RereadAll({ accountId, count }: { accountId: string; count: number }) {
  const [result, setResult] = useState<Result | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
      <span>
        {count === 1 ? "1 comment hasn’t" : `${count} comments haven’t`} been read by the AI yet. Reading sorts them, drafts a reply,
        and sends a campaign’s DM if they asked for one.
      </span>
      <button type="button" disabled={pending} className={ghost} onClick={() => start(async () => setResult(await inboxReread(accountId)))}>
        {pending ? "Reading…" : "Read them now"}
      </button>
      <Note result={result} />
    </div>
  )
}
