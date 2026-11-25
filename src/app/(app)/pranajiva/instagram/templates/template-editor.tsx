"use client"

import { useState, useTransition } from "react"

import type { IgTemplate } from "@/lib/pranajiva/instagram"

import { archiveTemplate, saveTemplate, type Result } from "../actions"
import { box, danger, ghost, label, Note, primary } from "../_ui"

const CHANNEL = { any: "Anywhere", reply: "Public replies", dm: "DMs" } as const

export function TemplateEditor({ template }: { template?: IgTemplate }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(template?.name ?? "")
  const [channel, setChannel] = useState<IgTemplate["channel"]>(template?.channel ?? "any")
  const [body, setBody] = useState(template?.body ?? "")
  const [result, setResult] = useState<Result | null>(null)
  const [pending, start] = useTransition()

  if (!template && !open) {
    return (
      <button type="button" className={primary} onClick={() => setOpen(true)}>
        New saved reply
      </button>
    )
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
        <label className="block">
          <span className={label}>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={box} />
        </label>
        <label className="block">
          <span className={label}>Use in</span>
          <select value={channel} onChange={(e) => setChannel(e.target.value as IgTemplate["channel"])} className={box}>
            {(Object.keys(CHANNEL) as Array<keyof typeof CHANNEL>).map((k) => (
              <option key={k} value={k}>
                {CHANNEL[k]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className={label}>Reply</span>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={900} className={box} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending}
          className={primary}
          onClick={() =>
            start(async () => {
              const r = await saveTemplate({ templateId: template?.id, name, channel, body })
              setResult(r)
              if (!r.error && !template) {
                setName("")
                setBody("")
                setOpen(false)
              }
            })
          }
        >
          {pending ? "Saving…" : "Save"}
        </button>
        {!template && (
          <button type="button" className={ghost} onClick={() => setOpen(false)}>
            Cancel
          </button>
        )}
        {template && (
          <button
            type="button"
            disabled={pending}
            className={danger}
            onClick={() => confirm(`Remove “${template.name}”?`) && start(async () => setResult(await archiveTemplate(template.id)))}
          >
            Remove
          </button>
        )}
        <Note result={result} />
      </div>
    </div>
  )
}
