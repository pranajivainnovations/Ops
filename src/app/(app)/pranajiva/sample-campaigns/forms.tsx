"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import type { Campaign, CampaignMove } from "@/lib/pranajiva/sample-campaigns"
import { moveSampleCampaign, saveSampleCampaign, type CampaignForm, type CampaignResult } from "./actions"

const input =
  "w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
const label = "block text-[11px] font-semibold text-slate-500"
const primary =
  "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
const quiet =
  "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
const danger =
  "rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"

function Said({ r }: { r: CampaignResult | null }) {
  if (!r) return null
  return <span className={`text-[11px] ${r.error ? "text-rose-700" : "text-emerald-700"}`}>{r.error ?? r.ok}</span>
}

const rupees = (p: number | null) => (p === null ? "" : String(p / 100))

function toForm(c: Campaign | null): CampaignForm {
  return {
    name: c?.name ?? "",
    ref: c?.ref ?? "",
    offerText: c?.offerText ?? "",
    totalCap: c?.totalCap === null || c?.totalCap === undefined ? "" : String(c.totalCap),
    dailyCap: c?.dailyCap === null || c?.dailyCap === undefined ? "" : String(c.dailyCap),
    startsOn: c?.startsOn ?? "",
    endsOn: c?.endsOn ?? "",
    windowDays: String(c?.windowDays ?? 30),
    sampleRupees: rupees(c?.costs.samplePaise ?? null),
    packagingRupees: rupees(c?.costs.packagingPaise ?? null),
    insertRupees: rupees(c?.costs.insertPaise ?? null),
    postageRupees: rupees(c?.costs.postagePaise ?? null),
    products: c?.products ?? [],
  }
}

export function CampaignEditor({
  campaign,
  products,
  onDone,
}: {
  campaign: Campaign | null
  products: { handle: string; title: string }[]
  onDone?: () => void
}) {
  const [f, setF] = useState<CampaignForm>(toForm(campaign))
  const [result, setResult] = useState<CampaignResult | null>(null)
  const [pending, start] = useTransition()
  const router = useRouter()
  const closed = campaign?.state === "closed"
  const set = (k: keyof CampaignForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value })

  const field = (k: keyof CampaignForm, text: string, opts: { hint?: string; type?: string; wide?: boolean } = {}) => (
    <label className={`block space-y-1 ${opts.wide ? "sm:col-span-2" : ""}`}>
      <span className={label}>{text}</span>
      <input
        className={input}
        type={opts.type ?? "text"}
        value={f[k] as string}
        onChange={set(k)}
        disabled={closed}
        placeholder={opts.hint}
      />
    </label>
  )

  function save() {
    setResult(null)
    start(async () => {
      const r = await saveSampleCampaign(campaign?.id ?? null, f)
      setResult(r)
      if (r.ok) {
        router.refresh()
        onDone?.()
      }
    })
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {field("name", "Name", { hint: "Pilot", wide: true })}
        {field("ref", "Reference (in printed links)", { hint: "pilot" })}
        {field("windowDays", "Conversion window (days)", { type: "number" })}
        <label className="block space-y-1 sm:col-span-4">
          <span className={label}>What the customer receives (shown on /sample)</span>
          <textarea
            className={`${input} min-h-[3.5rem]`}
            value={f.offerText}
            onChange={set("offerText")}
            disabled={closed}
            placeholder="One free 10 g trial pack of the product you choose, posted free anywhere in India."
          />
        </label>
        {field("totalCap", "Total cap (shared by all products)", { type: "number", hint: "e.g. 50" })}
        {field("dailyCap", "Daily cap (needed to switch on)", { type: "number", hint: "e.g. 10" })}
        {field("startsOn", "Start date (IST, optional)", { type: "date" })}
        {field("endsOn", "End date (IST, optional)", { type: "date" })}
      </div>

      <fieldset>
        <legend className={label}>Eligible products</legend>
        <div className="mt-1 grid gap-1 sm:grid-cols-3">
          {products.map((p) => (
            <label key={p.handle} className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                disabled={closed}
                checked={f.products.includes(p.handle)}
                onChange={(e) =>
                  setF({
                    ...f,
                    products: e.target.checked ? [...f.products, p.handle] : f.products.filter((h) => h !== p.handle),
                  })
                }
              />
              {p.title}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <p className={label}>Cost per sample sent, in ₹ (leave blank until known — the report says &ldquo;incomplete&rdquo;)</p>
        <div className="mt-1 grid gap-3 sm:grid-cols-4">
          {field("sampleRupees", "Sample")}
          {field("packagingRupees", "Packaging")}
          {field("insertRupees", "Inserts")}
          {field("postageRupees", "Postage")}
        </div>
      </div>

      {!closed && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={primary} disabled={pending} onClick={save}>
            {pending ? "Saving…" : campaign ? "Save" : "Create (paused)"}
          </button>
          {onDone && (
            <button type="button" className={quiet} onClick={onDone}>
              Close
            </button>
          )}
          <Said r={result} />
        </div>
      )}
    </div>
  )
}

export function StateButtons({ campaign }: { campaign: Campaign }) {
  const [result, setResult] = useState<CampaignResult | null>(null)
  const [pending, start] = useTransition()
  const router = useRouter()

  const moves: Array<{ move: CampaignMove; text: string; cls: string; confirm?: string }> =
    campaign.state === "active"
      ? [
          { move: "pause", text: "Pause", cls: primary },
          { move: "close", text: "Close", cls: danger, confirm: "Close this campaign for good? It cannot be reopened." },
        ]
      : campaign.state === "paused"
        ? [
            campaign.activatedAt
              ? { move: "resume", text: "Resume", cls: primary }
              : { move: "activate", text: "Activate", cls: primary, confirm: "Switch this campaign on? The site will offer it from its start date while it has room." },
            { move: "close", text: "Close", cls: danger, confirm: "Close this campaign for good? It cannot be reopened." },
          ]
        : []

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {moves.map((m) => (
        <button
          key={m.move}
          type="button"
          className={m.cls}
          disabled={pending}
          onClick={() => {
            if (m.confirm && !confirm(m.confirm)) return
            setResult(null)
            start(async () => {
              const r = await moveSampleCampaign(campaign.id, m.move)
              setResult(r)
              if (r.ok) router.refresh()
            })
          }}
        >
          {m.text}
        </button>
      ))}
      <Said r={result} />
    </span>
  )
}

export function EditToggle({ campaign, products }: { campaign: Campaign | null; products: { handle: string; title: string }[] }) {
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <button type="button" className={quiet} onClick={() => setOpen(true)}>
        {campaign ? (campaign.state === "closed" ? "View settings" : "Edit") : "New campaign"}
      </button>
    )
  }
  return <CampaignEditor campaign={campaign} products={products} onDone={() => setOpen(false)} />
}
