"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { createCampaignAction, createUbtanDraftAction, saveOfferSettingsAction } from "./actions"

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

/** The high-discount warning level. A warning in OPS and a confirmation at publish — never seen by customers. */
export function WarningLevel({ percent, canEdit }: { percent: number; canEdit: boolean }) {
  const [v, setV] = useState(String(percent))
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null)
  const [pending, start] = useTransition()
  const router = useRouter()
  return (
    <div className="text-xs text-slate-700">
      <h2 className="text-sm font-semibold text-slate-900">High-discount warning</h2>
      <p className="mt-1 text-[11px] text-slate-500">
        A campaign that takes this share or more off its cheapest qualifying purchase is flagged in its margin check, and publishing asks for
        a confirmation. It never stops a checkout. A known loss still needs the margin-override permission and a reason.
      </p>
      <div className="mt-2 flex items-center gap-2">
        <input className={`${input} w-16 tabular-nums`} value={v} onChange={(e) => setV(e.target.value)} disabled={!canEdit} />
        <span>%</span>
        <button
          type="button"
          className={quiet}
          disabled={!canEdit || pending}
          onClick={() =>
            start(async () => {
              const n = Number(v)
              if (!Number.isFinite(n) || n < 1 || n > 100) return setMsg({ error: "Enter a whole percentage from 1 to 100." })
              const r = await saveOfferSettingsAction(Math.round(n))
              setMsg(r)
              if (r.ok) router.refresh()
            })
          }
        >
          Save
        </button>
        {!canEdit && <span className="text-[11px] text-slate-400">Needs “Publish offers”.</span>}
        {msg && <span className={`text-[11px] ${msg.error ? "text-rose-700" : "text-emerald-700"}`}>{msg.error ?? msg.ok}</span>}
      </div>
    </div>
  )
}
