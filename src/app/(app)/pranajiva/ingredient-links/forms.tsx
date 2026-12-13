"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { decideLink, proposeLink, refreshLinkPreview, withdrawLink, type LinkResult } from "./actions"

const input =
  "w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
const label = "block text-[11px] font-semibold text-slate-500"
const primary =
  "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
const quiet =
  "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
const danger =
  "rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"

function Said({ r }: { r: LinkResult | null }) {
  if (!r) return null
  return <p className={`text-[11px] ${r.error ? "text-rose-700" : "text-emerald-700"}`}>{r.error ?? r.ok}</p>
}

function useAction() {
  const [result, setResult] = useState<LinkResult | null>(null)
  const [pending, start] = useTransition()
  const router = useRouter()
  const go = (fn: () => Promise<LinkResult>) =>
    start(async () => {
      const r = await fn()
      setResult(r)
      if (r.ok) router.refresh()
    })
  return { result, pending, go }
}

export interface FormProduct {
  id: string
  title: string
  status: string
  lines: string[]
  variants: Array<{ id: string; title: string }>
  /** guide slug → current active link */
  links: Record<string, { listedName: string; variantIds: string[] | null }>
  held: string | null
}

export function ProposeForm({
  products,
  guides,
  disabled,
}: {
  products: FormProduct[]
  guides: Array<{ slug: string; name: string; published: boolean; match: { source: string; flags: string } }>
  disabled: boolean
}) {
  const { result, pending, go } = useAction()
  const [productId, setProductId] = useState("")
  const [guide, setGuide] = useState("")
  const [line, setLine] = useState("")
  const [allSizes, setAllSizes] = useState(true)
  const [sizes, setSizes] = useState<string[]>([])
  const [note, setNote] = useState("")
  const product = products.find((p) => p.id === productId)
  const existing = product && guide ? product.links[guide] : undefined
  const action = existing ? "update" : "add"
  /* The line list is the chosen product's own ingredient lines (Catalogue → Edit product →
     Ingredients). Lines the guide's own name rule fits are marked and listed first, and when none
     fits the form says where to add one — 14 Dec 2026, after "why is there no fenugreek line?". */
  const g = guides.find((x) => x.slug === guide)
  const fits = (l: string) => {
    if (!g) return false
    try {
      return new RegExp(g.match.source, g.match.flags).test(l)
    } catch {
      return false
    }
  }
  const listing = g ? products.filter((p) => p.lines.some(fits)) : []
  const lines = product ? [...product.lines.filter(fits), ...product.lines.filter((l) => !fits(l))] : []
  const noFit = Boolean(product && g && !product.lines.some(fits))

  const pick = (pid: string, g: string) => {
    setProductId(pid)
    setGuide(g)
    const p = products.find((x) => x.id === pid)
    const cur = p && g ? p.links[g] : undefined
    setLine(cur?.listedName ?? "")
    setAllSizes(!cur?.variantIds)
    setSizes(cur?.variantIds ?? [])
  }

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault()
        go(() =>
          proposeLink({ action, productId, guide, listedName: line, variantIds: allSizes ? null : sizes, note })
        )
      }}
    >
      <label className="block space-y-1">
        <span className={label}>Product</span>
        <select className={input} value={productId} onChange={(e) => pick(e.target.value, guide)} disabled={disabled}>
          <option value="">Choose…</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
              {p.status !== "published" ? ` (${p.status})` : ""}
              {p.held ? " — on hold" : ""}
              {g && p.lines.some(fits) ? ` — lists ${g.name}` : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className={label}>Ingredient guide</span>
        <select className={input} value={guide} onChange={(e) => pick(productId, e.target.value)} disabled={disabled}>
          <option value="">Choose…</option>
          {guides.map((g) => (
            <option key={g.slug} value={g.slug}>
              {g.name}
              {g.published ? "" : " (not published)"}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className={label}>Ingredient line on the product that carries the link</span>
        <select className={input} value={line} onChange={(e) => setLine(e.target.value)} disabled={disabled || !product}>
          <option value="">Choose…</option>
          {lines.map((l) => (
            <option key={l} value={l}>
              {l}
              {fits(l) ? ` ✓ ${g?.name}` : ""}
            </option>
          ))}
        </select>
        <span className="block text-[11px] text-slate-500">These are the ingredients written on the product. To change them, edit the product in the Catalogue.</span>
      </label>
      {g && !product && (
        <p className="rounded-md bg-slate-50 px-3 py-2 text-[11px] text-slate-700 sm:col-span-2">
          {listing.length
            ? `Products that list ${g.name}: ${listing.map((p) => p.title).join(", ")}.`
            : `No product lists ${g.name} yet. Add it to a product’s ingredients first (Catalogue → the product → Edit product → Ingredients), then come back here.`}
        </p>
      )}
      {noFit && product && g && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-[11px] text-amber-900 sm:col-span-2">
          {product.title} has no ingredient line for {g.name}, so there is nothing to link yet. If it contains it, add the line under{" "}
          <a className="underline" href={`/pranajiva/catalogue/${product.id}`}>
            Catalogue → {product.title} → Edit product → Ingredients
          </a>
          , save, then come back and draft the link.
          {listing.length ? ` Products that already list it: ${listing.map((p) => p.title).join(", ")}.` : ""}
        </p>
      )}
      <fieldset className="space-y-1">
        <legend className={label}>Sizes that contain it</legend>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={allSizes} onChange={(e) => setAllSizes(e.target.checked)} disabled={disabled} />
          Every size
        </label>
        {!allSizes &&
          product?.variants.map((v) => (
            <label key={v.id} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={sizes.includes(v.id)}
                onChange={(e) => setSizes(e.target.checked ? [...sizes, v.id] : sizes.filter((s) => s !== v.id))}
                disabled={disabled}
              />
              {v.title} only
            </label>
          ))}
      </fieldset>
      <label className="block space-y-1 sm:col-span-2">
        <span className={label}>Why (shown to whoever reviews it)</span>
        <input className={input} value={note} onChange={(e) => setNote(e.target.value)} disabled={disabled} />
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className={primary} disabled={disabled || pending || !productId || !guide || !line}>
          {pending ? "Saving…" : action === "update" ? "Draft a change to this link" : "Draft a new link"}
        </button>
        {product?.held && <span className="text-[11px] text-amber-700">On a measurement hold: a draft will be refused.</span>}
        <Said r={result} />
      </div>
    </form>
  )
}

export function DraftActions({ id, stale }: { id: string; stale: boolean }) {
  const { result, pending, go } = useAction()
  const [note, setNote] = useState("")
  return (
    <div className="mt-3 space-y-2">
      <input className={input} placeholder="Note for the record (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={pending || stale} onClick={() => go(() => decideLink(id, "approve", note))}>
          Approve
        </button>
        <button className={quiet} disabled={pending} onClick={() => go(() => decideLink(id, "reject", note))}>
          Reject
        </button>
        <button className={quiet} disabled={pending} onClick={() => go(() => refreshLinkPreview(id))}>
          Refresh preview
        </button>
        <button className={danger} disabled={pending} onClick={() => go(() => withdrawLink(id, note))}>
          Withdraw
        </button>
      </div>
      <Said r={result} />
    </div>
  )
}

export function LinkRowActions({
  productId,
  guide,
  listedName,
  variantIds,
  removed,
  disabled,
}: {
  productId: string
  guide: string
  listedName: string
  variantIds: string[] | null
  removed: boolean
  disabled: boolean
}) {
  const { result, pending, go } = useAction()
  const run = () =>
    go(() =>
      proposeLink({
        action: removed ? "add" : "remove",
        productId,
        guide,
        listedName: removed ? listedName : null,
        variantIds: removed ? variantIds : null,
        note: removed ? "Restore a removed link." : "Remove this link.",
      })
    )
  return (
    <span className="inline-flex items-center gap-2">
      <button className={removed ? quiet : danger} disabled={disabled || pending} onClick={run}>
        {removed ? "Draft restore" : "Propose link removal"}
      </button>
      <Said r={result} />
    </span>
  )
}
