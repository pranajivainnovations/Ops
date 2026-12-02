"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import type { GeoPrompt, GeoSettings } from "@/lib/geo"

import { btn, ghost } from "../../controls"
import {
  geoAddPrompt,
  geoAddScreenshots,
  geoAddVersion,
  geoCaptureClose,
  geoCaptureNoAnswer,
  geoCaptureSave,
  geoCaptureStart,
  geoCaptureVoid,
  geoCancel,
  geoCorrectMarket,
  geoDeleteKey,
  geoSaveKey,
  geoPreview,
  geoReconAdd,
  geoReviewBrand,
  geoRun,
  geoSaveSettings,
  geoTogglePrompt,
  type KeyEvent,
  type KeyStatus,
  type Preview,
  type Result,
  type RunOptions,
} from "./actions"

const box = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
const label = "text-[11px] font-semibold uppercase tracking-wide text-slate-500"
const usd = (v: number) => `$${v.toFixed(Math.abs(v) < 1 ? 4 : 2)}`

function Note({ result }: { result: Result | null }) {
  if (!result?.error && !result?.ok) return null
  return (
    <span className={`text-xs ${result.error ? "text-rose-700" : "text-emerald-700"}`} role="status">
      {result.error ?? result.ok}
    </span>
  )
}

const newToken = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16))

/**
 * Run now: choose the questions, see exactly what will be sent and the most it can cost, then
 * confirm. The confirmation carries the preview's token and maximum, so a double click is one run
 * and a changed price or budget means "preview again", never a surprise.
 */
export function RunPanel({ siteId, base, retryOf, requestIds, title }: { siteId: string; base: string; retryOf?: string; requestIds?: string[]; title: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [which, setWhich] = useState<"all" | "some">("all")
  const [keys, setKeys] = useState("PJ-01, PJ-07, PJ-17")
  const [repeats, setRepeats] = useState("")
  const [engine, setEngine] = useState("")
  const [engineModel, setEngineModel] = useState("")
  const [preview, setPreview] = useState<Preview | null>(null)
  const [tokenFor, setTokenFor] = useState<string>("")
  const [result, setResult] = useState<Result | null>(null)
  const [purpose, setPurpose] = useState("exploration")
  const [anyway, setAnyway] = useState(false)

  const opts = (): RunOptions =>
    retryOf
      ? { retryOf, requestIds }
      : {
          keys: which === "some" ? keys.split(/[\s,]+/).filter(Boolean) : undefined,
          repeats: repeats ? Number(repeats) : null,
          ...(engine ? { provider: engine, model: engineModel.trim() } : {}),
          purpose,
          allowDuplicate: anyway,
        }

  const doPreview = () =>
    start(async () => {
      setResult(null)
      const r = await geoPreview(siteId, opts())
      if (r.error) return setResult({ error: r.error })
      setPreview(r.preview!)
      setTokenFor(newToken())
    })

  const doRun = () =>
    start(async () => {
      if (!preview) return
      const r = await geoRun(siteId, opts(), tokenFor, preview.maxCost)
      setResult(r)
      if (r.runId) router.push(`${base}/geo/runs/${r.runId}`)
    })

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="text-xs font-bold text-slate-900">{title}</h3>
      {!retryOf && (
        <div className="flex flex-wrap items-end gap-4 text-xs">
          <label className="flex items-center gap-2">
            <input type="radio" checked={which === "all"} onChange={() => (setWhich("all"), setPreview(null))} /> Every active question
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={which === "some"} onChange={() => (setWhich("some"), setPreview(null))} /> Only
            <input
              value={keys}
              onChange={(e) => (setKeys(e.target.value), setPreview(null))}
              disabled={which !== "some"}
              className="w-48 rounded-lg border border-slate-200 px-2 py-1 font-mono text-[11px] disabled:opacity-50"
              aria-label="Question IDs"
            />
          </label>
          <label className="flex items-center gap-2">
            Repeats
            <input
              value={repeats}
              onChange={(e) => (setRepeats(e.target.value.replace(/\D/g, "").slice(0, 1)), setPreview(null))}
              placeholder="default"
              className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
              aria-label="Repeats per question"
            />
          </label>
          <label className="flex items-center gap-2">
            Engine
            <select
              value={engine}
              onChange={(e) => (setEngine(e.target.value), setEngineModel(e.target.value === "gemini" ? "gemini-3.5-flash-lite" : e.target.value === "openai" ? "gpt-4.1-mini" : ""), setPreview(null))}
              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
              aria-label="Engine"
            >
              <option value="">Site default</option>
              <option value="openai">OpenAI</option>
              <option value="gemini">Gemini</option>
            </select>
            {engine && (
              <input
                value={engineModel}
                onChange={(e) => (setEngineModel(e.target.value), setPreview(null))}
                className="w-44 rounded-lg border border-slate-200 px-2 py-1 font-mono text-[11px]"
                aria-label="Model"
              />
            )}
          </label>
          <label className="flex items-center gap-2" title="Only baseline and weekly runs are measurements; the weekly schedule creates weekly runs itself">
            Purpose
            <select value={purpose} onChange={(e) => (setPurpose(e.target.value), setPreview(null))} className="rounded-lg border border-slate-200 px-2 py-1 text-[11px]" aria-label="Purpose">
              <option value="exploration">Exploration (not a measurement)</option>
              <option value="smoke">Smoke test</option>
              <option value="weekly">This week&apos;s observation</option>
            </select>
          </label>
        </div>
      )}
      {!retryOf && preview && preview.blockers.some((b) => /run anyway/.test(b)) && (
        <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
          <input type="checkbox" checked={anyway} onChange={(e) => (setAnyway(e.target.checked), setPreview(null))} className="mt-0.5" />
          Run anyway — I know this week is already observed; this run costs again and is not counted.
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={ghost} disabled={pending} onClick={doPreview}>
          {pending && !preview ? "Checking…" : "Preview"}
        </button>
        {preview?.ok && (
          <button type="button" className={btn} disabled={pending} onClick={doRun}>
            {pending ? "Starting…" : `Start — up to ${usd(preview.maxCost)}`}
          </button>
        )}
        <Note result={result} />
      </div>
      {preview && (
        <div className="space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs text-slate-700">
          <p className="tabular-nums">
            <b>{preview.requests}</b> {preview.requests === 1 ? "request" : "requests"} to <b>{preview.provider}</b> · {preview.model} · at most{" "}
            <b>{usd(preview.maxCost)}</b> ({usd(preview.perRequestMax)} each, price checked {preview.priceCheckedOn ?? "—"})
          </p>
          <p className="tabular-nums">
            This month ({preview.month.slice(0, 7)}): {usd(preview.monthHeld)} held of {usd(preview.monthlyCap)} → up to {usd(preview.monthHeld + preview.maxCost)} after this run. Per-run cap{" "}
            {usd(preview.runCap)}.
          </p>
          {preview.warnings?.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-amber-800">
              {preview.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {preview.blockers.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-rose-700">
              {preview.blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          {preview.instruction && (
            <p className="text-[11px] text-slate-500">
              Sent with every question, unchanged ({preview.instruction.version}): “{preview.instruction.text}”
            </p>
          )}
          <details>
            <summary className="cursor-pointer text-[11px] font-semibold text-slate-600">Questions ({preview.prompts.length})</summary>
            <ul className="mt-1 space-y-0.5">
              {preview.prompts.map((p) => (
                <li key={`${p.key}-${p.replicate ?? ""}`} className="text-[11px]">
                  <span className="font-mono text-slate-500">
                    {p.key} v{p.version}
                    {p.replicate ? ` #${p.replicate}` : p.repeats > 1 ? ` ×${p.repeats}` : ""}
                  </span>{" "}
                  {p.text}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </section>
  )
}

export function CancelRun({ siteId, runId }: { siteId: string; runId: string }) {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={ghost}
        disabled={pending}
        onClick={() => {
          if (confirm("Stop every request that has not been sent yet? Answers already received are kept.")) start(async () => setResult(await geoCancel(siteId, runId)))
        }}
      >
        {pending ? "Cancelling…" : "Cancel run"}
      </button>
      <Note result={result} />
    </span>
  )
}

export function PromptEditor({ siteId, prompt }: { siteId: string; prompt: GeoPrompt }) {
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(prompt.text)
  const [branded, setBranded] = useState(prompt.branded)
  const [repeats, setRepeats] = useState(prompt.repeats ? String(prompt.repeats) : "")
  const [result, setResult] = useState<Result | null>(null)
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <button type="button" className="text-[11px] font-semibold text-slate-500 hover:text-slate-800" onClick={() => setOpen((o) => !o)}>
          {open ? "Close" : "New wording…"}
        </button>
        <button
          type="button"
          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
          disabled={pending}
          onClick={() => start(async () => setResult(await geoTogglePrompt(siteId, prompt.id, !prompt.active)))}
        >
          {prompt.active ? "Switch off" : "Switch on"}
        </button>
      </div>
      {open && (
        <form
          className="w-full min-w-[320px] space-y-2 text-left"
          onSubmit={(e) => {
            e.preventDefault()
            start(async () => {
              const r = await geoAddVersion(siteId, prompt.id, text, branded, repeats ? Number(repeats) : null)
              setResult(r)
              if (r.ok) setOpen(false)
            })
          }}
        >
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} className={box} aria-label="Question wording" />
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={branded} onChange={(e) => setBranded(e.target.checked)} /> Names the brand
            </label>
            <label className="flex items-center gap-1">
              Repeats
              <input value={repeats} onChange={(e) => setRepeats(e.target.value.replace(/\D/g, "").slice(0, 1))} placeholder="site default" className="w-24 rounded border border-slate-200 px-1.5 py-0.5" />
            </label>
            <button type="submit" className={btn} disabled={pending}>
              Save as version {prompt.version + 1}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">Earlier runs keep the wording they asked; results from different versions are not compared.</p>
        </form>
      )}
      <Note result={result} />
    </div>
  )
}

export function AddPrompt({ siteId, nextKey }: { siteId: string; nextKey: string }) {
  const [pending, start] = useTransition()
  const [f, setF] = useState({ key: nextKey, category: "product", text: "", branded: false })
  const [result, setResult] = useState<Result | null>(null)
  return (
    <form
      className="grid gap-3 sm:grid-cols-[110px_150px_1fr]"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const r = await geoAddPrompt(siteId, f.key, f.category, f.text, f.branded)
          setResult(r)
          if (r.ok) setF((x) => ({ ...x, text: "" }))
        })
      }}
    >
      <label className="block">
        <span className={label}>ID</span>
        <input value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} className={box} />
      </label>
      <label className="block">
        <span className={label}>Category</span>
        <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={box}>
          {["brand", "product", "ingredient", "ritual", "corporate", "competitor", "other"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className={label}>Question, exactly as a customer would ask it</span>
        <input value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} className={box} />
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <label className="flex items-center gap-1 text-xs text-slate-600">
          <input type="checkbox" checked={f.branded} onChange={(e) => setF({ ...f, branded: e.target.checked })} /> Names the brand
        </label>
        <button type="submit" className={btn} disabled={pending}>
          Add question
        </button>
        <Note result={result} />
      </div>
    </form>
  )
}

const lines = (a: string[] | undefined) => (a ?? []).join("\n")
const split = (s: string) => s.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean)

export function GeoSettingsForm({ siteId, settings }: { siteId: string; settings: GeoSettings }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  const s = settings
  const [f, setF] = useState({
    enabled: s.enabled ?? false,
    provider: s.provider ?? "openai",
    model: s.model ?? "gpt-4.1-mini",
    repeats: String(s.repeats ?? 1),
    monthlyCapUsd: String(s.monthlyCapUsd ?? 10),
    runCapUsd: String(s.runCapUsd ?? 2),
    maxOutputTokens: String(s.maxOutputTokens ?? 1500),
    maxSearchCalls: String(s.maxSearchCalls ?? 3),
    maxInputTokens: String(s.maxInputTokens ?? 30000),
    timeoutSec: String(Math.round((s.timeoutMs ?? 90000) / 1000)),
    country: s.country ?? "IN",
    searchMode: (s.searchMode ?? "required") as string,
    brandDomains: lines(s.brandDomains),
    brandAliases: lines(s.brandAliases),
  })
  /* The price being edited: any engine and model, not only the default one. */
  const [pt, setPt] = useState({ provider: s.provider ?? "openai", model: s.model ?? "gpt-4.1-mini" })
  const pk = `${pt.provider}:${pt.model.trim()}`
  const existing = s.prices?.[pk]
  const [approved, setApproved] = useState<string[]>(s.approvedProviders ?? ["openai"])
  const [p, setP] = useState({
    input: String(existing?.input ?? ""),
    output: String(existing?.output ?? ""),
    perSearchCall: String(existing?.perSearchCall ?? ""),
    searchBlockTokens: String(existing?.searchBlockTokens ?? 0),
    checkedOn: existing?.checkedOn ?? "",
    source: existing?.source ?? "",
    assumedMaxSearchQueries: String(existing?.assumedMaxSearchQueries ?? ""),
  })
  const [inUsage, setInUsage] = useState(Boolean(existing?.searchTokensInUsage))
  const loadPrice = (key: string) => {
    const e = s.prices?.[key]
    setInUsage(Boolean(e?.searchTokensInUsage))
    setP({
      input: String(e?.input ?? ""),
      output: String(e?.output ?? ""),
      perSearchCall: String(e?.perSearchCall ?? ""),
      searchBlockTokens: String(e?.searchBlockTokens ?? 0),
      checkedOn: e?.checkedOn ?? "",
      source: e?.source ?? "",
      assumedMaxSearchQueries: String(e?.assumedMaxSearchQueries ?? ""),
    })
  }

  const field = (title: string, k: keyof typeof f, hint: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className={label}>{title}</span>
      <input value={String(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.value })} className={box} {...props} />
      <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>
    </label>
  )
  const priceField = (title: string, k: keyof typeof p, hint: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className={label}>{title}</span>
      <input value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value })} className={box} {...props} />
      <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>
    </label>
  )

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const price = p.input || p.output || p.perSearchCall
            ? {
                input: Number(p.input),
                output: Number(p.output),
                perSearchCall: Number(p.perSearchCall),
                searchBlockTokens: Number(p.searchBlockTokens || 0),
                ...(inUsage ? { searchTokensInUsage: true } : {}),
                ...(p.assumedMaxSearchQueries.trim() ? { assumedMaxSearchQueries: Number(p.assumedMaxSearchQueries) } : {}),
                checkedOn: p.checkedOn,
                source: p.source,
              }
            : undefined
          const r = await geoSaveSettings(siteId, {
            enabled: f.enabled,
            provider: f.provider,
            model: f.model.trim(),
            repeats: Number(f.repeats),
            monthlyCapUsd: Number(f.monthlyCapUsd),
            runCapUsd: Number(f.runCapUsd),
            maxOutputTokens: Number(f.maxOutputTokens),
            maxSearchCalls: Number(f.maxSearchCalls),
            maxInputTokens: Number(f.maxInputTokens),
            timeoutMs: Number(f.timeoutSec) * 1000,
            country: f.country.trim().toUpperCase(),
            searchMode: f.searchMode === "auto" ? "auto" : "required",
            language: s.language ?? "en",
            brandDomains: split(f.brandDomains),
            brandAliases: split(f.brandAliases),
            prices: { ...(s.prices ?? {}), ...(price ? { [pk]: price } : {}) },
            approvedProviders: approved,
          })
          setResult(r)
          if (r.ok) router.refresh()
        })
      }}
    >
      <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
        <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} />
        GEO is on for this site (runs can be started; nothing runs on a schedule yet)
      </label>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className={label}>Provider</span>
          <select
            value={f.provider}
            onChange={(e) => setF({ ...f, provider: e.target.value })}
            className={box}
          >
            <option value="openai">OpenAI (key: GEO_OPENAI_API_KEY)</option>
            <option value="gemini">Google Gemini (key: GEO_GEMINI_API_KEY)</option>
            <option value="fake">Fake — local testing only</option>
          </select>
          <span className="mt-1 block text-[11px] text-slate-500">The default engine for “Run now”. Another can be chosen per run.</span>
        </label>
        {field("Model", "model", "As the provider names it, e.g. gpt-4.1-mini.")}
        {field("Repeats per question", "repeats", "1–5. A question can override it.", { inputMode: "numeric" })}
        <label className="block">
          <span className={label}>Web search</span>
          <select value={f.searchMode} onChange={(e) => setF({ ...f, searchMode: e.target.value })} className={box}>
            <option value="required">Required — the benchmark</option>
            <option value="auto">Engine decides</option>
          </select>
          <span className="mt-1 block text-[11px] text-slate-500">Frozen on each run; only compare runs with the same setting.</span>
        </label>
        {field("Monthly cap (USD)", "monthlyCapUsd", "Held spend this month may not pass it.", { inputMode: "decimal" })}
        {field("Per-run cap (USD)", "runCapUsd", "A run's maximum may not pass it.", { inputMode: "decimal" })}
        {field("Country", "country", "Two letters; sent as the searcher's approximate location.")}
        {field("Max answer length (tokens)", "maxOutputTokens", "Caps output cost per request.", { inputMode: "numeric" })}
        {field("Searches per answer (max)", "maxSearchCalls", "Each search is billed.", { inputMode: "numeric" })}
        {field("Assumed input tokens (max)", "maxInputTokens", "Used only to size the reservation.", { inputMode: "numeric" })}
        {field("Timeout (seconds)", "timeoutSec", "After this the request is “outcome unknown”.", { inputMode: "numeric" })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={label}>Own domains</span>
          <textarea value={f.brandDomains} onChange={(e) => setF({ ...f, brandDomains: e.target.value })} rows={2} className={`${box} font-mono`} />
          <span className="mt-1 block text-[11px] text-slate-500">One per line. Only these exact hosts count as the brand’s own (www. is ignored).</span>
        </label>
        <label className="block">
          <span className={label}>Brand names to look for</span>
          <textarea value={f.brandAliases} onChange={(e) => setF({ ...f, brandAliases: e.target.value })} rows={2} className={box} />
          <span className="mt-1 block text-[11px] text-slate-500">Matched as whole words, any case.</span>
        </label>
      </div>

      <fieldset className="space-y-2 rounded-lg border border-slate-200 p-4">
        <legend className="px-1 text-xs font-bold text-slate-900">Engines approved for runs</legend>
        {[
          ["openai", "OpenAI"],
          ["gemini", "Google Gemini — search cannot be forced or capped; needs an assumed search maximum on its price"],
        ].map(([id, name]) => (
          <label key={id} className="flex items-start gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={approved.includes(id)}
              onChange={(e) => setApproved(e.target.checked ? [...approved, id] : approved.filter((x) => x !== id))}
            />
            <span>{name}</span>
          </label>
        ))}
        <p className="text-[11px] text-slate-500">
          Having a key is not approval. An engine runs only when it is ticked here, has a key, and has a current price. Nothing runs on a schedule.
        </p>
      </fieldset>

      <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4">
        <legend className="px-1 text-xs font-bold text-slate-900">Price for {pk}</legend>
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label className="block">
            <span className={label}>Engine</span>
            <select
              value={pt.provider}
              onChange={(e) => {
                setPt({ ...pt, provider: e.target.value })
                loadPrice(`${e.target.value}:${pt.model.trim()}`)
              }}
              className={box}
            >
              <option value="openai">OpenAI</option>
              <option value="gemini">Gemini</option>
              <option value="fake">Fake</option>
            </select>
          </label>
          <label className="block">
            <span className={label}>Model</span>
            <input value={pt.model} onChange={(e) => setPt({ ...pt, model: e.target.value })} onBlur={() => loadPrice(pk)} className={box} />
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {priceField("Input, $ per 1M tokens", "input", "", { inputMode: "decimal" })}
          {priceField("Output, $ per 1M tokens", "output", "", { inputMode: "decimal" })}
          {priceField("Web search, $ per 1,000 calls", "perSearchCall", "", { inputMode: "decimal" })}
          {priceField("Search block (input tokens per call)", "searchBlockTokens", "8,000 for OpenAI mini models; 0 if already in usage.", { inputMode: "numeric" })}
          {priceField("Checked on", "checkedOn", "YYYY-MM-DD — the day you read the price page.", { placeholder: "2026-11-29" })}
          {priceField("Where", "source", "The page the prices came from.")}
          {priceField(
            "Assumed max searches per answer",
            "assumedMaxSearchQueries",
            "Engines that cannot be capped (Gemini): each answer is reserved and charged at this many searches. Leave empty for OpenAI.",
            { inputMode: "numeric" }
          )}
        </div>
        <label className="flex items-start gap-2 text-xs text-slate-700">
          <input type="checkbox" className="mt-0.5" checked={inUsage} onChange={(e) => setInUsage(e.target.checked)} />
          <span>
            The provider&apos;s bill confirms its reported input tokens already include the search block (cost-v2). Tick only after reconciling a real bill; until then OPS
            keeps counting the block on top, which can only overstate.
          </span>
        </label>
        <p className="text-[11px] text-slate-500">
          No price, no run: each run stores the price it used, with this date. A price checked more than 120 days ago blocks new runs until it is checked again.
        </p>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={btn} disabled={pending}>
          {pending ? "Saving…" : "Save settings"}
        </button>
        <Note result={result} />
      </div>
      <p className="text-[11px] text-slate-500">API keys are not part of these settings — see “API keys” below.</p>
    </form>
  )
}

/**
 * API keys, per provider. The server's own key (GEO_*_API_KEY in its .env) always wins; a key
 * entered here is the stand-in until that is set. Entered once, sealed on the backend, never shown
 * again — only its last four characters.
 */
const CHECK: Record<string, [string, string]> = {
  ready: ["Ready", "text-emerald-700"],
  restricted_ready: ["Ready (restricted key)", "text-emerald-700"],
  no_responses_permission: ["Needs Responses API permission", "text-rose-700"],
  unchecked: ["Not checked", "text-amber-700"],
}

/** What to paste and how it is checked — shown for whichever provider is selected. */
const KEY_HELP: Record<string, { placeholder: string; lines: string[] }> = {
  openai: {
    placeholder: "sk-…",
    lines: [
      "OpenAI keys start with “sk-”.",
      "Checked on save with two calls that cannot be billed (listing models, and an empty Responses request). A restricted key works as long as it has the Responses API permission; “List models” is not needed.",
    ],
  },
  gemini: {
    placeholder: "AQ.… or AIza…",
    lines: [
      "Google Gemini keys start with “AQ.” (new AI Studio keys, since May 2026) or “AIza” (older standard keys). Create it in a separate Google project used only for GEO.",
      "Not checked on save: Google offers no free way to test a key, so it shows “Validation pending” until the approved smoke test proves it works.",
    ],
  },
  anthropic: { placeholder: "sk-ant-…", lines: ["Anthropic keys start with “sk-ant-”. Saved now, checked when the Claude connection arrives (stage 4)."] },
  perplexity: { placeholder: "pplx-…", lines: ["Perplexity keys start with “pplx-”. Saved now, checked when the Perplexity connection arrives (stage 4)."] },
}

function KeyHint({ provider }: { provider: string }) {
  const help = KEY_HELP[provider]
  if (!help) return null
  return (
    <div className="space-y-1 text-[11px] text-slate-500">
      {help.lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
    </div>
  )
}

/** "Not checked" reads as a fault for Gemini, where no free check exists; there it is simply pending. */
const checkLabel = (provider: string, status: string) => (provider === "gemini" && status === "unchecked" ? "Validation pending" : (CHECK[status]?.[0] ?? status))

const fmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" })

export function ApiKeys({ keys, events, people }: { keys: KeyStatus[]; events: KeyEvent[]; people: Record<string, string> }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const usable = keys.filter((k) => k.usable)
  const [provider, setProvider] = useState(usable[0]?.provider ?? keys[0]?.provider ?? "openai")
  const [key, setKey] = useState("")
  const [result, setResult] = useState<(Result & { warning?: string }) | null>(null)
  const who = (id: string | null) => (id ? (people[id] ?? "someone") : "—")
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-slate-100 text-xs">
        {keys.map((k) => (
          <li key={k.provider} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <b className="text-slate-900">{k.label}</b>
              {!k.usable && <span className="ml-2 text-[11px] text-slate-400">used from Sprint 2</span>}
            </span>
            <span className="flex items-center gap-3 text-[11px]">
              {k.source === "env" && <span className="text-emerald-700">Server key in use · ends {k.last4 || "…"}</span>}
              {k.source === "ops" && (
                <span title={k.checkNote ?? undefined}>
                  Key entered in OPS · ends {k.last4 || "…"} · {who(k.savedBy)}
                  {k.checkStatus && <b className={`ml-1 ${CHECK[k.checkStatus]?.[1] ?? ""}`}>· {checkLabel(k.provider, k.checkStatus)}</b>}
                </span>
              )}
              {k.source === "none" && (
                <span className={k.unreadable ? "text-rose-700" : "text-slate-500"}>{k.unreadable ? "Stored key unreadable — enter it again" : "No key"}</span>
              )}
              {k.source === "ops" && (
                <button
                  type="button"
                  className="font-semibold text-slate-500 hover:text-rose-700"
                  disabled={pending}
                  onClick={() => {
                    if (confirm(`Remove the ${k.label} key entered in OPS?`))
                      start(async () => {
                        setResult(await geoDeleteKey(k.provider))
                        router.refresh()
                      })
                  }}
                >
                  Remove
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      <form
        className="grid gap-3 sm:grid-cols-[200px_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault()
          start(async () => {
            const r = await geoSaveKey(provider, key)
            setResult(r)
            if (r.ok) {
              setKey("")
              router.refresh()
            }
          })
        }}
      >
        <label className="block">
          <span className={label}>Provider</span>
          <select value={provider} onChange={(e) => setProvider(e.target.value)} className={box}>
            {keys.map((k) => (
              <option key={k.provider} value={k.provider}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={label}>API key</span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={KEY_HELP[provider]?.placeholder ?? "Paste the key from the provider's GEO project"}
            className={`${box} font-mono`}
          />
        </label>
        <button type="submit" className={btn} disabled={pending || key.trim().length < 20}>
          {pending ? "Saving…" : "Save key"}
        </button>
      </form>
      <Note result={result} />
      {result?.warning && <p className="max-w-2xl rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{result.warning}</p>}
      {keys.some((k) => k.source === "ops" && k.checkStatus === "no_responses_permission") && !result?.warning && (
        <p className="max-w-2xl rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{keys.find((k) => k.checkStatus === "no_responses_permission")?.checkNote}</p>
      )}
      <KeyHint provider={provider} />
      {events.length > 0 && (
        <details className="text-[11px] text-slate-600">
          <summary className="cursor-pointer font-semibold">Key history ({events.length})</summary>
          <ul className="mt-1 space-y-0.5 tabular-nums">
            {events.map((e, i) => (
              <li key={i}>
                {fmt.format(new Date(e.at))} · {keys.find((k) => k.provider === e.provider)?.label ?? e.provider} key ending {e.last4 || "…"} {e.action} by {who(e.actor)}
                {e.checkStatus ? ` · ${checkLabel(e.provider, e.checkStatus)}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-[11px] text-slate-500">
        Stored encrypted on the backend and never shown again. When a key is later added to the server&apos;s .env (e.g. GEO_OPENAI_API_KEY), that one is
        used and this one can be removed. Use a key from a separate GEO project with its own spending limit — not the Cake Studio or Instagram key.
      </p>
    </div>
  )
}

/** Overrule the automatic brand verdict on one answer. Kept with who, when and why; the latest counts. */
export function BrandReview({ siteId, requestId, current }: { siteId: string; requestId: string; current: "brand" | "other" | "unclear" | null }) {
  const [pending, start] = useTransition()
  const [reason, setReason] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  const act = (value: "brand" | "other") => start(async () => setResult(await geoReviewBrand(siteId, requestId, value, reason)))
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why (optional)" className="w-56 rounded-lg border border-slate-200 px-2 py-1 text-[11px]" />
      <button type="button" className={ghost} disabled={pending || current === "brand"} onClick={() => act("brand")}>
        It is the brand
      </button>
      <button type="button" className={ghost} disabled={pending || current === "other"} onClick={() => act("other")}>
        Another meaning
      </button>
      <Note result={result} />
    </div>
  )
}

const APPS: Array<[string, string]> = [
  ["chatgpt", "ChatGPT"],
  ["gemini", "Gemini"],
  ["perplexity", "Perplexity"],
  ["claude", "Claude"],
  ["copilot", "Microsoft Copilot"],
]

/** Start a capture session: one consumer app, chosen questions. Nothing is sent or spent. */
export function CaptureStart({ siteId, base }: { siteId: string; base: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [app, setApp] = useState("chatgpt")
  const [which, setWhich] = useState<"all" | "some">("all")
  const [keys, setKeys] = useState("PJ-01, PJ-07, PJ-17")
  const [note, setNote] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  return (
    <form
      className="flex flex-wrap items-end gap-3 text-xs"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const r = await geoCaptureStart(siteId, app, which === "some" ? keys.split(/[\s,]+/).filter(Boolean) : null, note)
          setResult(r)
          if (r.runId) router.push(`${base}/geo/runs/${r.runId}`)
        })
      }}
    >
      <label className="block">
        <span className={label}>App</span>
        <select value={app} onChange={(e) => setApp(e.target.value)} className={box}>
          {APPS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 pb-2">
        <input type="radio" checked={which === "all"} onChange={() => setWhich("all")} /> Every active question
      </label>
      <label className="flex items-center gap-2 pb-2">
        <input type="radio" checked={which === "some"} onChange={() => setWhich("some")} /> Only
        <input value={keys} onChange={(e) => setKeys(e.target.value)} disabled={which !== "some"} className="w-44 rounded-lg border border-slate-200 px-2 py-1 font-mono text-[11px] disabled:opacity-50" aria-label="Question IDs" />
      </label>
      <label className="block min-w-[220px] flex-1">
        <span className={label}>Session note</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. logged out, fresh chat, phone, Delhi" className={box} />
      </label>
      <button type="submit" className={btn} disabled={pending}>
        {pending ? "Starting…" : "Start capturing"}
      </button>
      <Note result={result} />
    </form>
  )
}

const nowLocal = () => {
  const d = new Date(Date.now() + 5.5 * 3600_000)
  return d.toISOString().slice(0, 16)
}

/** Paste one answer exactly as the app showed it. Saved once; it cannot be edited afterwards. */
export function CaptureForm({ siteId, runId, questionKey, base, appLabel }: { siteId: string; runId: string; questionKey: string; base: string; appLabel: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<(Result & { requestId?: string; warning?: string }) | null>(null)
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        start(async () => {
          const r = await geoCaptureSave(form)
          setResult(r)
          /* Stay on the form when a screenshot failed, so the warning is seen. */
          if (r.requestId && !r.warning) router.push(`${base}/geo/answers/${r.requestId}`)
        })
      }}
    >
      <input type="hidden" name="siteId" value={siteId} />
      <input type="hidden" name="runId" value={runId} />
      <input type="hidden" name="key" value={questionKey} />
      <label className="block">
        <span className={label}>The complete answer, exactly as {appLabel} showed it</span>
        <textarea name="answer" required rows={14} className={`${box} font-mono`} placeholder="Paste the whole answer — headings, lists and all." />
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className={label}>Model shown in the app</span>
          <input name="model" className={box} placeholder="e.g. GPT-5 — leave empty if not shown" />
        </label>
        <label className="block">
          <span className={label}>Seen at (India time)</span>
          <input name="observedAt" type="datetime-local" defaultValue={nowLocal()} className={box} />
        </label>
        <label className="block">
          <span className={label}>Did it search the web?</span>
          <select name="searched" defaultValue="unknown" className={box}>
            <option value="yes">Yes — it showed searching or sources</option>
            <option value="no">No</option>
            <option value="unknown">Can&apos;t tell</option>
          </select>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={label}>Sources</span>
          <select name="sourcesStatus" defaultValue="complete" className={box}>
            <option value="complete">The app listed sources — all copied below</option>
            <option value="none">The app showed no sources (a real zero)</option>
            <option value="incomplete">Some sources could not be copied</option>
          </select>
          <span className="mt-1 block text-[11px] text-slate-500">An incomplete list is left out of the citation rate rather than counted as zero.</span>
        </label>
        <label className="block">
          <span className={label}>Was the answer for India?</span>
          <select name="market" defaultValue="unknown" className={box}>
            <option value="in">Yes — Indian shops, ₹ prices or India named</option>
            <option value="elsewhere">No — another country (e.g. US shops, $ prices)</option>
            <option value="unknown">Can&apos;t tell</option>
          </select>
        </label>
      </div>
      <label className="block">
        <span className={label}>Sources it cited — one per line, title then link</span>
        <textarea name="sources" rows={5} className={`${box} font-mono`} placeholder={"PranaJiva Herbal Hair Wash — https://pranajiva.in/shop/…\nNat Habit https://nathabit.in/…"} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={label}>Note</span>
          <input name="note" className={box} placeholder="Anything unusual about this answer" />
        </label>
        <label className="block">
          <span className={label}>Screenshots (optional, up to 5)</span>
          <input name="screenshots" type="file" accept="image/png,image/jpeg,image/webp" multiple className="mt-1 block text-xs" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={btn} disabled={pending || !!result?.requestId}>
          {pending ? "Saving…" : "Save capture"}
        </button>
        <Note result={result} />
      </div>
      {result?.warning && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          {result.warning}{" "}
          <a href={`${base}/geo/answers/${result.requestId}`} className="font-semibold underline">
            Open the answer
          </a>
        </p>
      )}
      <p className="text-[11px] text-slate-500">
        Saved once and kept as evidence: it cannot be edited. A mistake is voided (with a reason) and captured again.
      </p>
    </form>
  )
}

export function AddScreenshots({ siteId, requestId }: { siteId: string; requestId: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        start(async () => {
          setResult(await geoAddScreenshots(form))
          router.refresh()
        })
      }}
    >
      <input type="hidden" name="siteId" value={siteId} />
      <input type="hidden" name="requestId" value={requestId} />
      <input name="screenshots" type="file" accept="image/png,image/jpeg,image/webp" multiple className="text-xs" />
      <button type="submit" className={ghost} disabled={pending}>
        {pending ? "Uploading…" : "Add screenshot"}
      </button>
      <Note result={result} />
    </form>
  )
}

export function VoidCapture({ siteId, requestId }: { siteId: string; requestId: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [reason, setReason] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this capture wrong?" className="w-64 rounded-lg border border-slate-200 px-2 py-1 text-[11px]" />
      <button
        type="button"
        className={ghost}
        disabled={pending || !reason.trim()}
        onClick={() =>
          start(async () => {
            setResult(await geoCaptureVoid(siteId, requestId, reason))
            router.refresh()
          })
        }
      >
        Void capture
      </button>
      <Note result={result} />
    </div>
  )
}

export function CloseCapture({ siteId, runId }: { siteId: string; runId: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={ghost}
        disabled={pending}
        onClick={() => {
          if (confirm("Close this capture session? No more answers can be added to it."))
            start(async () => {
              setResult(await geoCaptureClose(siteId, runId))
              router.refresh()
            })
        }}
      >
        {pending ? "Closing…" : "Close session"}
      </button>
      <Note result={result} />
    </span>
  )
}

/** The app gave nothing measurable for this question: recorded as a coverage gap, never as zero visibility. */
export function CaptureNoAnswer({ siteId, runId, questionKey }: { siteId: string; runId: string; questionKey: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [reason, setReason] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="What did the app do instead? e.g. asked to sign in"
        className="w-80 rounded-lg border border-slate-200 px-2 py-1 text-[11px]"
      />
      <button
        type="button"
        className={ghost}
        disabled={pending || !reason.trim()}
        onClick={() =>
          start(async () => {
            const r = await geoCaptureNoAnswer(siteId, runId, questionKey, reason)
            setResult(r)
            if (r.ok) router.refresh()
          })
        }
      >
        No usable answer
      </button>
      <Note result={result} />
    </div>
  )
}

/** Correct whether a captured answer was for India. The recorded value stays; the correction counts. */
export function MarketCorrect({ siteId, requestId, current }: { siteId: string; requestId: string; current: string | null }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [value, setValue] = useState<"in" | "elsewhere" | "unknown">(current === "in" || current === "elsewhere" ? current : "unknown")
  const [reason, setReason] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select value={value} onChange={(e) => setValue(e.target.value as typeof value)} className="rounded-lg border border-slate-200 px-2 py-1 text-[11px]">
        <option value="in">For India</option>
        <option value="elsewhere">Not for India</option>
        <option value="unknown">Can&apos;t tell</option>
      </select>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What shows it? e.g. US stores, $ prices" className="w-64 rounded-lg border border-slate-200 px-2 py-1 text-[11px]" />
      <button
        type="button"
        className={ghost}
        disabled={pending || !reason.trim() || value === current}
        onClick={() =>
          start(async () => {
            const r = await geoCorrectMarket(siteId, requestId, value, reason)
            setResult(r)
            if (r.ok) router.refresh()
          })
        }
      >
        Record market
      </button>
      <Note result={result} />
    </div>
  )
}

/** The provider's own figure for a period, typed from its usage page or invoice. Kept as entered. */
export function ReconForm({ siteId }: { siteId: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [f, setF] = useState({ provider: "openai", periodStart: "", periodEnd: "", periodTz: "UTC", amountUsd: "", searchCalls: "", provenance: "", note: "" })
  const [result, setResult] = useState<Result | null>(null)
  const input = (k: keyof typeof f, title: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className={label}>{title}</span>
      <input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className={box} {...props} />
    </label>
  )
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const r = await geoReconAdd(siteId, {
            provider: f.provider,
            periodStart: f.periodStart,
            periodEnd: f.periodEnd,
            periodTz: f.periodTz === "Asia/Kolkata" ? "Asia/Kolkata" : "UTC",
            amountUsd: f.amountUsd.trim(),
            searchCalls: f.searchCalls.trim() === "" ? null : Number(f.searchCalls),
            provenance: f.provenance,
            note: f.note,
          })
          setResult(r)
          if (r.ok) {
            setF({ ...f, amountUsd: "", searchCalls: "", note: "" })
            router.refresh()
          }
        })
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className={label}>Provider</span>
          <select value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })} className={box}>
            <option value="openai">OpenAI</option>
            <option value="gemini">Gemini</option>
            <option value="perplexity">Perplexity</option>
            <option value="anthropic">Anthropic</option>
          </select>
        </label>
        {input("periodStart", "From", { type: "date", required: true })}
        {input("periodEnd", "To", { type: "date", required: true })}
        <label className="block">
          <span className={label}>Days counted in</span>
          <select value={f.periodTz} onChange={(e) => setF({ ...f, periodTz: e.target.value })} className={box}>
            <option value="UTC">UTC (OpenAI&apos;s export)</option>
            <option value="Asia/Kolkata">India time</option>
          </select>
        </label>
        {input("amountUsd", "Billed, US$ (as on the bill, all decimals)", { inputMode: "decimal", required: true, placeholder: "0.3603788" })}
        {input("searchCalls", "Web searches billed (optional)", { inputMode: "numeric", placeholder: "4" })}
        {input("provenance", "Where the figure comes from", { required: true, placeholder: "Usage export downloaded 2 Dec" })}
      </div>
      {input("note", "Note (optional)", { placeholder: "e.g. the console rounds to the cent; times are UTC" })}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={btn} disabled={pending}>
          {pending ? "Saving…" : "Record the provider's figure"}
        </button>
        <Note result={result} />
      </div>
    </form>
  )
}
