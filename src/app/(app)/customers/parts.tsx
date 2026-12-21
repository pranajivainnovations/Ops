import Link from "next/link"
import { BRAND_LABEL, type Brand, type Filters, type SegmentKey } from "@/lib/customers/rules"

export type Params = Record<string, string | string[] | undefined>

const query = (p: Record<string, string | null | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v) q.set(k, v)
  const s = q.toString()
  return s ? `?${s}` : ""
}

export const dashboardHref = (p: Partial<Filters>) => `/customers${query(p)}`

/** The directory, opened on exactly the people a number counted. */
export const listHref = (f: Filters, group: SegmentKey = "all", extra: Record<string, string | null | undefined> = {}) =>
  `/customers/all${query({ from: f.from, to: f.to, brand: f.brand, group: group === "all" ? null : group, ...extra })}`

export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
export const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
export const pct = (n: number, of: number) => (of ? `${((n / of) * 100).toLocaleString("en-IN", { maximumFractionDigits: 1 })}%` : "—")

export const INPUT = "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"

/** Joining dates and brand. Used by both screens, so they always mean the same thing. */
export function FilterFields({ f }: { f: Filters }) {
  return (
    <>
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
        Joined from
        <input type="date" name="from" defaultValue={f.from ?? ""} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
        Joined to
        <input type="date" name="to" defaultValue={f.to ?? ""} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
        Brand
        <select name="brand" defaultValue={f.brand ?? ""} className={INPUT}>
          <option value="">Both brands</option>
          <option value="crossfriend">CrossFriend</option>
          <option value="pranajiva">PranaJiva</option>
        </select>
      </label>
    </>
  )
}

export function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-bold text-slate-900">{title}</h2>
      {note && <p className="mt-0.5 max-w-3xl text-xs text-slate-500">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

const CHIP: Record<Brand, string> = { crossfriend: "bg-violet-100 text-violet-700", pranajiva: "bg-emerald-100 text-emerald-800" }

export function BrandChips({ brands }: { brands: Brand[] }) {
  if (!brands.length) return <span className="text-xs text-slate-500">Not captured</span>
  return (
    <span className="flex flex-wrap gap-1">
      {brands.map((b) => (
        <span key={b} className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${CHIP[b]}`}>
          {BRAND_LABEL[b]}
        </span>
      ))}
    </span>
  )
}

/** A ranked list: label, thin bar, number. Each row opens the people in it. */
export function Ranked({ rows, total, empty }: { rows: Array<{ key: string; label: string; count: number; href: string }>; total: number; empty: string }) {
  if (!rows.length) return <p className="text-xs text-slate-500">{empty}</p>
  return (
    <ul className="space-y-0.5">
      {rows.map((r) => (
        <li key={r.key}>
          <Link href={r.href} className="block rounded-lg px-2 py-1.5 hover:bg-slate-50">
            <span className="flex items-baseline justify-between gap-3 text-sm text-slate-700">
              <span className="min-w-0 truncate">{r.label}</span>
              <span className="shrink-0 tabular-nums">
                <b className="text-slate-900">{r.count}</b> <span className="text-xs text-slate-500">{pct(r.count, total)}</span>
              </span>
            </span>
            <span className="mt-1 block h-1.5 rounded-full bg-slate-100">
              <span className="block h-1.5 rounded-full bg-sky-600" style={{ width: `${total ? (r.count / total) * 100 : 0}%` }} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** The Customers screens, in the order a person reads them. */
const TABS = [
  ["overview", "Overview", "/customers"],
  ["acquisition", "Acquisition", "/customers/acquisition"],
  ["revenue", "Revenue", "/customers/revenue"],
  ["samples", "Sample conversion", "/customers/samples"],
  ["cross-sell", "Cross-selling", "/customers/cross-sell"],
  ["permissions", "Permissions", "/customers/permissions"],
  ["all", "All customers", "/customers/all"],
] as const
export type Tab = (typeof TABS)[number][0]

export function CustomerTabs({ active, f }: { active: Tab; f?: Filters }) {
  const q = f ? query({ from: f.from, to: f.to, brand: f.brand }) : ""
  return (
    <nav aria-label="Customer screens" className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-6">
      {TABS.map(([key, label, href]) => (
        <Link
          key={key}
          href={`${href}${q}`}
          aria-current={key === active ? "page" : undefined}
          className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold ${key === active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}

/** Dates and brand, plus extra fields a screen needs (kept as hidden inputs elsewhere). */
export function FilterBar({ f, children, hidden }: { f: Filters; children?: React.ReactNode; hidden?: Record<string, string> }) {
  return (
    <form className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <FilterFields f={f} />
      {children}
      {Object.entries(hidden ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button className="rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700">Show</button>
    </form>
  )
}

/** Source groups, one colour each, in a fixed order (colour follows the group, never its rank). */
export const GROUPS = [
  ["ai", "AI assistants", "bg-violet-600"],
  ["search", "Search", "bg-sky-600"],
  ["social", "Social", "bg-pink-600"],
  ["qr", "Printed QR", "bg-emerald-600"],
  ["campaign", "Campaigns, email, other sites", "bg-amber-500"],
  ["direct", "Direct", "bg-slate-500"],
  ["unknown", "Unknown or not captured", "bg-slate-300"],
] as const
export const groupOf = (cls: string): (typeof GROUPS)[number][0] =>
  cls === "email" || cls === "referral" || cls === "campaign" ? "campaign" : cls === "not_captured" || cls === "internal" || cls === "unknown" ? "unknown" : (cls as (typeof GROUPS)[number][0])

export function GroupLegend() {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {GROUPS.map(([k, label, color]) => (
        <span key={k} className="flex items-center gap-1.5">
          <span className={`inline-block h-2.5 w-2.5 rounded-sm ${color}`} />
          {label}
        </span>
      ))}
    </p>
  )
}

/** A plain table that scrolls sideways on a phone instead of squeezing. */
export function Table({ head, rows, empty, foot }: { head: string[]; rows: React.ReactNode[][]; empty: string; foot?: React.ReactNode[] }) {
  if (!rows.length) return <p className="text-xs text-slate-500">{empty}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
            {head.map((h, i) => (
              <th key={h} className={`py-1.5 pr-3 font-semibold ${i ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 tabular-nums">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <td key={j} className={`py-1.5 pr-3 ${j ? "text-right" : "text-slate-900"}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot>
            <tr className="border-t border-slate-300 font-semibold tabular-nums">
              {foot.map((cell, j) => (
                <td key={j} className={`py-1.5 pr-3 ${j ? "text-right" : ""}`}>
                  {cell}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
