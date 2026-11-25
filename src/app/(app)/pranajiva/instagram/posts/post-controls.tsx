"use client"

import { useState, useTransition } from "react"

import { saveMediaNote, syncMedia, type Result } from "../actions"
import { box, ghost, Note } from "../_ui"

export function RefreshPosts({ accountId }: { accountId: string }) {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <div className="flex items-center gap-3">
      <Note result={result} />
      <button type="button" disabled={pending} className={ghost} onClick={() => start(async () => setResult(await syncMedia(accountId)))}>
        {pending ? "Loading…" : "Refresh posts"}
      </button>
    </div>
  )
}

export function PostNote({ accountId, mediaId, initial }: { accountId: string; mediaId: string; initial: string }) {
  const [note, setNote] = useState(initial)
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  const changed = note.trim() !== initial.trim()
  return (
    <div>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        maxLength={1500}
        placeholder="Note for the AI about this post (optional)"
        className={box}
        aria-label="Note for the AI"
      />
      <div className="mt-1 flex items-center gap-3">
        {changed && (
          <button type="button" disabled={pending} className={ghost} onClick={() => start(async () => setResult(await saveMediaNote(accountId, mediaId, note)))}>
            {pending ? "Saving…" : "Save note"}
          </button>
        )}
        <Note result={result} />
      </div>
    </div>
  )
}
