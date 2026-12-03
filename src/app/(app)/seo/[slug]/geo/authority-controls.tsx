"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { btn, ghost } from "../../controls"
import { geoAddExternalStep, geoConfirmExternal, geoLinkAsset, geoUnlinkAsset } from "./authority-actions"
import type { ExternalProposal } from "./authority-types"
import { geoCreateIntervention } from "./intervention-actions"

/**
 * Sprint 5C/5D controls. Each records a person's decision. None posts, sends a message, contacts
 * anyone, edits a listing or profile, or creates a Board task.
 */

const box = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
const small = "rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
const lab = "text-[11px] font-semibold uppercase tracking-wide text-slate-500"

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

const TARGET: Record<string, string> = { question: "Benchmark question", research: "Research topic", page: "Page of the website", product: "Catalogue product" }
const HINT: Record<string, string> = { question: "e.g. PJ-17", research: "Topic key from the 432-topic index", page: "https://www.pranajiva.in/…", product: "Product handle" }

/** Link one piece of content to what it is about. */
export function LinkAsset({ siteId, assetKind, assetKey, questions }: { siteId: string; assetKind: string; assetKey: string; questions: Array<{ key: string; text: string }> }) {
  const { pending, result, run } = useAction()
  const [kind, setKind] = useState("question")
  const [key, setKey] = useState("")
  const go = () =>
    run(
      () => geoLinkAsset(siteId, { assetKind, assetKey, targetKind: kind, ...(kind === "product" ? { handle: key } : { targetKey: key }) }),
      (r) => r && !r.error && setKey("")
    )
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className={small} value={kind} onChange={(e) => (setKind(e.target.value), setKey(""))} aria-label="What it is about">
        {Object.entries(TARGET).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      {kind === "question" ? (
        <select className={`${small} max-w-[16rem]`} value={key} onChange={(e) => setKey(e.target.value)} aria-label="Question">
          <option value="">Choose a question…</option>
          {questions.map((q) => (
            <option key={q.key} value={q.key}>
              {q.key} — {q.text.slice(0, 60)}
            </option>
          ))}
        </select>
      ) : (
        <input className={`${small} w-56`} value={key} onChange={(e) => setKey(e.target.value)} placeholder={HINT[kind]} aria-label={TARGET[kind]} />
      )}
      <button type="button" className={ghost} disabled={pending || !key.trim()} onClick={go}>
        Link
      </button>
      <Note result={result} />
    </div>
  )
}

/** Accept a word-match suggestion: it becomes a link only now, by a person. */
export function AcceptSuggestion({ siteId, assetKind, assetKey, promptKey }: { siteId: string; assetKind: string; assetKey: string; promptKey: string }) {
  const { pending, result, run } = useAction()
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className={ghost} disabled={pending} onClick={() => run(() => geoLinkAsset(siteId, { assetKind, assetKey, targetKind: "question", targetKey: promptKey, note: "Accepted from a word-match suggestion" }))}>
        Link to {promptKey}
      </button>
      <Note result={result} />
    </span>
  )
}

export function Unlink({ siteId, linkId }: { siteId: string; linkId: string }) {
  const { pending, result, run } = useAction()
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        className="text-[10px] text-slate-400 hover:text-rose-700"
        disabled={pending}
        title="Unlink (kept in the history)"
        onClick={() => {
          const note = window.prompt("Why remove this link? (kept in the history)")
          if (note !== null) run(() => geoUnlinkAsset(siteId, linkId, note))
        }}
      >
        ✕
      </button>
      <Note result={result} />
    </span>
  )
}

/** Turn an idea into a proposed improvement — the ordinary path; no Board task, nothing published. */
export function ProposeIdea({ siteId, base, idea }: { siteId: string; base: string; idea: { promptKey: string; title: string; actionType: string; plan: string } }) {
  const router = useRouter()
  const { pending, result, run } = useAction()
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        className={ghost}
        disabled={pending}
        onClick={() =>
          run(
            () => geoCreateIntervention(siteId, { title: idea.title, actionType: idea.actionType, promptKeys: [idea.promptKey], plan: idea.plan, priority: 2 }),
            (r) => {
              const id = (r as { id?: string } | null)?.id
              if (id) router.push(`${base}/geo/opportunities/improvements/${id}`)
            }
          )
        }
      >
        Propose as improvement
      </button>
      <Note result={result} />
    </span>
  )
}

/** 5D: confirm one outside-work proposal with the channel, who it helps and the signal. */
export function ConfirmExternal({ siteId, base, p, people }: { siteId: string; base: string; p: ExternalProposal; people: Array<{ id: string; name: string }> }) {
  const router = useRouter()
  const { pending, result, run } = useAction()
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ title: p.title, channel: p.channel, audience: "", signal: p.signal, plan: p.why, ownerId: "", targetDate: "", priority: "1" })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  if (!p.creatable) return null
  if (!open)
    return (
      <button type="button" className={ghost} onClick={() => setOpen(true)}>
        Confirm as outside work…
      </button>
    )
  return (
    <div className="mt-2 grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-2">
      <label className="md:col-span-2">
        <span className={lab}>Title</span>
        <input className={box} value={f.title} onChange={set("title")} />
      </label>
      <label>
        <span className={lab}>Channel</span>
        <input className={box} value={f.channel} onChange={set("channel")} />
      </label>
      <label>
        <span className={lab}>Priority</span>
        <select className={box} value={f.priority} onChange={set("priority")}>
          <option value="0">P0</option>
          <option value="1">P1</option>
          <option value="2">P2</option>
        </select>
      </label>
      <label className="md:col-span-2">
        <span className={lab}>Who it is useful to, and how (required)</span>
        <textarea className={box} rows={2} value={f.audience} onChange={set("audience")} placeholder="e.g. Readers of Abhyanga guides get a demonstrated, safe routine" />
      </label>
      <label className="md:col-span-2">
        <span className={lab}>Signal that would show it happened (required)</span>
        <textarea className={box} rows={2} value={f.signal} onChange={set("signal")} />
      </label>
      <label className="md:col-span-2">
        <span className={lab}>Plan</span>
        <textarea className={box} rows={3} value={f.plan} onChange={set("plan")} />
      </label>
      <label>
        <span className={lab}>Owner</span>
        <select className={box} value={f.ownerId} onChange={set("ownerId")}>
          <option value="">Not assigned</option>
          {people.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className={lab}>Target date</span>
        <input type="date" className={box} value={f.targetDate} onChange={set("targetDate")} />
      </label>
      <div className="flex flex-wrap items-center gap-2 md:col-span-2">
        <button
          type="button"
          className={btn}
          disabled={pending || !f.audience.trim() || !f.signal.trim()}
          onClick={() =>
            run(
              () => geoConfirmExternal(siteId, { key: p.key, ...f, priority: Number(f.priority) }),
              (r) => {
                const id = (r as { id?: string } | null)?.id
                if (id) router.push(`${base}/geo/opportunities/improvements/${id}`)
              }
            )
          }
        >
          Propose improvement
        </button>
        <button type="button" className={ghost} onClick={() => setOpen(false)}>
          Cancel
        </button>
        <span className="text-[11px] text-slate-500">It starts as proposed. Nothing is sent, posted or created on the Board.</span>
        <Note result={result} />
      </div>
    </div>
  )
}

const STEP: Record<string, string> = {
  contacted: "Contacted",
  replied: "Replied",
  agreed: "Agreed",
  declined: "Declined",
  published: "Published",
  follow_up: "Follow-up due",
  note: "Note",
}

/** 5D: record a step of outside work that has already happened. */
export function ExternalStepForm({ siteId, id, presences }: { siteId: string; id: string; presences: Array<{ id: string; name: string; status: string }> }) {
  const { pending, result, run } = useAction()
  const [f, setF] = useState({ step: "contacted", at: "", organisation: "", evidenceUrl: "", presenceId: "", dueOn: "", note: "" })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <div className="grid gap-2 md:grid-cols-3">
      <label>
        <span className={lab}>Step</span>
        <select className={box} value={f.step} onChange={set("step")}>
          {Object.entries(STEP).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className={lab}>When</span>
        <input type="datetime-local" className={box} value={f.at} onChange={set("at")} />
      </label>
      <label>
        <span className={lab}>Organisation and role</span>
        <input className={box} value={f.organisation} onChange={set("organisation")} placeholder="e.g. Healthline — health editor" />
      </label>
      {f.step === "published" && (
        <label className="md:col-span-2">
          <span className={lab}>Published page (from the register)</span>
          <select className={box} value={f.presenceId} onChange={set("presenceId")}>
            <option value="">Choose the register entry…</option>
            {presences.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} ({x.status})
              </option>
            ))}
          </select>
        </label>
      )}
      {f.step === "follow_up" && (
        <label>
          <span className={lab}>Follow up on</span>
          <input type="date" className={box} value={f.dueOn} onChange={set("dueOn")} />
        </label>
      )}
      <label className={f.step === "published" ? "" : "md:col-span-2"}>
        <span className={lab}>Evidence link (optional)</span>
        <input className={box} value={f.evidenceUrl} onChange={set("evidenceUrl")} placeholder="https://" />
      </label>
      <label className="md:col-span-3">
        <span className={lab}>What happened</span>
        <textarea className={box} rows={2} value={f.note} onChange={set("note")} />
      </label>
      <div className="flex flex-wrap items-center gap-2 md:col-span-3">
        <button
          type="button"
          className={btn}
          disabled={pending || !f.note.trim()}
          onClick={() =>
            run(
              () => geoAddExternalStep(siteId, id, { ...f, at: f.at ? new Date(f.at).toISOString() : undefined }),
              (r) => r && !r.error && setF({ ...f, note: "", evidenceUrl: "", presenceId: "", dueOn: "" })
            )
          }
        >
          Record step
        </button>
        <span className="text-[11px] text-slate-500">Record only what has happened. No personal e-mail addresses or phone numbers. A reply is not a published result.</span>
        <Note result={result} />
      </div>
    </div>
  )
}
