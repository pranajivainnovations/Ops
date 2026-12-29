/** Formatting shared by the Instagram screens. Times are IST, 12-hour clock, always. */

export const when = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "—"

export const day = (d: string) =>
  new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" })

export const CATEGORY_LABEL: Record<string, string> = {
  request: "Request",
  praise: "Praise",
  question: "Question",
  complaint: "Complaint",
  health_sensitive: "Health question",
  spam: "Spam",
  abusive: "Abusive",
  other: "Other",
}

export const CATEGORY_TONE: Record<string, string> = {
  request: "bg-sky-100 text-sky-800",
  praise: "bg-emerald-100 text-emerald-800",
  question: "bg-indigo-100 text-indigo-800",
  complaint: "bg-amber-100 text-amber-900",
  health_sensitive: "bg-rose-100 text-rose-800",
  spam: "bg-slate-200 text-slate-600",
  abusive: "bg-slate-800 text-white",
  other: "bg-slate-100 text-slate-600",
}

export const STATUS_LABEL: Record<string, string> = {
  new: "New",
  campaign: "Campaign",
  awaiting_approval: "Awaiting approval",
  needs_human: "Needs a person",
  replied: "Replied",
  dismissed: "Dismissed",
  hidden: "Hidden",
  spam: "Spam",
}

export const TRIGGER_LABEL = { keyword: "Keyword", any_comment: "Any comment", intent: "Intent (AI)" } as const
export const ACTION_LABEL = { dm: "DM only", reply: "Public reply only", both: "Public reply + DM" } as const
export const MATCH_LABEL = { exact: "Exact", word: "Whole word", contains: "Partial" } as const

export const SOURCE_LABEL: Record<string, string> = {
  campaign: "Campaign",
  manual: "Written by team",
  ai_approved: "AI, approved",
  ai_auto: "AI, automatic",
  moderation: "Moderation",
}

export const OUTCOME_LABEL: Record<string, string> = {
  campaign_keyword: "Matched a keyword campaign",
  to_ai: "Sent to AI triage",
  inbox: "Went to the inbox (AI off)",
  own_comment: "Our own comment or reply",
  duplicate: "Redelivered by Meta (ignored)",
  unknown_account: "For an account not connected here",
  not_handled: "Other fields (logged only)",
  message_in: "Direct messages received",
  message_echo: "Our own messages sent from the Instagram app",
  own_message: "Our own messages (already recorded)",
  malformed: "Unreadable delivery",
  not_instagram: "Not an Instagram delivery",
  error: "Error while recording",
}

/** "Keyword (Whole word): CALENDAR, कैलेंडर · or Intent (AI)" — how a campaign fires, in one line. */
export function describeTriggers(triggers: Array<{ kind: keyof typeof TRIGGER_LABEL; matchMode: keyof typeof MATCH_LABEL; keywords: string[] }>): string {
  return triggers
    .map((t) => (t.kind === "keyword" ? `${TRIGGER_LABEL.keyword} (${MATCH_LABEL[t.matchMode]}): ${t.keywords.join(", ")}` : TRIGGER_LABEL[t.kind]))
    .join(" · or ")
}

/** What a campaign sends, in one line. */
export function describeActions(c: { dmTemplates: string[]; replyTemplates: string[]; hideAfter: boolean }): string {
  const parts = [c.replyTemplates.length ? "public reply" : null, c.dmTemplates.length ? "DM" : null, c.hideAfter ? "hide" : null].filter(Boolean)
  return parts.length ? parts.join(" + ").replace(/^./, (s) => s.toUpperCase()) : "Nothing"
}

/** Execution-log steps, as a person would say them. */
export const STEP_LABEL: Record<string, string> = {
  comment_received: "Comment received",
  campaign_matched: "Matched",
  action_skipped: "Skipped",
  offer_left_out: "Offer line left out (offer not running)",
  queued_dm: "DM queued",
  queued_reply: "Reply queued",
  queued_hide: "Hide queued",
  queued_message: "Message queued",
  sent_dm: "DM sent",
  sent_reply: "Reply posted",
  sent_hide: "Comment hidden",
  sent_message: "Message sent",
  send_retry: "Retrying",
  send_failed: "Failed",
  ai_read: "AI read it",
  ai_failed: "AI failed",
  ai_skipped: "AI skipped",
  any_comment_declined: "Not answered (not suitable)",
  routed_needs_human: "Sent to a person",
  routed_approval: "Waiting for approval",
  routed_spam: "Marked spam",
  campaign_created: "Created",
  campaign_updated: "Edited",
  campaign_active: "Activated",
  campaign_paused: "Paused",
  campaign_archived: "Archived",
  campaign_duplicated: "Duplicated",
  catchup_started: "Catch-up started",
  catchup_done: "Catch-up queued",
  access_check: "API access checked",
  insights_sync: "Numbers refreshed",
  content_ideas: "Content ideas prepared",
}
