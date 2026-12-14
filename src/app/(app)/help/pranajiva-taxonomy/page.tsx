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

      <Callout tone="warn" title="Not on the website yet">
        pranajiva.in does not read the taxonomy yet. Edits here are safe to make and change nothing on the site
        until the switch-over, which is planned and approved separately.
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
          Each pillar and sub-group has a web address (slug). Until the switch-over it can change freely. After it,
          changing one means the old address needs a redirect so Google keeps the page&rsquo;s ranking.
        </p>
      </Section>
    </>
  )
}
