import Link from "next/link"

import { Bullets, Callout, PageHeader, Section, Steps, SubSection, Table, Term } from "../_components/doc"

export const metadata = { title: "Handbook — Search & AI: start here" }

function L({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-slate-900 underline">
      {children}
    </Link>
  )
}

/**
 * The front door to the PranaJiva search and AI handbook.
 *
 * Written for someone on the OPS team learning this on their own: what the tools are for, the
 * rules that stop people drawing wrong conclusions, a training path, the daily and weekly routine,
 * and the SEO health monitor. The two pages after it (AI answers, Product growth) go deeper.
 */
export default function SearchAiStartPage() {
  return (
    <>
      <PageHeader
        title="Search & AI — start here"
        intro="How PranaJiva is found on Google, Bing and AI assistants such as ChatGPT and Gemini, and how the OPS team turns what it sees into approved, measured improvements. Read this page first, then AI answers (GEO), then Product growth."
      />

      <Section title="What these tools are for">
        <p>The Search &amp; AI tools in OPS answer three questions about pranajiva.in, in this order:</p>
        <Table
          head={["Question", "Where you answer it", "In one line"]}
          rows={[
            [
              <strong key="a">Can search engines find and read our pages?</strong>,
              <L key="b" href="/seo/pranajiva">Search &amp; AI → Google &amp; Bing</L>,
              "A daily check of the site the way Google sees it: sitemap, indexing, titles, structured data, links, images and the product feed.",
            ],
            [
              <strong key="c">Do AI assistants know us, and do they recommend or cite us?</strong>,
              <L key="d" href="/seo/pranajiva/geo">Results → AI answers</L>,
              "The same 25 questions are asked every week and the answers are kept as evidence: was PranaJiva named, recommended, cited, and were the facts right?",
            ],
            [
              <strong key="e">What should we change, and did it help?</strong>,
              <span key="f">
                <L href="/seo/pranajiva/geo/readiness">To-do list</L>, <L href="/seo/pranajiva/geo/opportunities/improvements">Improvements</L>,{" "}
                <L href="/pranajiva/ingredient-links">Ingredient links</L>, and each product’s <strong>Product growth</strong> page
              </span>,
              "Every gap becomes a task with an owner, gets approved, goes live, and is compared against a frozen “before” picture at 7, 14 and 28 days.",
            ],
          ]}
        />
        <p>
          GEO means <em>generative engine optimisation</em>: being visible inside AI answers, not only in the list of blue links. SEO
          and GEO share most of the work. A clear, correct, well-linked page helps both.
        </p>
      </Section>

      <Section id="finding-your-way" title="Finding your way">
        <p>
          Everything for PranaJiva is in the <strong>PranaJiva</strong> menu, grouped by job: <strong>Shop</strong>, <strong>Products</strong>{" "}
          (Catalogue, Ingredient links), <strong>Content</strong> (Write articles) and <strong>Search &amp; AI</strong>. Start at{" "}
          <L href="/seo/pranajiva/start">Search &amp; AI → Start here</L>: what needs you, how we are doing, and what changed lately.
        </p>
        <p>Every Search &amp; AI screen has the same five headings at the top, and one line saying what the screen shows and what to do there.</p>
        <Table
          head={["Heading", "Screens"]}
          rows={[
            [<strong key="a">Start here</strong>, "Start here"],
            [<strong key="b">To do</strong>, "To-do list · Ideas · Improvements · Check facts about us"],
            [<strong key="c">Results</strong>, "Business impact · AI answers · Trends · Compare AI engines · Competitors · Keywords · Topics · Who AI cites · Weekly report"],
            [<strong key="d">Google &amp; Bing</strong>, "Problems to fix · Pages · Search traffic · AI crawlers · Pages to refresh · Sent to search engines"],
            [<strong key="e">Setup</strong>, "Questions we ask AI · Weekly AI check · AI check settings · Site check settings · Check history"],
          ]}
        />
        <SubSection title="Names that changed on 13 December 2026">
          <Table
            head={["Old name", "New name"]}
            rows={[
              ["GEO / GEO Intelligence / Overview & runs", "AI answers"],
              ["Readiness (Readiness & pending actions)", "To-do list"],
              ["Opportunities", "Ideas"],
              ["Fact review", "Check facts about us"],
              ["Sources", "Who AI cites"],
              ["Compare", "Compare AI engines"],
              ["SEO health → Problems", "Problems to fix"],
              ["Search performance", "Search traffic"],
              ["Freshness", "Pages to refresh"],
              ["IndexNow (tab)", "Sent to search engines"],
              ["Mute / Muted", "Ignore on purpose / Ignored on purpose"],
              ["Questions · Schedule · Settings · History", "Questions we ask AI · Weekly AI check · AI check settings or Site check settings · Check history"],
              ["Blocked · Pending · Unknown · In progress · Scheduled · Deferred · Completed", "Waiting on someone · Needs doing · Can’t check yet · Doing now · Planned · Parked · Done"],
              ["Catalogue: Readiness panel · Product growth button", "Health checks tab · Growth tab"],
              ["Knowledge articles (menu) · Product concepts (menu)", "Write articles · Product ideas"],
            ]}
          />
          <p>Only the names changed. Every screen, record and web address is the same, so old links and bookmarks still work.</p>
        </SubSection>
      </Section>

      <Section title="The loop every piece of work follows">
        <p>
          Nothing in these tools publishes anything by itself. They find problems and keep the evidence. People decide what to do,
          and then the result is measured. Every task you meet is somewhere in this loop:
        </p>
        <Steps
          items={[
            <span key="1">
              <strong>Find.</strong> The daily SEO check, the weekly AI benchmark and the content-gap check record what is missing or
              wrong. These appear as <em>problems</em>, <em>opportunities</em> or <em>readiness items</em>.
            </span>,
            <span key="2">
              <strong>Evidence.</strong> Each finding links to what it is based on: the crawled page, the AI answer, the search data.
              Open it before you act. If the evidence is missing, that is a finding in itself.
            </span>,
            <span key="3">
              <strong>Assign.</strong> Give it an owner, a due date and a next action. An item with no owner is nobody’s job.
            </span>,
            <span key="4">
              <strong>Approve.</strong> A change to the site becomes an <em>improvement</em>. Approving it freezes a{" "}
              <strong>baseline</strong>: what Google, Bing, the AI answers and the crawlers showed before anything changed.
            </span>,
            <span key="5">
              <strong>Publish.</strong> The change is made through its normal channel (CMS, catalogue, website code, Instagram) and
              recorded in OPS as live, with the date and what changed.
            </span>,
            <span key="6">
              <strong>Review the outcome.</strong> OPS compares equal periods before and after at 7, 14 and 28 days. Then a person
              closes the improvement with a decision: keep, extend, revisit later, roll back or withdraw.
            </span>,
          ]}
        />
      </Section>

      <Section title="Ground rules — read these twice">
        <p>
          Most mistakes with this data come from reading too much into it. These rules are built into the screens, and the team
          follows them too.
        </p>
        <Callout tone="warn" title="We observe; we do not claim cause">
          <p>
            If visits went up after a change, write “visits went up after the change”, not “the change brought visits”. Search and
            AI results move for many reasons we cannot see. OPS never credits a visit or an order to a piece of work, and nobody on
            the team should either.
          </p>
        </Callout>
        <Callout tone="info" title="N/A is not zero">
          <p>
            <strong>N/A</strong> means there was nothing to count: no data imported, no answer received, a source not connected.{" "}
            <strong>0</strong> means we counted and found none. Never report an N/A as a zero.
          </p>
        </Callout>
        <Bullets
          items={[
            <span key="a">
              <strong>Google and Bing are never added together.</strong> They define clicks, impressions and position differently, so
              they are always shown side by side.
            </span>,
            <span key="b">
              <strong>API answers and consumer-app answers are never mixed.</strong> An answer OPS fetched through an engine’s API and
              an answer someone copied from the ChatGPT app are different samples, and they are reported separately.
            </span>,
            <span key="c">
              <strong>One week is not a trend.</strong> With 25 questions a week, one week’s change proves nothing on its own. Look for
              the same direction over several weeks.
            </span>,
            <span key="d">
              <strong>Google’s latest days are provisional.</strong> Google revises its last two or three days. OPS shows them in grey
              and compares only final days.
            </span>,
            <span key="e">
              <strong>Approve before the change goes live.</strong> The baseline freezes at approval. If you approve after publishing,
              the baseline is rebuilt from older data and labelled <em>retrospective</em>, which is weaker evidence.
            </span>,
            <span key="f">
              <strong>Nothing paid runs without a preview.</strong> Every AI benchmark run shows its maximum cost first and needs a
              click to start. Monthly and per-run caps cannot be overridden from a run.
            </span>,
            <span key="g">
              <strong>Ship, then measure.</strong> Ready, approved improvements go live in meaningful batches, and are measured after
              release. A page is held only for a documented customer, accuracy or operational reason, never to keep a measurement clean.
              While a page is held, OPS refuses edits to it and its open work shows as <em>Deferred</em>.
            </span>,
            <span key="h">
              <strong>Health claims need a person.</strong> Nothing goes on the site or into an answer that promises a treatment or a
              cure. Claims about health, certification or testing are always checked against the approved facts.
            </span>,
          ]}
        />
      </Section>

      <Section title="Training path">
        <p>About three short sessions. All the practice is read-only: you can open anything below without changing a thing.</p>
        <SubSection title="Session 1 — this page and SEO health (45 minutes)">
          <Steps
            items={[
              <span key="1">Read this page to the end, including the glossary.</span>,
              <span key="2">
                Open <L href="/seo/pranajiva">Search &amp; AI → PranaJiva</L>. Find the score, the date of the last check and the top
                problem. Open the problem and read its “What to do”.
              </span>,
              <span key="3">
                Open <strong>Search traffic</strong>. Note Google’s and Bing’s clicks and impressions for the last 28 days, and
                the top three queries. Find the grey (provisional) days on the chart.
              </span>,
              <span key="4">
                Open <strong>AI crawlers</strong>. Which crawler visited most in the last 28 days? Which pages do AI crawlers visit
                most?
              </span>,
            ]}
          />
        </SubSection>
        <SubSection title="Session 2 — AI answers (60 minutes)">
          <Steps
            items={[
              <span key="1">
                Read <L href="/help/geo">AI answers (GEO)</L>.
              </span>,
              <span key="2">
                Open <L href="/seo/pranajiva/geo">Results → AI answers</L>. Open the latest weekly run, then one answer where PranaJiva was
                named and one where it was not. Compare what each engine searched for and what it cited.
              </span>,
              <span key="3">
                Open <strong>Trends</strong> and say in one sentence what changed over the last four weeks, using counts (“named in 6
                of 25”), not percentages alone.
              </span>,
            ]}
          />
        </SubSection>
        <SubSection title="Session 3 — product growth (60 minutes)">
          <Steps
            items={[
              <span key="1">
                Read <L href="/help/product-growth">Product growth</L>.
              </span>,
              <span key="2">
                Open <L href="/pranajiva/catalogue">PranaJiva → Catalogue</L> → Beetroot Face Pack → <strong>Product growth</strong>. For
                each item, say what stage it is at, who owns it and what happens next.
              </span>,
              <span key="3">
                Open one live improvement from that page. Find its success signal, its go-live date and when its 7-day comparison is
                due.
              </span>,
              <span key="4">
                Open <L href="/pranajiva/ingredient-links">Ingredient links</L>. Find Beetroot Face Pack’s links and say which
                direction of each link is live.
              </span>,
            ]}
          />
        </SubSection>
        <Callout tone="good" title="You are ready when you can explain, without notes">
          <Bullets
            items={[
              "why an N/A is not a zero, and why Google and Bing are never added together",
              "what freezes on approval, and what “retrospective” means",
              "why we ship first and measure after, and when a hold is justified",
              "what the 7, 14 and 28-day comparisons compare, and why they never prove cause",
            ]}
          />
        </Callout>
      </Section>

      <Section title="Your routine">
        <Table
          head={["When", "Where", "What you do", "Time"]}
          rows={[
            [
              <strong key="a">Every morning</strong>,
              <L key="b" href="/seo/pranajiva">SEO health</L>,
              "The check runs at 6:30 AM. Look at new problems (the red count on the tab). Open each new one, read “What to do”, and fix it or give it to an owner.",
              "5 min",
            ],
            [
              <strong key="c">Every morning</strong>,
              <L key="d" href="/seo/pranajiva/geo/readiness">To-do list</L>,
              "Filter to your own items. Anything overdue: do it, move the due date with a reason, or say why it is blocked.",
              "5 min",
            ],
            [
              <strong key="e">Tuesday</strong>,
              <L key="f" href="/seo/pranajiva/geo">AI answers</L>,
              "The weekly AI benchmark runs on Monday at 10:30 AM IST and is analysed by itself. On Tuesday, check it finished, then read Trends and any new Ideas.",
              "20 min",
            ],
            [
              <strong key="g">Tuesday</strong>,
              <L key="h" href="/seo/pranajiva/geo/opportunities/improvements">Improvements</L>,
              "For every live improvement: is a 7, 14 or 28-day comparison due? Read it, note the outcome, and close the improvement when all three are in.",
              "15 min",
            ],
            [
              <strong key="i">After any website or catalogue change</strong>,
              <L key="j" href="/seo/pranajiva">SEO health</L>,
              "Press Run now so the change is checked the same day. Record the change on its improvement as live.",
              "2 min",
            ],
            [
              <strong key="k">Monthly</strong>,
              <L key="l" href="/seo/pranajiva/geo/facts">Check facts about us</L>,
              "Re-check facts that need evidence or have not been confirmed for 180 days. Approve a new snapshot if any changed.",
              "15 min",
            ],
          ]}
        />
      </Section>

      <Section id="seo-health" title="SEO health — the daily check">
        <p>
          In the PranaJiva menu, open <L href="/seo/pranajiva">Search &amp; AI → Google &amp; Bing</L>. Its screens are listed below. (The
          CrossFriend menu’s <L href="/seo">Search &amp; AI</L> lists every website the monitor checks, with its score; a red number
          on a site’s tab is the count of new errors since the previous check.)
        </p>
        <Callout tone="info" title="How the score works">
          100, minus 8 for each error and 2 for each warning. A problem that affects many pages counts once. Problems ignored on purpose do not
          count. The score shows where to look, not how well the site ranks.
        </Callout>

        <SubSection title="The Google & Bing screens">
          <Table
            head={["Screen", "What you see", "Use it to"]}
            rows={[
              [
                <span key="a"><strong>Problems to fix</strong> (Problems)</span>,
                "Problems grouped by cause, worst first, each with the pages it affects and “What to do”. Below: “Fixed since the previous run”.",
                "Fix the cause, not the page. One template fix often clears hundreds of rows.",
              ],
              [
                <strong key="b">Pages</strong>,
                "Every page checked: status, title, description, canonical, structured data, whether it is in the sitemap, Google’s 28-day numbers.",
                "Look up one page. “Linked, not in sitemap” means a page we link to that Google may not know about.",
              ],
              [
                <span key="c"><strong>Search traffic</strong> (Search performance)</span>,
                "Google and Bing side by side: clicks, impressions, average position, top pages and top queries for 28 days, a daily chart, and Google’s index check for key pages.",
                "See how people find the site. Grey bars are provisional days. Queries never add up to the total: Google leaves out rare queries.",
              ],
              [
                <strong key="d">AI crawlers</strong>,
                "Visits from AI crawlers (GPTBot, ClaudeBot, PerplexityBot and others) over 28 days, each one verified, plus the pages they visit most.",
                "Check that AI engines can reach our pages. A spoofed visit is someone pretending to be a crawler: it is not counted as trusted.",
              ],
              [
                <span key="e"><strong>Pages to refresh</strong> (Freshness)</span>,
                "Pages past their review age, pages re-dated without a text change, pages AI crawlers have not visited since they changed, and facts that need re-checking.",
                "Plan reviews. Do not change a page’s date without changing what it says.",
              ],
              [
                <span key="f"><strong>Sent to search engines</strong> (IndexNow)</span>,
                "What was sent to IndexNow (Bing, Yandex and others), what is waiting, and a box to submit pages by hand.",
                "Tell Bing about a changed page at once. Changed pages are sent every 5 minutes. Google does not use IndexNow; it reads the sitemap.",
              ],
              [
                <span key="g"><strong>Site check settings</strong> (Settings, under Setup)</span>,
                "Which checks run, the Google Search Console, Bing and Google Analytics 4 connections, and their import history.",
                "Check a connection is working. Everything here is read-only towards Google and Bing.",
              ],
              [
                <span key="h"><strong>Check history</strong> (History, under Setup)</span>,
                "Every past check with its score and counts.",
                "See when a problem first appeared, which usually points to the deploy that caused it.",
              ],
            ]}
          />
        </SubSection>

        <SubSection title="Common tasks">
          <Table
            head={["To…", "Do this"]}
            rows={[
              ["Check the site again now", <span key="a">Press <strong>Run now</strong> on the site’s page. Do it after a deploy or a catalogue change.</span>],
              [
                "Silence a known, accepted problem",
                <span key="b">
                  Open it and choose <strong>Ignore on purpose</strong>, with a reason. Those problems stay listed under “Ignored on purpose” and stop counting
                  against the score. Never mute something only to raise the score.
                </span>,
              ],
              [
                "Tell Bing about a changed page",
                <span key="c">
                  <strong>IndexNow → Submit pages by hand</strong>. Each page is checked first. Private, noindex or
                  canonicalised-elsewhere pages are refused. “Accepted” only means IndexNow received the list.
                </span>,
              ],
              [
                "Ask Google to look at a page",
                <span key="d">
                  This is done in Google Search Console itself (URL Inspection → Request indexing). OPS only reads from Google. The
                  steps are on <L href="/help/seo">Search &amp; SEO</L>.
                </span>,
              ],
            ]}
          />
        </SubSection>

        <SubSection title="Reading Search traffic correctly">
          <Bullets
            items={[
              <span key="a">
                <strong>Impressions</strong> = how often a PranaJiva page was shown in results. It measures our visibility, not how
                many people searched.
              </span>,
              <span key="b">
                <strong>Average position</strong> is weighted by impressions. A page shown once at position 2 and a thousand times at
                position 40 averages near 40.
              </span>,
              <span key="c">
                A comparison with the previous 28 days uses final days only. “No earlier 28 days” means data starts after that period,
                not that it was zero.
              </span>,
              <span key="d">
                The Google Analytics 4 card shows daily totals only: no visitor, e-mail or order IDs are stored. The detail is in{" "}
                <L href="/seo/pranajiva/geo/impact">Search &amp; AI → Results → Business impact</L>.
              </span>,
            ]}
          />
        </SubSection>
      </Section>

      <Section title="Glossary">
        <Table
          head={["Word", "Means"]}
          rows={[
            [<strong key="a">Benchmark question</strong>, "One of the 25 fixed questions asked of AI engines every week, each with a key, e.g. PJ-09 “Where can I buy beetroot face pack powder?”."],
            [<strong key="b">Branded / non-branded</strong>, "A branded question names PranaJiva. A non-branded one does not, so being named there is the real test."],
            [<strong key="c">Mentioned / recognised</strong>, "The answer names PranaJiva and means the brand: not the Sanskrit word, and not another company with the same name."],
            [<strong key="d">Cited</strong>, "The answer links to pranajiva.in as a source. “Retrieved only” means the engine read our page but did not cite it."],
            [<strong key="e">Run / observation</strong>, "One batch of questions sent to one engine. Only baseline and weekly runs count as measurements; smoke tests and explorations do not."],
            [<strong key="f">Consumer-app capture</strong>, "An answer someone copied by hand from the ChatGPT, Gemini, Perplexity, Claude or Copilot app, with a screenshot. A separate sample from API answers."],
            [<strong key="g">Opportunity</strong>, "A gap the analysis found, with the answers behind it, e.g. “engines cite a competitor’s page for this question; we have no page that answers it”."],
            [<strong key="h">Improvement</strong>, "A planned change to one or more pages (or outside the site) that answers one or more opportunities. Numbered #1, #2…"],
            [<strong key="i">Baseline</strong>, "The frozen “before” picture taken when an improvement is approved."],
            [<strong key="j">Retrospective</strong>, "A baseline rebuilt after the change went live, from data dated before it. Weaker evidence, and always labelled."],
            [<strong key="k">7 / 14 / 28-day comparison</strong>, "Equal periods before and after the go-live day, which itself is left out. Each freezes once Google’s final data is in."],
            [<span key="l"><strong>To-do item</strong> (Readiness item)</span>, "Anything missing, blocked or waiting on someone: a connection, a decision, a content gap. Has an owner, a due date and a next action."],
            [<strong key="m">Hold</strong>, "A product page or guide frozen for a documented customer, accuracy or operational reason. Edits are refused and its work shows as Deferred until the owner releases it. None are in place since 13 Dec 2026."],
            [<strong key="n">Deferred</strong>, "Parked on purpose, with the reason shown (usually a hold). Not forgotten, and not failed."],
            [<strong key="o">Fact snapshot</strong>, "An approved, frozen copy of PranaJiva’s facts. AI answers are checked against a snapshot, never against the live list."],
            [<strong key="p">Share of voice</strong>, "PranaJiva’s mentions ÷ (PranaJiva’s + every approved competitor’s), counted per answer. Candidates are never in it."],
            [<strong key="q">IndexNow</strong>, "A way to tell Bing and others that a page changed. Google does not use it."],
            [<strong key="r">Provisional</strong>, "Google’s last few days of data, which Google may still revise. Shown in grey."],
          ]}
        />
      </Section>

      <Section title="When to ask for help">
        <Bullets
          items={[
            <span key="a">
              A canonical showing <Term>localhost</Term>, a sitemap with only a handful of pages, or the score dropping sharply after a
              deploy: tell a developer the same day.
            </span>,
            <span key="b">A screen that says a table is “not installed yet” or “could not be read”: that is a server problem, not empty data. Report it and do not act on the page.</span>,
            <span key="c">
              Anything that would release a hold, publish a health claim, or start a paid run nobody asked for: stop and ask the
              owner.
            </span>,
            <span key="d">
              Everything else: <L href="/help/troubleshooting">Troubleshooting</L>, then the person who owns the item.
            </span>,
          ]}
        />
      </Section>
    </>
  )
}
