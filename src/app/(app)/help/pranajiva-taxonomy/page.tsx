import Link from "next/link"

import { Bullets, Callout, PageHeader, Section, Table } from "../_components/doc"

export const metadata = { title: "Handbook — PranaJiva taxonomy" }

export default function PranajivaTaxonomyHelpPage() {
  return (
    <>
      <PageHeader
        title="PranaJiva taxonomy"
        intro="How PranaJiva's products are organised: pillars, sub-groups, and where each product sits. Managed at PranaJiva → Taxonomy, without code or deploys."
      />

      <Callout tone="warn" title="This is live on the website">
        pranajiva.in builds its pillar pages (/collections/&lt;pillar&gt; and /collections/&lt;pillar&gt;/&lt;sub-group&gt;),
        product breadcrumbs, the homepage pillar tiles, the Journey, search, the sitemap and llms.txt from the
        taxonomy. A save shows on the site within five minutes. A pillar or sub-group with no live products is
        shown as &ldquo;Not on sale yet&rdquo; and kept out of Google until something is on it.
      </Callout>

      <Section title="Three things">
        <Table
          head={["Thing", "What it is", "Example"]}
          rows={[
            ["Pillar", "The big shelf; each becomes a page", "Personal Care"],
            ["Sub-group", "A need within a pillar; can sit under several pillars", "Massage Oils (Personal Care and Wellness)"],
            ["Placement", "A product shown in one pillar › sub-group", "Breast & Chest Massage Oil in Wellness › Breast Care"],
          ]}
        />
      </Section>

      <Section title="The rules">
        <Bullets
          items={[
            "Every live product has exactly one home. It sets the breadcrumb and what Google and AI tools are told.",
            "A product can also show in any number of other places. Its web address never changes, so there is no duplicate page.",
            "A product can only be placed in a pair ticked in the matrix.",
            "Nothing is deleted, only retired. Bring it back and its pairings and placements are as they were.",
            "A pillar or sub-group can't be retired while it is the home of a live product, and a pair can't be unticked while any product is placed in it. The message names the products to move first.",
            "Gift hampers stay in their own collection, outside the pillars.",
          ]}
        />
      </Section>

      <Section title="Where to do what">
        <Table
          head={["Task", "Where"]}
          rows={[
            ["Add, rename, reorder or retire a pillar or sub-group", "Taxonomy → Pillars & sub-groups (the lists under the matrix)"],
            ["Put a sub-group under a pillar", "Taxonomy → Pillars & sub-groups → tick the matrix cell"],
            ["Set one product's home and other places", "Catalogue → the product → Pillars panel, or Taxonomy → Product mapping"],
            ["Give several products the same home", "Taxonomy → Product mapping → tick them → Set home"],
            ["See how the website will look", "Taxonomy → Preview"],
            ["Find products with no home, and see who changed what", "Taxonomy → Audit"],
          ]}
        />
        <p>
          Open it: <Link href="/pranajiva/taxonomy" className="text-slate-900 underline">PranaJiva → Taxonomy</Link>.
        </p>
      </Section>

      <Section title="Web addresses">
        <p>
          Each pillar and sub-group has a web address (slug). It can change only while no live product is shown
          under it: once one is, the address is linked and in Google, so OPS refuses the change. Rename it
          instead; the address can stay. The old Glow Care and category addresses redirect to the new pages.
        </p>
      </Section>
    </>
  )
}
