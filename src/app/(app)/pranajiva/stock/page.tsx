import Link from "next/link"
import { getCurrentSession } from "@/lib/auth"
import { ist } from "@/lib/ist"
import { listMaterials } from "@/lib/pranajiva/production-data"
import {
  getSwitches,
  listMovements,
  listQuarantine,
  listStock,
  myPermissions,
  rupees,
  stockReady,
  stockWarnings,
  type StockRow,
} from "@/lib/pranajiva/stock-data"
import { SectionHeader } from "../_components/section"
import { AdjustForm, ControlsForm, CountForm, PackagingForm, ResolveQuarantine, ReturnForm, SwitchToggle } from "./forms"

export const dynamic = "force-dynamic"

/**
 * Finished-goods stock: what is on the shelf, what is owed to open orders, what to count, and what
 * needs a look. Nothing on this page can stop a customer ordering — shortages become work to do.
 */
export default async function StockPage() {
  if (!(await stockReady())) {
    return (
      <Shell>
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          The stock tables are not set up on this server yet. Apply the OffersAndStock migration.
        </p>
      </Shell>
    )
  }
  const session = await getCurrentSession()
  const [switches, rows, movements, quarantine, materials, perms] = await Promise.all([
    getSwitches(),
    listStock(),
    listMovements(),
    listQuarantine(),
    listMaterials(),
    myPermissions(session?.email ?? ""),
  ])
  const warnings = await stockWarnings(rows)
  const canAdjust = perms.has("stock.adjust")
  const canSwitch = perms.has("features.manage")
  const packagingItems = materials.filter((m) => m.unit === "pcs").map((m) => ({ id: m.id, name: m.name }))
  const unverified = rows.filter((r) => !r.verified && !r.promotionOnly).length
  const critical = warnings.filter((w) => w.level === "critical").length

  return (
    <Shell>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <SwitchToggle
              name="stock"
              on={switches.stock}
              allowed={canSwitch}
              explain={
                switches.stock
                  ? "Couriered orders stop reducing shelf stock and Production stops using shelf stock. Figures stay as they are."
                  : "Handing an order to the courier (“On the way”) will reduce shelf stock, and Production will use shelf stock first. Orders are never refused for stock. Count every size first."
              }
            />
            <SwitchToggle
              name="offers"
              on={switches.offers}
              allowed={canSwitch}
              explain={
                switches.offers
                  ? "Live offers stop applying to new carts at once. Orders already placed keep their gifts and prices."
                  : "Published offers start applying to carts. Drafts stay drafts."
              }
            />
          </div>
          <div className="max-w-sm text-[11px] text-slate-500">
            <p>
              Your permissions: {perms.size ? Array.from(perms).sort().join(", ") : "none"}.{" "}
              <Link href="/pranajiva/permissions" className="underline">
                Permissions
              </Link>
            </p>
            {!canAdjust && <p className="mt-1 text-amber-700">Counting and changing stock needs “stock.adjust”.</p>}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">
          Needs a look {warnings.length ? `· ${critical} critical, ${warnings.length - critical} warning` : ""}
        </h2>
        {warnings.length === 0 ? (
          <p className="mt-1 text-[11px] text-slate-500">Nothing right now.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {warnings.map((w, i) => (
              <li key={i} className="flex items-start gap-2 text-xs">
                <span
                  className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    w.level === "critical" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {w.level === "critical" ? "⚠ critical" : "warning"}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">{w.area}</span>
                <span className="text-slate-800">{w.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Count and verify</h2>
        <p className="text-[11px] text-slate-500">
          {unverified
            ? `${unverified} size(s) still show a figure nobody has counted (the old 100 / 1,000 values). They are left exactly as they are until you count them here.`
            : "Every size has been counted at least once."}{" "}
          Type what is physically on the shelf; the figure becomes exactly that and is marked verified with your name.
        </p>
        <div className="mt-3">
          <CountForm rows={rows.filter((r) => !r.promotionOnly || r.physical > 0).map((r) => ({ variantId: r.variantId, label: r.label, physical: r.physical, verified: r.verified }))} allowed={canAdjust} />
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Every size</h2>
        <p className="text-[11px] text-slate-500">
          Owed = units in open orders not yet with the courier. To make = owed beyond the shelf. Cost to make adds up
          recipe × raw-material prices, packaging, wastage, processing and overhead; anything not entered shows as unknown.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-xs">
            <thead>
              <tr className="text-[11px] text-slate-400">
                <th className="py-1 text-left font-normal">Size</th>
                <th className="py-1 text-right font-normal">On shelf</th>
                <th className="py-1 text-right font-normal">Owed</th>
                <th className="py-1 text-right font-normal">To make</th>
                <th className="py-1 text-right font-normal">Price</th>
                <th className="py-1 text-right font-normal">Cost to make</th>
                <th className="py-1 text-right font-normal">Margin</th>
              </tr>
            </thead>
            {rows.map((r) => (
              <SizeRow key={r.variantId} r={r} allowed={canAdjust} packagingItems={packagingItems} />
            ))}
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Returns</h2>
        <p className="text-[11px] text-slate-500">
          Record returned parcels only after someone has checked them. Only “Good — back on the shelf” adds to stock. Nothing
          comes back automatically.
        </p>
        <div className="mt-3">
          <ReturnForm sizes={rows.map((r) => ({ variantId: r.variantId, label: r.label }))} allowed={canAdjust} />
        </div>
        {quarantine.length > 0 && (
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Held to decide</h3>
            <ul className="mt-1 divide-y divide-slate-100">
              {quarantine.map((q) => (
                <li key={q.id} className="flex flex-wrap items-center gap-3 py-1.5 text-xs">
                  <span className="flex-1 text-slate-800">
                    {q.label} × {q.qty} · order #{q.orderNumber ?? "?"} · {ist(q.at)}
                    {q.note ? ` · ${q.note}` : ""}
                  </span>
                  <ResolveQuarantine id={q.id} orderId={q.orderId} variantId={q.variantId} qty={q.qty} allowed={canAdjust} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Stock changes</h2>
        <p className="text-[11px] text-slate-500">The latest 60. Every change to shelf stock is recorded here and cannot be edited.</p>
        {movements.length === 0 ? (
          <p className="mt-2 text-[11px] text-slate-500">None yet.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[720px] text-xs">
              <thead>
                <tr className="text-[11px] text-slate-400">
                  <th className="py-1 text-left font-normal">When</th>
                  <th className="py-1 text-left font-normal">Size</th>
                  <th className="py-1 text-right font-normal">Change</th>
                  <th className="py-1 text-right font-normal">Shelf</th>
                  <th className="py-1 text-left font-normal">Why</th>
                  <th className="py-1 text-left font-normal">Who</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id} className="border-t border-slate-100">
                    <td className="py-1 pr-2 text-slate-500">{ist(m.at)}</td>
                    <td className="py-1 pr-2 text-slate-800">{m.label}</td>
                    <td className={`py-1 text-right tabular-nums font-semibold ${m.delta < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                      {m.delta > 0 ? `+${m.delta}` : m.delta}
                    </td>
                    <td className="py-1 text-right tabular-nums text-slate-500">
                      {m.before} → {m.after}
                    </td>
                    <td className="py-1 pl-3 text-slate-700">
                      {REASON[m.reason] ?? m.reason}
                      {m.discrepancy > 0 && <span className="ml-1 text-rose-700">({m.discrepancy} not on the shelf)</span>}
                      {m.note ? <span className="text-slate-400"> · {m.note}</span> : null}
                    </td>
                    <td className="py-1 text-slate-500">{m.actor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Shell>
  )
}

const REASON: Record<string, string> = {
  dispatch: "handed to courier",
  production: "made",
  count: "counted",
  adjustment: "adjusted",
  return: "returned",
  return_restock: "returned to the shelf",
}

function SizeRow({ r, allowed, packagingItems }: { r: StockRow; allowed: boolean; packagingItems: { id: string; name: string }[] }) {
  const margin = r.cost.known && r.pricePaise !== null && r.cost.totalPaise !== null ? r.pricePaise - r.cost.totalPaise : null
  return (
    <tbody className="border-t border-slate-100">
      <tr>
        <td className="py-1.5 pr-2 text-slate-800">
          {r.label}
          <span className="ml-2 inline-flex flex-wrap gap-1">
            {!r.verified && <Tag tone="amber">not verified</Tag>}
            {r.salePaused && <Tag tone="rose">paused</Tag>}
            {r.promotionOnly && <Tag tone="sky">promotion-only</Tag>}
          </span>
        </td>
        <td className="py-1.5 text-right tabular-nums">{r.physical}</td>
        <td className="py-1.5 text-right tabular-nums text-slate-600">{r.outstanding || "—"}</td>
        <td className={`py-1.5 text-right tabular-nums font-semibold ${r.shortage ? "text-rose-700" : "text-slate-400"}`}>{r.shortage || "—"}</td>
        <td className="py-1.5 text-right tabular-nums text-slate-600">{r.pricePaise !== null ? `₹${rupees(r.pricePaise)}` : "—"}</td>
        <td className="py-1.5 text-right tabular-nums text-slate-600" title={r.cost.missing.length ? `Not entered: ${r.cost.missing.join(", ")}` : undefined}>
          {r.cost.known && r.cost.totalPaise !== null ? `₹${rupees(r.cost.totalPaise)}` : <span className="text-amber-700">unknown</span>}
        </td>
        <td className={`py-1.5 text-right tabular-nums font-semibold ${margin === null ? "text-slate-400" : margin < 0 ? "text-rose-700" : "text-emerald-700"}`}>
          {margin === null ? "—" : `₹${rupees(margin)}`}
        </td>
      </tr>
      <tr>
        <td colSpan={7} className="pb-2">
          <details>
            <summary className="cursor-pointer text-[11px] text-slate-500">
              Settings, packaging and adjust
              {r.cost.missing.length ? <span className="text-amber-700"> · cost missing: {r.cost.missing.join(", ")}</span> : null}
              {r.verified && r.verifiedAt ? <span> · counted {r.verifiedQty} on {r.verifiedAt.slice(0, 10)} by {r.verifiedBy}</span> : null}
            </summary>
            <div className="mt-2 space-y-3 rounded-lg bg-slate-50 p-3">
              <ControlsForm
                variantId={r.variantId}
                allowed={allowed}
                value={{
                  promotionOnly: r.promotionOnly,
                  salePaused: r.salePaused,
                  targetStock: r.targetStock,
                  lowStockThreshold: r.lowStockThreshold,
                  processingPaise: r.processingPaise,
                  overheadPaise: r.overheadPaise,
                  wastagePercent: r.wastagePercent,
                }}
              />
              <div>
                <h4 className="text-[11px] font-semibold text-slate-600">Packaging per unit</h4>
                <PackagingForm variantId={r.variantId} items={r.packaging} materials={packagingItems} allowed={allowed} />
              </div>
              <div>
                <h4 className="text-[11px] font-semibold text-slate-600">Add or remove units (not a count)</h4>
                <AdjustForm variantId={r.variantId} allowed={allowed} />
              </div>
            </div>
          </details>
        </td>
      </tr>
    </tbody>
  )
}

function Tag({ tone, children }: { tone: "amber" | "rose" | "sky"; children: React.ReactNode }) {
  const cls = { amber: "bg-amber-100 text-amber-800", rose: "bg-rose-100 text-rose-800", sky: "bg-sky-100 text-sky-800" }[tone]
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${cls}`}>{children}</span>
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title="Stock"
        description="What is on the shelf, what open orders still need, and what to count, make or price. Never stops a customer ordering."
      />
      <div className="space-y-4 px-6 py-4">{children}</div>
    </div>
  )
}
