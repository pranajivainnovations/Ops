import Link from "next/link"

import { Bullets, Callout, PageHeader, Section, Steps, SubSection, Table } from "../_components/doc"

export const metadata = { title: "Handbook — Knowledge & ingredient guides" }

const GEO = "/seo/pranajiva/geo"

function L({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-slate-900 underline">
      {children}
    </Link>
  )
}

/**
 * Where PranaJiva's written content is edited, where it is stored, and how a new product's
 * ingredients get a guide and a link. Written for the team after the 13 Dec 2026 hold release,
 * when the owner asked for it to be recorded step by step.
 *
 * Keep this true to the code: articles, remedies and practices are edited in the Studio mounted
 * at /pranajiva/knowledge (src/sanity) and stored in Sanity; ingredient guides are written in the
 * storefront code (Pranajiva-FrontStore src/lib/ingredients.ts); links live in the backend
 * (pranajiva.ingredient_links). If any of that moves, update this page in the same release.
 */
export default function ContentHandbookPage() {
  return (
    <>
      <PageHeader
        title="Knowledge & ingredient guides"
        intro="Where PranaJiva’s written content is created, where it is stored, and step by step how to publish an article, and how a new product’s ingredients get a guide and a link."
      />

      <Section title="Where each kind of content lives">
        <p>
          You write everything from OPS. Where it is <strong>stored</strong> depends on the kind of content, and that decides how fast a
          change reaches the site.
        </p>
        <Table
          head={["Content", "Written in", "Stored in", "Reaches pranajiva.in"]}
          rows={[
            [
              <strong key="a">Knowledge articles, remedies, practices, concerns</strong>,
              <L key="b" href="/pranajiva/knowledge">PranaJiva → Content → Write articles</L>,
              "Sanity (hosted content database)",
              "Within about 5 minutes of Publish",
            ],
            [
              <strong key="a">Product text</strong>,
              <span key="b">
                <L href="/pranajiva/catalogue">PranaJiva → Products → Catalogue</L> (ingredient lines, description, FAQ)
              </span>,
              "Our own database (backend)",
              "Within about 5 minutes of saving",
            ],
            [
              <strong key="a">Ingredient links</strong>,
              <L key="b" href="/pranajiva/ingredient-links">PranaJiva → Products → Ingredient links</L>,
              "Our own database (backend)",
              "Within about 5 minutes of approval",
            ],
            [
              <strong key="a">Ingredient guides</strong>,
              "Not in OPS yet: written by the developer",
              "The storefront’s code",
              "With the next storefront deploy",
            ],
          ]}
        />
        <Callout tone="info" title="“Our own CMS” — what that means today">
          <p>
            The <strong>Knowledge</strong> editor is inside OPS and is where the team writes, but it is Sanity Studio built into OPS. The
            articles it saves are stored in <strong>Sanity</strong>’s hosted database, and pranajiva.in reads them from there. You never
            need to open sanity.io itself.
          </p>
          <p>
            What it means in practice: the PranaJiva Sanity account must stay active. If Sanity is down, the site keeps showing the pages it
            already has, but new edits wait until it is back. The content is ours and can be exported at any time.
          </p>
        </Callout>
      </Section>

      <Section id="article" title="Publishing a Knowledge article, step by step">
        <Steps
          items={[
            <span key="1">
              Sign in to OPS and open <L href="/pranajiva/knowledge">PranaJiva → Content → Write articles</L>.
            </span>,
            "The first time, the editor asks you to sign in a second time. That is the Sanity login, and it records who made each edit. It is expected, not an error.",
            "Choose the type: Article, Remedy or Practice. All three get a page at pranajiva.in/knowledge/<slug>, so a slug can be used only once across all three.",
            "Fill in each tab: Content, then the type’s own tabs (for a remedy: Ingredients & method, Safety), then Attribution or Filing, then SEO.",
            "Click Publish. Until then the change is a draft and nothing on the site changes.",
            "Publish also tells search engines the page changed (IndexNow). You can see it in Search & AI → IndexNow. Nothing to do by hand.",
            "Use Open preview to check the live page. Allow up to 5 minutes for the change to show.",
          ]}
        />
        <Bullets
          items={[
            <span key="a">
              <strong>Unpublish</strong> takes the page off the site and tells search engines it was removed. <strong>Delete</strong> does the
              same and removes the document.
            </span>,
            <span key="b">
              Editing a published article creates a draft. The live page changes only when you click <strong>Publish</strong> again.
            </span>,
          ]}
        />
      </Section>

      <Section id="ingredients" title="Product, ingredient line, guide and link — the three pieces">
        <Table
          head={["Piece", "Example", "What it is"]}
          rows={[
            [
              <strong key="a">Ingredient line</strong>,
              "“Rice Powder” on Herbal Body Ubtan",
              "Plain text on the product, edited in the Catalogue. On its own it links nowhere.",
            ],
            [
              <strong key="a">Ingredient guide</strong>,
              "pranajiva.in/ingredients/rice",
              "A page about one ingredient: what it is, traditional use, what the evidence says, cautions and sources. Never a percentage.",
            ],
            [
              <strong key="a">Ingredient link</strong>,
              "Ubtan’s “Rice Powder” → Rice guide",
              "An approved row in Ingredient links. Once approved, the site links both ways: the product’s line links to the guide, and the guide lists the product.",
            ],
          ]}
        />
        <p>
          The link is the only piece that connects the other two. A guide with no approved link shows no product. An approved link to a guide
          that is not published yet simply waits, and appears when the guide goes live.
        </p>
      </Section>

      <Section id="new-product" title="Adding a new product with a new ingredient, step by step">
        <p>Example: a new product that contains turmeric, and there is no Turmeric guide yet.</p>
        <Steps
          items={[
            <span key="1">
              <strong>Add the product</strong> in <L href="/pranajiva/catalogue">PranaJiva → Products → Catalogue</L> with its ingredient lines
              (for example “Turmeric (Haldi) Powder”). It goes live with plain, unlinked ingredient names. That is normal. The product’s <strong>Ingredient links</strong> card shows each line as linked, “guide exists, not linked” or “no guide yet”.
            </span>,
            <span key="2">
              <strong>OPS flags the gap.</strong> Open <L href={`${GEO}/readiness`}>Search &amp; AI → To-do list</L>. It checks every published product’s ingredient lines and shows{" "}
              <strong>Missing guide: Turmeric</strong>, with every product that lists it. Its next action says <em>Improve</em> (a draft
              guide or an article already covers it) or <em>Write</em> (nothing does).
            </span>,
            <span key="3">
              <strong>Ask for the guide.</strong> Give the ingredient, the products it is in and anything you already have, such as an
              article or sources. The developer drafts it in the house format: plain claims, cautions with sources, no percentages.
            </span>,
            <span key="4">
              <strong>Approve the guide text.</strong> Check the facts and cautions. Health claims need a person who has checked the
              sources.
            </span>,
            <span key="5">
              <strong>The guide goes live</strong> with the next storefront deploy. It appears at /ingredients/&lt;name&gt; and in the
              sitemap, and is sent to IndexNow.
            </span>,
            <span key="6">
              <strong>Draft the link</strong> in <L href="/pranajiva/ingredient-links">PranaJiva → Products → Ingredient links</L>: choose the product,
              the guide, the ingredient line and the sizes that contain it, and write why. See{" "}
              <L href="/help/product-growth#ingredient-links">Product growth → Ingredient links</L>.
            </span>,
            <span key="7">
              <strong>Someone approves the link.</strong> The site then links both ways and the changed pages go to IndexNow. The to-do item
              closes itself the next time the To-do list checks.
            </span>,
          ]}
        />
        <Callout tone="info" title="Steps 5 and 6 can happen in either order">
          <p>
            You can draft and approve the link before the guide is published. It waits and appears when the guide goes live.
          </p>
        </Callout>
        <SubSection title="If the ingredient already has a guide">
          <p>
            Skip steps 3 to 5. The To-do list shows <strong>Not linked: Neem guide</strong> (for example) instead. Draft the link and have it
            approved.
          </p>
        </SubSection>
      </Section>

      <Section title="What is not possible yet">
        <Bullets
          items={[
            <span key="a">
              <strong>Writing or editing a guide in OPS.</strong> Guides are in the storefront’s code, so each new guide or change needs the
              developer and a deploy.
            </span>,
            <span key="b">
              <strong>Guides for ingredients no product uses.</strong> The /ingredients list shows only ingredients a PranaJiva product
              contains.
            </span>,
            <span key="c">
              <strong>An “Add a guide” button</strong> on a Missing guide item or an unlinked ingredient line.
            </span>,
          ]}
        />
        <p>
          A proposal covers all three: an <strong>Ingredient guide</strong> type in the Knowledge editor next to Articles, so the team writes
          guides the same way as articles, including guides for ingredients we do not sell. It is waiting for the owner’s approval. This
          page will be updated when it ships.
        </p>
      </Section>

      <Section title="Questions people ask">
        <SubSection title="I published an article but the site has not changed.">
          <p>
            Wait 5 minutes and reload. If it still has not changed, check that you clicked Publish and that the editor shows no unpublished changes for the document.
          </p>
        </SubSection>
        <SubSection title="A product’s ingredient is not clickable.">
          <p>
            Either there is no guide for it yet, or the link has not been approved. The product’s Ingredient links card (Edit product tab) and the To-do list tell you which: No guide yet / Missing guide, or Not linked.
          </p>
        </SubSection>
        <SubSection title="Can I change which guide an ingredient links to?">
          <p>
            Yes, in Ingredient links. Draft the change. It goes live only when someone approves it, and the old link stays until then.
          </p>
        </SubSection>
      </Section>
    </>
  )
}
