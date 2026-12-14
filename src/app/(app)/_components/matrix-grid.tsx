import type { ReactNode } from "react"

/**
 * A taxonomy matrix: rows × columns, one cell per pairing. Shared by CrossFriend's
 * Occasion × Product Type (/taxonomy) and PranaJiva's Sub-group × Pillar (/pranajiva/taxonomy).
 *
 * Only the grid is shared. What a cell does is the caller's: CrossFriend renders a plain server
 * form per cell, PranaJiva a small client form that can show a refusal ("products are placed
 * here"). Each brand's data stays in its own tables — this component never reads any.
 *
 * Retired rows and columns stay visible, struck through, so their pairings can still be seen.
 */

export interface MatrixAxisItem {
  id: string
  label: string
  /** Shown before the label (an emoji or icon). */
  mark?: string | null
  /** Small grey text after a row label, e.g. its web address. */
  hint?: string | null
  active: boolean
}

export function cellClass(state: "live" | "paired-hidden" | "off"): string {
  const base = "h-7 w-7 rounded-md border text-sm font-bold transition disabled:opacity-60"
  if (state === "live") return `${base} border-amber-500 bg-amber-500 text-white hover:bg-amber-600`
  if (state === "paired-hidden") return `${base} border-slate-300 bg-slate-200 text-slate-400`
  return `${base} border-slate-200 bg-white text-transparent hover:border-amber-400 hover:bg-amber-50`
}

export function MatrixGrid({
  rowsLabel,
  rows,
  columns,
  cell,
}: {
  rowsLabel: string
  rows: MatrixAxisItem[]
  columns: MatrixAxisItem[]
  cell: (row: MatrixAxisItem, column: MatrixAxisItem) => ReactNode
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="sticky left-0 bg-white px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              {rowsLabel}
            </th>
            {columns.map((c) => (
              <th key={c.id} className="px-3 py-3 text-center">
                <span className={`block text-lg leading-none ${c.active ? "" : "opacity-30"}`}>{c.mark ?? "•"}</span>
                <span
                  className={`mt-1 block text-[11px] font-semibold ${
                    c.active ? "text-slate-700" : "text-slate-300 line-through"
                  }`}
                >
                  {c.label}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r.id} className={r.active ? "" : "bg-slate-50/60"}>
              <th scope="row" className="sticky left-0 bg-inherit px-5 py-2.5 text-left font-medium">
                {r.mark && <span className="mr-1.5">{r.mark}</span>}
                <span className={r.active ? "text-slate-900" : "text-slate-400 line-through"}>{r.label}</span>
                {r.hint && <span className="ml-1.5 font-mono text-[11px] font-normal text-slate-400">{r.hint}</span>}
              </th>
              {columns.map((c) => (
                <td key={c.id} className="px-3 py-2 text-center">
                  {cell(r, c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
