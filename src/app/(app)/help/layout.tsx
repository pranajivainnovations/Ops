import Link from "next/link"

import HelpNav from "./help-nav"

export const HELP_PAGES = [
  { href: "/help", label: "Overview", blurb: "What the system is, and the whole flow on one page" },
  { href: "/help/blueprint", label: "Blueprint", blurb: "Business model, tech stack, topology, scale — the single-source view" },
  { href: "/help/architecture", label: "Architecture", blurb: "The four apps and how data moves between them" },
  { href: "/help/bakers", label: "Baker onboarding", blurb: "Discovery, invitation, activation, login" },
  { href: "/help/taxonomy", label: "Taxonomy", blurb: "Occasion × Product Type — what appears where on the storefront" },
  { href: "/help/products", label: "Products", blurb: "Creation, publication, and reaching the marketplace" },
  { href: "/help/storefront", label: "Storefront", blurb: "What customers see and how they buy" },
  { href: "/help/rewards", label: "Rewards & wallet", blurb: "Customer credit — what gives it, what you control, what to say on the phone" },
  { href: "/help/instagram", label: "Instagram", blurb: "Comment campaigns, the comment inbox, DMs and AI replies for @pranajiva.in" },
  { href: "/help/operations", label: "Operations", blurb: "Daily tasks, setup, secrets, deployment" },
  { href: "/help/seo", label: "Search & SEO setup", blurb: "CrossFriend: sitemap, robots, Search Console — the one-time setup for getting found" },
  { href: "/help/search-ai", label: "Search & AI — start here", blurb: "PranaJiva: the rules, a training path, the daily and weekly routine, the SEO health check, glossary" },
  { href: "/help/geo", label: "AI answers (GEO)", blurb: "PranaJiva: the weekly AI benchmark — runs, answers, app captures, competitors, sources, facts, keywords" },
  { href: "/help/pranajiva-taxonomy", label: "PranaJiva taxonomy", blurb: "PranaJiva: pillars, sub-groups, and each product's home and “also in” places" },
  { href: "/help/product-growth", label: "Product growth", blurb: "PranaJiva: readiness, improvements and their 7/14/28-day reviews, ingredient links, holds, Business Impact" },
  { href: "/help/content", label: "Knowledge & ingredient guides", blurb: "PranaJiva: where content is written and stored, publishing an article, and how a new product’s ingredients get a guide and a link" },
  { href: "/help/troubleshooting", label: "Troubleshooting", blurb: "Symptoms, causes, where to look" },
  { href: "/help/reference", label: "Reference", blurb: "Routes, limits, environment, known gaps" },
] as const

export default function HelpLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen flex-1 bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-base font-bold text-slate-900">CrossFriend Handbook</h1>
          <p className="text-xs text-slate-500">
            Written against the running system. If something here disagrees with what you see, trust
            what you see and{" "}
            <Link href="/help/troubleshooting" className="underline">
              check troubleshooting
            </Link>
            .
          </p>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1600px] gap-8 px-6 py-8 lg:grid-cols-[240px_1fr]">
        <HelpNav pages={HELP_PAGES.map((p) => ({ href: p.href, label: p.label }))} />
        <article className="min-w-0 max-w-4xl">{children}</article>
      </div>
    </main>
  )
}
