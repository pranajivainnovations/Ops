"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { btn, ghost } from "../../controls"
import { AFFILIATION_LABEL, SOURCE_LABEL } from "./intel-labels"
import {
  geoAddConnected,
  geoCheckPresence,
  geoCorrectPresence,
  geoCreatePresence,
  geoPresenceCsvExport,
  geoPresenceCsvImport,
  geoPresenceCsvPreview,
  geoPresenceStatus,
  geoUpdatePresence,
} from "./presence-actions"
import { ACCESS_LABEL, CHANNEL_LABEL, DISCLOSURE_LABEL, FIELD_LABEL, KIND_LABEL, LINKS_LABEL, RESULT_LABEL, STATUS_LABEL } from "./presence-labels"
import type { Comparison, CsvPreview, Presence } from "./presence-types"

/**
 * Sprint 5B controls. Each is a person recording what they saw or decided. None fetches an external
 * page, edits a listing or profile, or contacts anyone.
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

function Select({ value, onChange, options, label, blank }: { value: string; onChange: (v: string) => void; options: Record<string, string>; label: string; blank?: string }) {
  return (
    <label className="block">
      <span className={lab}>{label}</span>
      <select className={box} value={value} onChange={(e) => onChange(e.target.value)}>
        {blank !== undefined && <option value="">{blank}</option>}
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  )
}

function Field({ label, value, onChange, placeholder, type = "text" }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <label className="block">
      <span className={lab}>{label}</span>
      <input className={box} type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

/* ── Add an entry ─────────────────────────────────────────────────────────────────────────────── */

export function PresenceForm({ siteId, base, initial }: { siteId: string; base: string; initial?: Record<string, string> }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Res>(null)
  const [f, setF] = useState({ channel: "", url: "", entityId: "", displayName: "", kind: "", sourceType: "", affiliation: "", disclosure: "unknown", linksToSite: "unknown", topics: "", publishedOn: "", note: "", confirmOwned: false, ...(initial ?? {}) })
  const set = (k: keyof typeof f) => (v: string | boolean) => setF((x) => ({ ...x, [k]: v }))
  const submit = () =>
    start(async () => {
      const r = await geoCreatePresence(siteId, {
        ...Object.fromEntries(Object.entries(f).filter(([, v]) => v !== "" && v !== false)),
        confirmOwned: f.affiliation === "owned" ? f.confirmOwned : undefined,
      })
      setResult(r)
      /* Its own navigation, after the save has finished (not raced by a refresh). */
      if (r.id) router.push(`${base}/geo/sources/presence/${r.id}`)
    })
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Public address" value={f.url} onChange={set("url")} placeholder="https://www.amazon.in/dp/… or https://www.instagram.com/…" />
        <Field label="Or the platform id (with a channel)" value={f.entityId} onChange={set("entityId")} placeholder="e.g. a Google Business Profile id" />
        <Select label="Channel" value={f.channel} onChange={set("channel")} options={CHANNEL_LABEL} blank="Work it out from the address" />
        <Field label="Name as shown on the page" value={f.displayName} onChange={set("displayName")} />
        <Select label="What it is" value={f.kind} onChange={set("kind")} options={KIND_LABEL} blank="Suggest from the channel" />
        <Select label="Kind of source" value={f.sourceType} onChange={set("sourceType")} options={SOURCE_LABEL} blank="Suggest from the channel" />
        <Select label="Who it belongs to" value={f.affiliation} onChange={set("affiliation")} options={AFFILIATION_LABEL} blank="Suggest (official only for approved domains and connected accounts)" />
        <Select label="Sponsored, affiliate or gifted?" value={f.disclosure} onChange={set("disclosure")} options={DISCLOSURE_LABEL} />
        <Select label="Links to pranajiva.in?" value={f.linksToSite} onChange={set("linksToSite")} options={LINKS_LABEL} />
        <Field label="Topics (question keys, Research topic keys, 'founder')" value={f.topics} onChange={set("topics")} placeholder="PJ-17, ritual" />
        <Field label="Published on (if the page says)" value={f.publishedOn} onChange={set("publishedOn")} type="date" />
        <Field label="Note" value={f.note} onChange={set("note")} />
      </div>
      {f.affiliation === "owned" && (
        <label className="flex items-start gap-2 text-xs text-slate-700">
          <input type="checkbox" checked={f.confirmOwned} onChange={(e) => set("confirmOwned")(e.target.checked)} />
          <span>I confirm this account is PranaJiva&apos;s own. (Approved domains and connected accounts are recognised without this; anything else needs it, with a note saying how you know.)</span>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btn} disabled={pending || !f.displayName.trim() || (!f.url.trim() && !f.entityId.trim())} onClick={submit}>
          {pending ? "Adding…" : "Add to the register"}
        </button>
        <Note result={result} />
      </div>
      <p className="text-[11px] text-slate-500">
        Nothing is fetched from the address: record what you see in a check on the next screen. Every entry starts as proposed; a name or address that carries PranaJiva&apos;s name but is not an approved domain or a connected account is held for review.
      </p>
    </div>
  )
}

export function AddConnected({ siteId, accountId, label }: { siteId: string; accountId: string; label: string }) {
  const { pending, result, run } = useAction()
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className={ghost} disabled={pending} onClick={() => run(() => geoAddConnected(siteId, accountId))}>
        Add {label} as official
      </button>
      <Note result={result} />
    </span>
  )
}

/* ── Check, correct, status, details ──────────────────────────────────────────────────────────── */

export function CheckForm({ siteId, presence, products }: { siteId: string; presence: Presence; products: Array<{ key: string; label: string }> }) {
  const { pending, result, run } = useAction()
  const [f, setF] = useState({ access: "public", evidenceUrl: presence.url ?? "", excerpt: "", checkedAt: "", productFactKey: "", linksToSite: "", note: "" })
  const [id, setId] = useState<Record<string, string>>({})
  const listing = presence.kind === "listing"
  const fields = listing ? ["title", "seller", "sku", "price", "availability", "claims"] : ["name", "handle", "website", "bio", "claims"]
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="What you found" value={f.access} onChange={(v) => setF({ ...f, access: v })} options={ACCESS_LABEL} />
        <Field label="Checked on (blank = now)" value={f.checkedAt} onChange={(v) => setF({ ...f, checkedAt: v })} type="date" />
        <Field label="Evidence — the page address, or a link to your screenshot" value={f.evidenceUrl} onChange={(v) => setF({ ...f, evidenceUrl: v })} />
        <Select label="Links to pranajiva.in?" value={f.linksToSite} onChange={(v) => setF({ ...f, linksToSite: v })} options={LINKS_LABEL} blank="Leave as it is" />
      </div>
      <label className="block">
        <span className={lab}>Short relevant excerpt (as text)</span>
        <textarea className={box} rows={2} maxLength={1000} value={f.excerpt} onChange={(e) => setF({ ...f, excerpt: e.target.value })} />
      </label>
      <fieldset className="space-y-2 rounded-lg border border-slate-200 p-3">
        <legend className={`${lab} px-1`}>What the page states (only what you saw)</legend>
        {listing && products.length > 0 && (
          <Select label="Compare with this product (approved fact snapshot)" value={f.productFactKey} onChange={(v) => setF({ ...f, productFactKey: v })} options={Object.fromEntries(products.map((p) => [p.key, p.label]))} blank="No product" />
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {fields.map((k) => (
            <Field key={k} label={FIELD_LABEL[k] ?? k} value={id[k] ?? ""} onChange={(v) => setId({ ...id, [k]: v })} />
          ))}
        </div>
      </fieldset>
      <Field label="Note" value={f.note} onChange={(v) => setF({ ...f, note: v })} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={btn}
          disabled={pending}
          onClick={() =>
            run(() =>
              geoCheckPresence(siteId, presence.id, {
                access: f.access,
                evidenceUrl: f.evidenceUrl || undefined,
                excerpt: f.excerpt || undefined,
                checkedAt: f.checkedAt ? new Date(`${f.checkedAt}T12:00:00`).toISOString() : undefined,
                productFactKey: f.productFactKey || undefined,
                linksToSite: f.linksToSite || undefined,
                note: f.note || undefined,
                identity: Object.fromEntries(Object.entries(id).filter(([, v]) => v.trim())),
              })
            )
          }
        >
          {pending ? "Recording…" : "Record this check"}
        </button>
        <Note result={result} />
      </div>
      <p className="text-[11px] text-slate-500">A page that needs a login or is blocked stays unverified — it is never recorded as missing. Certification, organic, lab-tested or clinical claims are always for review.</p>
    </div>
  )
}

export function CorrectForm({ siteId, presenceId, comparison }: { siteId: string; presenceId: string; comparison: Comparison[] }) {
  const { pending, result, run } = useAction()
  const [f, setF] = useState({ field: comparison[0]?.field ?? "", result: "channel_variation", note: "", evidenceUrl: "" })
  if (!comparison.length) return null
  return (
    <div className="flex flex-wrap items-end gap-2">
      <select className={small} value={f.field} onChange={(e) => setF({ ...f, field: e.target.value })} aria-label="Field">
        {comparison.map((c) => (
          <option key={c.field} value={c.field}>
            {FIELD_LABEL[c.field] ?? c.field}
          </option>
        ))}
      </select>
      <select className={small} value={f.result} onChange={(e) => setF({ ...f, result: e.target.value })} aria-label="Result">
        {Object.entries(RESULT_LABEL).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <input className={small} placeholder="Why (required)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} aria-label="Reason" />
      <input className={small} placeholder="Evidence link (optional)" value={f.evidenceUrl} onChange={(e) => setF({ ...f, evidenceUrl: e.target.value })} aria-label="Evidence link" />
      <button type="button" className={ghost} disabled={pending || !f.note.trim()} onClick={() => run(() => geoCorrectPresence(siteId, presenceId, { ...f, evidenceUrl: f.evidenceUrl || undefined }))}>
        Record decision
      </button>
      <Note result={result} />
    </div>
  )
}

export function StatusForm({ siteId, presence }: { siteId: string; presence: Presence }) {
  const { pending, result, run } = useAction()
  const [status, setStatus] = useState("")
  const [note, setNote] = useState("")
  return (
    <div className="flex flex-wrap items-end gap-2">
      <select className={small} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="New status">
        <option value="">Change status…</option>
        {Object.entries(STATUS_LABEL)
          .filter(([k]) => k !== presence.status)
          .map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
      </select>
      <input className={small} placeholder={status === "verified" ? "What you confirmed (needed for a look-alike)" : "Why"} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Reason" />
      <button type="button" className={ghost} disabled={pending || !status} onClick={() => run(() => geoPresenceStatus(siteId, presence.id, status, note))}>
        Save
      </button>
      <Note result={result} />
    </div>
  )
}

export function EditPresence({ siteId, presence }: { siteId: string; presence: Presence }) {
  const { pending, result, run } = useAction()
  const [f, setF] = useState({
    displayName: presence.displayName,
    kind: presence.kind,
    sourceType: presence.sourceType,
    affiliation: presence.affiliation,
    disclosure: presence.disclosure,
    linksToSite: presence.linksToSite,
    topics: presence.topics.join(", "),
    publishedOn: presence.publishedOn ?? "",
    note: presence.note ?? "",
    reason: "",
    confirmOwned: false,
  })
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name as shown" value={f.displayName} onChange={set("displayName")} />
        <Select label="What it is" value={f.kind} onChange={set("kind")} options={KIND_LABEL} />
        <Select label="Kind of source" value={f.sourceType} onChange={set("sourceType")} options={SOURCE_LABEL} />
        <Select label="Who it belongs to" value={f.affiliation} onChange={set("affiliation")} options={AFFILIATION_LABEL} />
        <Select label="Sponsored, affiliate or gifted?" value={f.disclosure} onChange={set("disclosure")} options={DISCLOSURE_LABEL} />
        <Select label="Links to pranajiva.in?" value={f.linksToSite} onChange={set("linksToSite")} options={LINKS_LABEL} />
        <Field label="Topics" value={f.topics} onChange={set("topics")} />
        <Field label="Published on" value={f.publishedOn} onChange={set("publishedOn")} type="date" />
        <Field label="Note" value={f.note} onChange={set("note")} />
        <Field label="Why it changes (needed for kind or who it belongs to)" value={f.reason} onChange={set("reason")} />
      </div>
      {f.affiliation === "owned" && presence.affiliation !== "owned" && (
        <label className="flex items-start gap-2 text-xs text-slate-700">
          <input type="checkbox" checked={f.confirmOwned} onChange={(e) => setF((x) => ({ ...x, confirmOwned: e.target.checked }))} />
          <span>I confirm this is PranaJiva&apos;s own account.</span>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={ghost} disabled={pending} onClick={() => run(() => geoUpdatePresence(siteId, presence.id, { ...f, publishedOn: f.publishedOn || null, confirmOwned: f.confirmOwned || undefined }))}>
          Save details
        </button>
        <Note result={result} />
      </div>
    </div>
  )
}

/* ── CSV ─────────────────────────────────────────────────────────────────────────────────────── */

export function CsvImport({ siteId }: { siteId: string }) {
  const { pending, result, run } = useAction()
  const [csv, setCsv] = useState("")
  const [preview, setPreview] = useState<CsvPreview | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, start] = useTransition()
  const load = (file: File | undefined) => {
    if (!file) return
    if (file.size > 500_000) return setErr("The file is too large (500 KB at most).")
    void file.text().then((t) => {
      setCsv(t)
      setPreview(null)
    })
  }
  return (
    <div className="space-y-3">
      <p className="text-[11px] text-slate-500">
        Columns: channel, url, entity_id, display_name, kind, source_type, affiliation, disclosure, links_to_site, topics, published_on, note. The preview adds nothing; duplicates (in the register or the file) and errors are skipped; official accounts are added one at a time, not by import.
      </p>
      <input type="file" accept=".csv,text/csv" onChange={(e) => load(e.target.files?.[0])} className="text-xs" aria-label="CSV file" />
      <textarea className={box} rows={4} value={csv} onChange={(e) => (setCsv(e.target.value), setPreview(null))} placeholder="…or paste the CSV here" aria-label="CSV text" />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={ghost}
          disabled={busy || !csv.trim()}
          onClick={() =>
            start(async () => {
              const r = await geoPresenceCsvPreview(siteId, csv)
              setErr(r.error ?? null)
              setPreview(r.data ?? null)
            })
          }
        >
          Preview
        </button>
        {preview && preview.counts.add > 0 && (
          <button type="button" className={btn} disabled={pending} onClick={() => run(() => geoPresenceCsvImport(siteId, csv, preview.digest), (r) => r && !r.error && setPreview(null))}>
            Add {preview.counts.add} as proposed
          </button>
        )}
        {err && <span className="text-xs text-rose-700">{err}</span>}
        <Note result={result} />
      </div>
      {preview && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-1 pr-3">Line</th>
                <th className="py-1 pr-3">Result</th>
                <th className="py-1 pr-3">Name</th>
                <th className="py-1 pr-3">Identity</th>
                <th className="py-1 pr-3">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-top">
              {preview.rows.map((r) => (
                <tr key={r.line}>
                  <td className="py-1 pr-3 tabular-nums">{r.line}</td>
                  <td className={`py-1 pr-3 font-semibold ${r.action === "add" ? "text-emerald-700" : r.action === "error" ? "text-rose-700" : "text-slate-500"}`}>{r.action === "add" ? (r.status === "needs_review" ? "add — held for review" : "add") : r.action}</td>
                  <td className="py-1 pr-3">{r.displayName}</td>
                  <td className="py-1 pr-3 text-[11px] text-slate-500">{r.identityKey ?? "—"}</td>
                  <td className="py-1 pr-3 text-[11px]">{r.message ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function CsvExport({ siteId }: { siteId: string }) {
  const [pending, start] = useTransition()
  const [err, setErr] = useState<string | null>(null)
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        className={ghost}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await geoPresenceCsvExport(siteId)
            if (r.error) return setErr(r.error)
            const url = URL.createObjectURL(new Blob([r.csv!], { type: "text/csv" }))
            const a = document.createElement("a")
            a.href = url
            a.download = `external-presence-${new Date().toISOString().slice(0, 10)}.csv`
            a.click()
            URL.revokeObjectURL(url)
          })
        }
      >
        Download CSV
      </button>
      {err && <span className="text-xs text-rose-700">{err}</span>}
    </span>
  )
}
