"use client"

import { useActionState } from "react"

import type { CatalogueProduct } from "@/lib/pranajiva/catalogue"
import { PRIORITIES, type Priority } from "@/lib/pranajiva/readiness"
import { addSize, saveStock, saveWeight, setPriority, type ActionResult } from "../actions"

const EMPTY: ActionResult = {}

const box =
  "mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"

const button =
  "rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"

function Result({ state }: { state: ActionResult }) {
  if (state.error) return <p className="mt-2 text-[11px] text-rose-700">{state.error}</p>
  if (state.ok) return <p className="mt-2 text-[11px] text-emerald-700">{state.ok}</p>
  return null
}

/**
 * Review priority. Lives outside the product record (pranajiva.product_controls), so it stays
 * editable while a product is held for measurement.
 */
export function PriorityPanel({
  productId,
  priority,
  prioritySet,
  setBy,
  setAt,
  available,
}: {
  productId: string
  priority: Priority
  prioritySet: boolean
  setBy: string | null
  setAt: string | null
  available: boolean
}) {
  const [state, action, pending] = useActionState(setPriority, EMPTY)

  return (
    <section id="priority" className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-bold text-slate-900">Priority</h2>
      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
        The order products are reviewed in. It does not approve spend or publication, and changing it
        never touches the product or its page.
      </p>
      <form action={action} className="mt-3 flex items-end gap-2">
        <input type="hidden" name="productId" value={productId} />
        <label className="flex-1">
          <span className="block text-[11px] font-semibold text-slate-700">Priority</span>
          <select name="priority" defaultValue={priority} disabled={!available} className={box}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
                {p === "P1" ? " — review first" : p === "P3" ? " — default for new products" : ""}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={pending || !available} className={`mb-0.5 ${button}`}>
          Set
        </button>
      </form>
      <p className="mt-2 text-[10px] text-slate-400">
        {!available
          ? "Not set up on this server yet (the CatalogueControls migration has not been applied)."
          : prioritySet
            ? `Set by ${setBy ?? "unknown"}${setAt ? ` on ${new Date(setAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}` : ""}.`
            : "No priority recorded yet, so it is P3 by default."}
      </p>
      <Result state={state} />
    </section>
  )
}

function WeightForm({ productId, variant }: { productId: string; variant: CatalogueProduct["variants"][number] }) {
  const [state, action, pending] = useActionState(saveWeight, EMPTY)
  return (
    <form action={action}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="variantId" value={variant.id} />
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="block truncate text-[11px] font-semibold text-slate-700">
            {variant.title || "Default"}
            {variant.sku && <span className="ml-1 font-mono font-normal text-slate-400">{variant.sku}</span>}
          </span>
          <span className="block text-[10px] text-slate-400">Packed weight, grams</span>
          <input
            name="weightGrams"
            inputMode="numeric"
            defaultValue={variant.weightGrams === null ? "" : String(variant.weightGrams)}
            placeholder="e.g. 180"
            className={`${box} tabular-nums`}
          />
        </label>
        <button type="submit" disabled={pending} className={`mb-0.5 ${button}`}>
          Save
        </button>
      </div>
      <Result state={state} />
    </form>
  )
}

/** Stock on hand for one size: the number the product page shows as "N available". */
function StockForm({ productId, variant }: { productId: string; variant: CatalogueProduct["variants"][number] }) {
  const [state, action, pending] = useActionState(saveStock, EMPTY)
  const tracked = variant.manageInventory
  const qty = variant.inventoryQuantity ?? 0
  return (
    <form action={action}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="variantId" value={variant.id} />
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="block text-[10px] text-slate-400">Stock available</span>
          <input
            name="stock"
            inputMode="numeric"
            required
            defaultValue={tracked ? String(qty) : ""}
            placeholder="e.g. 1000"
            className={`${box} tabular-nums`}
          />
        </label>
        <button type="submit" disabled={pending} className={`mb-0.5 ${button}`}>
          Save
        </button>
      </div>
      {(!tracked || qty <= 0) && (
        <p className="mt-1 text-[10px] text-amber-700">
          {tracked
            ? "0 in stock: the website shows Out of Stock (while Stock tracking is off)."
            : "No stock set yet: the website shows Out of Stock until a number is saved (while Stock tracking is off)."}
        </p>
      )}
      <Result state={state} />
    </form>
  )
}

/**
 * Sizes: the packed weight of each, and a new size.
 *
 * Packed weight is the sealed parcel on the scale — jar or pouch, lid, filler — which is what Google
 * Shopping and the courier use. The net fill belongs in the size name ("250 g Refill"), where the
 * storefront and the feed already read it.
 */
export function SizesPanel({ product }: { product: CatalogueProduct }) {
  const [state, action, pending] = useActionState(addSize, EMPTY)

  return (
    <section id="sizes" className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-bold text-slate-900">Sizes and stock</h2>
      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
        Packed weight is the sealed parcel on the scale, not the net fill. The net fill goes in the
        size name, e.g. &ldquo;250 g Refill&rdquo;.
      </p>
      <p className="mt-1 text-[11px] leading-snug text-slate-500">
        Counts, cost to make, packaging, target stock, pause and promotion-only are on the{" "}
        <a href="/pranajiva/stock" className="font-semibold text-slate-700 underline">
          Stock page
        </a>
        .
      </p>

      <div className="mt-3 space-y-3">
        {product.variants.map((v) => (
          <div key={v.id} className="space-y-1.5">
            <WeightForm productId={product.id} variant={v} />
            <StockForm productId={product.id} variant={v} />
          </div>
        ))}
        {product.variants.length === 0 && (
          <p className="text-[11px] text-slate-500">This product has no sizes, so it cannot be bought.</p>
        )}
      </div>

      <details className="mt-4 border-t border-slate-100 pt-3" open={Boolean(state.error)}>
        <summary className="cursor-pointer text-[11px] font-semibold text-slate-700">Add a size</summary>
        <form action={action} className="mt-2 space-y-2">
          <input type="hidden" name="productId" value={product.id} />
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-700">Size name</span>
            <input name="title" required placeholder="250 g Refill" className={box} />
          </label>
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-700">SKU</span>
            <input name="sku" required placeholder="PJ-XXX-250-REFILL" className={`${box} font-mono`} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-700">Price, ₹</span>
              <input name="priceRupees" required inputMode="decimal" placeholder="499" className={`${box} tabular-nums`} />
            </label>
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-700">Packed weight, g</span>
              <input name="weightGrams" inputMode="numeric" placeholder="optional" className={`${box} tabular-nums`} />
            </label>
          </div>
          <label className="block">
            <span className="block text-[11px] font-semibold text-slate-700">Opening stock</span>
            <input name="stock" inputMode="numeric" placeholder="0" className={`${box} tabular-nums`} />
            <span className="mt-0.5 block text-[10px] text-slate-400">
              Used only when this product tracks stock; the new size follows the existing sizes.
            </span>
          </label>
          <button type="submit" disabled={pending} className={`w-full ${button}`}>
            Add size
          </button>
          <p className="text-[10px] text-slate-400">
            The size goes live with the product: on a published product it appears on the site and in
            the Google feed. Removing a size is done in Medusa&rsquo;s admin.
          </p>
        </form>
        <Result state={state} />
      </details>
    </section>
  )
}
