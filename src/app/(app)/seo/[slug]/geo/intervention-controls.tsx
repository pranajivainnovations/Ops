"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { btn, ghost } from "../../controls"
import { geoCreateIntervention, geoInterventionBaseline, geoInterventionDetails, geoInterventionScope, geoInterventionStatus } from "./intervention-actions"
import { ACTION_HINT, ACTION_LABEL, OFF_SITE } from "./intervention-labels"
import type { ActionType, Intervention, LinkedOpportunity } from "./intervention-types"

/** Sprint 4 controls. Each records a person's decision; none edits the website, the CMS or the catalogue. */

const box = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
const small = "rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
const label = "text-[11px] font-semibold uppercase tracking-wide text-slate-500"

type Res = { error?: string; ok?: string } | null

function Note({ result }: { result: Res }) {
  if (!result?.error && !result?.ok) return null
  return (
    <span className={`text-xs ${result.error ? "text-rose-700" : "text-emerald-700"}`} role="status">
      {result.error ?? result.ok}
    </span>
  )
}

function useAction() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Res>(null)
  const run = (fn: () => Promise<Res>, after?: (r: Res) => void) =>
    start(async () => {
      const r = await fn()
      setResult(r)
      if (r && !r.error) router.refresh()
      after?.(r)
    })
  return { pending, result, run }
}

const lines = (s: string) =>
  s
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean)

/** Local date-time for a datetime-local input, defaulting to now. */
const localNow = () => {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}
const toIso = (local: string) => (local ? new Date(local).toISOString() : "")

export interface Candidate {
  id: string
  title: string
  promptKeys: string[]
  targetUrl: string | null
  cohort: "api" | "app"
  status: string
}

function TypeSelect({ value, onChange }: { value: ActionType; onChange: (v: ActionType) => void }) {
  return (
    <>
      <select className={box} value={value} onChange={(e) => onChange(e.target.value as ActionType)}>
        {(Object.keys(ACTION_LABEL) as ActionType[]).map((k) => (
          <option key={k} value={k}>
            {ACTION_LABEL[k]}
          </option>
        ))}
      </select>
      <p className="mt-1 text-[11px] text-slate-500">{ACTION_HINT[value]}</p>
    </>
  )
}

function People({ value, onChange, people }: { value: string; onChange: (v: string) => void; people: Array<{ id: string; name: string }> }) {
  return (
    <select className={box} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">No owner yet</option>
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  )
}

/** Plan an improvement from one or more opportunities. Same page + same kind of change reuses the open one. */
export function CreateIntervention({
  siteId,
  base,
  candidates,
  preselected,
  people,
}: {
  siteId: string
  base: string
  candidates: Candidate[]
  preselected: string[]
  people: Array<{ id: string; name: string }>
}) {
  const router = useRouter()
  const first = candidates.find((c) => preselected.includes(c.id))
  const [title, setTitle] = useState(first?.title ?? "")
  const [type, setType] = useState<ActionType>("content")
  const [priority, setPriority] = useState("1")
  const [targets, setTargets] = useState([...new Set(candidates.filter((c) => preselected.includes(c.id) && c.targetUrl).map((c) => c.targetUrl!))].join("\n"))
  const [picked, setPicked] = useState<string[]>(preselected)
  const [outcome, setOutcome] = useState("")
  const [plan, setPlan] = useState("")
  const [owner, setOwner] = useState("")
  const [date, setDate] = useState("")
  /* Its own transition: on success it goes to the new improvement (no refresh of this page racing it). */
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Res>(null)
  const off = OFF_SITE.has(type)
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const submit = () =>
    start(async () => {
      const r = await geoCreateIntervention(siteId, {
        title,
        actionType: type,
        priority: Number(priority),
        targets: off ? [] : lines(targets),
        opportunityIds: picked,
        expectedOutcome: outcome,
        plan,
        ownerId: owner,
        targetDate: date,
      })
      setResult(r)
      if (r.id) router.push(`${base}/geo/opportunities/improvements/${r.id}`)
    })
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
        <label className="block">
          <span className={label}>Title</span>
          <input className={box} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Answer the hair-wash question directly on the product page" />
        </label>
        <label className="block">
          <span className={label}>Kind of change</span>
          <TypeSelect value={type} onChange={setType} />
        </label>
        <label className="block">
          <span className={label}>Priority</span>
          <select className={box} value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="0">P0 — factual conflict, broken or blocked page</option>
            <option value="1">P1 — purchase, ritual, ingredient, corporate gap</option>
            <option value="2">P2 — longer-term enrichment</option>
          </select>
        </label>
      </div>
      {!off && (
        <label className="block">
          <span className={label}>Page(s) on the site — one per line</span>
          <textarea className={box} rows={2} value={targets} onChange={(e) => setTargets(e.target.value)} placeholder="/shop/herbal-hair-cleanse-powder" />
          <span className="text-[11px] text-slate-500">A matched page is a proposal, not a fact: check the page actually fits the question. Prefer improving an existing page to a new one.</span>
        </label>
      )}
      <fieldset>
        <legend className={label}>Opportunities it answers</legend>
        <ul className="mt-1 max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
          {candidates.map((c) => (
            <li key={c.id}>
              <label className="flex items-start gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} className="mt-0.5" />
                <span>
                  <b>{c.promptKeys.join(", ")}</b> {c.title}
                  <span className="text-slate-500">
                    {" "}
                    · {c.cohort === "app" ? "consumer app" : "API"} · {c.status}
                    {c.targetUrl ? ` · ${c.targetUrl.replace(/^https?:\/\/(www\.)?/, "")}` : ""}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <label className="block">
        <span className={label}>Success signal — what should be observable if this works</span>
        <input className={box} value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="e.g. The product page is cited for PJ-06 by at least one engine; more impressions for hair-wash searches" />
        <span className="text-[11px] text-slate-500">Needed before approval. A concrete signal, not a percentage target or a promised ranking.</span>
      </label>
      <label className="block">
        <span className={label}>Plan</span>
        <textarea className={box} rows={3} value={plan} onChange={(e) => setPlan(e.target.value)} placeholder="What to change, and what a reader gains from it" />
      </label>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className={label}>Owner</span>
          <People value={owner} onChange={setOwner} people={people} />
        </label>
        <label className="block">
          <span className={label}>Target date</span>
          <input type="date" className={box} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btn} disabled={pending || !title} onClick={submit}>
          Create improvement
        </button>
        <Note result={result} />
      </div>
    </div>
  )
}

/** The next step for an improvement, with what each step needs. */
export function StatusActions({ siteId, iv }: { siteId: string; iv: Intervention }) {
  const { pending, result, run } = useAction()
  const [note, setNote] = useState("")
  const [mode, setMode] = useState<"" | "implemented" | "rollback">("")
  const [at, setAt] = useState(localNow())
  const [summary, setSummary] = useState("")
  const [revision, setRevision] = useState("")
  const [affected, setAffected] = useState<string[]>(iv.targets)
  const off = OFF_SITE.has(iv.actionType)
  const go = (input: Record<string, unknown>) =>
    run(
      () => geoInterventionStatus(siteId, iv.id, { note, ...input }),
      (r) => {
        if (r && !r.error) {
          setNote("")
          setMode("")
        }
      }
    )
  const s = iv.status
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${small} min-w-[260px] flex-1`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={s === "implemented" ? "How it was checked (needed to verify)" : "Note for the record (needed to approve, close or step back)"} />
        {s === "proposed" && (
          <button type="button" className={btn} disabled={pending} onClick={() => go({ status: "approved" })} title="Freezes the baseline">
            Approve
          </button>
        )}
        {s === "approved" && (
          <button type="button" className={btn} disabled={pending} onClick={() => go({ status: "in_progress" })}>
            Start work
          </button>
        )}
        {(s === "approved" || s === "in_progress") && (
          <button type="button" className={btn} disabled={pending} onClick={() => setMode(mode === "implemented" ? "" : "implemented")}>
            Record as live…
          </button>
        )}
        {s === "implemented" && (
          <button type="button" className={btn} disabled={pending} onClick={() => go({ status: "verified" })}>
            Mark verified
          </button>
        )}
        {(s === "implemented" || s === "verified") && (
          <button type="button" className={ghost} disabled={pending} onClick={() => setMode(mode === "rollback" ? "" : "rollback")}>
            Record a rollback…
          </button>
        )}
        {s === "approved" && (
          <button type="button" className={ghost} disabled={pending} onClick={() => go({ status: "proposed" })}>
            Back to proposed
          </button>
        )}
        {s === "in_progress" && (
          <button type="button" className={ghost} disabled={pending} onClick={() => go({ status: "approved" })}>
            Pause
          </button>
        )}
        {s === "implemented" && (
          <button type="button" className={ghost} disabled={pending} onClick={() => go({ status: "in_progress" })}>
            Back to in progress
          </button>
        )}
        {s !== "closed" && (
          <button type="button" className="text-xs font-semibold text-slate-500 hover:text-slate-800" disabled={pending} onClick={() => go({ status: "closed" })}>
            Close
          </button>
        )}
        {s === "closed" && (
          <button type="button" className={ghost} disabled={pending} onClick={() => go({ reopen: true })}>
            Reopen
          </button>
        )}
      </div>
      {mode && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-600">
            {mode === "implemented"
              ? "Record the change once it is actually live. A changed AI answer is never a reason to mark this implemented."
              : "A rollback is a change of its own: it is recorded against the original revision and needs verifying once live."}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className={label}>{mode === "implemented" ? "Went live at" : "Rollback live at"}</span>
              <input type="datetime-local" className={box} value={at} onChange={(e) => setAt(e.target.value)} />
            </label>
            <label className="block">
              <span className={label}>Revision — commit, CMS revision or product edit</span>
              <input className={box} value={revision} onChange={(e) => setRevision(e.target.value)} placeholder="e.g. 707d3b6" />
            </label>
          </div>
          {mode === "implemented" && (
            <label className="block">
              <span className={label}>What actually changed</span>
              <textarea className={box} rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} />
            </label>
          )}
          {mode === "implemented" && !off && iv.targets.length > 1 && (
            <fieldset>
              <legend className={label}>Pages changed</legend>
              {iv.targets.map((u) => (
                <label key={u} className="flex items-center gap-2 text-xs text-slate-700">
                  <input type="checkbox" checked={affected.includes(u)} onChange={() => setAffected((a) => (a.includes(u) ? a.filter((x) => x !== u) : [...a, u]))} />
                  {u}
                </label>
              ))}
            </fieldset>
          )}
          <button
            type="button"
            className={btn}
            disabled={pending}
            onClick={() =>
              mode === "implemented"
                ? go({ status: "implemented", implementedAt: toIso(at), changeSummary: summary, revision, affectedUrls: off ? [] : affected })
                : go({ rollback: true, implementedAt: toIso(at), revision })
            }
          >
            {mode === "implemented" ? "Record as implemented" : "Record rollback"}
          </button>
        </div>
      )}
      <Note result={result} />
    </div>
  )
}

export function DetailsForm({ siteId, iv, people }: { siteId: string; iv: Intervention; people: Array<{ id: string; name: string }> }) {
  const { pending, result, run } = useAction()
  const [title, setTitle] = useState(iv.title)
  const [outcome, setOutcome] = useState(iv.expectedOutcome ?? "")
  const [plan, setPlan] = useState(iv.plan ?? "")
  const [owner, setOwner] = useState(iv.ownerId ?? "")
  const [date, setDate] = useState(iv.targetDate ?? "")
  const [priority, setPriority] = useState(String(iv.priority))
  const [note, setNote] = useState("")
  const locked = iv.status === "closed"
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
        <label className="block">
          <span className={label}>Title</span>
          <input className={box} value={title} onChange={(e) => setTitle(e.target.value)} disabled={locked} />
        </label>
        <label className="block">
          <span className={label}>Priority</span>
          <select className={box} value={priority} onChange={(e) => setPriority(e.target.value)} disabled={locked}>
            <option value="0">P0</option>
            <option value="1">P1</option>
            <option value="2">P2</option>
          </select>
        </label>
      </div>
      <label className="block">
        <span className={label}>Success signal</span>
        <input className={box} value={outcome} onChange={(e) => setOutcome(e.target.value)} disabled={locked} />
      </label>
      <label className="block">
        <span className={label}>Plan</span>
        <textarea className={box} rows={3} value={plan} onChange={(e) => setPlan(e.target.value)} disabled={locked} />
      </label>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block">
          <span className={label}>Owner</span>
          <People value={owner} onChange={setOwner} people={people} />
        </label>
        <label className="block">
          <span className={label}>Target date</span>
          <input type="date" className={box} value={date} onChange={(e) => setDate(e.target.value)} disabled={locked} />
        </label>
      </div>
      {iv.status !== "proposed" && (
        <input className={`${small} w-full`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason (needed if the success signal changes after approval)" disabled={locked} />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={ghost}
          disabled={pending || locked}
          onClick={() => run(() => geoInterventionDetails(siteId, iv.id, { title, expectedOutcome: outcome, plan, ownerId: owner, targetDate: date, priority: Number(priority), note }))}
        >
          Save details
        </button>
        <Note result={result} />
      </div>
    </div>
  )
}

export function ScopeForm({ siteId, iv, linked, candidates }: { siteId: string; iv: Intervention; linked: LinkedOpportunity[]; candidates: Candidate[] }) {
  const { pending, result, run } = useAction()
  const [type, setType] = useState<ActionType>(iv.actionType)
  const [targets, setTargets] = useState(iv.targets.join("\n"))
  const [unlink, setUnlink] = useState<string[]>([])
  const [link, setLink] = useState("")
  const [note, setNote] = useState("")
  if (["implemented", "verified", "closed"].includes(iv.status)) return <p className="text-[11px] text-slate-500">The scope is kept as it was when the change went live. Open a new improvement for further work.</p>
  const current = linked.filter((o) => !o.unlinkedAt)
  const addable = candidates.filter((c) => !current.some((o) => o.id === c.id))
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block">
          <span className={label}>Kind of change</span>
          <TypeSelect value={type} onChange={setType} />
        </label>
        {!OFF_SITE.has(type) && (
          <label className="block">
            <span className={label}>Page(s) — one per line</span>
            <textarea className={box} rows={2} value={targets} onChange={(e) => setTargets(e.target.value)} />
          </label>
        )}
      </div>
      {current.length > 0 && (
        <fieldset>
          <legend className={label}>Unlink</legend>
          {current.map((o) => (
            <label key={o.id} className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={unlink.includes(o.id)} onChange={() => setUnlink((u) => (u.includes(o.id) ? u.filter((x) => x !== o.id) : [...u, o.id]))} />
              {o.promptKeys.join(", ")} — {o.title}
            </label>
          ))}
        </fieldset>
      )}
      {addable.length > 0 && (
        <label className="block">
          <span className={label}>Link another opportunity</span>
          <select className={box} value={link} onChange={(e) => setLink(e.target.value)}>
            <option value="">—</option>
            {addable.map((c) => (
              <option key={c.id} value={c.id}>
                {c.promptKeys.join(", ")} — {c.title} ({c.cohort === "app" ? "consumer app" : "API"})
              </option>
            ))}
          </select>
        </label>
      )}
      {iv.status !== "proposed" && <input className={`${small} w-full`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why the scope changed (needed once approved)" />}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={ghost}
          disabled={pending}
          onClick={() =>
            run(
              () => geoInterventionScope(siteId, iv.id, { actionType: type, targets: OFF_SITE.has(type) ? [] : lines(targets), link: link ? [link] : [], unlink, note }),
              (r) => {
                if (r && !r.error) {
                  setUnlink([])
                  setLink("")
                  setNote("")
                }
              }
            )
          }
        >
          Save scope
        </button>
        <Note result={result} />
      </div>
    </div>
  )
}

export function BaselineButton({ siteId, id, has }: { siteId: string; id: string; has: boolean }) {
  const { pending, result, run } = useAction()
  const [reason, setReason] = useState("")
  return (
    <div className="flex flex-wrap items-center gap-2">
      {has && <input className={`${small} min-w-[240px] flex-1`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why capture again (the earlier one is kept)" />}
      <button type="button" className={ghost} disabled={pending} onClick={() => run(() => geoInterventionBaseline(siteId, id, reason), (r) => r && !r.error && setReason(""))}>
        {has ? "Capture a fresh baseline" : "Capture baseline now"}
      </button>
      <Note result={result} />
    </div>
  )
}
