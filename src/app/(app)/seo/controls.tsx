"use client"

import { useRouter } from "next/navigation"
import { useEffect, useState, useTransition } from "react"

import type { SiteSettings } from "@/lib/seo/monitor"

import {
  indexnowRetry,
  indexnowScan,
  indexnowSubmit,
  muteFinding,
  runSite,
  saveSite,
  setSiteEnabled,
  deleteConnectorKey,
  importSearchNow,
  saveConnectorKey,
  setSearchImport,
  unmuteFinding,
  type ConnectorKey,
  type Result,
} from "./monitor-actions"

export const btn =
  "rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
export const ghost =
  "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 disabled:opacity-50"
const box =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"

function Note({ result }: { result: Result | null }) {
  if (!result?.error && !result?.ok) return null
  return (
    <span className={`text-xs ${result.error ? "text-rose-700" : "text-emerald-700"}`} role="status">
      {result.error ?? result.ok}
    </span>
  )
}

/** While a run is going, re-read the page every 10 seconds so the result appears by itself. */
export function RefreshWhileRunning({ running }: { running: boolean }) {
  const router = useRouter()
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => router.refresh(), 10_000)
    return () => clearInterval(t)
  }, [running, router])
  return null
}

export function RunNow({ siteId, running, compact }: { siteId: string; running: boolean; compact?: boolean }) {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={compact ? ghost : btn} disabled={pending || running} onClick={() => start(async () => setResult(await runSite(siteId)))}>
        {running ? "Checking…" : pending ? "Starting…" : "Run now"}
      </button>
      {!compact && <Note result={result} />}
      {compact && result?.error && <Note result={result} />}
    </span>
  )
}

export function MuteControl({ siteId, fingerprint, muted }: { siteId: string; fingerprint: string; muted: boolean }) {
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  if (muted)
    return (
      <span className="inline-flex items-center gap-2">
        <button type="button" className={ghost} disabled={pending} onClick={() => start(async () => setResult(await unmuteFinding(siteId, fingerprint)))}>
          {pending ? "…" : "Stop ignoring"}
        </button>
        {result?.error && <Note result={result} />}
      </span>
    )
  if (!open)
    return (
      <button type="button" className="text-[11px] font-semibold text-slate-500 hover:text-slate-800" onClick={() => setOpen(true)}>
        Ignore on purpose…
      </button>
    )
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => setResult(await muteFinding(siteId, fingerprint, note)))
      }}
    >
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why this is acceptable (optional)" className="w-64 rounded-lg border border-slate-200 px-2 py-1 text-xs" maxLength={300} />
      <button type="submit" className={ghost} disabled={pending}>
        {pending ? "Saving…" : "Ignore it"}
      </button>
      <button type="button" className="text-[11px] text-slate-500" onClick={() => setOpen(false)}>
        Cancel
      </button>
      <Note result={result} />
    </form>
  )
}

export function EnabledToggle({ siteId, enabled }: { siteId: string; enabled: boolean }) {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <span className="inline-flex items-center gap-2">
      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
        <input type="checkbox" checked={enabled} disabled={pending} onChange={(e) => start(async () => setResult(await setSiteEnabled(siteId, e.target.checked)))} />
        Include in the daily check (6:30 AM)
      </label>
      <Note result={result} />
    </span>
  )
}

const lines = (v?: string[]) => (v ?? []).join("\n")

export function SiteSettingsForm({
  site,
}: {
  site?: { id: string; name: string; baseUrl: string; sitemapUrl: string; feedUrl: string | null; settings: SiteSettings }
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  const s = site?.settings ?? {}
  const [f, setF] = useState({
    name: site?.name ?? "",
    baseUrl: site?.baseUrl ?? "https://",
    sitemapUrl: site?.sitemapUrl ?? "",
    feedUrl: site?.feedUrl ?? "",
    productPath: s.productPath ?? "",
    claimCheck: s.claimCheck ?? false,
    maxPages: s.maxPages ?? 400,
    thinWords: s.thinWords ?? 250,
    privatePaths: lines(s.privatePaths ?? ["/account", "/cart", "/checkout"]),
    ignorePaths: lines(s.ignorePaths ?? ["/api/", "/_next/"]),
    listingPaths: lines(s.listingPaths ?? []),
    indexnowKey: s.indexnowKey ?? "",
  })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }))

  const field = (label: string, k: keyof typeof f, hint: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      <input value={String(f[k])} onChange={set(k)} className={box} {...props} />
      <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>
    </label>
  )

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const r = await saveSite({ ...f, id: site?.id, maxPages: Number(f.maxPages), thinWords: Number(f.thinWords) })
          setResult(r)
          if (!site && r.ok) router.refresh()
        })
      }}
    >
      <div className="grid gap-4 md:grid-cols-2">
        {field("Name", "name", "Shown in OPS, e.g. PranaJiva.", { required: true, maxLength: 120 })}
        {field("Website address", "baseUrl", "The homepage, https://…", { required: true })}
        {field("Sitemap address", "sitemapUrl", "Leave empty for /sitemap.xml on the website.")}
        {field("Merchant feed address", "feedUrl", "Optional. Google Shopping XML feed to check against the product pages.")}
        {field("IndexNow key", "indexnowKey", "Optional. Turns on IndexNow: new, changed and removed pages are sent to Bing within minutes. The site must serve /<key>.txt containing only the key.", { maxLength: 128 })}
        {field("Product page pattern", "productPath", "Optional. Which paths are product pages, e.g. ^/shop/[^/]+$ — enables product checks.")}
        <div className="grid grid-cols-2 gap-4">
          {field("Pages per run", "maxPages", "10–2,000.", { type: "number", min: 10, max: 2000 })}
          {field("Thin page under", "thinWords", "Words.", { type: "number", min: 0, max: 2000 })}
        </div>
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Private paths</span>
          <textarea value={f.privatePaths} onChange={set("privatePaths")} rows={4} className={box} />
          <span className="mt-1 block text-[11px] text-slate-500">One per line. Must never be in the sitemap. Start a line with ! for an exception, e.g. !/tracker/guide.</span>
        </label>
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Ignore paths</span>
          <textarea value={f.ignorePaths} onChange={set("ignorePaths")} rows={4} className={box} />
          <span className="mt-1 block text-[11px] text-slate-500">One per line. Never followed: APIs, feeds, assets.</span>
        </label>
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Listing pages</span>
          <textarea value={f.listingPaths} onChange={set("listingPaths")} rows={3} className={box} />
          <span className="mt-1 block text-[11px] text-slate-500">One per line, e.g. /shop. Each must always link to at least one product — an empty one is reported as an error. Needs the product page pattern.</span>
        </label>
      </div>
      <label className="flex items-center gap-2 text-xs text-slate-700">
        <input type="checkbox" checked={f.claimCheck} onChange={set("claimCheck")} />
        Check product text and the feed for health wording Google may disapprove (for wellness, food and Ayurveda brands)
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={btn} disabled={pending}>
          {pending ? "Saving…" : site ? "Save settings" : "Add site"}
        </button>
        <Note result={result} />
      </div>
    </form>
  )
}

/* ── IndexNow ─────────────────────────────────────────────────────────────────────────────── */

export function IndexNowScan({ siteId }: { siteId: string }) {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={btn} disabled={pending} onClick={() => start(async () => setResult(await indexnowScan(siteId)))}>
        {pending ? "Checking…" : "Check sitemap now"}
      </button>
      <Note result={result} />
    </span>
  )
}

export function IndexNowRetry({ siteId, url, label }: { siteId: string; url?: string; label?: string }) {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={ghost}
        disabled={pending}
        onClick={() => start(async () => setResult(await indexnowRetry(siteId, url ? [url] : undefined)))}
      >
        {pending ? "Sending…" : (label ?? "Retry")}
      </button>
      <Note result={result} />
    </span>
  )
}

export function IndexNowSubmit({ siteId, baseUrl }: { siteId: string; baseUrl: string }) {
  const [pending, start] = useTransition()
  const [urls, setUrls] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const r = await indexnowSubmit(siteId, urls)
          setResult(r)
          if (r.ok) setUrls("")
        })
      }}
    >
      <textarea value={urls} onChange={(e) => setUrls(e.target.value)} rows={4} className={box} placeholder={`${baseUrl}/shop/…  or  /knowledge/…  — one per line`} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={btn} disabled={pending || !urls.trim()}>
          {pending ? "Sending…" : "Submit these pages"}
        </button>
        <Note result={result} />
      </div>
    </form>
  )
}

const CONNECTOR_CHECK: Record<string, [string, string]> = {
  ready: ["confirmed by Bing", "text-emerald-700"],
  site_not_verified: ["site not verified on that account", "text-amber-700"],
  unchecked: ["not confirmed yet", "text-slate-500"],
}

/**
 * The Bing Webmaster API key, entered once and sealed by the backend. The field never shows a stored
 * key — only its last four characters, who saved it and what the save-time check found.
 */
export function ConnectorKeys({ siteId, keys, people }: { siteId: string; keys: ConnectorKey[]; people: Record<string, string> }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [key, setKey] = useState("")
  const [result, setResult] = useState<(Result & { warning?: string }) | null>(null)
  const bing = keys.find((k) => k.connector === "bing_webmaster")
  const who = (id: string | null) => (id ? (people[id] ?? "someone") : "—")
  if (!bing) return null
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <b className="text-slate-900">{bing.label}</b>
        <span className="flex items-center gap-3 text-[11px]">
          {bing.source === "env" && <span className="text-emerald-700">Server key in use · ends {bing.last4 || "…"}</span>}
          {bing.source === "ops" && (
            <span title={bing.checkNote ?? undefined}>
              Key entered in OPS · ends {bing.last4 || "…"} · {who(bing.savedBy)}
              {bing.checkStatus && <b className={`ml-1 ${CONNECTOR_CHECK[bing.checkStatus]?.[1] ?? ""}`}>· {CONNECTOR_CHECK[bing.checkStatus]?.[0] ?? bing.checkStatus}</b>}
            </span>
          )}
          {bing.source === "none" && <span className={bing.unreadable ? "text-rose-700" : "text-slate-500"}>{bing.unreadable ? "Stored key unreadable — enter it again" : "No key"}</span>}
          {bing.source === "ops" && (
            <button
              type="button"
              className="font-semibold text-slate-500 hover:text-rose-700"
              disabled={pending}
              onClick={() => {
                if (confirm("Remove the Bing Webmaster API key entered in OPS?"))
                  start(async () => {
                    setResult(await deleteConnectorKey(siteId, "bing_webmaster"))
                    router.refresh()
                  })
              }}
            >
              Remove
            </button>
          )}
        </span>
      </div>
      {bing.checkNote && bing.source === "ops" && <p className="text-[11px] text-slate-500">{bing.checkNote}</p>}
      <form
        className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault()
          start(async () => {
            const r = await saveConnectorKey(siteId, "bing_webmaster", key)
            setResult(r)
            if (r.ok) {
              setKey("")
              router.refresh()
            }
          })
        }}
      >
        <label className="block">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{bing.source === "none" ? "API key" : "Replace the key"}</span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Bing Webmaster Tools → Settings → API access → API key"
            className={`${box} font-mono`}
          />
        </label>
        <button type="submit" className={btn} disabled={pending || key.trim().length < 16}>
          {pending ? "Checking…" : "Save key"}
        </button>
      </form>
      <p className="text-[11px] text-slate-500">
        Read-only use: search performance for this site. On saving, Bing is asked once for the account&rsquo;s site list (free) to confirm the key; nothing in Bing is changed. The key is sealed on the
        server and never shown again.
      </p>
      <Note result={result} />
      {result?.warning && <p className="text-xs text-amber-700">{result.warning}</p>}
    </div>
  )
}

/** Turn a provider's daily import on or off, and import now — both through the backend; read-only calls to Google/Bing. */
export function SearchImportControls({ siteId, source, enabled, ready, readyNote }: { siteId: string; source: "google" | "bing"; enabled: boolean; ready: boolean; readyNote: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  const act = (fn: () => Promise<Result>) =>
    start(async () => {
      setResult(await fn())
      router.refresh()
    })
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={enabled ? ghost : btn}
        disabled={pending || (!enabled && !ready)}
        title={!enabled && !ready ? readyNote : undefined}
        onClick={() => {
          if (enabled ? confirm("Turn off the daily import? Imported data is kept.") : true) act(() => setSearchImport(siteId, source, !enabled))
        }}
      >
        {enabled ? "Turn off daily import" : "Turn on daily import"}
      </button>
      {enabled && (
        <button type="button" className={ghost} disabled={pending} onClick={() => act(() => importSearchNow(siteId, source))}>
          {pending ? "Importing…" : "Import now"}
        </button>
      )}
      {!enabled && !ready && <span className="text-[11px] text-amber-700">{readyNote}</span>}
      <Note result={result} />
    </div>
  )
}
