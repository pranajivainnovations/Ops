import Link from "next/link"

import { Bullets, Callout, PageHeader, Section, Steps, SubSection, Table } from "../_components/doc"

export const metadata = { title: "Handbook — Product growth" }

const GEO = "/seo/pranajiva/geo"

function L({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-slate-900 underline">
      {children}
    </Link>
  )
}

/**
 * How a gap becomes a measured change, and how to follow one product's work in one place.
 *
 * Covers the work screens (Readiness, Improvements, Ingredient links, the catalogue panels,
 * Business Impact) and then the Product growth workspace, which only gathers them. The workspace
 * is explained last on purpose: it is easy to read once you know where each of its rows lives.
 */
export default function ProductGrowthHandbookPage() {
  return (
    <>
      <PageHeader
        title="Product growth"
        intro="How a gap found by Search & AI becomes an owned, approved, measured change, and how to see all of one product’s work on a single page. Read Search & AI — start here and AI answers (GEO) first."
      />

      <Section title="The idea">
        <p>
          Work on a product is recorded in several places. Readiness items sit in the readiness list, page changes in the improvements
          register, link decisions in Ingredient links, and orders in OPS. Each of those screens stays the{" "}
          <strong>only place where its record changes</strong>.
        </p>
        <p>
          The <strong>Product growth</strong> page for a product reads all of them and lists that product’s work in one place. For each
          item it shows the issue, the evidence, the owner, the status, the next action and the outcome. It stores nothing of its own.
          Every item has an <strong>Open in …</strong> link back to the screen where you make the change.
        </p>
      </Section>

      <Section title="How we release: ship, then measure">
        <p>
          The goal is to make PranaJiva easier to find and more helpful to customers. Ready, approved improvements go live in{" "}
          <strong>meaningful batches</strong>, and we measure <em>after</em> release: the live site is always the starting point for the
          next comparison. SEO and GEO evidence decides what to improve next. It is not a reason to keep a ready change off the site.
        </p>
        <p>
          A <strong>hold</strong> freezes a product page or guide. It is the exception. Use one only for a documented{" "}
          <strong>customer</strong>, <strong>accuracy</strong> or <strong>operational</strong> reason, for example a label being
          corrected or stock that cannot be shipped. Write that reason in the hold itself, because it is what everyone sees. Never hold a
          page only to keep a measurement clean. While a product is held:
        </p>
        <Bullets
          items={[
            "the catalogue refuses edits to it;",
            "a draft ingredient-link change that would alter its page is refused;",
            <span key="c">
              its open, page-changing work shows as <strong>Deferred</strong>, with the hold’s own words as the reason;
            </span>,
            <span key="d">
              changes that are already live keep being measured. Measurement is never deferred.
            </span>,
          ]}
        />
        <Callout tone="good" title="No holds are in place">
          The measurement holds on Herbal Body Ubtan, Beetroot Face Pack, the Multani Mitti guide, the Natural Face Care ritual, the
          homepage Knowledge section and /llms.txt were all released on 13 December 2026, together with the work that was waiting for
          them. If a hold is ever placed, only the owner releases it. Do not work around one, for example by editing the same content
          somewhere else.
        </Callout>
      </Section>

      <Section id="readiness" title="To-do list (was Readiness)">
        <p>
          <L href={`${GEO}/readiness`}>Search & AI → To do → To-do list</L> is the list of everything missing, blocked or waiting on someone: connections,
          decisions, evidence and content gaps. Filter it by area, status or priority. Every change is kept in the item’s history.
        </p>
        <Table
          head={["Status", "Means", "What you do"]}
          rows={[
            [<span key="a"><strong>Waiting on someone</strong> (was Blocked)</span>, "Cannot move until something else happens", "Make sure the reason says what it waits for, and who"],
            [<span key="b"><strong>Needs doing</strong> (was Pending)</span>, "Needs doing, and nothing stops it", "Give it an owner, a due date and a next action"],
            [<span key="c"><strong>Can’t check yet</strong> (was Unknown)</span>, "The check could not read its evidence (e.g. the last crawl missed the page). Never set by hand", "Find out why the source is missing. It re-checks itself"],
            [<span key="d"><strong>Doing now</strong> (was In progress)</span>, "Someone is working on it", "Keep the next action current"],
            [<span key="e"><strong>Planned</strong> (was Scheduled)</span>, "Will happen on a known date", "Nothing until that date"],
            [<span key="f"><strong>Parked</strong> (was Deferred)</span>, "Parked on purpose, usually by a hold", "Nothing. It comes back when the reason ends"],
            [<span key="g"><strong>Done</strong> (was Completed)</span>, "Done", "Nothing"],
          ]}
        />
        <SubSection title="Two kinds of item">
          <Bullets
            items={[
              <span key="a">
                <strong>Worked out from a source.</strong> The status follows the screen the item links to (a connection, a crawl, the
                approved links), so you change it there, not here. The <strong>Content</strong> area works like this: missing ingredient
                guides, ingredients with no link, and live pages that differ from the approved links. It is re-checked each time the page
                is opened.
              </span>,
              <span key="b">
                <strong>Kept by people.</strong> You set the status yourself under <strong>Edit details</strong>, with a reason that goes
                into the history.
              </span>,
            ]}
          />
          <p>
            On both kinds you can set the <strong>owner</strong>, <strong>due date</strong>, <strong>next action</strong> and a{" "}
            <strong>Team Board task</strong>. To add something new, use <strong>Add a pending item…</strong>.
          </p>
        </SubSection>
      </Section>

      <Section id="improvements" title="Improvements — from idea to measured result">
        <p>
          An <strong>improvement</strong> is one change, on one or more pages or outside the website, linked to the opportunities it
          answers. They are numbered (#1, #2…) and live under <L href={`${GEO}/opportunities/improvements`}>Opportunities → Improvements</L>.
        </p>

        <SubSection title="The statuses, and what to do at each">
          <Table
            head={["Status", "What it means", "Your next step"]}
            rows={[
              [<strong key="a">Proposed</strong>, "Planned, not agreed", "Set a success signal, then Approve. Or close it as withdrawn"],
              [<strong key="b">Approved</strong>, "Agreed. The baseline is frozen now", "Start work through its linked task"],
              [<strong key="c">In progress</strong>, "Being made", "When it is published, press Record as live…"],
              [<strong key="d">Implemented</strong>, "Live on the site", "Wait for the next daily check, confirm the live page, then Mark verified"],
              [<strong key="e">Verified</strong>, "Confirmed live. Being measured", "Read each 7, 14 and 28-day comparison as it arrives"],
              [<strong key="f">Closed</strong>, "Finished, with a decision", "Nothing; open a new improvement for further work"],
            ]}
          />
        </SubSection>

        <SubSection title="Step by step">
          <Steps
            items={[
              <span key="1">
                <strong>Create it.</strong> From an opportunity press <strong>Plan an improvement</strong>, or press{" "}
                <strong>New improvement</strong>. Fill in: kind of change, priority (P0–P2), the page or pages (one per line, e.g.{" "}
                <em>/shop/beetroot-face-pack</em>), the opportunities it answers, owner and target date. Prefer improving an existing page
                to making a new one.
              </span>,
              <span key="2">
                <strong>Write the success signal.</strong> Say what should be observable if it works, e.g. “the product page is cited for
                PJ-09 by at least one engine; more impressions for beetroot face pack searches”. Write a concrete signal, not a percentage
                target or a promised ranking. You cannot approve without one.
              </span>,
              <span key="3">
                <strong>Approve before anything changes on the site.</strong> Pressing <strong>Approve</strong> freezes the baseline:
                what the AI answers, Google, Bing, Analytics and the crawlers showed for those pages. If an improvement was approved late,
                the baseline is marked <em>retrospective</em>.
              </span>,
              <span key="4">
                <strong>Do the work where it belongs.</strong> Under <strong>Brief and links</strong>, link where the work happens: a
                research topic, the Knowledge CMS document, the catalogue product, a website change, an external presence entry, or a{" "}
                <strong>Team Board</strong> task (create one or link an existing one). Press <strong>Start work</strong>. Product facts
                are only ever changed in the Catalogue.
              </span>,
              <span key="5">
                <strong>Record it as live.</strong> When the change is published, press <strong>Record as live…</strong> and give the
                date and time it went live, what actually changed, the revision (commit, CMS revision or product edit) and the pages
                changed. A change in an AI answer is never a reason to record something as live.
              </span>,
              <span key="6">
                <strong>Verify.</strong> The next daily check compares the page (crawl, fingerprint, sitemap, CMS, IndexNow). When the
                checks pass, look at the live page yourself and press <strong>Mark verified</strong> with a note of how you checked. If a
                check is wrong, you can verify “despite a failed check”, and you must give the reason.
              </span>,
              <span key="7">
                <strong>Read the outcome.</strong> See the next section.
              </span>,
              <span key="8">
                <strong>Close it with a decision</strong> once all three comparisons are in: <em>Keep the change</em>,{" "}
                <em>Extend (follow-up improvement)</em>, <em>Revisit later</em>, <em>Rolled back</em> or <em>Withdrawn</em>.
              </span>,
            ]}
          />
        </SubSection>

        <SubSection title="The 7, 14 and 28-day comparisons">
          <p>
            Each comparison sets equal windows side by side, one before the go-live day and one after it. The go-live day itself is left
            out. A comparison becomes due the day after its window ends, so a change live on 8 December has its 7-day comparison due on
            16 December.
          </p>
          <Bullets
            items={[
              <span key="a">
                <strong>AI answers</strong>: the 1st, 2nd and 4th weekly observations after the change, against the baseline.
              </span>,
              <span key="b">
                <strong>Search</strong>: Google and Bing impressions, clicks and position for the pages, using final days only.
              </span>,
              <span key="c">
                <strong>Analytics</strong>: sessions that began on the pages. These are observed downstream and never credited to the
                change.
              </span>,
              <span key="d">
                <strong>Verified crawler visits</strong> to the pages.
              </span>,
            ]}
          />
          <p>
            A window freezes itself once Google’s final data is in, which takes up to a week. Or press{" "}
            <strong>Freeze 7-day comparison</strong> (14, 28) yourself. A frozen comparison is kept. Re-evaluating makes a new one with a
            reason, and the first one stays.
          </p>
          <Table
            head={["Outcome label", "How to say it"]}
            rows={[
              [<strong key="a">improved observed signal</strong>, "“After the change, X went from a to b.” Not “the change caused it”"],
              [<strong key="b">unchanged</strong>, "No material difference in the window"],
              [<strong key="c">worse</strong>, "Lower after than before. Look for other causes before blaming the change"],
              [<strong key="d">mixed</strong>, "Some signals up, some down"],
              [<strong key="e">insufficient data</strong>, "Too few impressions, answers or sessions to compare. Common on new pages; wait for 28 days"],
            ]}
          />
        </SubSection>

        <SubSection title="If something goes wrong">
          <Bullets
            items={[
              <span key="a">
                <strong>Record a rollback…</strong> if the change is undone on the site. The measurement record stays.
              </span>,
              <span key="b">
                <strong>Back to proposed</strong> or <strong>Back to in progress</strong> to step back before it is live.
              </span>,
              <span key="c">
                The scope (pages, opportunities) can be changed only before it goes live, and after approval only with a reason. After
                that, open a new improvement.
              </span>,
            ]}
          />
        </SubSection>
      </Section>

      <Section id="ingredient-links" title="Ingredient links">
        <p>
          <L href="/pranajiva/ingredient-links">PranaJiva → Ingredient links</L> decides which ingredient guide each product’s ingredient
          links to. For where guides come from and the full steps for a new product, see <L href="/help/content#new-product">Knowledge & ingredient guides</L>. The site links both ways:
        </p>
        <Bullets
          items={[
            <span key="a">
              <strong>Forward</strong>: the product page’s ingredient line links to the guide (Beetroot Face Pack → the Besan guide).
            </span>,
            <span key="b">
              <strong>Reverse</strong>: the guide lists the products that contain it (Besan guide → Beetroot Face Pack).
            </span>,
          ]}
        />
        <SubSection title="Changing a link">
          <Steps
            items={[
              "Under Draft a change, choose the product, the ingredient guide, the ingredient line that carries the link, and the sizes that contain it. Write why: the reviewer sees it.",
              "Check the preview. It shows each affected page, with its links before and after approval.",
              "Someone approves or rejects it. Anyone signed in to OPS can draft, approve or reject, and approving your own draft is flagged as self-approved in the history.",
              "Once approved, the site shows the change, the changed pages’ sitemap dates move, and those pages are queued for IndexNow. The confirmation says how many were queued.",
            ]}
          />
          <Callout tone="info" title="Messages you may see">
            <p>
              <strong>“On a measurement hold: a draft will be refused.”</strong> The product or guide is held. Read the hold’s reason,
              and wait for it to be released.
            </p>
            <p>
              <strong>“This link changed after the draft was previewed.”</strong> Someone else changed it first. Refresh the preview
              before approving.
            </p>
          </Callout>
        </SubSection>
      </Section>

      <Section title="On the product page in the Catalogue">
        <p>
          Open <L href="/pranajiva/catalogue">PranaJiva → Products → Catalogue</L> and click a product. It has three tabs:
        </p>
        <Table
          head={["Tab", "What it shows"]}
          rows={[
            [
              <strong key="a">Edit product</strong>,
              "The form, first. Every field says where it shows on the site, or that it is not shown. Beside it: a Health checks summary, Ingredient links (each ingredient line and whether it links to a guide), Priority, Sizes and packed weight, Photos, Price, and Archive.",
            ],
            [
              <strong key="b">Health checks</strong>,
              "Advice only, never a block on saving. Catalogue checks list what blocks Google Shopping, what could be better, and what can’t be checked yet; each “Fix in” link opens the field on the Edit product tab. For pilot products (today Beetroot Face Pack) it also shows Search & AI visibility: Google indexing and search numbers, the Google feed status of each size, the AI questions about the product (cost preview only, never a run) and sources not connected yet.",
            ],
            [
              <strong key="c">Growth</strong>,
              "The Product growth workspace below. On every product.",
            ],
          ]}
        />
        <p>
          The tab label says how many things are <strong>to fix</strong>, for example “Health checks · 1 to fix”. Priority is the order
          products are reviewed in; it approves nothing. Packed weight is the sealed parcel on the scale, not the net fill.
        </p>
      </Section>

      <Section id="workspace" title="The Product growth workspace">
        <p>
          Catalogue → the product → the <strong>Growth</strong> tab. From top to bottom:
        </p>
        <Bullets
          items={[
            <span key="a">
              <strong>Hold banner</strong>: “Held — page changes are Deferred”, with the hold’s reason, if the product is held.
            </span>,
            <span key="b">
              <strong>Stage counts</strong>: how many items are at each stage.
            </span>,
            <span key="c">
              <strong>Evidence gaps</strong>: how many items have missing or delayed evidence.
            </span>,
            <span key="d">
              <strong>The items</strong>: one card each, in order of what needs a person first. Held and finished work comes last.
            </span>,
            <span key="e">
              <strong>Whole-order totals for orders containing this product</strong>: sales from Business Impact (below).
            </span>,
          ]}
        />

        <SubSection title="What each card shows">
          <Table
            head={["Field", "Meaning"]}
            rows={[
              [<strong key="a">Source</strong>, "Where the record lives: Catalogue checks, Search & AI visibility, Readiness list, Ingredient links or Improvements register"],
              [<strong key="b">Issue</strong>, "What is wrong or planned, in that source’s own words"],
              [<strong key="c">Status</strong>, "The stage, plus detail such as “overdue (due 16 Dec)” or “Deferred — product held”"],
              [<strong key="d">Evidence</strong>, "What the item rests on: checks, baselines, review windows, link directions"],
              [<strong key="e">Owner</strong>, "Who is responsible. “Not assigned” means nobody yet"],
              [<strong key="f">Next action</strong>, "The one thing to do next"],
              [<strong key="g">Outcome</strong>, "For live improvements: the frozen 7, 14 and 28-day results so far"],
              [<strong key="h">Approvals</strong>, "Who approved what, and when"],
              [<strong key="i">Open in …</strong>, "The link to the screen where this record is changed"],
            ]}
          />
        </SubSection>

        <SubSection title="The stages">
          <Table
            head={["Stage", "Means"]}
            rows={[
              [<strong key="a">Found — no owner yet</strong>, "A finding nobody owns. Assign it first"],
              [<strong key="b">Assigned</strong>, "Has an owner; not yet a proposed change"],
              [<strong key="c">Awaiting approval</strong>, "A proposed improvement, or a link draft waiting for a decision"],
              [<strong key="d">Approved — not yet live</strong>, "Agreed, baseline frozen, not published"],
              [<strong key="e">Live — measuring</strong>, "Published; comparisons are coming in"],
              [<strong key="f">Outcome reviewed</strong>, "All comparisons are frozen; waiting for a closing decision"],
              [<strong key="g">Deferred</strong>, "Parked, usually by the product’s hold; the reason is shown"],
              [<strong key="h">Closed</strong>, "Done, with a decision"],
            ]}
          />
        </SubSection>

        <SubSection title="Evidence warnings">
          <Table
            head={["Warning", "Means", "What you do"]}
            rows={[
              [
                <strong key="a">Missing</strong>,
                "A source could not be read, is not connected, or its check came back unknown",
                "Restore or connect the source, then re-check. Do not treat the item as fine",
              ],
              [
                <strong key="b">Delayed</strong>,
                "A comparison is due but not frozen yet, or a readiness item is past its due date",
                "Freeze the comparison (or wait for Google’s final data), or update the item",
              ],
              [
                <strong key="c">Stale</strong>,
                "The baseline was frozen after the change went live, or is retrospective",
                "Read the result with extra caution; say so when you report it",
              ],
            ]}
          />
        </SubSection>

        <SubSection title="Ingredient-link cards">
          <p>Each guide linked to the product shows both directions, checked against what the site actually shows:</p>
          <Table
            head={["Status", "Means"]}
            rows={[
              [<strong key="a">Approved — live both ways</strong>, "The product page links to the guide, and the guide links back"],
              [
                <strong key="b">Approved — forward link deferred (product held); reverse link live</strong>,
                "Approved, but the product page is held, so only the guide → product link shows yet",
              ],
              [<strong key="c">Approved — live state unknown</strong>, "The site’s page list could not be read, so neither direction could be checked"],
              [<strong key="d">Approved — superseded by a later change</strong>, "An older decision; the newest one for that guide is the one that counts"],
            ]}
          />
        </SubSection>

        <SubSection title="The sales block — read the label">
          <Callout tone="warn" title="Whole-order totals, which overlap">
            <p>
              The figures are the full value of every order that <em>contained</em> this product, not the value of this product alone.
              An order with three products appears on all three products’ pages. <strong>Never add these figures together</strong>{" "}
              across products. Use <L href={`${GEO}/impact`}>Business Impact</L> for site totals.
            </p>
          </Callout>
        </SubSection>

        <SubSection title="Worked example — Beetroot Face Pack (after the 13 December 2026 release)">
          <Bullets
            items={[
              <span key="a">There is no hold banner: the product was released on 13 December.</span>,
              <span key="b">
                Improvements <strong>#6</strong> and <strong>#7</strong> are <em>Live — measuring</em>, live since 8 December. Their
                7-day comparison is due 16 December. The 13 December release changed the page inside that window, so read those results as
                “both changes together”, not as #6 or #7 alone.
              </span>,
              <span key="c">
                All three ingredient links (Multani Mitti, Besan, Beetroot) are <em>live both ways</em>.
              </span>,
              <span key="d">
                The packed-weight fixes and the GEO citation task are open work again (<em>Found — no owner yet</em>). Give them an
                owner.
              </span>,
              <span key="e">
                The two Merchant Center items show <em>Missing</em> evidence, because Merchant Center is not connected.
              </span>,
            ]}
          />
          <p>
            Reading it out loud: “Two earlier changes and the 13 December release are being measured together; the first check is on
            the 16th. Three small fixes need an owner. Merchant Center status is unknown, not fine.”
          </p>
        </SubSection>
      </Section>

      <Section id="impact" title="Business Impact">
        <p>
          <L href={`${GEO}/impact`}>Search & AI → Results → Business impact</L> puts how people arrive and what they do (from Google Analytics 4) beside what
          was actually ordered (from OPS). Choose the period at the top.
        </p>
        <Table
          head={["Section", "What it shows", "Keep in mind"]}
          rows={[
            [<strong key="a">How people arrive</strong>, "Sessions by Analytics channel, against the period before", "Analytics only sees visitors who accepted analytics cookies"],
            [<strong key="b">Visits from AI assistants</strong>, "Analytics’ “AI Assistant” channel, plus AI tools it filed elsewhere (shown apart)", "Observed visits, not proof that an AI answer sent them"],
            [<strong key="c">Where visits start</strong>, "Landing pages, visits from AI assistants, purchases, and the work linked to each page", "Linked work is listed for context; visits are not credited to it"],
            [<strong key="d">What visitors do</strong>, "Key events such as enquiries", "Some events are not measured yet; it says so"],
            [<strong key="e">Orders: Analytics beside OPS</strong>, "Purchases Analytics measured, and orders OPS recorded", "Never forced to match. OPS is the record of orders"],
            [<strong key="f">Test orders left out</strong>, "Orders a person excluded as tests, each with a reason", "Cancelled orders are never assumed to be tests"],
          ]}
        />
        <Callout tone="info" title="How an order’s source is known">
          If a customer accepted all cookies, the site remembers how they arrived (for example from an AI assistant) and sends it with
          the order. Otherwise the order shows <strong>Not captured</strong>. It still counts in the totals, and nobody guesses a source
          for it.
        </Callout>
      </Section>

      <Section title="Questions people ask">
        <Table
          head={["Question", "Answer"]}
          rows={[
            ["Can I edit a held product “just a little”?", "No. A hold exists for a documented customer, accuracy or operational reason. Add a readiness item with the change you want, so it is ready when the hold ends."],
            ["Should we hold a page so we can measure a change cleanly?", "No. Ship ready improvements in batches and measure after release. Several changes in one window are read together, and that is fine."],
            ["Visits went up after our change. Can I say it worked?", "Say what was observed: “after the change, visits to the page went from a to b”. Never claim the change caused it."],
            ["The workspace shows nothing for a source.", "Check the evidence-gaps count: an unreadable source is listed as missing, not left blank. If it says “No open work found in any source”, there is genuinely nothing open."],
            ["Where is the Product growth button?", "It is now the Growth tab on every product. Only pilot products (Beetroot Face Pack) also show the AI questions and Search & AI visibility on the Health checks tab."],
            ["Who approves link and improvement changes?", "Anyone signed in to OPS. Self-approval is allowed but flagged, so ask a colleague when you can."],
            ["A comparison says “insufficient data”.", "Normal for a page with few impressions. Wait for the 14 and 28-day results before deciding."],
          ]}
        />
      </Section>
    </>
  )
}
