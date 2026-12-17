"use client"

import { useActionState, useState, useTransition } from "react"

import {
  LIMITS,
  SECTION_LABELS,
  type CatalogueEntry,
  type HomepageConfig,
  type Issue,
  type LinkText,
} from "@/lib/pranajiva/homepage"
import {
  checkAction,
  publishAction,
  renewPreviewAction,
  restoreAction,
  saveDraftAction,
  uploadImageAction,
  type HomepageResult,
} from "./actions"

/**
 * The homepage editor. The whole document is held here and sent as one JSON field, so saving a
 * draft is a single write and reordering is done with ↑ ↓ buttons rather than renumbering. Nothing
 * reaches pranajiva.in until a saved draft is published.
 */

const EMPTY: HomepageResult = {}
const box = "w-full rounded-lg border border-slate-300 px-2 py-1 text-sm focus:border-slate-500 focus:outline-none"
const small = "rounded-lg border border-slate-300 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
const primary = "rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
const label = "block text-[11px] font-semibold uppercase tracking-wide text-slate-500"

function move<T>(list: T[], i: number, by: -1 | 1): T[] {
  const j = i + by
  if (j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

function Card({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-3">
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        {help && <p className="mt-0.5 text-xs text-slate-500">{help}</p>}
      </div>
      <div className="space-y-3 px-5 py-4">{children}</div>
    </section>
  )
}

function Field({ name, value, onChange, max, rows }: { name: string; value: string; onChange: (v: string) => void; max: number; rows?: number }) {
  return (
    <label className="block">
      <span className={label}>
        {name} <span className="font-normal normal-case text-slate-400">({value.length}/{max})</span>
      </span>
      {rows ? (
        <textarea className={box} rows={rows} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className={box} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  )
}

function LinkFields({ name, value, onChange }: { name: string; value: LinkText; onChange: (v: LinkText) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field name={`${name} words`} value={value.label} max={LIMITS.label} onChange={(label) => onChange({ ...value, label })} />
      <Field name={`${name} address`} value={value.href} max={300} onChange={(href) => onChange({ ...value, href })} />
    </div>
  )
}

function Reorder({ i, n, onMove, onRemove }: { i: number; n: number; onMove: (by: -1 | 1) => void; onRemove?: () => void }) {
  return (
    <span className="flex flex-shrink-0 gap-1">
      <button type="button" className={small} disabled={i === 0} onClick={() => onMove(-1)} aria-label="Move up">↑</button>
      <button type="button" className={small} disabled={i === n - 1} onClick={() => onMove(1)} aria-label="Move down">↓</button>
      {onRemove && <button type="button" className={small} onClick={onRemove} aria-label="Remove">✕</button>}
    </span>
  )
}

function ProductSelect({ value, products, onChange, empty }: { value: string | null; products: CatalogueEntry[]; onChange: (h: string | null) => void; empty: string }) {
  return (
    <select className={box} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{empty}</option>
      {products.map((p) => (
        <option key={p.handle} value={p.handle}>
          {p.title}{p.published ? "" : " (not published)"}
        </option>
      ))}
    </select>
  )
}

function HandleList({ handles, products, max, onChange, addLabel }: { handles: string[]; products: CatalogueEntry[]; max: number; onChange: (h: string[]) => void; addLabel: string }) {
  const name = (h: string) => products.find((p) => p.handle === h)?.title ?? `${h} (not found)`
  const left = products.filter((p) => !handles.includes(p.handle))
  return (
    <div>
      <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {handles.length === 0 && <li className="px-3 py-2 text-xs text-slate-400">None chosen — the site picks automatically.</li>}
        {handles.map((h, i) => (
          <li key={h} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
            <span><span className="mr-2 text-xs text-slate-400">{i + 1}</span>{name(h)}</span>
            <Reorder i={i} n={handles.length} onMove={(by) => onChange(move(handles, i, by))} onRemove={() => onChange(handles.filter((x) => x !== h))} />
          </li>
        ))}
      </ol>
      {handles.length < max && left.length > 0 && (
        <select className={`${box} mt-2`} value="" onChange={(e) => e.target.value && onChange([...handles, e.target.value])}>
          <option value="">{addLabel}</option>
          {left.map((p) => <option key={p.handle} value={p.handle}>{p.title}{p.published ? "" : " (not published)"}</option>)}
        </select>
      )}
    </div>
  )
}

function ImageField({ name, value, onChange }: { name: string; value: string | null; onChange: (url: string | null) => void }) {
  const [busy, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <div>
      <span className={label}>{name}</span>
      <div className="mt-1 flex items-center gap-3">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="h-16 w-24 rounded border border-slate-200 object-contain" />
        ) : (
          <span className="flex h-16 w-24 items-center justify-center rounded border border-dashed border-slate-300 text-[10px] text-slate-400">Automatic</span>
        )}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          className="text-xs"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (!file) return
            const fd = new FormData()
            fd.set("file", file)
            setError(null)
            start(async () => {
              const r = await uploadImageAction(fd)
              if (r.url) onChange(r.url)
              else setError(r.error ?? "The upload failed.")
            })
          }}
        />
        {value && <button type="button" className={small} onClick={() => onChange(null)}>Clear</button>}
      </div>
      {busy && <p className="mt-1 text-[11px] text-slate-500">Uploading…</p>}
      {error && <p role="alert" className="mt-1 text-[11px] text-rose-700">{error}</p>}
    </div>
  )
}

function Issues({ issues }: { issues?: Issue[] }) {
  if (!issues || issues.length === 0) return null
  return (
    <ul className="mt-2 space-y-1">
      {issues.map((i, n) => (
        <li key={n} className={`text-xs ${i.level === "error" ? "text-rose-700" : "text-amber-700"}`}>
          <strong>{i.level === "error" ? "Fix" : "Note"} · {i.where}:</strong> {i.message}
        </li>
      ))}
    </ul>
  )
}

type Article = { slug: string; title: string }

function ArticleSelect({ articles, value, onChange }: { articles: Article[] | null; value: string | null; onChange: (s: string | null) => void }) {
  return articles ? (
    <select className={box} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">No article</option>
      {value && !articles.some((a) => a.slug === value) && <option value={value}>{value} (not found)</option>}
      {articles.map((a) => <option key={a.slug} value={a.slug}>{a.title}</option>)}
    </select>
  ) : (
    <input className={box} placeholder="article address, e.g. multani-mitti-or-besan-face-pack" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} />
  )
}

export function HomepageEditor({
  initial,
  catalogue,
  articles,
}: {
  initial: HomepageConfig
  catalogue: CatalogueEntry[]
  articles: { slug: string; title: string }[] | null
}) {
  const [c, setC] = useState<HomepageConfig>(initial)
  const [note, setNote] = useState("")
  const [checked, check, checking] = useActionState(checkAction, EMPTY)
  const [saved, save, saving] = useActionState(saveDraftAction, EMPTY)
  const [published, publish, publishing] = useActionState(publishAction, EMPTY)

  const care = catalogue.filter((p) => !p.isHamper)
  const hampers = catalogue.filter((p) => p.isHamper)
  const set = <K extends keyof HomepageConfig>(k: K, v: HomepageConfig[K]) => setC((x) => ({ ...x, [k]: v }))
  const heroProduct = care.find((p) => p.handle === c.hero.productHandle)
  const json = JSON.stringify(c)

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <Card title="Announcement bar" help="The thin line above the menu on desktop, on every page. Up to three short messages.">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={c.announcement.enabled} onChange={(e) => set("announcement", { ...c.announcement, enabled: e.target.checked })} />
            Show the bar
          </label>
          {c.announcement.items.map((item, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <LinkFields name={`Message ${i + 1}`} value={item} onChange={(v) => set("announcement", { ...c.announcement, items: c.announcement.items.map((x, j) => (j === i ? v : x)) })} />
              </div>
              <Reorder i={i} n={c.announcement.items.length} onMove={(by) => set("announcement", { ...c.announcement, items: move(c.announcement.items, i, by) })} onRemove={() => set("announcement", { ...c.announcement, items: c.announcement.items.filter((_, j) => j !== i) })} />
            </div>
          ))}
          {c.announcement.items.length < LIMITS.announcementItems && (
            <button type="button" className={small} onClick={() => set("announcement", { ...c.announcement, items: [...c.announcement.items, { label: "", href: "/" }] })}>+ Add a message</button>
          )}
        </Card>

        <Card title="Hero" help="The first screen. Price, pack and stock of the hero product are always read live from the catalogue.">
          <Field name="Small line above the heading" value={c.hero.eyebrow} max={LIMITS.label} onChange={(eyebrow) => set("hero", { ...c.hero, eyebrow })} />
          <Field name="Heading" value={c.hero.heading} max={LIMITS.heading} onChange={(heading) => set("hero", { ...c.hero, heading })} />
          <Field name="Description" value={c.hero.description} max={LIMITS.description} rows={2} onChange={(description) => set("hero", { ...c.hero, description })} />
          <LinkFields name="Main button" value={c.hero.primary} onChange={(primary) => set("hero", { ...c.hero, primary })} />
          <LinkFields name="Second button" value={c.hero.secondary} onChange={(secondary) => set("hero", { ...c.hero, secondary })} />
          <div className="grid gap-3 sm:grid-cols-2">
            <ImageField name="Desktop photo (wide, about 16:10)" value={c.hero.desktopImage} onChange={(desktopImage) => set("hero", { ...c.hero, desktopImage })} />
            <ImageField name="Phone photo (about 2:1)" value={c.hero.mobileImage} onChange={(mobileImage) => set("hero", { ...c.hero, mobileImage })} />
          </div>
          <p className="text-[11px] text-slate-500">
            With no photo, the site uses the hero product&apos;s own lifestyle picture. The whole photo is always shown, never cropped — keep the full pack in frame with some space around it.
          </p>
          <Field name="Photo description (for screen readers)" value={c.hero.imageAlt} max={LIMITS.short} onChange={(imageAlt) => set("hero", { ...c.hero, imageAlt })} />
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className={label}>Product shown with a price link</span>
              <ProductSelect value={c.hero.productHandle} products={care} empty="No product link" onChange={(productHandle) => set("hero", { ...c.hero, productHandle, variantId: null })} />
            </label>
            <label className="block">
              <span className={label}>Pack</span>
              <select className={box} value={c.hero.variantId ?? ""} disabled={!heroProduct} onChange={(e) => set("hero", { ...c.hero, variantId: e.target.value || null })}>
                <option value="">All packs (“From” the lowest price)</option>
                {heroProduct?.variants.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
              </select>
            </label>
          </div>
        </Card>

        <Card title="Knowledge question + product" help="One article beside a related product. The product's formula bars show only when its ingredients add up to 100%.">
          <label className="block"><span className={label}>Article</span><ArticleSelect articles={articles} value={c.pairing.articleSlug} onChange={(articleSlug) => set("pairing", { ...c.pairing, articleSlug })} /></label>
          <Field name="Question shown" value={c.pairing.question} max={LIMITS.heading} onChange={(question) => set("pairing", { ...c.pairing, question })} />
          <label className="block"><span className={label}>Related product</span><ProductSelect value={c.pairing.productHandle} products={care} empty="None — the article stands alone" onChange={(productHandle) => set("pairing", { ...c.pairing, productHandle })} /></label>
        </Card>

        <Card title="Featured products" help={`In this order, up to ${LIMITS.featured} (four show on desktop). A product already shown above is skipped automatically.`}>
          <HandleList handles={c.featured.handles} products={care} max={LIMITS.featured} addLabel="+ Add a product…" onChange={(handles) => set("featured", { handles })} />
        </Card>

        <Card title="Reading questions" help={`Up to ${LIMITS.reading} published articles, phrased as questions.`}>
          {c.reading.items.map((item, i) => (
            <div key={i} className="rounded-lg border border-slate-200 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Question {i + 1}</span>
                <Reorder i={i} n={c.reading.items.length} onMove={(by) => set("reading", { items: move(c.reading.items, i, by) })} onRemove={() => set("reading", { items: c.reading.items.filter((_, j) => j !== i) })} />
              </div>
              <div className="grid gap-2 sm:grid-cols-[2fr_2fr_1fr]">
                <ArticleSelect articles={articles} value={item.slug} onChange={(slug) => set("reading", { items: c.reading.items.map((x, j) => (j === i ? { ...x, slug: slug ?? "" } : x)) })} />
                <input className={box} placeholder="Question" maxLength={LIMITS.heading} value={item.question} onChange={(e) => set("reading", { items: c.reading.items.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)) })} />
                <input className={box} placeholder="Topic, e.g. Food" maxLength={LIMITS.label} value={item.topic} onChange={(e) => set("reading", { items: c.reading.items.map((x, j) => (j === i ? { ...x, topic: e.target.value } : x)) })} />
              </div>
            </div>
          ))}
          {c.reading.items.length < LIMITS.reading && (
            <button type="button" className={small} onClick={() => set("reading", { items: [...c.reading.items, { slug: "", question: "", topic: "" }] })}>+ Add a question</button>
          )}
        </Card>

        <Card title="Ayurvedic routine" help="The steps in order. Optional steps are shown but never included in the “add the steps” button.">
          {c.routine.steps.map((s, i) => (
            <div key={i} className="grid items-center gap-2 sm:grid-cols-[2fr_1.5fr_auto_auto]">
              <ProductSelect value={s.handle} products={care} empty="Choose a product" onChange={(handle) => set("routine", { steps: c.routine.steps.map((x, j) => (j === i ? { ...x, handle: handle ?? "" } : x)) })} />
              <input className={box} placeholder="When, e.g. Before the bath" maxLength={LIMITS.label} value={s.label} onChange={(e) => set("routine", { steps: c.routine.steps.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={s.optional} onChange={(e) => set("routine", { steps: c.routine.steps.map((x, j) => (j === i ? { ...x, optional: e.target.checked } : x)) })} />Optional</label>
              <Reorder i={i} n={c.routine.steps.length} onMove={(by) => set("routine", { steps: move(c.routine.steps, i, by) })} onRemove={() => set("routine", { steps: c.routine.steps.filter((_, j) => j !== i) })} />
            </div>
          ))}
          {c.routine.steps.length < LIMITS.routine && (
            <button type="button" className={small} onClick={() => set("routine", { steps: [...c.routine.steps, { handle: "", label: "", optional: false }] })}>+ Add a step</button>
          )}
        </Card>

        <Card title="Gift hampers" help="Up to three. None chosen shows the cheapest, a middle one and the dearest.">
          <HandleList handles={c.gifts.handles} products={hampers} max={LIMITS.gifts} addLabel="+ Add a hamper…" onChange={(handles) => set("gifts", { handles })} />
        </Card>

        <Card title="Seasonal campaign" help="A band shown only between its dates — Deepawali gifting, a winter routine, a launch. Also switch on its section below.">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={c.campaign.enabled} onChange={(e) => set("campaign", { ...c.campaign, enabled: e.target.checked })} />
            Campaign on
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block"><span className={label}>Starts</span><input type="datetime-local" className={box} value={c.campaign.startsAt?.slice(0, 16) ?? ""} onChange={(e) => set("campaign", { ...c.campaign, startsAt: e.target.value || null })} /></label>
            <label className="block"><span className={label}>Ends</span><input type="datetime-local" className={box} value={c.campaign.endsAt?.slice(0, 16) ?? ""} onChange={(e) => set("campaign", { ...c.campaign, endsAt: e.target.value || null })} /></label>
          </div>
          <Field name="Small line" value={c.campaign.eyebrow} max={LIMITS.label} onChange={(eyebrow) => set("campaign", { ...c.campaign, eyebrow })} />
          <Field name="Heading" value={c.campaign.heading} max={LIMITS.heading} onChange={(heading) => set("campaign", { ...c.campaign, heading })} />
          <Field name="Description" value={c.campaign.description} max={LIMITS.description} rows={2} onChange={(description) => set("campaign", { ...c.campaign, description })} />
          <LinkFields name="Button" value={c.campaign.cta} onChange={(cta) => set("campaign", { ...c.campaign, cta })} />
          <ImageField name="Photo" value={c.campaign.image} onChange={(image) => set("campaign", { ...c.campaign, image })} />
        </Card>

        <Card title="Sections" help="Order and visibility below the hero. The hero and the four pillars always come first.">
          <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {c.sections.map((s, i) => (
              <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={s.visible} onChange={(e) => set("sections", c.sections.map((x) => (x.id === s.id ? { ...x, visible: e.target.checked } : x)))} />
                  {SECTION_LABELS[s.id]}
                </label>
                <Reorder i={i} n={c.sections.length} onMove={(by) => set("sections", move(c.sections, i, by))} />
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-bold text-slate-900">Save and publish</h2>
          <p className="mt-1 text-xs text-slate-500">Saving makes a draft you can preview on the real site. Nothing changes for shoppers until you publish.</p>
          <form action={check} className="mt-3">
            <input type="hidden" name="config" value={json} />
            <button className={`${small} w-full py-1.5`} disabled={checking}>{checking ? "Checking…" : "Check for problems"}</button>
            {checked.ok && <p className="mt-1.5 text-[11px] text-emerald-700">{checked.ok}</p>}
            {checked.error && <p role="alert" className="mt-1.5 text-[11px] text-rose-700">{checked.error}</p>}
            <Issues issues={checked.issues} />
          </form>
          <form action={save} className="mt-3 space-y-2">
            <input type="hidden" name="config" value={json} />
            <input className={box} name="note" placeholder="What changed? (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
            <button className={`${primary} w-full`} disabled={saving}>{saving ? "Saving…" : "Save draft"}</button>
            {saved.error && <p role="alert" className="text-[11px] text-rose-700">{saved.error}</p>}
            {saved.ok && <p className="text-[11px] text-emerald-700">{saved.ok}</p>}
            <Issues issues={saved.issues} />
          </form>
          {saved.draftId && (
            <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
              <a href={saved.previewUrl} target="_blank" rel="noopener noreferrer" className={`${small} block w-full py-1.5 text-center`}>
                Preview this draft on pranajiva.in ↗
              </a>
              <form action={publish}>
                <input type="hidden" name="id" value={saved.draftId} />
                <button className={`${primary} w-full bg-emerald-700 hover:bg-emerald-800`} disabled={publishing || (saved.issues ?? []).some((i) => i.level === "error")}>
                  {publishing ? "Publishing…" : "Publish this draft"}
                </button>
                {published.error && <p role="alert" className="mt-1.5 text-[11px] text-rose-700">{published.error}</p>}
                {published.ok && <p className="mt-1.5 text-[11px] text-emerald-700">{published.ok}</p>}
              </form>
            </div>
          )}
        </section>
      </aside>
    </div>
  )
}

const VERSION_ACTIONS = { publish: publishAction, restore: restoreAction, preview: renewPreviewAction }
const VERSION_LABELS = { publish: "Publish", restore: "Copy into a new draft", preview: "New preview link" }

/** Publish, restore or re-link one saved version from the history list. */
export function VersionButton({ id, kind }: { id: string; kind: "publish" | "restore" | "preview" }) {
  const [r, act, busy] = useActionState(VERSION_ACTIONS[kind], EMPTY)
  return (
    <form action={act} className="inline">
      <input type="hidden" name="id" value={id} />
      <button className={small} disabled={busy}>{busy ? "…" : VERSION_LABELS[kind]}</button>
      {r.previewUrl && (
        <a className="ml-2 text-[11px] font-semibold text-slate-700 underline" href={r.previewUrl} target="_blank" rel="noopener noreferrer">
          Open preview ↗
        </a>
      )}
      {r.error && <span role="alert" className="ml-2 text-[11px] text-rose-700">{r.error}</span>}
      {r.ok && <span className="ml-2 text-[11px] text-emerald-700">{r.ok}</span>}
    </form>
  )
}
