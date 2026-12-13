import Link from "next/link"

export type ProductTab = "edit" | "health" | "growth"

/**
 * One product, three tabs: edit it, see its checks, follow its growth work. The edit form comes
 * first because editing is what people open a product for; the checks used to sit above the form.
 */
export function ProductTabs({ productId, active, toFix }: { productId: string; active: ProductTab; toFix?: number }) {
  const base = `/pranajiva/catalogue/${productId}`
  const tabs: Array<[ProductTab, string, string]> = [
    ["edit", "Edit product", base],
    ["health", toFix ? `Health checks · ${toFix} to fix` : "Health checks", `${base}?tab=health`],
    ["growth", "Growth", `${base}/growth`],
  ]
  return (
    <nav aria-label="Product sections" className="flex flex-wrap gap-1.5 px-6 pt-4">
      {tabs.map(([k, label, href]) => (
        <Link
          key={k}
          href={href}
          aria-current={k === active ? "page" : undefined}
          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold ${
            k === active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
