import Link from "next/link"

import { SectionHeader } from "../_components/section"
import { instagramReady, loadAccount, loadCounts } from "@/lib/pranajiva/instagram"

import { Tabs } from "./_ui"

export const dynamic = "force-dynamic"

/**
 * Instagram automation for @pranajiva.in.
 *
 * How it works: Meta posts every comment to the backend (api.pranajiva.in/hooks/meta, signed
 * with the app secret). The backend stores it in the `meta` schema, fires keyword campaigns at once, asks
 * Claude to read everything else, and sends DMs and replies itself with tokens only it can open.
 * These screens read the results from the database and ask the backend for every change.
 */
export default async function InstagramLayout({ children }: { children: React.ReactNode }) {
  let inbox = 0
  let unread = 0
  if (await instagramReady()) {
    const account = await loadAccount()
    if (account) {
      const c = await loadCounts(account.id)
      // Same comments as the "Needs a person" and "Awaiting approval" views, so the badge adds up to their counts.
      inbox = c.approval + c.human + c.fresh
      unread = c.unread
    }
  }
  return (
    <div>
      <SectionHeader
        title="Instagram"
        description="Comment campaigns, every comment and DM on @pranajiva.in in one place, and AI replies in the brand's voice with a person in control."
        action={
          <Link href="/help/instagram" className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-300">
            How to use
          </Link>
        }
      />
      <Tabs inbox={inbox} unread={unread} />
      {children}
    </div>
  )
}
