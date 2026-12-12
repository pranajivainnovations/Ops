import { getCurrentSession } from "@/lib/auth"
import { ist } from "@/lib/ist"
import { linkGaps, renderLinks } from "@/lib/pranajiva/ingredient-links"
import {
  isApprover,
  linksReady,
  loadApprovers,
  loadChanges,
  loadLinkProducts,
  loadLinks,
  loadRegistry,
  type StoredChange,
} from "@/lib/pranajiva/ingredient-links-data"
import { getDbPool } from "@/lib/db"
import { SectionHeader } from "../_components/section"
import { DraftActions, LinkRowActions, ProposeForm, type FormProduct } from "./forms"

export const dynamic = "force-dynamic"

/**
 * Which ingredient guide each product's listed ingredient links to, and back (Sprint 8 Phase B).
 * Every change is a draft with a preview of the exact public pages it changes; an approver on the
 * allowlist approves it, and the change is live within five minutes and queued for IndexNow.
 */
export default async function IngredientLinksPage() {
  const ready = await linksReady()
  if (!ready) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <SectionHeader title="Ingredient links" description="Product ↔ ingredient-guide links, with approval." />
        <p className="m-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          The ingredient-link tables are not set up on this server yet. The site keeps rendering the links approved on 10 Dec
          2026 until the IngredientLinks migration is applied.
        </p>
      </div>
    )
  }

  const session = await getCurrentSession()
  const [links, products, registry, changes, approvers, canDecide, holds] = await Promise.all([
    loadLinks(),
    loadLinkProducts(),
    loadRegistry(),
    loadChanges(),
    loadApprovers(),
    session?.userId ? isApprover(session.userId) : Promise.resolve(false),
    getDbPool()
      .query(`SELECT product_id, save_hold FROM pranajiva.product_controls WHERE save_hold IS NOT NULL`)
      .then((r) => new Map<string, string>(r.rows.map((x) => [x.product_id, x.save_hold])))
      .catch(() => new Map<string, string>()),
  ])
  const byId = new Map(products.map((p) => [p.id, p]))
  const guideName = (slug: string) => registry?.guides.find((g) => g.slug === slug)?.name ?? slug
  const rendered = registry ? renderLinks(links, products, registry) : null
  const gaps = linkGaps(links, products)
  const drafts = changes.filter((c) => c.state === "draft")
  const history = changes.filter((c) => c.state !== "draft")

  const where = (productId: string, guide: string, listedName: string): string => {
    if (!rendered) return "unknown (registry unavailable)"
    const p = byId.get(productId)
    if (!p) return "nowhere — product gone"
    const onProduct = (rendered.get(`/shop/${p.handle}`) ?? []).some((l) => l.startsWith(`${listedName.trim()} → ${guide}`))
    const onGuide = (rendered.get(`/ingredients/${guide}`) ?? []).some((l) => l.startsWith(`${p.handle} as`))
    if (onProduct && onGuide) return "both pages"
    if (onGuide) return "guide only"
    if (onProduct) return "product page only"
    return "nowhere yet"
  }

  const formProducts: FormProduct[] = products.map((p) => ({
    id: p.id,
    title: p.title,
    status: p.status,
    lines: p.lines,
    variants: p.variants.map((v) => ({ id: v.id, title: v.title })),
    links: Object.fromEntries(
      links.filter((l) => l.productId === p.id && l.state === "active").map((l) => [l.guide, { listedName: l.listedName, variantIds: l.variantIds }])
    ),
    held: holds.get(p.id) ?? null,
  }))

  const sizeText = (productId: string, ids: string[] | null) => {
    if (!ids) return "all sizes"
    const vs = byId.get(productId)?.variants ?? []
    return `${ids.map((id) => vs.find((v) => v.id === id)?.title ?? "deleted size").join(", ")} only`
  }

  const linkBase = (c: StoredChange) => {
    const l = links.find((x) => x.productId === c.productId && x.guide === c.guide)
    const now = l ? { listedName: l.listedName, variantIds: l.variantIds, state: l.state } : null
    const norm = (b: StoredChange["base"]) => JSON.stringify(b && [b.listedName, b.variantIds ? [...b.variantIds].sort() : null, b.state])
    return norm(c.base) !== norm(now)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title="Ingredient links"
        description="Which guide each product's ingredient links to, and back. Draft a change, check its preview, then an approver approves it."
      />
      <div className="space-y-4 px-6 py-4">
        {!registry && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-900">
            The page registry on pranajiva.in (guides and holds) could not be read. Previews and approvals are unavailable
            until it answers; the site is unaffected.
          </p>
        )}
        <section className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Who approves</h2>
          {approvers.length === 0 ? (
            <p className="mt-1">No approvers yet: drafts can be made, but nothing can be approved until the owner names approvers.</p>
          ) : (
            <p className="mt-1">{approvers.map((a) => a.name || a.email || a.id).join(", ")}.</p>
          )}
          <p className="mt-1 text-[11px] text-slate-400">
            {canDecide ? "You can approve. " : "You can draft changes; approval needs an approver. "}
            Approving your own draft is allowed and recorded as self-approved. Held pages ({registry ? [...registry.holds.productPages.map((h) => `/shop/${h}`), ...registry.holds.guidePages.map((s) => `/ingredients/${s}`)].join(", ") : "unknown"}) cannot change.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Drafts ({drafts.length})</h2>
          {drafts.length === 0 && <p className="text-xs text-slate-500">No open drafts.</p>}
          <ul className="space-y-4">
            {drafts.map((c) => {
              const p = byId.get(c.productId)
              const stale = linkBase(c)
              return (
                <li key={c.id} className="rounded-lg border border-slate-100 p-3 text-xs">
                  <p className="font-semibold text-slate-800">
                    {c.action === "add" ? "New link" : c.action === "remove" ? "Remove link" : "Change link"}: {p?.title ?? c.productId} →{" "}
                    {guideName(c.guide)}
                  </p>
                  <p className="text-slate-500">
                    {c.action !== "remove" && <>Line “{c.listedName}”, {sizeText(c.productId, c.variantIds)}. </>}
                    Drafted by {c.proposedBy}, {ist(c.proposedAt)}.{c.note ? ` “${c.note}”` : ""}
                  </p>
                  {stale && (
                    <p className="mt-1 text-amber-700">This link changed after the draft was previewed. Refresh the preview before approving.</p>
                  )}
                  {c.preview && (
                    <div className="mt-2 space-y-2">
                      {c.preview.pages.map((d) => (
                        <div key={d.path} className={`rounded border p-2 ${d.held ? "border-rose-200 bg-rose-50" : "border-slate-100"}`}>
                          <p className="font-mono text-[11px] text-slate-700">
                            {d.path} {d.held && <strong className="text-rose-700">held — cannot change</strong>}
                          </p>
                          <div className="mt-1 grid gap-2 sm:grid-cols-2">
                            <ul className="text-[11px] text-slate-500">
                              <li className="font-semibold">Now</li>
                              {d.before.length ? d.before.map((l) => <li key={l}>{l}</li>) : <li>no links</li>}
                            </ul>
                            <ul className="text-[11px] text-slate-700">
                              <li className="font-semibold">After approval</li>
                              {d.after.length ? d.after.map((l) => <li key={l}>{l}</li>) : <li>no links</li>}
                            </ul>
                          </div>
                        </div>
                      ))}
                      {c.preview.notes.map((n) => (
                        <p key={n} className="text-[11px] text-slate-500">
                          {n}
                        </p>
                      ))}
                    </div>
                  )}
                  <DraftActions id={c.id} canDecide={canDecide} stale={stale || Boolean(c.preview?.held.length)} />
                </li>
              )
            })}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Draft a change</h2>
          <ProposeForm
            products={formProducts}
            guides={(registry?.guides ?? []).map((g) => ({ slug: g.slug, name: g.name, published: g.published }))}
            disabled={!registry}
          />
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Approved links</h2>
          {gaps.length > 0 && (
            <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              {gaps.length} link{gaps.length === 1 ? "" : "s"} point at an ingredient line the product no longer has, so they show
              nowhere: {gaps.map((g) => `${g.product?.title ?? g.link.productId} “${g.link.listedName}” → ${guideName(g.link.guide)}`).join("; ")}.
              Draft a change to pick the right line, or remove the link.
            </p>
          )}
          <table className="w-full text-left text-xs">
            <thead className="text-[11px] text-slate-400">
              <tr>
                <th className="py-1">Product</th>
                <th>Line</th>
                <th>Guide</th>
                <th>Sizes</th>
                <th>Shows on</th>
                <th>Last page change</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {links.map((l) => {
                const p = byId.get(l.productId)
                const removed = l.state === "removed"
                return (
                  <tr key={l.id} className={removed ? "text-slate-400" : ""}>
                    <td className="py-1.5">{p?.title ?? l.productId}{p && p.status !== "published" ? ` (${p.status})` : ""}</td>
                    <td>{l.listedName}</td>
                    <td>{guideName(l.guide)}</td>
                    <td>{sizeText(l.productId, l.variantIds)}</td>
                    <td>{removed ? "removed" : where(l.productId, l.guide, l.listedName)}</td>
                    <td>{l.renderedChangedAt ? ist(l.renderedChangedAt) : "cutover"}</td>
                    <td className="text-right">
                      <LinkRowActions
                        productId={l.productId}
                        guide={l.guide}
                        listedName={l.listedName}
                        variantIds={l.variantIds}
                        removed={removed}
                        disabled={!registry}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">History</h2>
          <ul className="divide-y divide-slate-100 text-xs">
            {history.map((c) => (
              <li key={c.id} className="py-2">
                <span className="font-semibold">{c.state}</span> · {c.action} · {byId.get(c.productId)?.title ?? c.productId} →{" "}
                {guideName(c.guide)}
                {c.listedName ? ` (“${c.listedName}”)` : ""} · proposed by {c.proposedBy} {ist(c.proposedAt)} · {c.state === "withdrawn" ? "withdrawn" : "decided"} by{" "}
                {c.decidedBy} {c.decidedAt ? ist(c.decidedAt) : ""}
                {c.selfApproved ? " · self-approved" : ""}
                {c.decisionNote ? ` · “${c.decisionNote}”` : ""}
                {c.preview ? ` · ${c.preview.pages.length} page${c.preview.pages.length === 1 ? "" : "s"} changed` : ""}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

