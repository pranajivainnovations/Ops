import Link from "next/link"

import { Bullets, Callout, Code, PageHeader, Section, Steps, SubSection, Table, Term } from "../_components/doc"

export const metadata = { title: "Handbook — Instagram" }

const IG = "/pranajiva/instagram"

function L({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-semibold text-slate-900 underline">
      {children}
    </Link>
  )
}

/**
 * How to run @pranajiva.in from OPS: campaigns, the comment inbox, DMs and the AI.
 *
 * Written for the person who will sit with the Comments tab every morning, not for whoever
 * maintains the code. Every section is a thing they will do or a question they will be asked
 * ("why didn't she get the calendar?"). The setup section is short on purpose — it is done once.
 */
export default function InstagramHandbookPage() {
  return (
    <>
      <PageHeader
        title="Instagram"
        intro="Comment campaigns that DM people what a reel promised, one inbox for every comment and DM on @pranajiva.in, and AI drafts in the brand's voice that a person approves. Everything lives under Pranajiva → Instagram."
      />

      <Section title="The idea in one paragraph">
        <p>
          A reel says <em>“Comment CALENDAR and we’ll DM you the free 2027 Aahar Calendar.”</em> Someone comments. Within
          a minute they get the DM with the link, and their comment gets a short public reply such as “Sent! Check your
          DMs 🌿”. That is a <strong>campaign</strong>. Every other comment lands in the <strong>Comments</strong> tab,
          where the AI has already read it, sorted it (praise, question, complaint, health question, spam…) and written a
          draft reply that waits for a person to approve. Nothing the AI writes is posted without approval unless you
          switch that on.
        </p>
      </Section>

      <Section title="The tabs at a glance">
        <Table
          head={["Tab", "What it is for"]}
          rows={[
            [<L key="o" href={IG}>Overview</L>, "Last 14 days and the last 12 months: comments, campaign matches, DMs and replies sent, AI readings."],
            [<L key="c" href={`${IG}/inbox`}>Comments</L>, "Every comment, sorted into views. Your daily work happens here. The number on the tab is how many need someone."],
            [<L key="m" href={`${IG}/messages`}>Messages</L>, "DM conversations: the DMs campaigns sent and what people wrote back. You can reply while Instagram allows it (24 hours)."],
            [<L key="ca" href={`${IG}/campaigns`}>Campaigns</L>, "Create, edit, pause, duplicate and archive campaigns. Each has an activity log."],
            [<L key="t" href={`${IG}/templates`}>Saved replies</L>, "Answers you give often. Insert them in Comments or Messages with one click."],
            [<L key="p" href={`${IG}/posts`}>Posts</L>, "Your posts and reels. Add a note per post so the AI understands what it is about."],
            [<L key="i" href={`${IG}/insights`}>Insights</L>, "Your views, reach, saves, shares and watch time per reel, who follows you and when, AI ideas for the next reels, and what Meta lets us read."],
            [<L key="co" href={`${IG}/competitors`}>Competitors</L>, "Public accounts you watch: their followers, posting rhythm, engagement and standout posts, next to ours."],
            [<L key="s" href={`${IG}/settings`}>Settings</L>, "The connection to Instagram and how the AI behaves."],
          ]}
        />
      </Section>

      <Section title="Example: the 2027 Aahar Calendar campaign">
        <p>
          This is the campaign the system was built for. <strong>New campaign</strong> opens already filled in for it, so
          most of the work is picking the reel.
        </p>
        <Steps
          items={[
            <>
              Open <L href={`${IG}/posts`}>Posts</L> and press <strong>Refresh posts</strong> so the calendar reel is in
              the list. Optional but useful: add a note on the reel, e.g. <em>“Reel promoting the free 2027 Aahar
              Calendar PDF.”</em> The AI reads it.
            </>,
            <>
              Open <L href={`${IG}/campaigns`}>Campaigns</L> → <strong>New campaign</strong>. The name, keywords, message
              and link are already there.
            </>,
            <>
              <strong>When does it fire?</strong> Leave both boxes ticked:
              <Bullets
                items={[
                  <>
                    <strong>Keyword</strong>: <Term>CALENDAR, कैलेंडर, aahar calendar</Term>, match <strong>Whole word</strong>.
                    Instant, no AI.
                  </>,
                  <>
                    <strong>Intent (AI)</strong>: catches people who ask in their own words: “pdf bhejo”, “mujhe bhi
                    chahiye”, “link please”.
                  </>,
                ]}
              />
            </>,
            <>
              <strong>On which posts</strong> → <strong>Only the ones I pick</strong> → tap the calendar reel (it gets a
              green ✓). Picking the reel matters: otherwise someone writing “nice calendar” under an unrelated post would
              also get the DM.
            </>,
            <>
              <strong>What does it do?</strong> → <strong>Public reply + DM</strong>. The DM versions and the public reply
              versions are filled in; edit them if you like. Leave <strong>Then hide the comment</strong> off for this
              one: visible “CALENDAR” comments encourage others to comment.
            </>,
            <>
              Leave <strong>One DM per person for this campaign</strong> ticked and <strong>DMs per 24 hours, max</strong> at
              500.
            </>,
            <>
              Press <strong>Save paused</strong> first, test it (next section), then open it again and press{" "}
              <strong>Activate</strong>.
            </>,
          ]}
        />
        <SubSection title="What the person receives">
          <Code>{`DM:
Namaste @riya.sharma 🌿

Here is your PranaJiva 2027 Aahar Calendar: a month-by-month guide to what
to eat, what to pair, and the traditional parhez for each month.

Download: https://pranajiva.in/downloads/ritucharya-2027.pdf?utm_source=...

Save it, and share it with whoever cooks at home.

Public reply under their comment:
Bhej diya! DM check kijiye 🌿`}</Code>
          <p>
            <Term>{"{username}"}</Term>, <Term>{"{link}"}</Term> and <Term>{"{resource}"}</Term> in a message are
            filled in automatically. With several versions written, each person gets one at random, so 200 replies do not
            look like a bot.
          </p>
        </SubSection>
        <SubSection title="Test before you go live">
          <Steps
            items={[
              <>
                The tester account must be added as a tester in the Meta app while the app is in development mode.
                Until Meta approves the app (App Review), only tester accounts get DMs.
              </>,
              <>Activate the campaign. From the tester account, comment <Term>Calendar</Term> on the reel.</>,
              <>
                Within about a minute: the DM arrives, the public reply appears, and the campaign page shows it under{" "}
                <strong>Activity</strong>.
              </>,
              <>Comment again from the same account: no second DM. That is “One DM per person” working.</>,
            ]}
          />
        </SubSection>
      </Section>

      <Section title="Example: a new reel next month">
        <p>
          Say a reel on Agni ends with <em>“Comment AGNI for the free guide.”</em> The quickest route is to copy the
          calendar campaign:
        </p>
        <Steps
          items={[
            <>Posts → <strong>Refresh posts</strong>, so the new reel is listed.</>,
            <>
              Campaigns → open the calendar campaign → <strong>Duplicate</strong>. The copy is saved paused with the same
              settings.
            </>,
            <>
              Change the name, the keywords to <Term>AGNI, अग्नि</Term>, the intent text to <em>“Wants the free Agni
              guide”</em>, the link and the resource name. Pick the new reel instead of the calendar reel.
            </>,
            <>Rewrite the DM versions for the new guide. Save, test from the tester account, activate.</>,
          ]}
        />
        <Callout tone="info" title="Two campaigns on the same reel">
          If a comment matches two active campaigns, the one with the <strong>lower Priority number</strong> wins and
          only that one fires.
        </Callout>
      </Section>

      <Section title="A reel that already has lots of “calendar” comments">
        <p>
          Campaigns answer new comments the moment they arrive. For the comments that were already there before the campaign
          went live, use <strong>Answer earlier comments</strong> at the bottom of the campaign’s page.
        </p>
        <Steps
          items={[
            <>Create the campaign and make it <strong>Active</strong> (keywords, DM with the link, several public replies).</>,
            <>
              Fill in <strong>Public reply for comments older than 7 days</strong>, e.g.{" "}
              <em>“Thank you 🌿 Send us the word CALENDAR in a DM and we’ll share it right away”</em>. Write 2–3 versions.
            </>,
            <>
              Under <strong>Answer earlier comments</strong>, pick the reel and press <strong>Preview</strong>. It shows how
              many comments asked, how many are within 7 days, how many were already answered, and a few real examples.
            </>,
            <>
              Press <strong>Start answering</strong>. Replies go out one at a time, 15–45 seconds apart, and each appears in the
              campaign’s Activity log as it is sent.
            </>,
          ]}
        />
        <Table
          head={["The earlier comment", "What happens"]}
          rows={[
            ["Asked within the last 7 days", "DM with the link, plus a public reply (a different version each time)."],
            ["Asked more than 7 days ago", "Instagram allows no DM any more. The public reply invites them to DM the keyword; when they do, the campaign sends the link in that chat automatically."],
            ["Asked in their own words (“mujhe bhi”, “link?”)", "The AI reads it and treats it as a request, if “Let the AI read…” is ticked."],
            ["Asked, but also a health question or complaint", "Goes to Needs a person. Nothing automatic."],
            ["Same person, several comments", "Answered once."],
            ["Already answered (by a person or the campaign)", "Left alone. Running catch-up twice sends nothing twice."],
          ]}
        />
        <Callout tone="info" title="Looking human">
          Every reply is picked at random from the versions you wrote (“Sent! Check your DMs 🌿”, “Awesome, check the DM we
          just sent 🌾”, “Bhej diya! DM check kijiye”…), and {"{username}"} adds their name. Write at least four versions
          for a big reel. The daily DM limit still applies: if the reel has more requests than the limit, catch-up stops
          there and says so. Run it again the next day for the rest.
        </Callout>
      </Section>

      <Section title="Choosing the trigger">
        <Table
          head={["Trigger", "Fires when", "Example with keyword CALENDAR"]}
          rows={[
            ["Keyword · Whole word (recommended)", "The keyword appears as a word anywhere in the comment. Small spelling slips in keywords of 5+ letters still count.", "“send calendar 🙏” yes · “Calander”, “calender” yes · “colander” no"],
            ["Keyword · Exact", "The whole comment is the keyword (emoji and punctuation ignored).", "“Calendar!!” yes · “send calendar” no"],
            ["Keyword · Partial", "The keyword appears anywhere, even inside other words. Catches more, including some you didn’t mean.", "“mycalendar” yes · “calendars” yes"],
            ["Intent (AI)", "The AI recognises the request in any wording, Hindi, English or Hinglish. Needs AI on in Settings.", "“pdf bhejo”, “mujhe bhi chahiye”, “कैलेंडर भेजिए”"],
            ["Any comment", "Every safe, positive comment on the posts you pick. Used on its own, never with the others.", "“Beautiful 😍” yes · a complaint no"],
          ]}
        />
        <p>
          Capitals, punctuation and emoji never matter, and Hindi keywords work. Keyword and Intent can be ticked
          together: either one is enough.
        </p>
        <Callout tone="info" title="Every live campaign works on every reel">
          The post choice only says where the <em>keywords</em> fire on their own. The AI reads every comment on every
          post, and it knows every live campaign. If someone writes “calendar kaise milega?” under a completely different
          reel, the AI recognises the request and that campaign sends its DM, with the same once-per-person, daily-limit
          and 7-day rules. A campaign you create tomorrow is known the moment it goes live; a paused one is not offered.
          Health questions and complaints still go to a person, even when they also ask for the freebie.
        </Callout>
        <Callout tone="warn" title="Any comment: use it sparingly">
          Instagram treats unrequested DMs as spam. An any-comment campaign therefore only runs on posts you pick, only
          answers top-level comments, sends one DM per person, and skips spam, complaints, health questions and anything
          negative or risky. Use it when the post itself promised something to everyone who comments, and make the DM
          deliver that, not an advert.
        </Callout>
      </Section>

      <Section title="Choosing what it does">
        <Table
          head={["Option", "Use it when"]}
          rows={[
            ["Public reply + DM", "Most giveaways. The public reply shows others the offer is real."],
            ["DM only", "You don’t want the post filled with identical replies."],
            ["Public reply only", "There is nothing to send privately, e.g. thanking everyone who comments “🙏”."],
            ["Then hide the comment", "Many identical comments crowd the post. Hidden comments stay visible to their author."],
          ]}
        />
        <Callout tone="warn" title="No links in public replies">
          Instagram treats links in comment replies as spam, so the form refuses them. Links go in the DM.
        </Callout>
      </Section>

      <Section title="Every morning: the Comments tab">
        <p>
          Open <L href={`${IG}/inbox`}>Comments</L>. It opens on <strong>Needs a person</strong>: health questions,
          complaints, anything the AI marked risky, and comments that came in while the AI was off. Then clear{" "}
          <strong>Awaiting approval</strong>.
        </p>
        <Table
          head={["View", "What is in it"]}
          rows={[
            ["Needs a person", "Must be read by someone. Start here."],
            ["Awaiting approval", "AI drafts ready to go. Read, edit if needed, approve."],
            ["Campaigns", "Comments a campaign already answered. Nothing to do, useful to check."],
            ["Replied", "Answered by the team or by approved AI drafts."],
            ["Spam & hidden", "Spam the AI caught, and comments that were hidden."],
            ["Dismissed", "Marked “No reply needed”."],
          ]}
        />
        <SubSection title="On each comment">
          <Bullets
            items={[
              <>
                <strong>Approve &amp; reply publicly</strong> posts the AI draft exactly as it is in the box. Change the
                text first and the button becomes <strong>Reply publicly</strong>. Public replies are at most 300
                characters.
              </>,
              <>
                <strong>Send as DM</strong> sends the text privately instead. Instagram allows one DM per comment, within
                7 days of the comment, so the button disappears after that.
              </>,
              <><strong>Insert saved reply…</strong> drops in one of your saved replies.</>,
              <><strong>Draft with AI</strong> / <strong>New AI draft</strong> asks for a (new) draft.</>,
              <>
                <strong>Read with AI</strong> appears on a comment marked “Not read by the AI yet”: the AI was off, its
                key was wrong, or the daily limit ran out. When several are waiting, a bar at the top offers{" "}
                <strong>Read them now</strong> for all of them. Reading sorts them, drafts replies, and sends a
                campaign’s DM to anyone who asked for one.
              </>,
              <><strong>No reply needed</strong> moves it to Dismissed.</>,
              <><strong>Hide</strong> hides it from everyone except its author. Reversible in the Instagram app.</>,
            ]}
          />
        </SubSection>
        <Callout tone="danger" title="Health questions">
          Anyone describing symptoms, an illness, medicines or pregnancy goes to <strong>Needs a person</strong>, and the AI
          draft only thanks them and says the team will reply personally. Never give medical advice in a comment. Reply
          personally by DM, and suggest a doctor where it matters.
        </Callout>
      </Section>

      <Section title="Messages: replying to DMs">
        <p>
          <L href={`${IG}/messages`}>Messages</L> shows each conversation: the DMs campaigns sent and what people
          wrote back. Unread conversations are counted on the tab.
        </p>
        <Callout tone="info" title="The 24-hour window">
          Instagram lets a business write in a DM only within 24 hours of the person’s last message. While the window is
          open, a reply box shows under the conversation; after that the screen says why you can’t reply. If they write
          again, the window opens again.
        </Callout>
      </Section>

      <Section title="Insights: what is working">
        <p>
          <L href={`${IG}/insights`}>Insights</L> loads your numbers from Instagram every morning at 9:20 AM (or press{" "}
          <strong>Refresh numbers</strong>). Sort your posts by views, shares, saves or watch time. The <strong>Kept</strong>{" "}
          column — saves plus shares for every account reached — is the best single sign that a reel will keep spreading.
          Rows in green got at least twice your usual views.
        </p>
        <p>
          <strong>What to make next</strong> asks Claude to read your comments (what people keep asking for), your best and
          weakest posts, and the competitors’ standout posts, and suggest the next reels with a hook and a comment keyword
          for each. Each idea’s keyword can become a DM campaign, so every request gets answered automatically.
        </p>
        <Callout tone="info" title="What Meta lets us read">
          The table at the bottom of Insights asks Meta for each kind of data with our token and shows its exact answer. If
          something says <strong>Refused</strong>, the yellow box says which permission or App Review step it needs.
        </Callout>
      </Section>

      <Section title="Competitors">
        <p>
          On <L href={`${IG}/competitors`}>Competitors</L>, add up to 30 public <strong>business or creator</strong> accounts
          by handle or profile link. Meta shares their followers and each post’s likes and comments — never their views, reach
          or watch time — so they are compared by <strong>engagement</strong>: average likes plus comments per post, divided by
          followers. Personal and private accounts cannot be read.
        </p>
        <p>
          <strong>Standout posts</strong> are the ones that did at least twice as well as that account usually does. Use them
          for topics, hooks and formats that this audience responds to — in our own voice, never copied.
        </p>
      </Section>

      <Section title="How the AI behaves (Settings)">
        <Table
          head={["Mode", "What happens to comments no campaign answered"]}
          rows={[
            ["Manual", "The AI reads and sorts every comment; people write every reply."],
            ["AI drafts, people approve (recommended now)", "Each comment gets a draft in the brand’s voice. Nothing is posted until someone approves it."],
            ["Automatic for safe comments", "The AI replies on its own only to low-risk comments in the categories you tick (e.g. Praise). Everything else still waits for approval."],
          ]}
        />
        <Bullets
          items={[
            <>
              Complaints, health questions, spam and abuse are <strong>never</strong> answered automatically, whatever the
              mode.
            </>,
            <>
              <strong>Brand voice and rules</strong> is what the AI knows about PranaJiva and how it should sound. Edit it
              like a brief to a new team member. The safety rules (no medical advice, no links, no prices) are built in.
            </>,
            <>
              <strong>AI readings per day, max</strong> is the cost ceiling. Beyond it, comments wait unread until the
              next day.
            </>,
            <>
              <strong>Try a comment</strong> shows what the AI would do with any text, without storing or sending
              anything. Save settings first, then try.
            </>,
            <>Keyword campaigns work even with the AI switched off. Intent and any-comment campaigns need it.</>,
          ]}
        />
      </Section>

      <Section title="“She commented but didn’t get the DM”">
        <p>
          Open the campaign: its <strong>Activity</strong> log says, for every comment, what was decided and why. The usual
          reasons:
        </p>
        <Table
          head={["Activity says / situation", "Why", "What to do"]}
          rows={[
            ["Skipped · “Already answered this person for this campaign.”", "One DM per person is on and she got it before.", "Nothing. Ask her to check “Message requests” in Instagram."],
            ["Skipped · “Daily DM limit of 500 reached.”", "DMs per 24 hours hit the max.", "Raise the cap on the campaign."],
            ["Skipped · “Older than 7 days — Instagram no longer allows a DM.”", "The comment was answered too late (e.g. the campaign was activated after she commented).", "Reply to her comment publicly from Comments instead."],
            ["Nothing about her comment in the log", "Her words didn’t match, she commented on a reel that isn’t picked, or the campaign was paused or outside its dates.", "Find her comment in Comments → All. Add her wording as a keyword, pick that reel, or check status and dates."],
            ["DM sent but she can’t see it", "First DMs from a business land in “Message requests”.", "Tell her to look there."],
            ["Only testers get DMs", "The Meta app is still in development mode.", "Finish Meta App Review and switch the app to Live."],
          ]}
        />
        <p>
          A DM that failed shows in red on the comment with a <strong>Retry</strong> button. If many fail at once, check{" "}
          <L href={`${IG}/settings`}>Settings</L> for a “Last problem” line.
        </p>
      </Section>

      <Section title="Setup (done once)">
        <p>Already done for @pranajiva.in. Kept here for the next account or brand.</p>
        <Steps
          items={[
            <>
              Business Manager: the System User has the Facebook Page and the Instagram account assigned, and its token
              includes <Term>instagram_basic</Term>, <Term>instagram_manage_comments</Term>,{" "}
              <Term>instagram_manage_messages</Term>, <Term>pages_show_list</Term>, <Term>pages_messaging</Term>,{" "}
              <Term>pages_read_engagement</Term>, <Term>pages_manage_metadata</Term>.
            </>,
            <>
              Meta app → Webhooks → Instagram: callback <Term>https://api.pranajiva.in/hooks/meta</Term> with the verify
              token from the server’s <Term>IG_WEBHOOK_VERIFY_TOKEN</Term>; fields <strong>comments</strong> and{" "}
              <strong>messages</strong> switched on.
            </>,
            <>
              <L href={`${IG}/settings`}>Settings</L>: paste the token, press <strong>Connect and check</strong>. It is
              stored encrypted; only its last 4 characters are ever shown. To replace it, paste a new one.
            </>,
          ]}
        />
      </Section>
    </>
  )
}
