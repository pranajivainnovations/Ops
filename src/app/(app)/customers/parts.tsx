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
