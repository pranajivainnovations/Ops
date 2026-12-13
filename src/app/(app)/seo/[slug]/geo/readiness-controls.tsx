"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { btn, ghost } from "../../controls"
import { geoAddReadiness, geoReadinessHistory, geoRetireReadiness, geoUpdateReadiness } from "./readiness-actions"
import { READINESS_LABEL, type ReadinessEvent, type ReadinessItem, type ReadinessStatus } from "./readiness-types"

/**
 * Readiness controls. Each records a person's details or a manual status, with its history. None sends,
 * posts, changes the website or creates a Board task (an existing task is linked by its ID).
 */

const box = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
const lab = "text-[11px] font-semibold uppercase tracking-wide text-slate-500"
const STATUS: ReadinessStatus[] = ["pending", "in_progress", "blocked", "scheduled", "deferred", "completed"]
type Res = { error?: string; ok?: string } | null
type Person = { id: string; name: string }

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

/** Owner, due date, next action, Board task, note, link and priority; the status too for manual items. */
export function EditReadiness({ siteId, item, people }: { siteId: string; item: ReadinessItem; people: Person[] }) {
  const { pending, result, run } = useAction()
  const [f, setF] = useState({
    ownerId: item.owner?.id ?? "",
    dueOn: item.dueOn ?? "",
    nextAction: item.nextActionIsDefault ? "" : (item.nextAction ?? ""),
    boardTaskId: item.board?.id ?? "",
    note: item.note ?? "",
    link: item.link ?? "",
    priority: String(item.priority),
    status: item.status,
    statusDetail: "",
    changeNote: "",
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = () => {
    const input: Record<string, unknown> = {
      ownerId: f.ownerId,
      dueOn: f.dueOn,
      nextAction: f.nextAction,
      boardTaskId: f.boardTaskId,
      note: f.note,
      link: f.link,
      priority: Number(f.priority),
      changeNote: f.changeNote,
    }
    if (item.source === "manual" && f.status !== item.status) Object.assign(input, { status: f.status, statusDetail: f.statusDetail })
    run(() => geoUpdateReadiness(siteId, item.id, input))
  }
  return (
    <div className="grid gap-2 md:grid-cols-3">
      <label>
        <span className={lab}>Owner</span>
        <select className={box} value={f.ownerId} onChange={set("ownerId")}>
          <option value="">Not assigned</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className={lab}>Due date</span>
        <input type="date" className={box} value={f.dueOn} onChange={set("dueOn")} />
      </label>
      <label>
        <span className={lab}>Priority</span>
        <select className={box} value={f.priority} onChange={set("priority")}>
          <option value="0">P0</option>
          <option value="1">P1</option>
          <option value="2">P2</option>
        </select>
      </label>
      <label className="md:col-span-3">
        <span className={lab}>Next step {item.nextActionIsDefault ? "(blank keeps the suggested one)" : ""}</span>
        <input className={box} value={f.nextAction} onChange={set("nextAction")} placeholder={item.nextActionIsDefault ? (item.nextAction ?? "") : ""} />
      </label>
      <label>
        <span className={lab}>Team Board task ID</span>
        <input className={box} value={f.boardTaskId} onChange={set("boardTaskId")} placeholder="Existing task's ID" />
      </label>
      <label>
        <span className={lab}>OPS screen</span>
        <input className={box} value={f.link} onChange={set("link")} placeholder="geo/sources/presence or /social" />
      </label>
      {item.source === "manual" ? (
        <label>
          <span className={lab}>Status</span>
          <select className={box} value={f.status} onChange={set("status")}>
            {STATUS.map((s) => (
              <option key={s} value={s}>
                {READINESS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="self-end text-[11px] text-slate-500">The status is worked out from its source and changes there.</p>
      )}
      {item.source === "manual" && f.status !== item.status && (
        <label className="md:col-span-3">
          <span className={lab}>Status detail {f.status === "blocked" || f.status === "deferred" ? "(why — required)" : ""}</span>
          <input className={box} value={f.statusDetail} onChange={set("statusDetail")} />
        </label>
      )}
      <label className="md:col-span-2">
        <span className={lab}>Note</span>
        <input className={box} value={f.note} onChange={set("note")} />
      </label>
      <label>
        <span className={lab}>Reason for this change (kept in history)</span>
        <input className={box} value={f.changeNote} onChange={set("changeNote")} />
      </label>
      <div className="flex flex-wrap items-center gap-2 md:col-span-3">
        <button type="button" className={btn} disabled={pending} onClick={save}>
          Save
        </button>
        {item.key.startsWith("manual:") && (
          <button
            type="button"
            className={ghost}
            disabled={pending}
            onClick={() => {
              const why = window.prompt("Why is it no longer needed? (kept in the history)")
              if (why !== null) run(() => geoRetireReadiness(siteId, item.id, why))
            }}
          >
            Remove…
          </button>
        )}
        <Note result={result} />
      </div>
    </div>
  )
}

const KIND: Record<ReadinessEvent["kind"], string> = { created: "Added", status: "Status", details: "Details", retired: "Removed" }
const show = (v: Record<string, unknown> | null) =>
  v
    ? Object.entries(v)
        .filter(([, x]) => x !== null && x !== "")
        .map(([k, x]) => `${k.replace(/_/g, " ")}: ${String(x)}`)
        .join(" · ")
    : "—"

export function ReadinessHistory({ siteId, itemId }: { siteId: string; itemId: string }) {
  const [events, setEvents] = useState<ReadinessEvent[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  if (!events)
    return (
      <span className="inline-flex items-center gap-2">
        <button
          type="button"
          className={ghost}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await geoReadinessHistory(siteId, itemId)
              if (r.error) setError(r.error)
              else setEvents(r.events ?? [])
            })
          }
        >
          Show history
        </button>
        {error && <span className="text-xs text-rose-700">{error}</span>}
      </span>
    )
  return (
    <ul className="space-y-1 text-[11px] text-slate-600">
      {events.map((e, i) => (
        <li key={i}>
          <b>{KIND[e.kind]}</b> {new Date(e.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} by {e.actor}
          {e.kind === "created" ? ` — ${show(e.after)}` : e.kind === "retired" ? "" : ` — ${show(e.before)} → ${show(e.after)}`}
          {e.note ? ` (${e.note})` : ""}
        </li>
      ))}
    </ul>
  )
}

/** A dependency nothing can detect: an outside step, a decision, a future integration. */
export function AddReadiness({ siteId, people }: { siteId: string; people: Person[] }) {
  const { pending, result, run } = useAction()
  const [open, setOpen] = useState(false)
  const empty = { area: "", title: "", priority: "1", status: "pending", statusDetail: "", ownerId: "", dueOn: "", nextAction: "", boardTaskId: "", link: "", note: "" }
  const [f, setF] = useState(empty)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  if (!open)
    return (
      <button type="button" className={ghost} onClick={() => setOpen(true)}>
        Add a pending item…
      </button>
    )
  return (
    <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-3">
      <label>
        <span className={lab}>Area</span>
        <input className={box} value={f.area} onChange={set("area")} placeholder="e.g. Nykaa" />
      </label>
      <label className="md:col-span-2">
        <span className={lab}>What is pending</span>
        <input className={box} value={f.title} onChange={set("title")} />
      </label>
      <label>
        <span className={lab}>Priority</span>
        <select className={box} value={f.priority} onChange={set("priority")}>
          <option value="0">P0</option>
          <option value="1">P1</option>
          <option value="2">P2</option>
        </select>
      </label>
      <label>
        <span className={lab}>Status</span>
        <select className={box} value={f.status} onChange={set("status")}>
          {STATUS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className={lab}>Status detail</span>
        <input className={box} value={f.statusDetail} onChange={set("statusDetail")} placeholder="Why, if blocked or deferred" />
      </label>
      <label>
        <span className={lab}>Owner</span>
        <select className={box} value={f.ownerId} onChange={set("ownerId")}>
          <option value="">Not assigned</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className={lab}>Due date</span>
        <input type="date" className={box} value={f.dueOn} onChange={set("dueOn")} />
      </label>
      <label>
        <span className={lab}>Team Board task ID</span>
        <input className={box} value={f.boardTaskId} onChange={set("boardTaskId")} />
      </label>
      <label className="md:col-span-2">
        <span className={lab}>Next action</span>
        <input className={box} value={f.nextAction} onChange={set("nextAction")} />
      </label>
      <label>
        <span className={lab}>OPS screen</span>
        <input className={box} value={f.link} onChange={set("link")} placeholder="geo/sources/presence" />
      </label>
      <div className="flex flex-wrap items-center gap-2 md:col-span-3">
        <button
          type="button"
          className={btn}
          disabled={pending || !f.area.trim() || !f.title.trim()}
          onClick={() => run(() => geoAddReadiness(siteId, { ...f, priority: Number(f.priority) }), (r) => r && !r.error && (setF(empty), setOpen(false)))}
        >
          Add
        </button>
        <button type="button" className={ghost} onClick={() => setOpen(false)}>
          Cancel
        </button>
        <Note result={result} />
      </div>
    </div>
  )
}
