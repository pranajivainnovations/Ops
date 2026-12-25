"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { createCampaignAction, createUbtanDraftAction } from "./actions"

const input =
  "rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
const primary =
  "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
const quiet =
  "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"

export function CreateCampaign({ showTemplate }: { showTemplate: boolean }) {
  const [name, setName] = useState("")
  const [ref, setRef] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const router = useRouter()
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48)

  return (
    <div className="space-y-3">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          start(async () => {
            const r = await createCampaignAction(ref || slug(name), name)
            if (r.error) setError(r.error)
            else if (r.data) router.push(`/pranajiva/offers/${r.data.id}`)
          })
        }}
      >
        <input className={`${input} w-72`} placeholder="Campaign name, e.g. Diwali face pack gift" value={name} onChange={(e) => setName(e.target.value)} />
        <input
          className={`${input} w-56`}
          placeholder={`Link name: ${slug(name) || "diwali-face-pack"}`}
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          aria-label="Link name"
        />
        <button className={primary} disabled={pending || !name.trim()}>
          New draft
        </button>
      </form>
      <p className="text-[11px] text-slate-400">The link name becomes pranajiva.in/offers/&lt;link-name&gt; and can never be reused.</p>
      {showTemplate && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2">
          <span className="text-xs text-slate-700">Approved first campaign: buy Herbal Body Ubtan 100 g → free 250 g refill (one per order, not combinable).</span>
          <button
            type="button"
            className={quiet}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await createUbtanDraftAction()
                if (r.error) setError(r.error)
                else if (r.data) {
                  if (r.data.notes.length) alert(r.data.notes.join("\n"))
                  router.push(`/pranajiva/offers/${r.data.id}`)
                }
              })
            }
          >
            Create it as a draft
          </button>
        </div>
      )}
      {error && <p className="text-[11px] text-rose-700">{error}</p>}
    </div>
  )
}
