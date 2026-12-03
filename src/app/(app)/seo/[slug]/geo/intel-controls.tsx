"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { btn, ghost } from "../../controls"
import {
  geoAiPreview,
  geoAiSettings,
  geoAiStart,
  geoAnalyse,
  geoApproveSnapshot,
  geoCompetitorStatus,
  geoDecideOpportunity,
  geoDiscovered,
  geoGenerateOpportunities,
  geoImportCatalogue,
  geoReviewClaim,
  geoSaveCompetitor,
  geoSaveFact,
  geoSourceLabel,
} from "./intel-actions"
import { AFFILIATION_LABEL, CATEGORY_LABEL, SOURCE_LABEL } from "./intel-labels"
import type { AiPreview, AiSettings, CompetitorRow, FactRow, ScopeRun } from "./intel-types"

/** Stage 3 controls. Every one is a person's decision or a free analysis of stored answers — none calls an AI provider. */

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

export function AnalyseButton({ siteId }: { siteId: string }) {
  const { pending, result, run } = useAction()
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={btn} disabled={pending} onClick={() => run(() => geoAnalyse(siteId))}>
        {pending ? "Analysing…" : "Analyse stored answers"}
      </button>
      <span className="text-[11px] text-slate-500">Free — reads the answers already stored. No AI provider is called.</span>
      <Note result={result} />
    </div>
  )
}

export function GenerateButton({ siteId }: { siteId: string }) {
  const { pending, result, run } = useAction()
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={btn} disabled={pending} onClick={() => run(() => geoGenerateOpportunities(siteId))}>
        {pending ? "Working…" : "Find opportunities"}
      </button>
      <span className="text-[11px] text-slate-500">From the latest analysis and the site&apos;s page list. Decided tasks are not changed. Nothing is published.</span>
      <Note result={result} />
    </div>
  )
}

/* ── Competitors ──────────────────────────────────────────────────────────────────────────── */

export function CompetitorForm({ siteId, c, onDone }: { siteId: string; c?: CompetitorRow & { evidence?: string | null }; onDone?: () => void }) {
  const { pending, result, run } = useAction()
  const [f, setF] = useState({
    name: c?.name ?? "",
    category: c?.category ?? "",
    domains: (c?.domains ?? []).join(", "),
    aliases: (c?.aliases ?? []).join(", "),
    evidence: c?.evidence ?? "",
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <form
      className="grid gap-2 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => geoSaveCompetitor(siteId, { id: c?.id, ...f }), (r) => r && !r.error && !c && setF({ name: "", category: "", domains: "", aliases: "", evidence: "" }))
        onDone?.()
      }}
    >
      <label className="block">
        <span className={label}>Name</span>
        <input className={box} value={f.name} onChange={set("name")} required maxLength={120} />
      </label>
      <label className="block">
        <span className={label}>Category</span>
        <select className={box} value={f.category} onChange={set("category")}>
          <option value="">Not set</option>
          {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className={label}>Own website(s)</span>
        <input className={`${box} font-mono`} value={f.domains} onChange={set("domains")} placeholder="brand.com — verified, never a marketplace listing" />
      </label>
      <label className="block">
        <span className={label}>Other names</span>
        <input className={box} value={f.aliases} onChange={set("aliases")} placeholder="comma separated" />
      </label>
      <label className="block sm:col-span-2">
        <span className={label}>Evidence / notes</span>
        <textarea className={box} rows={2} value={f.evidence} onChange={set("evidence")} placeholder="What you checked: its own site, what it sells, where it is based" />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="submit" className={btn} disabled={pending || f.name.trim().length < 2}>
          {pending ? "Saving…" : c ? "Save" : "Add to verify"}
        </button>
        <Note result={result} />
      </div>
    </form>
  )
}

export function CompetitorStatus({ siteId, id, status }: { siteId: string; id: string; status: string }) {
  const { pending, result, run } = useAction()
  const [to, setTo] = useState(status === "active" ? "inactive" : "active")
  const [note, setNote] = useState("")
  const hint = to === "active" ? "How was it verified? (own website, what it sells)" : to === "rejected" ? "Why? (not a brand, unrelated…)" : "Note (optional)"
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className={small} value={to} onChange={(e) => setTo(e.target.value)} aria-label="New status">
        {status !== "active" && <option value="active">Approve — measure it</option>}
        {status !== "to_verify" && <option value="to_verify">Back to verify</option>}
        {status !== "inactive" && <option value="inactive">Stop measuring</option>}
        {status !== "rejected" && <option value="rejected">Reject</option>}
      </select>
      <input className={`${small} min-w-[240px] flex-1`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={hint} />
      <button type="button" className={ghost} disabled={pending} onClick={() => run(() => geoCompetitorStatus(siteId, id, to, note), (r) => r && !r.error && setNote(""))}>
        {pending ? "…" : "Apply"}
      </button>
      <Note result={result} />
    </div>
  )
}

export function DiscoveredActions({ siteId, name, marketplace, suggested }: { siteId: string; name: string; marketplace: boolean; suggested?: string | null }) {
  const { pending, result, run } = useAction()
  /* The suggested kind pre-fills the category; the person can change it before adding. */
  const [category, setCategory] = useState(marketplace ? "marketplace" : (suggested ?? ""))
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className={small} value={category} onChange={(e) => setCategory(e.target.value)} aria-label={`Category for ${name}`}>
        <option value="">Category…</option>
        {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <button type="button" className={ghost} disabled={pending} onClick={() => run(() => geoDiscovered(siteId, name, "candidate", undefined, category || undefined))}>
        Add to verify
      </button>
      <button
        type="button"
        className="text-xs font-semibold text-slate-500 hover:text-rose-700"
        disabled={pending}
        onClick={() => {
          const why = prompt(`Why is “${name}” not a brand to track?`, marketplace ? "Marketplace, not a brand" : "Not a brand")
          if (why) run(() => geoDiscovered(siteId, name, "reject", why))
        }}
      >
        Not a brand
      </button>
      <Note result={result} />
    </div>
  )
}

/* ── Sources ──────────────────────────────────────────────────────────────────────────────── */

/**
 * Kind of website and who it belongs to, set by a person. The first label is a decision; changing a
 * label a person already set needs a reason (kept in the history). "Independent" is never offered for
 * an owned website, marketplace, competitor, navigation link or same-name organisation.
 */
export function SourceLabelSelect({ siteId, host, value, set, affiliation, affiliationSet }: { siteId: string; host: string; value: string; set: boolean; affiliation?: string; affiliationSet?: boolean }) {
  const { pending, result, run } = useAction()
  const [kind, setKind] = useState(value)
  const [aff, setAff] = useState(affiliationSet ? (affiliation ?? "") : "")
  const [why, setWhy] = useState("")
  const changed = kind !== value || (aff || "") !== (affiliationSet ? (affiliation ?? "") : "")
  const needsWhy = set && changed
  const noIndependent = ["owned", "marketplace", "competitor", "name_clash", "navigation"].includes(kind)
  return (
    <span className="inline-flex flex-col gap-1">
      <span className="inline-flex flex-wrap items-center gap-1">
        <select
          className={`${small} ${set ? "" : "italic text-slate-500"}`}
          value={kind}
          disabled={pending}
          title={set ? "Set by a person" : "Suggested by rule — choose to confirm"}
          onChange={(e) => setKind(e.target.value)}
          aria-label={`Kind of website for ${host}`}
        >
          {Object.entries(SOURCE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
              {!set && k === value ? " (suggested)" : ""}
            </option>
          ))}
        </select>
        <select className={`${small} ${affiliationSet ? "" : "italic text-slate-500"}`} value={aff} disabled={pending} onChange={(e) => setAff(e.target.value)} aria-label={`Who ${host} belongs to`} title="Who it belongs to">
          <option value="">{affiliationSet ? "—" : `${AFFILIATION_LABEL[affiliation ?? "unknown"] ?? affiliation} (implied)`}</option>
          {Object.entries(AFFILIATION_LABEL)
            .filter(([k]) => !(k === "independent" && noIndependent))
            .map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
        </select>
        {(changed || !set) && (
          <button type="button" className={ghost} disabled={pending || (needsWhy && !why.trim())} onClick={() => run(() => geoSourceLabel(siteId, host, kind, why, aff || undefined))}>
            {set ? "Save" : "Confirm"}
          </button>
        )}
      </span>
      {needsWhy && <input className={small} placeholder="Why it changes (kept in the history)" value={why} onChange={(e) => setWhy(e.target.value)} aria-label="Reason for the change" />}
      {result?.error && <Note result={result} />}
    </span>
  )
}

/* ── Facts and claims ─────────────────────────────────────────────────────────────────────── */

const FACT_TYPES = ["history", "identity", "location", "availability", "product", "shipping", "certification", "person", "corporate"]

export function FactForm({ siteId, fact }: { siteId: string; fact?: FactRow }) {
  const { pending, result, run } = useAction()
  const [f, setF] = useState({
    key: fact?.key ?? "",
    type: fact?.type ?? "certification",
    label: fact?.label ?? "",
    value: fact?.value ?? "",
    scope: fact?.scope ?? "",
    keywords: (fact?.keywords ?? []).join(", "),
    status: fact?.status ?? "needs_evidence",
    sourceUrl: fact?.sourceUrl ?? "",
    sourceNote: fact?.sourceNote ?? "",
    asOf: fact?.asOf ?? "",
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <form
      className="grid gap-2 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => geoSaveFact(siteId, { ...f, status: f.status as FactRow["status"], asOf: f.asOf || null }))
      }}
    >
      <label className="block">
        <span className={label}>Key</span>
        <input className={`${box} font-mono`} value={f.key} onChange={set("key")} readOnly={!!fact} placeholder="certification.gmp" required />
      </label>
      <label className="block">
        <span className={label}>Kind</span>
        <select className={box} value={f.type} onChange={set("type")}>
          {FACT_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className={label}>Status</span>
        <select className={box} value={f.status} onChange={set("status")}>
          <option value="verified">Verified</option>
          <option value="needs_evidence">Needs evidence</option>
          <option value="retired">Retired</option>
        </select>
      </label>
      <label className="block">
        <span className={label}>Label</span>
        <input className={box} value={f.label} onChange={set("label")} required />
      </label>
      <label className="block">
        <span className={label}>Value</span>
        <input className={box} value={f.value} onChange={set("value")} required placeholder="e.g. 7, 2026-03-27, in_development, yes / no" />
      </label>
      <label className="block">
        <span className={label}>As of</span>
        <input type="date" className={box} value={f.asOf} onChange={set("asOf")} />
      </label>
      <label className="block">
        <span className={label}>Scope</span>
        <input className={box} value={f.scope} onChange={set("scope")} placeholder="What it covers — and what it does not" />
      </label>
      <label className="block">
        <span className={label}>Words that point at it</span>
        <input className={box} value={f.keywords} onChange={set("keywords")} placeholder="comma separated" />
      </label>
      <label className="block">
        <span className={label}>Source link</span>
        <input className={box} value={f.sourceUrl} onChange={set("sourceUrl")} placeholder="https://… (document, page)" />
      </label>
      <label className="block sm:col-span-3">
        <span className={label}>Source note</span>
        <input className={box} value={f.sourceNote} onChange={set("sourceNote")} placeholder="Where this comes from — a verified fact needs a link or a note" />
      </label>
      <div className="flex items-center gap-3 sm:col-span-3">
        <button type="submit" className={btn} disabled={pending}>
          {pending ? "Saving…" : fact ? "Save fact" : "Add fact"}
        </button>
        <Note result={result} />
      </div>
    </form>
  )
}

export function FactsToolbar({ siteId, changed }: { siteId: string; changed: boolean }) {
  const { pending, result, run } = useAction()
  const [note, setNote] = useState("")
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={ghost} disabled={pending} onClick={() => run(() => geoImportCatalogue(siteId))}>
          Refresh products from the live catalogue
        </button>
        <span className="text-[11px] text-slate-500">Reads pranajiva.in&apos;s own product feed (no other website).</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${small} min-w-[260px] flex-1`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for this snapshot (optional)" />
        <button
          type="button"
          className={btn}
          disabled={pending || !changed}
          onClick={() => {
            if (confirm("Approve these facts as a frozen snapshot? Claims are judged against it, and it cannot be edited afterwards."))
              run(() => geoApproveSnapshot(siteId, note), (r) => r && !r.error && setNote(""))
          }}
        >
          {changed ? "Approve snapshot" : "Snapshot is up to date"}
        </button>
      </div>
      <Note result={result} />
    </div>
  )
}

export function ClaimReview({ siteId, claimId }: { siteId: string; claimId: string }) {
  const { pending, result, run } = useAction()
  const [verdict, setVerdict] = useState("conflict")
  const [why, setWhy] = useState("")
  const [url, setUrl] = useState("")
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className={small} value={verdict} onChange={(e) => setVerdict(e.target.value)} aria-label="Your verdict">
        <option value="conflict">Wrong (conflicts)</option>
        <option value="consistent">Correct</option>
        <option value="not_a_claim">Not a claim about PranaJiva</option>
      </select>
      <input className={`${small} min-w-[220px] flex-1`} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why (required)" />
      <input className={`${small} w-48`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Evidence link (optional)" />
      <button type="button" className={ghost} disabled={pending || !why.trim()} onClick={() => run(() => geoReviewClaim(siteId, claimId, verdict, why, url || undefined), (r) => r && !r.error && setWhy(""))}>
        {pending ? "…" : "Save review"}
      </button>
      <Note result={result} />
    </div>
  )
}

/* ── Opportunities ────────────────────────────────────────────────────────────────────────── */

export function OppDecide({ siteId, id, status }: { siteId: string; id: string; status: string }) {
  const { pending, result, run } = useAction()
  const [note, setNote] = useState("")
  const act = (s: string) => run(() => geoDecideOpportunity(siteId, id, s, note), (r) => r && !r.error && setNote(""))
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input className={`${small} min-w-[220px] flex-1`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (needed to reject or defer)" />
      {status !== "approved" && (
        <button type="button" className={btn} disabled={pending} onClick={() => act("approved")}>
          Approve
        </button>
      )}
      {status !== "deferred" && (
        <button type="button" className={ghost} disabled={pending} onClick={() => act("deferred")}>
          Defer
        </button>
      )}
      {status !== "rejected" && (
        <button type="button" className={ghost} disabled={pending} onClick={() => act("rejected")}>
          Reject
        </button>
      )}
      {status !== "proposed" && (
        <button type="button" className="text-xs font-semibold text-slate-500 hover:text-slate-800" disabled={pending} onClick={() => act("proposed")}>
          Reopen
        </button>
      )}
      <Note result={result} />
    </div>
  )
}

/* ── Optional AI extraction ───────────────────────────────────────────────────────────────── */

export function AiSettingsForm({ siteId, value, siteMonthlyCap }: { siteId: string; value: AiSettings; siteMonthlyCap: number }) {
  const { pending, result, run } = useAction()
  const [f, setF] = useState({ enabled: value.enabled, model: value.model, monthlyCapUsd: String(value.monthlyCapUsd), runCapUsd: String(value.runCapUsd), maxOutputTokens: String(value.maxOutputTokens) })
  return (
    <form
      className="grid gap-2 sm:grid-cols-5 sm:items-end"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => geoAiSettings(siteId, { enabled: f.enabled, provider: "openai", model: f.model, monthlyCapUsd: Number(f.monthlyCapUsd), runCapUsd: Number(f.runCapUsd), maxOutputTokens: Number(f.maxOutputTokens) }))
      }}
    >
      <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 sm:col-span-5">
        <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} />
        Allow AI extraction (paid; each extraction is still previewed and confirmed)
      </label>
      <label className="block">
        <span className={label}>Model (OpenAI)</span>
        <input className={`${box} font-mono`} value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} />
      </label>
      <label className="block">
        <span className={label}>Monthly cap, $</span>
        <input className={box} inputMode="decimal" value={f.monthlyCapUsd} onChange={(e) => setF({ ...f, monthlyCapUsd: e.target.value })} />
      </label>
      <label className="block">
        <span className={label}>Per extraction, $</span>
        <input className={box} inputMode="decimal" value={f.runCapUsd} onChange={(e) => setF({ ...f, runCapUsd: e.target.value })} />
      </label>
      <label className="block">
        <span className={label}>Output tokens / answer</span>
        <input className={box} inputMode="numeric" value={f.maxOutputTokens} onChange={(e) => setF({ ...f, maxOutputTokens: e.target.value })} />
      </label>
      <button type="submit" className={btn} disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </button>
      <p className="text-[11px] text-slate-500 sm:col-span-5">
        Counts inside the GEO monthly cap (${siteMonthlyCap.toFixed(2)}) together with benchmark runs. Uses the price saved for openai:{f.model || "…"}.
      </p>
      <div className="sm:col-span-5">
        <Note result={result} />
      </div>
    </form>
  )
}

const newToken = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `00000000-0000-4000-8000-${String(Date.now()).padStart(12, "0").slice(-12)}`

export function AiExtractPanel({ siteId, runs }: { siteId: string; runs: ScopeRun[] }) {
  const { pending, result, run } = useAction()
  const [runId, setRunId] = useState(runs[0]?.runId ?? "")
  const [preview, setPreview] = useState<AiPreview | null>(null)
  const [tok, setTok] = useState("")
  const [err, setErr] = useState<string | null>(null)
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={small}
          value={runId}
          onChange={(e) => {
            setRunId(e.target.value)
            setPreview(null)
          }}
          aria-label="Run to extract"
        >
          {runs.map((r) => (
            <option key={r.runId} value={r.runId}>
              {r.label} · {r.answers} answers
            </option>
          ))}
        </select>
        <button
          type="button"
          className={ghost}
          disabled={pending || !runId}
          onClick={() =>
            run(async () => {
              const r = await geoAiPreview(siteId, runId)
              setErr(r.error ?? null)
              setPreview(r.preview ?? null)
              setTok(newToken())
              return null
            })
          }
        >
          Preview AI extraction
        </button>
      </div>
      {err && <p className="text-xs text-rose-700">{err}</p>}
      {preview && (
        <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-xs">
          <p>
            {preview.answers} stored answers · {preview.model} · at most <b>${preview.maxCost.toFixed(4)}</b> (per-extraction cap ${preview.caps.run.toFixed(2)}; AI held this month $
            {preview.held.extractionMonth.toFixed(4)} of ${preview.caps.month.toFixed(2)}; all GEO held ${preview.held.siteMonth.toFixed(4)} of ${preview.caps.siteMonth.toFixed(2)})
          </p>
          {preview.blockers.map((b) => (
            <p key={b} className="text-rose-700">
              {b}
            </p>
          ))}
          {preview.ok && (
            <button
              type="button"
              className={btn}
              disabled={pending}
              onClick={() => {
                if (confirm(`Send ${preview.answers} stored answers to ${preview.model} for extraction, for at most $${preview.maxCost.toFixed(4)}?`))
                  run(() => geoAiStart(siteId, runId, tok, preview.maxCost), (r) => r && !r.error && setPreview(null))
              }}
            >
              Confirm — up to ${preview.maxCost.toFixed(4)}
            </button>
          )}
        </div>
      )}
      <Note result={result} />
    </div>
  )
}
