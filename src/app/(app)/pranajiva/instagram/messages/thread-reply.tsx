"use client"

import { useEffect, useState, useTransition } from "react"

import type { IgTemplate } from "@/lib/pranajiva/instagram"

import { conversationRead, conversationSend, type Result } from "../actions"
import { box, Note, primary } from "../_ui"
import { TemplatePicker } from "../templates/template-picker"

export function ThreadReply({
  conversationId,
  windowOpen,
  unread,
  templates,
}: {
  conversationId: string
  windowOpen: boolean
  unread: number
  templates: IgTemplate[]
}) {
  const [text, setText] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  const [pending, start] = useTransition()

  /* Opening a thread marks it read — once, when it has something unread. */
  useEffect(() => {
    if (unread > 0) void conversationRead(conversationId)
  }, [conversationId, unread])

  if (!windowOpen) {
    return (
      <p className="border-t border-slate-100 p-4 text-xs text-slate-500">
        Instagram only allows a reply within 24 hours of the person&apos;s last message. When they write again, you can answer here.
      </p>
    )
  }
  return (
    <div className="space-y-2 border-t border-slate-100 p-4">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={1000} placeholder="Write a reply…" className={box} aria-label="Reply" />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending || !text.trim()}
          className={primary}
          onClick={() =>
            start(async () => {
              const r = await conversationSend(conversationId, text)
              setResult(r)
              if (!r.error) setText("")
            })
          }
        >
          {pending ? "Sending…" : "Send"}
        </button>
        <TemplatePicker templates={templates} onPick={(body) => setText(body)} />
        <Note result={result} />
      </div>
    </div>
  )
}
