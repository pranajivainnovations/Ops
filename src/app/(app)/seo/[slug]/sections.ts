/**
 * Search & AI navigation for one site: every screen, grouped by the job it serves.
 *
 * Replaces the two flat tab rows (15 GEO tabs, 8 SEO health views) with five headings. Nothing is
 * removed and no address changes: each entry points at the page that already exists. `old` is the
 * name the screen had before 13 Dec 2026, shown in grey so people who learned the old names can
 * still find their way; drop it once the team is used to the new ones.
 *
 * Plain data, no hooks: read by the client nav (site-nav.tsx) and by the Start here page.
 */

export type GroupKey = "start" | "todo" | "results" | "web" | "setup"

export interface Screen {
  key: string
  group: GroupKey
  label: string
  old?: string
  /** Address under /seo/<slug>; a leading "?" is a view of the SEO health page itself. */
  path: string
  /** Extra address prefixes that belong to this screen (detail pages). */
  also?: string[]
  shows: string
  todo: string
}

export const GROUPS: Array<{ key: GroupKey; label: string }> = [
  { key: "start", label: "Start here" },
  { key: "todo", label: "To do" },
  { key: "results", label: "Results" },
  { key: "web", label: "Google & Bing" },
  { key: "setup", label: "Setup" },
]

export const SCREENS: Screen[] = [
  { key: "start", group: "start", label: "Start here", path: "/start", shows: "what needs you, how we are doing, and what changed lately.", todo: "start with the first card, top to bottom." },

  { key: "readiness", group: "todo", label: "To-do list", old: "Readiness", path: "/geo/readiness", shows: "everything missing, waiting on someone, or needing a decision.", todo: "give each open task an owner and a next step. Tasks worked out by OPS close themselves when the check passes." },
  { key: "opportunities", group: "todo", label: "Ideas", old: "Opportunities", path: "/geo/opportunities", shows: "ideas found in the AI answers and search data, ranked by how much they could help.", todo: "turn a good idea into an improvement, or dismiss it with a reason." },
  { key: "improvements", group: "todo", label: "Improvements", path: "/geo/opportunities/improvements", shows: "every change we make to the site, from idea to measured result.", todo: "keep each one’s status current, and record when it went live." },
  { key: "facts", group: "todo", label: "Check facts about us", old: "Fact review", path: "/geo/facts", shows: "our approved facts about PranaJiva, and what AI answers claim about us, checked against them.", todo: "review and approve the facts first; then wrong or outdated claims in AI answers are listed here." },

  { key: "impact", group: "results", label: "Business impact", path: "/geo/impact", shows: "visits, orders and revenue by where people came from, including AI assistants.", todo: "read it weekly; nothing to change here." },
  { key: "overview", group: "results", label: "AI answers", old: "Overview & runs", path: "/geo", also: ["/geo/runs", "/geo/answers"], shows: "the weekly AI check: how often AI assistants mention PranaJiva and link to our site, and every answer kept.", todo: "open the latest run after each Monday check." },
  { key: "trends", group: "results", label: "Trends", path: "/geo/trends", also: ["/geo/accuracy"], shows: "the AI check results week by week, per AI engine.", todo: "look for a change after an improvement went live." },
  { key: "compare", group: "results", label: "Compare AI engines", old: "Compare", path: "/geo/compare", shows: "the latest check of each AI engine (OpenAI, Gemini) side by side.", todo: "see which engine mentions us more, and where." },
  { key: "competitors", group: "results", label: "Competitors", path: "/geo/competitors", shows: "which other brands AI answers mention instead of, or alongside, PranaJiva.", todo: "note brands that keep appearing; they show what AI expects." },
  { key: "keywords", group: "results", label: "Keywords", path: "/geo/keywords", shows: "what people search for, the phrases we watch, and which of our pages answer them.", todo: "watch phrases that matter, and look for searches with no good page yet." },
  { key: "topics", group: "results", label: "Topics", path: "/geo/topics", shows: "questions, searches and pages grouped by subject.", todo: "spot subjects where we have little content." },
  { key: "sources", group: "results", label: "Who AI cites", old: "Sources", path: "/geo/sources", shows: "the websites AI answers link to, ours and others, and where PranaJiva is listed elsewhere.", todo: "look for trusted sites that should mention us and don’t." },
  { key: "report", group: "results", label: "Weekly report", path: "/geo/report", shows: "the week in one page, ready to share.", todo: "read it on Monday after the check, then freeze it to keep a copy." },

  { key: "problems", group: "web", label: "Problems to fix", old: "Problems", path: "", shows: "problems found by the daily 6:30 AM check of the site, the way Google reads it.", todo: "fix errors first, then warnings. Ignore one on purpose only with a reason." },
  { key: "pages", group: "web", label: "Pages", path: "?view=pages", shows: "every page the daily check read, with its title, status and problems.", todo: "use it to look up one page." },
  { key: "search", group: "web", label: "Search traffic", old: "Search performance", path: "?view=search", shows: "clicks and views from Google and Bing, the pages and the searches.", todo: "compare with the 28 days before." },
  { key: "crawlers", group: "web", label: "AI crawlers", path: "?view=crawlers", shows: "visits to the site from AI companies’ crawlers.", todo: "check they can reach the pages that matter." },
  { key: "freshness", group: "web", label: "Pages to refresh", old: "Freshness", path: "?view=freshness", shows: "pages and approved facts that have not been checked or updated for a while.", todo: "re-check the oldest first." },
  { key: "indexnow", group: "web", label: "Sent to search engines", old: "IndexNow", path: "?view=indexnow", shows: "changed pages we told Bing and others about, so they re-read them sooner.", todo: "retry anything that did not send. Sending is automatic." },

  { key: "questions", group: "setup", label: "Questions we ask AI", old: "Questions", path: "/geo/questions", shows: "the customer questions the weekly AI check asks.", todo: "add or retire questions; changes apply from the next check." },
  { key: "schedule", group: "setup", label: "Weekly AI check", old: "Schedule", path: "/geo/schedule", shows: "when the AI check runs and what it will cost.", todo: "check the next run and its cost estimate." },
  { key: "settings", group: "setup", label: "AI check settings", old: "Settings", path: "/geo/settings", shows: "switches and keys for the AI check.", todo: "change only when setting up or after a decision." },
  { key: "site-settings", group: "setup", label: "Site check settings", old: "Settings", path: "?view=settings", shows: "the daily site check and the Google and Bing connections.", todo: "change only when setting up." },
  { key: "history", group: "setup", label: "Check history", old: "History", path: "?view=history", shows: "every past daily site check.", todo: "nothing; use it to see when something changed." },
]

export const screenHref = (base: string, s: Screen) => `${base}${s.path}`

/** The screen for a path under /seo/<slug> (`rest`, e.g. "/geo/runs/abc") and the SEO page's ?view. */
export function screenFor(rest: string, view: string | null): Screen {
  if (rest === "" || rest === "/") {
    const v = view && view !== "problems" ? `?view=${view}` : ""
    return SCREENS.find((s) => s.path === v) ?? SCREENS.find((s) => s.key === "problems")!
  }
  const hit = SCREENS.filter((s) => s.path.startsWith("/"))
    .flatMap((s) => [s.path, ...(s.also ?? [])].map((p) => ({ s, p })))
    .filter(({ p }) => rest === p || rest.startsWith(`${p}/`))
    .sort((a, b) => b.p.length - a.p.length)[0]
  return hit?.s ?? SCREENS[0]
}
