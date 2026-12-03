"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { btn, ghost } from "../../controls"
import { archiveWatchItem, confirmCluster, editWatch, importResearch, linkVariant, retireClusterItem, reviewKeyword, unlinkVariant, watchPhrase } from "./keyword-actions"
import type { Candidate, Intent, Language } from "./keyword-types"

interface Result {
  error?: string
  ok?: string
}

const box = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
const LANGS: Array<[Language, string]> = [
  ["en", "English"],
  ["hi", "Hindi"],
  ["hinglish", "Hinglish"],
  ["mixed", "Mixed"],
  ["unknown", "Unknown"],
]
const INTENTS: Array<[Intent, string]> = [
  ["informational", "Informational"],
  ["commercial", "Commercial"],
  ["transactional", "Transactional"],
  ["navigational", "Navigational"],
  ["b2b", "Corporate / B2B"],
  ["unknown", "Unknown"],
]

function Note({ result }: { result: Result | null }) {
  if (!result?.error && !result?.ok) return null
  return (
    <span className={`text-xs ${result.error ? "text-rose-700" : "text-emerald-700"}`} role="status">
      {result.error ?? result.ok}
    </span>
  )
}

function useAct() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  const act = (fn: () => Promise<Result>) =>
    start(async () => {
      setResult(await fn())
      router.refresh()
    })
  return { pending, result, act }
}

/** Follow a phrase by hand. Language and intent are pre-filled by rule and can be corrected. */
export function AddWatchForm({ siteId }: { siteId: string }) {
  const { pending, result, act } = useAct()
  const [f, setF] = useState({ phrase: "", priority: "1", preferredUrl: "", topic: "", goal: "" })
  return (
    <form
      className="grid gap-3 sm:grid-cols-5"
      onSubmit={(e) => {
        e.preventDefault()
        act(async () => {
          const r = await watchPhrase(siteId, { ...f, priority: Number(f.priority) })
          if (r.ok) setF({ phrase: "", priority: "1", preferredUrl: "", topic: "", goal: "" })
          return r
        })
      }}
    >
      <label className="text-[11px] font-semibold text-slate-600 sm:col-span-2">
        Phrase
        <input className={box} value={f.phrase} onChange={(e) => setF({ ...f, phrase: e.target.value })} placeholder="e.g. reetha powder for hair" required />
      </label>
      <label className="text-[11px] font-semibold text-slate-600">
        Priority
        <select className={box} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
          <option value="0">P0</option>
          <option value="1">P1</option>
          <option value="2">P2</option>
        </select>
      </label>
      <label className="text-[11px] font-semibold text-slate-600 sm:col-span-2">
        Preferred page (optional)
        <input className={box} value={f.preferredUrl} onChange={(e) => setF({ ...f, preferredUrl: e.target.value })} placeholder="https://pranajiva.in/…" />
      </label>
      <label className="text-[11px] font-semibold text-slate-600 sm:col-span-2">
        Topic / product (optional)
        <input className={box} value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} />
      </label>
      <label className="text-[11px] font-semibold text-slate-600 sm:col-span-2">
        Goal (optional)
        <input className={box} value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} placeholder="e.g. more visits to the product page" />
      </label>
      <div className="flex items-end gap-2">
        <button type="submit" className={btn} disabled={pending}>
          {pending ? "Adding…" : "Watch"}
        </button>
      </div>
      <div className="sm:col-span-5">
        <Note result={result} />
      </div>
    </form>
  )
}

/** Correct language / intent / preferred page / priority; link or unlink variants; archive with a reason. */
export function WatchEditor({
  siteId,
  id,
  language,
  intent,
  priority,
  preferredUrl,
  aliases,
}: {
  siteId: string
  id: string
  language: Language
  intent: Intent
  priority: number
  preferredUrl: string | null
  aliases: Array<{ id: string; phrase: string }>
}) {
  const { pending, result, act } = useAct()
  const [f, setF] = useState({ language, intent, priority: String(priority), preferredUrl: preferredUrl ?? "" })
  const [variant, setVariant] = useState("")
  const [why, setWhy] = useState("")
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-[11px] font-semibold text-slate-600 hover:text-slate-900">Edit</summary>
      <div className="mt-2 space-y-3 rounded-lg border border-slate-100 bg-slate-50 p-3">
        <div className="grid gap-2 sm:grid-cols-4">
          <label className="text-[11px] font-semibold text-slate-600">
            Language
            <select className={box} value={f.language} onChange={(e) => setF({ ...f, language: e.target.value as Language })}>
              {LANGS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-semibold text-slate-600">
            Intent
            <select className={box} value={f.intent} onChange={(e) => setF({ ...f, intent: e.target.value as Intent })}>
              {INTENTS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-semibold text-slate-600">
            Priority
            <select className={box} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
              <option value="0">P0</option>
              <option value="1">P1</option>
              <option value="2">P2</option>
            </select>
          </label>
          <label className="text-[11px] font-semibold text-slate-600">
            Preferred page
            <input className={box} value={f.preferredUrl} onChange={(e) => setF({ ...f, preferredUrl: e.target.value })} />
          </label>
        </div>
        <button type="button" className={btn} disabled={pending} onClick={() => act(() => editWatch(siteId, id, { ...f, priority: Number(f.priority) }))}>
          Save
        </button>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] font-semibold text-slate-600">
            Same meaning, other wording
            <input className={box} value={variant} onChange={(e) => setVariant(e.target.value)} placeholder="e.g. reetha powder hair" />
          </label>
          <button type="button" className={ghost} disabled={pending || !variant.trim()} onClick={() => act(async () => {
            const r = await linkVariant(siteId, id, variant)
            if (r.ok) setVariant("")
            return r
          })}>
            Link variant
          </button>
          {aliases.map((a) => (
            <button key={a.id} type="button" className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:border-rose-300" disabled={pending} onClick={() => act(() => unlinkVariant(siteId, a.id))} title="Unlink this variant">
              {a.phrase} ×
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] font-semibold text-slate-600">
            Stop following — why?
            <input className={box} value={why} onChange={(e) => setWhy(e.target.value)} />
          </label>
          <button type="button" className={ghost} disabled={pending || !why.trim()} onClick={() => act(() => archiveWatchItem(siteId, id, why))}>
            Archive
          </button>
        </div>
        <Note result={result} />
      </div>
    </details>
  )
}

/** A person's decision on one discovered candidate. Nothing changes on the site. */
export function ReviewCandidate({ siteId, c }: { siteId: string; c: Candidate }) {
  const { pending, result, act } = useAct()
  const [open, setOpen] = useState<"" | "rejected" | "deferred" | "proposed">("")
  const [note, setNote] = useState("")
  const [url, setUrl] = useState(c.targetPage?.url ?? "")
  const [kind, setKind] = useState<"content" | "internal_links">("content")
  const base = { key: c.key, phrase: c.phrase, source: c.source }
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={ghost} disabled={pending} onClick={() => act(() => reviewKeyword(siteId, { ...base, decision: "watched" }))}>
          Watch
        </button>
        <button type="button" className={ghost} disabled={pending} onClick={() => setOpen(open === "proposed" ? "" : "proposed")}>
          Propose improvement
        </button>
        <button type="button" className={ghost} disabled={pending} onClick={() => setOpen(open === "deferred" ? "" : "deferred")}>
          Defer
        </button>
        <button type="button" className={ghost} disabled={pending} onClick={() => setOpen(open === "rejected" ? "" : "rejected")}>
          Reject
        </button>
      </div>
      {open && (
        <div className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50 p-2">
          {open === "proposed" && (
            <>
              <label className="block text-[11px] font-semibold text-slate-600">
                Page to improve
                <input className={box} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://pranajiva.in/…" />
              </label>
              <label className="block text-[11px] font-semibold text-slate-600">
                Kind of change
                <select className={box} value={kind} onChange={(e) => setKind(e.target.value as "content" | "internal_links")}>
                  <option value="content">Content</option>
                  <option value="internal_links">Internal links</option>
                </select>
              </label>
            </>
          )}
          <label className="block text-[11px] font-semibold text-slate-600">
            {open === "proposed" ? "Plan (optional)" : "Why?"}
            <input className={box} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button
            type="button"
            className={btn}
            disabled={pending}
            onClick={() =>
              act(async () => {
                const r = await reviewKeyword(siteId, { ...base, decision: open, note, targetUrl: url, actionType: kind })
                if (r.ok) setOpen("")
                return r
              })
            }
          >
            {open === "proposed" ? "Propose" : open === "deferred" ? "Defer" : "Reject"}
          </button>
        </div>
      )}
      <Note result={result} />
    </div>
  )
}

/** Owner-supplied research export (Google Trends or Keyword Planner), kept with its source and units. */
export function ResearchImport({ siteId }: { siteId: string }) {
  const { pending, result, act } = useAct()
  const [f, setF] = useState({ source: "google_trends", note: "", periodFrom: "", periodTo: "", region: "India", csv: "" })
  return (
    <form
      className="grid gap-3 sm:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault()
        act(async () => {
          const r = await importResearch(siteId, f)
          if (r.ok) setF({ ...f, csv: "" })
          return r
        })
      }}
    >
      <label className="text-[11px] font-semibold text-slate-600">
        Source
        <select className={box} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
          <option value="google_trends">Google Trends (index 0–100)</option>
          <option value="keyword_planner">Keyword Planner (range)</option>
          <option value="other">Other (range)</option>
        </select>
      </label>
      <label className="text-[11px] font-semibold text-slate-600">
        From
        <input type="date" className={box} value={f.periodFrom} onChange={(e) => setF({ ...f, periodFrom: e.target.value })} required />
      </label>
      <label className="text-[11px] font-semibold text-slate-600">
        To
        <input type="date" className={box} value={f.periodTo} onChange={(e) => setF({ ...f, periodTo: e.target.value })} required />
      </label>
      <label className="text-[11px] font-semibold text-slate-600">
        Region
        <input className={box} value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} required />
      </label>
      <label className="text-[11px] font-semibold text-slate-600 sm:col-span-4">
        What the export is (tool, terms compared, settings)
        <input className={box} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Trends: reetha vs shikakai vs amla, India, past 12 months" required />
      </label>
      <label className="text-[11px] font-semibold text-slate-600 sm:col-span-4">
        Rows: phrase,value_low[,value_high] — at most 500
        <textarea className={`${box} font-mono`} rows={4} value={f.csv} onChange={(e) => setF({ ...f, csv: e.target.value })} placeholder={"reetha powder,45\nshikakai,20,35"} required />
      </label>
      <div className="flex items-center gap-3 sm:col-span-4">
        <button type="submit" className={btn} disabled={pending}>
          {pending ? "Importing…" : "Import research"}
        </button>
        <Note result={result} />
      </div>
    </form>
  )
}

/** Confirm a suggested group (or edit a confirmed one). */
export function ConfirmCluster({ siteId, name, members, topicKey, hubUrl, label = "Confirm group" }: { siteId: string; name: string; members: string[]; topicKey: string | null; hubUrl: string | null; label?: string }) {
  const { pending, result, act } = useAct()
  const [f, setF] = useState({ name, hubUrl: hubUrl ?? "", members: members.join("\n") })
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-[11px] font-semibold text-slate-600 hover:text-slate-900">{label}</summary>
      <div className="mt-2 space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3">
        <label className="block text-[11px] font-semibold text-slate-600">
          Name
          <input className={box} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </label>
        <label className="block text-[11px] font-semibold text-slate-600">
          Hub page (optional)
          <input className={box} value={f.hubUrl} onChange={(e) => setF({ ...f, hubUrl: e.target.value })} placeholder="https://pranajiva.in/…" />
        </label>
        <label className="block text-[11px] font-semibold text-slate-600">
          Queries (one per line)
          <textarea className={box} rows={4} value={f.members} onChange={(e) => setF({ ...f, members: e.target.value })} />
        </label>
        <button type="button" className={btn} disabled={pending} onClick={() => act(() => confirmCluster(siteId, { name: f.name, hubUrl: f.hubUrl, topicKey, members: f.members.split("\n") }))}>
          Save group
        </button>
        <Note result={result} />
      </div>
    </details>
  )
}

export function RetireCluster({ siteId, id }: { siteId: string; id: string }) {
  const { pending, result, act } = useAct()
  const [why, setWhy] = useState("")
  return (
    <div className="flex flex-wrap items-end gap-2">
      <input className={`${box} w-48`} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why retire it?" aria-label="Why retire the group" />
      <button type="button" className={ghost} disabled={pending || !why.trim()} onClick={() => act(() => retireClusterItem(siteId, id, why))}>
        Retire
      </button>
      <Note result={result} />
    </div>
  )
}
