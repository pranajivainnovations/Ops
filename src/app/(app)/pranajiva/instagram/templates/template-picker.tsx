"use client"

import type { IgTemplate } from "@/lib/pranajiva/instagram"

/** "Insert a saved reply" — fills the box; the person still reads and sends it. */
export function TemplatePicker({ templates, onPick }: { templates: IgTemplate[]; onPick: (body: string) => void }) {
  if (!templates.length) return null
  return (
    <select
      value=""
      onChange={(e) => {
        const t = templates.find((x) => x.id === e.target.value)
        if (t) onPick(t.body)
      }}
      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
      aria-label="Insert a saved reply"
    >
      <option value="">Insert saved reply…</option>
      {templates.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </select>
  )
}
