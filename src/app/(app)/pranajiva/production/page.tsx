import Link from "next/link"
import { ist } from "@/lib/ist"
import { formatAmount, type Unit } from "@/lib/pranajiva/production"
import {
  belowTarget,
  getPlanningSettings,
  listBatches,
  listMaterials,
  loadLivePlan,
  productionReady,
  type Batch,
} from "@/lib/pranajiva/production-data"
import { SectionHeader } from "../_components/section"
import {
  AddMaterialForm,
  CancelBatchButton,
  LineTick,
  MaterialRow,
  PlanningSettingsForm,
  ReceiveTick,
  SampleSizeForm,
  StartBatchButton,
} from "./forms"

export const dynamic = "force-dynamic"

/**
 * What to buy and make for open orders and free samples.
 *
 * Top: everything open and not yet in a batch, worked out live on every visit. "Start batch" freezes
 * it. Below: open batches, ticked off line by line; when the last line is ticked the batch completes,
 * stock goes down by what was used, and only what is still open stays on screen.
 */
export default async function ProductionPage() {
  const ready = await productionReady()
  if (!ready) {
    return (
      <Shell>
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          The production tables are not set up on this server yet. Apply the ProductionPlanning migration.
        </p>
      </Shell>
    )
  }
  const [plan, batches, materials, settings, suggestions] = await Promise.all([
    loadLivePlan(),
    listBatches(),
    listMaterials(),
    getPlanningSettings(),
    belowTarget().catch(() => []),
  ])
  const nothingReady = plan.orders + plan.samples === 0
  const missingCosts = materials.filter((m) => m.unitCostPaise === null).length
  const nothingOpen = nothingReady && plan.waitingOrders + plan.waitingSamples === 0

  return (
    <Shell>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SampleSizeForm initial={plan.sampleSize} disabled={false} />
          {plan.stockOn && <PlanningSettingsForm capacity={settings.dailyCapacityUnits} targetDays={settings.fulfilmentTargetDays} />}
          <Link href="/pranajiva/production/recipes" className="text-xs font-semibold text-slate-700 hover:underline">
            Recipes and raw materials →
          </Link>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Open now, not in a batch</h2>
            <p className="text-[11px] text-slate-500">
              {nothingOpen
                ? "Nothing waiting. New orders and sample requests appear here as they come in."
                : `Ready for a batch: ${plan.orders} order(s), ${plan.samples} sample(s). Waiting for setup: ${plan.waitingOrders} order(s), ${plan.waitingSamples} sample(s). Updated every time you open this page.`}
              {plan.stockOn && " Shelf stock is used only for sizes that have been counted on the Stock page."}
            </p>
          </div>
          <StartBatchButton disabled={nothingReady} label="Start batch with the ready ones" suggestions={plan.stockOn ? suggestions : []} />
        </div>

        {plan.waiting.length > 0 && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
            <h3 className="text-xs font-semibold text-amber-900">Waiting for setup — not counted, kept out of batches</h3>
            <p className="text-[11px] text-amber-800">
              An order or sample joins a batch only when every item in it has a pack size and a recipe.
              {plan.sampleSize === null ? " Set the free sample size above (for example 20 g)." : ""}{" "}
              <Link href="/pranajiva/production/recipes" className="underline">
                Add recipes
              </Link>
            </p>
            <table className="mt-2 w-full text-xs">
              <tbody>
                {plan.waiting.map((w) => (
                  <tr key={`${w.label}|${w.gap}`} className="border-t border-amber-100">
                    <td className="py-1 pr-2 text-amber-950">{w.label}</td>
                    <td className="py-1 pr-2 text-right tabular-nums">× {w.qty}</td>
                    <td className="py-1 pr-2 text-amber-800">{w.gap === "other items in its order" ? "waits for other items in its order" : `needs ${w.gap}`}</td>
                    <td className="py-1 text-right text-[11px] text-amber-700">
                      {[w.orders ? `${w.orders} order(s)` : "", w.samples ? `${w.samples} sample(s)` : ""].filter(Boolean).join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {plan.warnings.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
            {plan.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}

        {!nothingReady && (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">To make</h3>
              <table className="mt-2 w-full text-xs">
                <tbody>
                  {plan.products.map((p) => (
                    <tr key={p.key} className="border-t border-slate-100">
                      <td className="py-1.5 pr-2 text-slate-800">
                        {p.label}
                        {(p.fromStock > 0 || p.forStock > 0) && (
                          <span className="block text-[11px] text-slate-500">
                            {[p.fromStock > 0 ? `${p.fromStock} from the shelf` : "", p.forStock > 0 ? `${p.forStock} for stock` : ""].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums font-semibold">× {p.qty}</td>
                      <td className="py-1.5 text-right tabular-nums text-slate-500">
                        {p.amountEach !== null ? formatAmount(p.total, p.unit) : "—"}
                      </td>
                    </tr>
                  ))}
                  {plan.others.map((o) => (
                    <tr key={o.label} className="border-t border-slate-100">
                      <td className="py-1.5 pr-2 text-slate-800">{o.label} (hamper extra)</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums font-semibold">× {o.qty}</td>
                      <td />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Raw materials</h3>
              {plan.materials.length === 0 ? (
                <p className="mt-2 text-[11px] text-slate-500">Add recipes to see raw materials here.</p>
              ) : (
                <table className="mt-2 w-full text-xs">
                  <thead>
                    <tr className="text-[11px] text-slate-400">
                      <th className="py-1 text-left font-normal">Material</th>
                      <th className="py-1 text-right font-normal">Needed</th>
                      <th className="py-1 text-right font-normal" title="In stock minus what open batches have reserved">Available</th>
                      <th className="py-1 text-right font-normal">To buy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.materials.map((m) => (
                      <tr key={m.rawMaterialId} className="border-t border-slate-100">
                        <td className="py-1.5 pr-2 text-slate-800">{m.label}</td>
                        <td className="py-1.5 text-right tabular-nums">{formatAmount(m.needed, m.unit)}</td>
                        <td className="py-1.5 text-right tabular-nums text-slate-500">{formatAmount(m.inStock, m.unit)}</td>
                        <td className={`py-1.5 text-right tabular-nums font-semibold ${m.toBuy > 0 ? "text-rose-700" : "text-emerald-700"}`}>
                          {m.toBuy > 0 ? formatAmount(m.toBuy, m.unit) : "enough"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </section>

      {batches.open.map((b) => (
        <BatchCard key={b.id} batch={b} />
      ))}

      {batches.recent.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Completed batches</h2>
          <ul className="mt-2 space-y-1 text-xs text-slate-600">
            {batches.recent.map((b) => (
              <li key={b.id}>
                Batch {b.number} ·{" "}
                {b.completedAt
                  ? `${b.orders} order(s), ${b.samples} sample(s) · completed ${ist(b.completedAt)}${b.completedBy ? ` by ${b.completedBy}` : ""}`
                  : `cancelled ${b.cancelledAt ? ist(b.cancelledAt) : ""}`}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Raw material stock</h2>
        <p className="text-[11px] text-slate-500">
          Received materials are added when you tick them in a batch; what a batch used is taken out once, when it completes.
          Open batches reserve what they need. Correct a figure here after a physical count. Packaging (jars, labels,
          boxes) goes in as pieces. Cost is what you pay per kg, litre or piece; blank means not known — it is never
          treated as free.
        </p>
        {missingCosts > 0 && (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
            {missingCosts} raw material(s) have no cost yet, so product costs and offer margins that use them show as unknown.
          </p>
        )}
        <table className="mt-3 w-full text-xs">
          <thead>
            <tr className="text-[11px] text-slate-400">
              <th className="py-1 text-left font-normal">Material</th>
              <th className="py-1 text-left font-normal">Unit</th>
              <th className="py-1 text-left font-normal">In stock</th>
              <th className="py-1 text-left font-normal">Cost</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {materials.map((m) => (
              <MaterialRow key={m.id} m={m} disabled={false} />
            ))}
          </tbody>
        </table>
        <div className="mt-3">
          <AddMaterialForm disabled={false} />
        </div>
      </section>
    </Shell>
  )
}

function BatchCard({ batch }: { batch: Batch }) {
  const pending = batch.lines.filter((l) => !l.done)
  const done = batch.lines.filter((l) => l.done)
  const groups: { kind: string; title: string }[] = [
    { kind: "material", title: "Buy (enter what arrived, then tick)" },
    { kind: "product", title: "Make (tick when made and packed)" },
    { kind: "other", title: "Hamper extras (tick when ready)" },
  ]
  return (
    <section className="rounded-xl border border-emerald-200 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Batch {batch.number} · {pending.length} of {batch.lines.length} still open
          </h2>
          <p className="text-[11px] text-slate-500">
            {batch.orders} order(s), {batch.samples} sample(s) · started {ist(batch.createdAt)}
            {batch.createdBy ? ` by ${batch.createdBy}` : ""}
          </p>
        </div>
        <CancelBatchButton id={batch.id} number={batch.number} />
      </div>
      {groups.map((g) => {
        const lines = pending.filter((l) => l.kind === g.kind)
        if (!lines.length) return null
        return (
          <div key={g.kind} className="mt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{g.title}</h3>
            <ul className="mt-1 divide-y divide-slate-100">
              {lines.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-3 py-1.5 text-xs">
                  {l.kind !== "material" && <LineTick id={l.id} done={false} label={l.label} />}
                  <span className="flex-1 text-slate-800">
                    {l.label}
                    {l.forStock && <span className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">for stock</span>}
                    {l.fromStock > 0 && <span className="ml-2 text-[11px] text-slate-500">({l.fromStock} taken from the shelf)</span>}
                  </span>
                  {l.kind === "material" ? (
                    <>
                      <span className="tabular-nums text-slate-600">
                        buy <strong>{l.toBuy > 0 ? formatAmount(l.toBuy, l.unit as Unit) : "nothing"}</strong>
                        <span className="text-slate-400"> · uses {formatAmount(l.needed, l.unit as Unit)}</span>
                      </span>
                      <ReceiveTick id={l.id} toBuy={l.toBuy} unit={l.unit} label={l.label} />
                    </>
                  ) : (
                    <span className="tabular-nums font-semibold">× {l.needed}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )
      })}
      {done.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[11px] text-slate-500">{done.length} done</summary>
          <ul className="mt-1 divide-y divide-slate-100">
            {done.map((l) => (
              <li key={l.id} className="flex items-center gap-3 py-1.5 text-xs text-slate-400">
                <LineTick id={l.id} done label={l.label} />
                <span className="flex-1 line-through">{l.label}</span>
                {l.kind === "material" && <span className="tabular-nums">received {formatAmount(l.received, l.unit as Unit)}</span>}
                <span>{l.doneBy}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title="Production"
        description="What to buy and make for open orders and free samples. Start a batch, tick it off, and only open work stays here."
      />
      <div className="space-y-4 px-6 py-4">{children}</div>
    </div>
  )
}
