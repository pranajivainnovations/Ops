import Link from "next/link"

import { linesOf, type Link as GuideLink, type Registry } from "@/lib/pranajiva/ingredient-links"

/**
 * Each ingredient line of this product, and whether it links to a guide. Read-only: links change
 * only in Ingredient links (draft → approve), and guides are added as the handbook describes.
 *
 * Same rules as the Readiness content gaps (lib/pranajiva/content-gaps.ts): an approved active row
 * for the exact line is a link; otherwise a published guide whose own match rule fits the line is
 * "not linked"; otherwise there is no guide yet.
 */
export function IngredientLinksCard({
  productId,
  ingredients,
  links,
  registry,
}: {
  productId: string
  ingredients: unknown
  links: GuideLink[] | null
  registry: Registry | null
}) {
  const lines = linesOf(ingredients)
  if (!lines.length) return null
  const guides = registry?.guides ?? []
  const rows = lines.map((line) => {
    const link = links?.find((l) => l.state === "active" && l.productId === productId && l.listedName.trim() === line)
    if (link) {
      const g = guides.find((x) => x.slug === link.guide)
      return { line, kind: "linked" as const, text: `${g?.name ?? link.guide} guide${g && !g.published ? " (not published yet)" : ""}` }
    }
    const fit = guides.find((g) => g.published && new RegExp(g.match.source, g.match.flags).test(line))
    return fit ? { line, kind: "unlinked" as const, text: `${fit.name} guide exists` } : { line, kind: "none" as const, text: "No guide yet" }
  })
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-bold text-slate-900">Ingredient links</h2>
      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">Which ingredient lines link to a guide on the product page.</p>
      {links === null || registry === null ? (
        <p className="mt-2 text-[11px] text-amber-800">The links could not be read just now.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((r) => (
            <li key={r.line} className="text-xs">
              <span className="block font-semibold text-slate-800">{r.line}</span>
              {r.kind === "linked" && <span className="text-emerald-800">Linked to the {r.text}</span>}
              {r.kind === "unlinked" && (
                <span className="text-amber-800">
                  {r.text}, not linked ·{" "}
                  <Link href="/pranajiva/ingredient-links" className="font-semibold underline">
                    Draft a link
                  </Link>
                </span>
              )}
              {r.kind === "none" && (
                <span className="text-slate-600">
                  {r.text} ·{" "}
                  <Link href="/help/content#new-product" className="font-semibold underline">
                    How to add a guide
                  </Link>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
