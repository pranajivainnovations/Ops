import Link from "next/link"

import { Bullets, Callout, PageHeader, Section, Steps, SubSection, Table } from "../_components/doc"

export const metadata = { title: "Handbook — AI answers (GEO)" }

const GEO = "/seo/pranajiva/geo"

function L({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-slate-900 underline">
      {children}
    </Link>
  )
}

/**
 * How to read and work the GEO Intelligence section for PranaJiva.
 *
 * Organised by what someone on the team is trying to do (read this week's result, check an
 * answer, capture an app answer, approve a competitor, review facts) rather than by code module.
 * Every number is explained with what it counts and what it does not, because the commonest
 * mistake is to read a count from one cohort as if it described another.
 */
export default function GeoHandbookPage() {
  return (
    <>
      <PageHeader
        title="AI answers (GEO)"
        intro="Every week OPS asks AI engines the same 25 questions about herbal personal care and keeps their answers as evidence: was PranaJiva named, recommended or cited, which websites were used, and were the facts right. This page explains each screen, what its numbers mean, and how to work with it."
      />

      <Section title="Where it is">
        <p>
          Sidebar → <strong>Search &amp; AI</strong> → <strong>PranaJiva</strong> tab → <strong>GEO Intelligence</strong>, or go
          straight to <L href={GEO}>GEO Intelligence</L>. A row of tabs runs along the top of every GEO screen. “← SEO health” takes
          you back to the daily check.
        </p>
      </Section>

      <Section title="How the benchmark works">
        <Table
          head={["Part", "How it is set up now"]}
          rows={[
            [
              <strong key="a">Questions</strong>,
              <span key="b">
                25 fixed questions with keys PJ-01 to PJ-25: <strong>brand</strong> (PJ-01–05, these name PranaJiva),{" "}
                <strong>product</strong> (PJ-06–12), <strong>ingredient</strong> (PJ-13–16), <strong>ritual</strong> (PJ-17–20),{" "}
                <strong>corporate</strong> (PJ-21–23) and <strong>competitor</strong> (PJ-24–25). Only PJ-01–05 are branded. The other 20
                are the real test: would someone who has never heard of us be shown PranaJiva?
              </span>,
            ],
            [
              <strong key="c">Engine</strong>,
              "OpenAI (gpt-4.1-mini) through its API, with web search required on every answer. Gemini is connected but not scheduled until its bill has been reconciled.",
            ],
            [
              <strong key="d">Schedule</strong>,
              "Every Monday at 10:30 AM IST, within a 24-hour window. A missed window is not caught up later. The finished run is analysed automatically; no AI is used for the analysis.",
            ],
            [
              <strong key="e">Budget</strong>,
              "At most $10 a month and $2.50 a run across GEO. A weekly run reserves about $1.35 before it starts and actually costs about $0.36.",
            ],
            [
              <strong key="f">Consumer apps</strong>,
              "Optional. A person copies what the ChatGPT, Gemini, Perplexity, Claude or Copilot app shows, with a screenshot. These answers cost nothing and are reported separately.",
            ],
          ]}
        />
        <Callout tone="warn" title="Do not start paid runs on your own">
          The weekly run is the measurement. An extra run costs money and is not counted in the trends. Start one only when the owner
          asks for it, and always read the preview first.
        </Callout>
      </Section>

      <Section title="The screens at a glance">
        <p>
          Since 13 December 2026 the screens sit under five headings at the top of every Search &amp; AI page: <strong>Start here</strong>,{" "}
          <strong>To do</strong>, <strong>Results</strong>, <strong>Google &amp; Bing</strong> and <strong>Setup</strong>. Old names are in
          brackets. Every screen also says, in one line at the top, what it shows and what to do there.
        </p>
        <Table
          head={["Heading → screen", "Open it to…"]}
          rows={[
            [<L key="s" href="/seo/pranajiva/start">Start here</L>, "See what needs you, how we are doing (Google, Bing, AI answers, site problems) and what changed lately."],
            [<L key="b" href={`${GEO}/readiness`}>To do → To-do list (Readiness)</L>, "See everything missing, waiting on someone or needing a decision. Explained in Product growth."],
            [<L key="k" href={`${GEO}/opportunities`}>To do → Ideas (Opportunities)</L>, "Read the tasks the analysis found, and turn them into improvements."],
            [<L key="k2" href={`${GEO}/opportunities/improvements`}>To do → Improvements</L>, "Follow each change from idea to measured result. Explained in Product growth."],
            [<L key="j" href={`${GEO}/facts`}>To do → Check facts about us (Fact review)</L>, "Keep PranaJiva’s facts, approve a snapshot, and review claims that conflict with it."],
            [<L key="c" href={`${GEO}/impact`}>Results → Business impact</L>, "See visits from Google Analytics beside orders from OPS. Explained in Product growth."],
            [<L key="a" href={GEO}>Results → AI answers (Overview &amp; runs)</L>, "See the latest weekly result, this month’s spend, and every run. Start a run or a capture session."],
            [<L key="e" href={`${GEO}/trends`}>Results → Trends</L>, "Follow the official weekly numbers per engine, week by week."],
            [<L key="g" href={`${GEO}/compare`}>Results → Compare AI engines (Compare)</L>, "Put the latest run of each engine side by side."],
            [<L key="h" href={`${GEO}/competitors`}>Results → Competitors</L>, "See which brands the answers name, approve competitors to measure, and see share of voice."],
            [<L key="d" href={`${GEO}/keywords`}>Results → Keywords</L>, "See what people searched when PranaJiva appeared on Google and Bing, and which page answers it."],
            [<L key="l" href={`${GEO}/topics`}>Results → Topics</L>, "For each question: what engines searched for, matching Google/Bing searches, and our best page."],
            [<L key="i" href={`${GEO}/sources`}>Results → Who AI cites (Sources)</L>, "See which websites the engines cite, our external presence, content mapping and outside work."],
            [<L key="m" href={`${GEO}/report`}>Results → Weekly report</L>, "Read one summary of the week, and freeze it as a record. It can take about a minute to load."],
            [<L key="w" href="/seo/pranajiva">Google &amp; Bing → Problems to fix, Pages, Search traffic, AI crawlers, Pages to refresh, Sent to search engines</L>, "The daily site check and search numbers. Explained in Search & AI — start here."],
            [<L key="n" href={`${GEO}/questions`}>Setup → Questions we ask AI (Questions)</L>, "See the question bank and add a question."],
            [<L key="f" href={`${GEO}/schedule`}>Setup → Weekly AI check (Schedule)</L>, "See when the next weekly run is due and what it will hold from the budget."],
            [<L key="o" href={`${GEO}/settings`}>Setup → AI check settings (Settings)</L>, "Manage engine keys, enter provider bills, and switch the optional AI extraction."],
          ]}
        />
      </Section>

      <Section title="Reading the Overview">
        <p>
          The top block, <strong>Latest API observation</strong>, describes the most recent baseline or weekly run only. Smoke tests and
          explorations never appear here.
        </p>
        <Table
          head={["Number", "What it counts", "What it does not count"]}
          rows={[
            [<strong key="a">Searched the web</strong>, "Answers where the engine actually searched", "An answer that should have searched but did not. It is kept, but left out of the rates below"],
            [<strong key="b">Non-branded: brand mentioned</strong>, "Answers to the 20 non-branded questions that named PranaJiva as the brand", "The Sanskrit word prāṇa-jīva, or another company called Pranajiva"],
            [<strong key="c">Non-branded: site cited</strong>, "Answers that link to pranajiva.in as a source, inline", "Pages the engine read but did not cite (“retrieved only”)"],
            [<strong key="d">Branded questions: mentioned / cited</strong>, "The same, for PJ-01–05", "These are expected to be high, so they are kept apart"],
            [<strong key="e">Cost (held) · Max reserved</strong>, "What OPS recorded for the run, and what it set aside before starting", "The provider’s bill. That is entered in Settings and shown as “Reconciled” when it matches"],
          ]}
        />
        <p>
          The <strong>Consumer apps</strong> block below shows the latest capture session per app: non-branded mentioned and cited,
          branded recognised, answers still to review, and answers marked “Not for India”. It is never averaged with the API numbers.
        </p>
      </Section>

      <Section title="A run, and a single answer">
        <SubSection title="The run page">
          <p>Click any run in the list. You see:</p>
          <Bullets
            items={[
              <span key="a">
                <strong>Purpose.</strong> Only <em>baseline</em> and <em>weekly</em> runs are measurements. Changing a purpose is recorded
                with your reason.
              </span>,
              <span key="b">The rates for that run (searched, mentioned, cited, branded and non-branded), each with its counts.</span>,
              <span key="c">
                One row per question with its state. <strong>No usable answer</strong> is a coverage gap, not zero visibility. If some
                requests failed, a button offers to retry only those, at a cost shown first.
              </span>,
            ]}
          />
        </SubSection>
        <SubSection title="The answer page — the evidence">
          <Bullets
            items={[
              <span key="a">
                <strong>The answer, as received.</strong> It can never be edited. Where PranaJiva appears it is highlighted.
              </span>,
              <span key="b">
                <strong>Brand verdict</strong> (“Is this PranaJiva the brand?”). The automatic verdict is <em>brand</em>,{" "}
                <em>another meaning</em> or <em>unclear</em>. Only “brand” counts as a mention. If the verdict is wrong, record yours with
                a reason: the latest person’s verdict counts, and the original stays on record.
              </span>,
              <span key="c">
                <strong>Citations.</strong> Cited links, links that were retrieved but not cited, and other links typed into the text.
                Repeats of the same page count once.
              </span>,
              <span key="d">
                <strong>What the engine searched for</strong>, exactly as it reported it. “Not reported” means the engine did not say;
                we never guess.
              </span>,
            ]}
          />
        </SubSection>
      </Section>

      <Section title="Capturing what a customer sees in an app">
        <p>
          The API is not what a customer sees in the ChatGPT app on their phone. A capture session records that, by hand, at no cost.
        </p>
        <Steps
          items={[
            <span key="1">
              On the <L href={GEO}>Overview</L>, find <strong>Consumer apps — answers captured by hand</strong>. Choose the app, “Every
              active question” or “Only” a few keys, and write a session note (for example “logged out, fresh chat, phone, Delhi”). Press{" "}
              <strong>Start capturing</strong>.
            </span>,
            <span key="2">
              In the app, start a fresh chat and type the question exactly as shown. Do not add anything.
            </span>,
            <span key="3">
              In OPS, click <strong>Capture answer →</strong> for that question. Paste the whole answer, the model label the app shows,
              the time you saw it, and whether it was shown for India. Press <strong>Save capture</strong>, then{" "}
              <strong>Add screenshot</strong>.
            </span>,
            <span key="4">
              Repeat for each question, then press <strong>Close session</strong>. No more answers can be added after that.
            </span>,
          ]}
        />
        <Callout tone="info" title="Made a mistake?">
          A saved capture cannot be edited. Type why it is wrong and press <strong>Void capture</strong> (“pasted the wrong answer”) and capture the question
          again. Both stay on record. Screenshots are private and are shown only while their file still matches the fingerprint taken
          at upload.
        </Callout>
      </Section>

      <Section title="Starting a run by hand (only when asked)">
        <Steps
          items={[
            <span key="1">
              On the Overview, choose the questions and the <strong>Purpose</strong>: Exploration (not a measurement), Smoke test, or
              This week’s observation.
            </span>,
            <span key="2">
              Press <strong>Preview</strong>. Read it: the number of requests, engine and model, the most it can cost, this month’s held
              amount against the $10 cap, and any warnings or blockers in red.
            </span>,
            <span key="3">
              If there are no blockers, the button reads <strong>Start — up to $x</strong>. That amount is the most it can cost. Press it
              only if the owner asked for this run.
            </span>,
          ]}
        />
        <p>
          If this week is already observed, the preview says so and asks you to tick “Run anyway”. Such a run costs again and is not
          counted.
        </p>
      </Section>

      <Section title="Competitors and share of voice">
        <Bullets
          items={[
            <span key="a">
              <strong>Measured</strong> competitors are brands a person checked and approved. Only they count in share of voice.
            </span>,
            <span key="b">
              <strong>Candidates</strong> are names found in answers that nobody has verified yet. They are shown, but never in the
              share. Many names that AI engines produce turn out not to exist.
            </span>,
            <span key="c">
              <strong>Share of voice</strong> = PranaJiva’s mentions ÷ (PranaJiva’s + all measured competitors’), counted per answer.
              With no competitor approved it shows N/A.
            </span>,
            <span key="d">
              <strong>Analyse stored answers</strong> re-runs the free analysis by hand. Use it after the competitor list or the fact
              snapshot changes. The weekly run is analysed automatically.
            </span>,
          ]}
        />
        <SubSection title="To approve a competitor">
          <Steps
            items={[
              "Open the brand’s own website. Not a marketplace listing, and not a similar-sounding name.",
              "Confirm what it sells and that it is the brand the answers mean.",
              <span key="3">
                Write how you verified it in the note, then choose <strong>Approve — measure it</strong>. If it is not a brand (for
                example a marketplace), reject it with the reason.
              </span>,
            ]}
          />
        </SubSection>
      </Section>

      <Section title="Sources — where the engines look">
        <Table
          head={["Sub-tab", "What it shows", "What to do with it"]}
          rows={[
            [<strong key="a">Cited websites</strong>, "Every website the answers cited, with API cited, retrieved only and app cited counts", "Label unlabelled websites: what kind of site, and who it belongs to"],
            [<strong key="b">Review list</strong>, "Websites cited where PranaJiva is missing, ranked by frequency, relevance, business value and route", "Decide which are worth approaching. Nothing here contacts anyone"],
            [<strong key="c">Identity confusion</strong>, "Other organisations with the same name (e.g. pranajiva.com, which is unrelated)", "Nothing; they are never competitors or outreach targets"],
            [<strong key="d">External presence</strong>, "Our own listings and profiles: Instagram, Facebook, YouTube and others, each checked against the approved facts", "Record a presence, and re-check it. An empty row means nobody recorded it, not that it is missing"],
            [<strong key="e">Content</strong>, "Our posts, videos and articles mapped to the questions they answer", "Link content that genuinely answers a question. Suggestions are word matches only, so check them"],
            [<strong key="f">Outside work</strong>, "Proposals for work off the website (directories, editors, partners)", "Turn one into an improvement. Approval, steps and verification happen there"],
          ]}
        />
        <Callout tone="info" title="A citation is a hint, not a cause">
          That engines cite a website tells us where they look. It does not prove that a mention there would make us visible.
        </Callout>
      </Section>

      <Section title="Check facts about us">
        <p>
          The list of PranaJiva’s facts (company, products, ingredients, prices, history) that answers are checked against. Answers are
          checked against the latest <strong>approved snapshot</strong>, never the live list, so editing a fact cannot change an earlier
          judgement.
        </p>
        <Steps
          items={[
            <span key="1">Add or edit a fact, with its evidence.</span>,
            <span key="2">
              Press <strong>Approve snapshot</strong>. The button reads “Snapshot is up to date” when nothing changed.
            </span>,
            <span key="3">
              Go to Competitors → <strong>Analyse stored answers</strong> so the claims are checked against the new snapshot.
            </span>,
            <span key="4">
              Work through <strong>Claims to review first</strong>: conflicts with approved facts, and health, certification or testing
              claims. Save a review for each one.
            </span>,
          ]}
        />
        <Callout tone="warn" title="Get the history right">
          Seven years is the founders’ offline practice, not the company’s age. The company was incorporated on 27 March 2026, and
          pranajiva.in launched in 2026. An answer calling PranaJiva “established for seven years” is a claim to review.
        </Callout>
      </Section>

      <Section title="Opportunities">
        <p>
          The tasks the analysis produced from the answers. Each links to the answers behind it, the pages that were cited instead, and
          the brands put forward. Website tasks were checked against our own page list first: improving an existing page always comes
          before suggesting a new one.
        </p>
        <Table
          head={["Priority", "Means"]}
          rows={[
            [<strong key="a">P0</strong>, "Factual conflict, or a broken or blocked page"],
            [<strong key="b">P1</strong>, "A purchase, ritual, ingredient or corporate gap"],
            [<strong key="c">P2</strong>, "Longer-term enrichment"],
          ]}
        />
        <p>
          To act on one, press <strong>Plan an improvement</strong>. What happens next is explained in{" "}
          <L href="/help/product-growth">Product growth</L>. Tasks under “earlier tasks the latest analysis does not produce” are kept for
          the record only.
        </p>
      </Section>

      <Section title="Keywords and Topics">
        <SubSection title="Keywords">
          <p>Four views: Performance, Discover, Watchlist and Content map.</p>
          <Bullets
            items={[
              <span key="a">
                <strong>Performance</strong>: the searches that showed PranaJiva on Google and on Bing (kept apart), with impressions,
                position, intent, language and landing page.
              </span>,
              <span key="b">
                <strong>Discover</strong>: candidate phrases, including from the 2027 Ritucharya calendar. Press <strong>Watch</strong> to
                follow one.
              </span>,
              <span key="c">
                <strong>Watchlist</strong>: watched phrases over 7, 28 and 90 days, and the preferred page. “Not seen” means the engine
                did not show PranaJiva for it, not that nobody searched.
              </span>,
              <span key="d">
                <strong>Content map</strong>: keyword → page, topic groups, internal linking ideas, possible decay (pages losing
                impressions), overlapping pages, and where approved competitors are cited.
              </span>,
            ]}
          />
          <p>
            You can add a Google Trends or Keyword Planner export under <strong>Add your own research</strong>. It stays labelled with its
            source. A Trends index (0–100) is relative interest, not a monthly volume, and is never mixed with Search Console figures.
          </p>
        </SubSection>
        <SubSection title="Topics">
          <p>
            One row per benchmark question: what the engines searched for, the Google and Bing searches that match it, our best page,
            the open tasks and related research topics. At the bottom, <strong>Searches that match no benchmark question</strong> lists
            candidates for new questions. Nothing is added automatically.
          </p>
        </SubSection>
      </Section>

      <Section title="Trends, Compare and the Weekly report">
        <Bullets
          items={[
            <span key="a">
              <strong>Trends</strong>: the official weekly numbers per engine. Branded named, non-branded named, recommended, and share
              against approved competitors. Read several weeks together.
            </span>,
            <span key="b">
              <strong>Compare</strong>: the latest run of each engine side by side. There is no combined score: each line has its own
              counts. Lines that are not like-for-like say why.
            </span>,
            <span key="c">
              <strong>Weekly report</strong>: the week in one place. What is holding things up, the observation, search performance, AI
              crawlers, freshness, opportunities, external authority and alerts. Press <strong>Freeze this report</strong> to keep it exactly as it is.
              Recalculating later makes a new revision with a reason, and the earlier one stays.
            </span>,
          ]}
        />
      </Section>

      <Section title="Settings, Schedule and the accuracy check">
        <Bullets
          items={[
            <span key="a">
              <strong>API keys</strong>: only the owner enters or replaces an engine key. OPS shows only the last four characters, and
              keys are never copied anywhere else.
            </span>,
            <span key="b">
              <strong>Billing reconciliation</strong>: type in what the provider actually billed for a period, and where you read it.
              OPS shows it beside its own figures, and a run becomes “Reconciled” when they match.
            </span>,
            <span key="c">
              <strong>Optional AI extraction</strong> is off. When switched on, it is a paid second pass that only proposes names and
              claims. Its results are labelled “AI-proposed” and never enter share of voice.
            </span>,
            <span key="d">
              <strong>Schedule</strong> shows the weekly setup, the checks made before each run, and the budget for the next five weeks.
            </span>,
            <span key="e">
              <strong>Independent accuracy check</strong> (from Trends) measures how well the rules read answers they have never seen.
              Label each name and page target. It changes no answer.
            </span>,
          ]}
        />
      </Section>

      <Section title="When something looks wrong">
        <Table
          head={["You see", "Likely reason", "What to do"]}
          rows={[
            ["No run on Tuesday morning", "The weekly window was missed or the budget check blocked it", "Open Schedule. The checks list the reason. Tell the owner; do not start a paid run yourself"],
            ["An answer counts PranaJiva but means something else", "The automatic brand verdict was wrong", "Record your verdict on the answer page, with a reason"],
            ["The Weekly report times out", "It is slow (about a minute); a known, deferred issue", "Reload once. If it fails again, use Trends and Overview"],
            ["A big jump in one week", "Normal variation with 25 questions", "Wait for two or three more weeks before saying anything changed"],
            ["“Could not be loaded”, or a table is “not installed yet”", "A server or database problem, not empty data", "Report it, and do not act on the page"],
          ]}
        />
      </Section>
    </>
  )
}
