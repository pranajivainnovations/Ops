import Link from "next/link"
import { listHandles } from "@/lib/pranajiva/catalogue"
import { listMaterials, listRecipes, productionReady } from "@/lib/pranajiva/production-data"
import { SectionHeader } from "../../_components/section"
import { AddMaterialForm, RecipeEditor } from "../forms"

export const dynamic = "force-dynamic"

/**
 * Internal production recipes: % of each raw material in a product, plus process loss. Kept in OPS
 * only — separate from the ingredient list on the website, and never shown there.
 */
export default async function RecipesPage() {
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
  const [products, materials, recipes] = await Promise.all([listHandles(), listMaterials(), listRecipes()])
  const withRecipe = new Set(recipes.map((r) => r.productHandle))
  const titleOf = new Map(products.map((p) => [p.handle, p.title]))
  const withoutRecipe = products.filter((p) => !withRecipe.has(p.handle) && !/hamper/i.test(p.title))

  return (
    <Shell>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Raw materials</h2>
        <p className="text-[11px] text-slate-500">
          Add each raw material once ({materials.length} so far). Stock is kept on the{" "}
          <Link href="/pranajiva/production" className="underline">
            Production
          </Link>{" "}
          page.
        </p>
        <div className="mt-3">
          <AddMaterialForm disabled={false} />
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">New recipe</h2>
        <p className="text-[11px] text-slate-500">
          % of the product by weight (by volume for oils). Process loss adds extra to cover what is lost while making.
          Hampers need no recipe: they are counted through the products inside them.
        </p>
        <div className="mt-3">
          {materials.length === 0 ? (
            <p className="text-xs text-slate-500">Add raw materials first.</p>
          ) : (
            <RecipeEditor products={withoutRecipe} materials={materials} initial={null} disabled={false} />
          )}
        </div>
      </section>

      {recipes.map((r) => (
        <section key={r.productHandle} className="rounded-xl border border-slate-200 bg-white p-4">
          <RecipeEditor
            products={[{ handle: r.productHandle, title: titleOf.get(r.productHandle) ?? r.productHandle }]}
            materials={materials}
            initial={r}
            disabled={false}
          />
        </section>
      ))}
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title="Recipes"
        description="Internal production recipes. Used only to work out what to buy — never shown on the website."
      />
      <div className="space-y-4 px-6 py-4">
        <Link href="/pranajiva/production" className="text-xs font-semibold text-slate-700 hover:underline">
          ← Production
        </Link>
        {children}
      </div>
    </div>
  )
}
