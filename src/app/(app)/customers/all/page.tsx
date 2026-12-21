import Link from "next/link"
import { EmptyRow, SectionHeader } from "../../pranajiva/_components/section"
import { loadCustomers } from "@/lib/customers/data"
import { applyFilters, genuineOrders, isSegment, readFilters, realOrders, search, segment, SEGMENTS, spentPaise, type Customer } from "@/lib/customers/rules"
import { ist } from "@/lib/ist"
import { BrandChips, CustomerTabs, FilterFields, INPUT, listHref, rupees, type Params } from "../parts"

export const dynamic = "force-dynamic"

const PER_PAGE = 50

const sampleStage = (c: Customer) => {
  if (!c.samples.length) return "—"
  const live = c.samples.filter((s) => !s.released)
  if (!live.length) return "Declined"
  if (live.some((s) => s.deliveredAt)) return "Delivered"
  return live.some((s) => s.dispatchedAt) ? "Posted" : "Asked"
}

/** There is no download, on purpose. */
export default async function AllCustomersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams
  const text = (k: string) => (typeof p[k] === "string" ? (p[k] as string).slice(0, 100) : "")
  const f = readFilters(p)
  const group = isSegment(p.group) ? p.group : "all"
  const extra = { q: text("q"), state: text("state"), district: text("district"), pincode: text("pincode"), product: text("product") }

  const everyone = await loadCustomers()
  const found = search(segment(applyFilters(everyone, f), group, new Date()), extra.q).filter(
    (c) =>
      (!extra.state || c.state === extra.state) &&
      (!extra.district || c.district === extra.district) &&
      (!extra.pincode || c.pincode === extra.pincode) &&
      (!extra.product || c.samples.some((s) => s.productHandle === extra.product))
  )
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE))
  const page = Math.min(pages, Math.max(1, Math.floor(Number(text("page"))) || 1))
  const narrowed = [extra.state, extra.district, extra.pincode, extra.product.replace(/-/g, " ")].filter(Boolean)

  return (
    <div className="flex min-h-full flex-col">
      <SectionHeader title="All customers" description={`${SEGMENTS[group].label}: ${SEGMENTS[group].meaning}.`} />
      <CustomerTabs active="all" f={f} />
      <div className="space-y-4 p-6">
        <form className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <label className="flex min-w-52 flex-1 flex-col gap-1 text-xs font-semibold text-slate-500">
            Search
            <input name="q" defaultValue={extra.q} placeholder="Name, city, pincode, mobile or email" className={INPUT} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
            Group
            <select name="group" defaultValue={group} className={INPUT}>
              {Object.entries(SEGMENTS).map(([k, s]) => (
                <option key={k} value={k}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <FilterFields f={f} />
          {(["state", "district", "pincode", "product"] as const).map((k) => extra[k] && <input key={k} type="hidden" name={k} value={extra[k]} />)}
          <button className="rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700">Search</button>
        </form>

        <p className="text-sm text-slate-700">
          <b className="tabular-nums">{found.length}</b> {found.length === 1 ? "customer" : "customers"}
          {narrowed.length > 0 && (
            <>
              {" "}
              · {narrowed.join(", ")} ·{" "}
              <Link href={listHref(f, group, { q: extra.q })} className="font-semibold text-sky-700 hover:underline">
                Clear
              </Link>
            </>
          )}
        </p>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[60rem] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500">
              <tr>
                {["Customer", "Place", "Brand", "Joined", "Sample", "Orders", "Paid", "Marketing"].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {found.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <Link href={`/customers/${c.id}`} className="font-semibold text-sky-700 hover:underline">
                      {c.name || c.phone || "No number"}
                    </Link>
                    <span className="block text-xs text-slate-500">{[c.name && c.phone, c.email].filter(Boolean).join(" · ")}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    {c.pincode ? (
                      <>
                        {c.district ?? "Unknown place"}
                        <span className="block text-xs text-slate-500">{[c.state, c.pincode].filter(Boolean).join(" · ")}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <BrandChips brands={c.brands} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">{ist(c.joinedAt, "long")}</td>
                  <td className="px-4 py-2.5">{sampleStage(c)}</td>
                  <td className="px-4 py-2.5 tabular-nums">{realOrders(c).length || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">{genuineOrders(c).length ? rupees(spentPaise(c)) : "—"}</td>
                  <td className="px-4 py-2.5">{c.consent.crossfriend || c.consent.pranajiva ? "Yes" : "No"}</td>
                </tr>
              ))}
              {!found.length && <EmptyRow>Nobody matches.</EmptyRow>}
            </tbody>
          </table>
        </div>

        {pages > 1 && (
          <p className="flex items-center gap-4 text-sm text-slate-600">
            {page > 1 && (
              <Link href={listHref(f, group, { ...extra, page: String(page - 1) })} className="font-semibold text-sky-700 hover:underline">
                Previous
              </Link>
            )}
            Page {page} of {pages}
            {page < pages && (
              <Link href={listHref(f, group, { ...extra, page: String(page + 1) })} className="font-semibold text-sky-700 hover:underline">
                Next
              </Link>
            )}
          </p>
        )}
      </div>
    </div>
  )
}
