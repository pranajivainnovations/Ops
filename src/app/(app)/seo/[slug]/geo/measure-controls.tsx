"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { btn, ghost } from "../../controls"
import {
  geoRunPurpose,
  geoScheduleDisable,
  geoScheduleEnable,
  geoScheduleSave,
  geoTrendSnapshot,
  geoValidationClose,
  geoValidationCreate,
  geoValidationLabel,
} from "./measure-actions"
import type { ScheduleRow, WindowSpec } from "./measure-types"

/** Sprint 3A–3B controls. Saving or enabling a schedule sends nothing by itself; every control is a person's decision. */

const small = "rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
const label = "text-[11px] font-semibold uppercase tracking-wide text-slate-500"
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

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

/* ── Schedule ──────────────────────────────────────────────────────────────────────────────── */

export function ScheduleForm({
  siteId,
  current,
  defaults,
  models,
}: {
  siteId: string
  current: ScheduleRow | null
  defaults: WindowSpec
  models: Record<string, string>
}) {
  const { pending, result, run } = useAction()
  const spec = current?.spec ?? defaults
  const [weekday, setWeekday] = useState(spec.weekday)
  const [time, setTime] = useState(spec.localTime)
  const [hours, setHours] = useState(spec.windowHours)
  const init = (p: string) => current?.scope.engines.find((e) => e.provider === p)
  const [engines, setEngines] = useState(
    ["openai", "gemini"].map((p) => ({ provider: p, on: current ? Boolean(init(p)) : true, model: init(p)?.model ?? models[p] ?? "", max: init(p)?.maxReservationUsd != null ? String(init(p)!.maxReservationUsd) : "" }))
  )
  const [accept, setAccept] = useState(current?.geminiLimitationAccepted ?? false)
  const gemini = engines.some((e) => e.provider === "gemini" && e.on)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className={label}>Day</span>
          <select className={`${small} block`} value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
            {WEEKDAYS.map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className={label}>Time (India)</span>
          <input className={`${small} block`} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className={label}>Window</span>
          <select className={`${small} block`} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            {[6, 12, 24, 48].map((h) => (
              <option key={h} value={h}>
                {h} hours
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="space-y-2">
        {engines.map((e, i) => (
          <div key={e.provider} className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex w-28 items-center gap-1.5 font-semibold text-slate-800">
              <input type="checkbox" checked={e.on} onChange={(x) => setEngines(engines.map((y, j) => (j === i ? { ...y, on: x.target.checked } : y)))} />
              {e.provider === "openai" ? "OpenAI" : "Gemini"}
            </label>
            <input className={`${small} w-56`} value={e.model} aria-label={`${e.provider} model`} onChange={(x) => setEngines(engines.map((y, j) => (j === i ? { ...y, model: x.target.value } : y)))} />
            <input
              className={`${small} w-36`}
              value={e.max}
              placeholder="max reservation $"
              aria-label={`${e.provider} maximum reservation in US dollars`}
              onChange={(x) => setEngines(engines.map((y, j) => (j === i ? { ...y, max: x.target.value } : y)))}
            />
            <span className="text-[11px] text-slate-500">empty = today&apos;s reservation, rounded up</span>
          </div>
        ))}
      </div>
      {gemini && (
        <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          <input type="checkbox" checked={accept} onChange={(x) => setAccept(x.target.checked)} className="mt-0.5" />
          <span>
            I accept that Gemini cannot be capped or report the searches it bills: each answer is reserved and charged at the assumed maximum, its bill can be higher or
            lower, and it is reconciled only when a Gemini bill is entered.
          </span>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={btn}
          disabled={pending}
          onClick={() =>
            run(() =>
              geoScheduleSave(siteId, {
                weekday,
                localTime: time,
                timezone: "Asia/Kolkata",
                windowHours: hours,
                engines: engines.filter((e) => e.on).map((e) => ({ provider: e.provider, model: e.model.trim(), maxReservationUsd: e.max.trim() ? Number(e.max) : null })),
                geminiLimitationAccepted: accept,
              })
            )
          }
        >
          {pending ? "Saving…" : current ? "Save as a new version" : "Save schedule"}
        </button>
        <span className="text-[11px] text-slate-500">Saving never sends anything and switches the schedule off until you enable it.</span>
        <Note result={result} />
      </div>
    </div>
  )
}

export function EnableSchedule({ siteId, schedule }: { siteId: string; schedule: ScheduleRow }) {
  const { pending, result, run } = useAction()
  const [ok, setOk] = useState(false)
  return (
    <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="mt-0.5" />
        <span>
          I approve version {schedule.version}: {schedule.scope.engines.map((e) => `${e.provider} ${e.model} (up to $${e.maxReservationUsd.toFixed(2)} reserved)`).join(" and ")}, {schedule.scope.questions.length}{" "}
          questions once each, every {WEEKDAYS[schedule.spec.weekday - 1]} at {schedule.spec.localTime} India time within a {schedule.spec.windowHours}-hour window, inside
          the monthly and per-run caps. This spends real money each week.
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btn} disabled={pending || !ok} onClick={() => run(() => geoScheduleEnable(siteId, schedule.version, schedule.scopeHash))}>
          {pending ? "Checking…" : "Enable weekly runs"}
        </button>
        <Note result={result} />
      </div>
    </div>
  )
}

export function DisableSchedule({ siteId }: { siteId: string }) {
  const { pending, result, run } = useAction()
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={ghost}
        disabled={pending}
        onClick={() => {
          const why = prompt("Why switch weekly runs off? (recorded)", "Paused by owner")
          if (why) run(() => geoScheduleDisable(siteId, why))
        }}
      >
        Switch off
      </button>
      <Note result={result} />
    </div>
  )
}

/* ── Run designation ───────────────────────────────────────────────────────────────────────── */

export function RunPurposeForm({ siteId, runId, purpose, window }: { siteId: string; runId: string; purpose: string | null; window: string | null }) {
  const { pending, result, run } = useAction()
  const [p, setP] = useState(purpose ?? "exploration")
  const [w, setW] = useState(window ?? "")
  const [note, setNote] = useState("")
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className={small} value={p} onChange={(e) => setP(e.target.value)} aria-label="Run purpose">
        {["baseline", "weekly", "smoke", "exploration"].map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
      {(p === "weekly" || p === "baseline") && <input className={`${small} w-32`} placeholder="week YYYY-MM-DD" value={w} onChange={(e) => setW(e.target.value)} aria-label="Observation week" />}
      <input className={`${small} w-64`} placeholder="Why (recorded)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Reason" />
      <button type="button" className={ghost} disabled={pending || !note.trim()} onClick={() => run(() => geoRunPurpose(siteId, runId, p, w, note))}>
        Set purpose
      </button>
      <Note result={result} />
    </div>
  )
}

/* ── Trends ────────────────────────────────────────────────────────────────────────────────── */

export function SnapshotButton({ siteId, hasEarlier }: { siteId: string; hasEarlier: boolean }) {
  const { pending, result, run } = useAction()
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={ghost}
        disabled={pending}
        onClick={() => {
          const why = hasEarlier ? prompt("Why recalculate? The earlier revision is kept.", "") : ""
          if (hasEarlier && !why) return
          run(() => geoTrendSnapshot(siteId, why ?? ""))
        }}
      >
        {hasEarlier ? "Freeze a new revision" : "Freeze this report"}
      </button>
      <Note result={result} />
    </div>
  )
}

/* ── Accuracy checks ───────────────────────────────────────────────────────────────────────── */

export function CreateValidation({ siteId, base, runs }: { siteId: string; base: string; runs: Array<{ id: string; label: string }> }) {
  const router = useRouter()
  const { pending, result, run } = useAction()
  const [chosen, setChosen] = useState<string[]>([])
  if (!runs.length) return <p className="text-xs text-slate-500">No fresh weekly observation yet. The check starts after the first scheduled week.</p>
  return (
    <div className="space-y-2">
      {runs.map((r) => (
        <label key={r.id} className="flex items-center gap-2 text-xs text-slate-800">
          <input type="checkbox" checked={chosen.includes(r.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, r.id] : chosen.filter((x) => x !== r.id))} />
          {r.label}
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={btn}
          disabled={pending || !chosen.length}
          onClick={() => run(() => geoValidationCreate(siteId, chosen), (r) => r && "id" in r && r.id && router.push(`${base}/geo/accuracy?set=${r.id}`))}
        >
          Create the check
        </button>
        <Note result={result} />
      </div>
    </div>
  )
}

const VERDICTS: Record<string, Array<[string, string]>> = {
  mention: [
    ["correct", "Correct"],
    ["garbled", "Garbled name"],
    ["ambiguous", "Ambiguous identity"],
    ["irrelevant", "Irrelevant category"],
    ["not_entity", "Not an entity"],
  ],
  page: [
    ["correct", "Correct page"],
    ["wrong_page", "Wrong page"],
    ["should_be_new", "Should be a new page"],
  ],
}

export function LabelItem({ siteId, setId, itemKey, kind, current, disabled }: { siteId: string; setId: string; itemKey: string; kind: "mention" | "page"; current: string | null; disabled: boolean }) {
  const { pending, result, run } = useAction()
  const [v, setV] = useState(current ?? "")
  const [value, setValue] = useState("")
  const [note, setNote] = useState("")
  const needsValue = (kind === "page" && v === "wrong_page") || (kind === "mention" && v === "garbled")
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className={small} value={v} disabled={disabled} onChange={(e) => setV(e.target.value)} aria-label="Verdict">
        <option value="">Label…</option>
        {VERDICTS[kind].map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
      {needsValue && (
        <input className={`${small} w-56`} value={value} disabled={disabled} placeholder={kind === "page" ? "the right page URL" : "the right name"} onChange={(e) => setValue(e.target.value)} />
      )}
      <input className={`${small} w-48`} value={note} disabled={disabled} placeholder="note (optional)" onChange={(e) => setNote(e.target.value)} />
      <button type="button" className={ghost} disabled={pending || disabled || !v} onClick={() => run(() => geoValidationLabel(siteId, setId, itemKey, v, value, note))}>
        Save
      </button>
      <Note result={result} />
    </div>
  )
}

export function AddMissed({ siteId, setId, itemKey, disabled }: { siteId: string; setId: string; itemKey: string; disabled: boolean }) {
  const { pending, result, run } = useAction()
  const [name, setName] = useState("")
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input className={`${small} w-56`} value={name} disabled={disabled} placeholder="a brand the rules missed" onChange={(e) => setName(e.target.value)} />
      <button type="button" className={ghost} disabled={pending || disabled || !name.trim()} onClick={() => run(() => geoValidationLabel(siteId, setId, itemKey, "missed", name, ""), () => setName(""))}>
        Add missed brand
      </button>
      <Note result={result} />
    </div>
  )
}

export function CloseValidation({ siteId, setId }: { siteId: string; setId: string }) {
  const { pending, result, run } = useAction()
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={btn}
        disabled={pending}
        onClick={() => {
          if (confirm("Close this check? Its labels are frozen and become the holdout for judging the next rules version.")) run(() => geoValidationClose(siteId, setId))
        }}
      >
        Close and freeze
      </button>
      <Note result={result} />
    </div>
  )
}
