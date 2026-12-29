import { getDbPool } from "@/lib/db"

/**
 * What the OPS Instagram screens show, read straight from the backend's `meta` schema.
 *
 * Reads only. Every write goes through the backend (/ops/meta), which alone can open the sealed
 * credentials and enforce the sending rules — and nothing here selects `meta.credentials.sealed`,
 * so a token cannot reach a page even by accident.
 *
 * Every loader takes the workspace or an account id, so another brand (or a SaaS tenant) is a
 * different argument, not a different screen.
 */

export const IG_WORKSPACE = "pranajiva"

export interface IgAccount {
  id: string
  workspace: string
  username: string
  igUserId: string
  pageId: string | null
  pageName: string | null
  status: "active" | "expired" | "disconnected"
  tokenLast4: string | null
  tokenExpiresAt: string | null
  scopes: string[]
  webhookSubscribed: boolean
  lastError: string | null
  lastCheckedAt: string | null
  connectedAt: string
  aiEnabled: boolean
  replyMode: string
}

export interface IgTrigger {
  kind: "keyword" | "intent" | "any_comment"
  matchMode: "exact" | "word" | "contains"
  keywords: string[]
  intent: string | null
}

export interface IgCampaign {
  id: string
  name: string
  status: "active" | "paused" | "archived"
  triggers: IgTrigger[]
  mediaIds: string[] | null
  dmTemplates: string[]
  replyTemplates: string[]
  /** Public replies for comments too old for a DM: invite them to message the keyword. */
  lateTemplates: string[]
  hideAfter: boolean
  linkUrl: string | null
  resourceName: string | null
  /** Optional PranaJiva offer advertised in DMs through {offer}; checked again at every send. */
  offerCampaignId: string | null
  oncePerPerson: boolean
  dailyDmCap: number
  priority: number
  startsAt: string | null
  endsAt: string | null
  updatedAt: string
  stats: { matched: number; dmSent: number; dmFailed: number; dmPending: number; replies: number; matched7: number }
}

export interface IgComment {
  id: string
  commentId: string
  mediaId: string | null
  isReply: boolean
  username: string | null
  text: string
  status: string
  campaign: string | null
  matchedBy: string | null
  note: string | null
  aiStatus: string
  category: string | null
  sentiment: string | null
  risk: string | null
  language: string | null
  needsHuman: boolean | null
  reason: string | null
  draft: string | null
  handledBy: string | null
  receivedAt: string
  commentedAt: string
  /** Instagram allows a DM in reply to a comment for 7 days. Computed by the database, not the browser. */
  dmWindowOpen: boolean
  post: { caption: string | null; thumbnail: string | null; permalink: string | null } | null
  sends: Array<{ id: string; kind: string; source: string; status: string; text: string | null; error: string | null; at: string }>
}

export interface IgMediaRow {
  mediaId: string
  caption: string | null
  permalink: string | null
  productType: string | null
  thumbnail: string | null
  postedAt: string | null
  notes: string | null
  comments: number
  campaigns: number
}

export interface IgConversation {
  id: string
  participantId: string
  username: string | null
  lastMessageAt: string
  unread: number
  windowOpen: boolean
  preview: string | null
}

export interface IgMessage {
  id: string
  direction: "in" | "out"
  text: string | null
  source: string
  hasAttachment: boolean
  sentAt: string
}

export interface IgTemplate {
  id: string
  name: string
  channel: "reply" | "dm" | "any"
  body: string
  updatedAt: string
}

export interface IgLogEntry {
  id: string
  step: string
  detail: string | null
  username: string | null
  at: string
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)

export async function instagramReady(): Promise<boolean> {
  const { rows } = await getDbPool().query(`SELECT to_regclass('meta.response_queue') IS NOT NULL AS ok`)
  return Boolean(rows[0]?.ok)
}

export async function loadAccount(workspace = IG_WORKSPACE): Promise<IgAccount | null> {
  const { rows } = await getDbPool().query(
    `SELECT a.*, p.external_id AS page_id, p.display_name AS page_name,
            c.last4, c.expires_at, c.scopes
       FROM meta.accounts a
       LEFT JOIN meta.accounts p ON p.id = a.linked_account_id
       LEFT JOIN meta.credentials c ON c.account_id = a.id AND c.kind = 'system_user_token' AND c.revoked_at IS NULL
      WHERE a.workspace_id = $1 AND a.platform = 'instagram' AND a.status <> 'disconnected'
      ORDER BY a.connected_at LIMIT 1`,
    [workspace]
  )
  const r = rows[0]
  if (!r) return null
  return {
    id: r.id,
    workspace: r.workspace_id,
    username: r.username,
    igUserId: r.external_id,
    pageId: r.page_id,
    pageName: r.page_name,
    status: r.status,
    tokenLast4: r.last4,
    tokenExpiresAt: iso(r.expires_at),
    scopes: r.scopes ?? [],
    webhookSubscribed: r.webhook_subscribed,
    lastError: r.last_error,
    lastCheckedAt: iso(r.last_checked_at),
    connectedAt: r.connected_at.toISOString(),
    aiEnabled: r.settings?.aiEnabled !== false,
    replyMode: r.settings?.replyMode ?? "approve",
  }
}

/** Badge counts for the tab bar. */
export async function loadCounts(accountId: string) {
  const { rows } = await getDbPool().query(
    `SELECT
       (SELECT COUNT(*) FROM meta.comments WHERE account_id = $1 AND status = 'awaiting_approval')::int AS approval,
       (SELECT COUNT(*) FROM meta.comments WHERE account_id = $1 AND status = 'needs_human')::int AS human,
       (SELECT COUNT(*) FROM meta.comments WHERE account_id = $1 AND status = 'new')::int AS fresh,
       (SELECT COUNT(*) FROM meta.conversations WHERE account_id = $1 AND unread > 0)::int AS unread`,
    [accountId]
  )
  return rows[0] as { approval: number; human: number; fresh: number; unread: number }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a pg row, mapped field by field below
function mapCampaign(r: any): IgCampaign {
  const actions = (r.actions ?? {}) as Record<string, string[]>
  return {
    id: r.id,
    name: r.name,
    status: r.status,
    triggers: (r.triggers ?? []).map((t: { kind: IgTrigger["kind"]; match_mode: IgTrigger["matchMode"]; keywords: string[]; intent: string | null }) => ({
      kind: t.kind,
      matchMode: t.match_mode,
      keywords: t.keywords ?? [],
      intent: t.intent,
    })),
    mediaIds: r.media_ids,
    dmTemplates: actions.dm ?? [],
    replyTemplates: actions.reply ?? [],
    lateTemplates: actions.late ?? [],
    hideAfter: "hide" in actions,
    linkUrl: r.link_url,
    resourceName: r.resource_name,
    offerCampaignId: r.offer_campaign_id ?? null,
    oncePerPerson: r.once_per_person,
    dailyDmCap: r.daily_dm_cap,
    priority: r.priority,
    startsAt: iso(r.starts_at),
    endsAt: iso(r.ends_at),
    updatedAt: r.updated_at.toISOString(),
    stats: {
      matched: r.matched ?? 0,
      dmSent: r.dm_sent ?? 0,
      dmFailed: r.dm_failed ?? 0,
      dmPending: r.dm_pending ?? 0,
      replies: r.replies ?? 0,
      matched7: r.matched7 ?? 0,
    },
  }
}

const CAMPAIGN_COLUMNS = `c.*,
  COALESCE((SELECT json_agg(json_build_object('kind', t.kind, 'match_mode', t.match_mode, 'keywords', t.keywords, 'intent', t.intent) ORDER BY t.kind)
              FROM meta.campaign_triggers t WHERE t.campaign_id = c.id), '[]'::json) AS triggers,
  COALESCE((SELECT json_object_agg(a.kind, a.texts) FROM meta.campaign_actions a WHERE a.campaign_id = c.id), '{}'::json) AS actions,
  (SELECT COUNT(*) FROM meta.comments m WHERE m.campaign_id = c.id)::int AS matched,
  (SELECT COUNT(*) FROM meta.comments m WHERE m.campaign_id = c.id AND m.received_at > NOW() - INTERVAL '7 days')::int AS matched7,
  (SELECT COUNT(*) FROM meta.response_queue q WHERE q.campaign_id = c.id AND q.kind = 'dm' AND q.status = 'sent')::int AS dm_sent,
  (SELECT COUNT(*) FROM meta.response_queue q WHERE q.campaign_id = c.id AND q.kind = 'dm' AND q.status = 'failed')::int AS dm_failed,
  (SELECT COUNT(*) FROM meta.response_queue q WHERE q.campaign_id = c.id AND q.kind = 'dm' AND q.status IN ('pending','sending'))::int AS dm_pending,
  (SELECT COUNT(*) FROM meta.response_queue q WHERE q.campaign_id = c.id AND q.kind = 'reply' AND q.status = 'sent')::int AS replies`

export async function loadCampaigns(accountId: string, includeArchived = false): Promise<IgCampaign[]> {
  const { rows } = await getDbPool().query(
    `SELECT ${CAMPAIGN_COLUMNS} FROM meta.campaigns c
      WHERE c.account_id = $1 ${includeArchived ? "" : "AND c.status <> 'archived'"}
      ORDER BY (c.status = 'active') DESC, c.priority, c.created_at DESC`,
    [accountId]
  )
  return rows.map(mapCampaign)
}

export async function loadCampaign(accountId: string, id: string): Promise<IgCampaign | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { rows } = await getDbPool().query(`SELECT ${CAMPAIGN_COLUMNS} FROM meta.campaigns c WHERE c.account_id = $1 AND c.id = $2`, [
    accountId,
    id,
  ])
  return rows[0] ? mapCampaign(rows[0]) : null
}

/** What the automation decided and did for one campaign, newest first. */
export async function loadCampaignLog(campaignId: string, limit = 40): Promise<IgLogEntry[]> {
  const { rows } = await getDbPool().query(
    `SELECT l.id, l.step, l.detail, l.created_at, m.commenter_username
       FROM meta.execution_logs l LEFT JOIN meta.comments m ON m.id = l.comment_row_id
      WHERE l.campaign_id = $1 ORDER BY l.created_at DESC LIMIT $2`,
    [campaignId, limit]
  )
  return rows.map((r) => ({ id: String(r.id), step: r.step, detail: r.detail, username: r.commenter_username, at: r.created_at.toISOString() }))
}

/** Open comments the AI could not read (bad key, outage, daily limit) — offered for a re-read. */
export async function loadUnreadByAi(accountId: string): Promise<number> {
  const { rows } = await getDbPool().query(
    `SELECT COUNT(*)::int AS n FROM meta.comments
      WHERE account_id = $1 AND ai_status IN ('failed', 'skipped') AND status IN ('new', 'needs_human', 'awaiting_approval')`,
    [accountId]
  )
  return rows[0].n as number
}

export const INBOX_VIEWS = {
  attention: { label: "Needs a person", statuses: ["needs_human", "new"] },
  approval: { label: "Awaiting approval", statuses: ["awaiting_approval"] },
  campaign: { label: "Campaigns", statuses: ["campaign"] },
  replied: { label: "Replied", statuses: ["replied"] },
  spam: { label: "Spam & hidden", statuses: ["spam", "hidden"] },
  dismissed: { label: "Dismissed", statuses: ["dismissed"] },
  all: { label: "All", statuses: null },
} as const
export type InboxView = keyof typeof INBOX_VIEWS

/** How many comments sit in each inbox view, for the counts on the view chips. */
export async function loadInboxViewCounts(accountId: string): Promise<Record<InboxView, number>> {
  const { rows } = await getDbPool().query(
    `SELECT status, COUNT(*)::int AS n FROM meta.comments WHERE account_id = $1 GROUP BY status`,
    [accountId]
  )
  const by = new Map<string, number>(rows.map((r) => [r.status, r.n]))
  const out = {} as Record<InboxView, number>
  for (const k of Object.keys(INBOX_VIEWS) as InboxView[]) {
    const st = INBOX_VIEWS[k].statuses as readonly string[] | null
    out[k] = st ? st.reduce((a, s) => a + (by.get(s) ?? 0), 0) : [...by.values()].reduce((a, b) => a + b, 0)
  }
  return out
}

export async function loadInbox(accountId: string, view: InboxView, limit = 60): Promise<IgComment[]> {
  const statuses = INBOX_VIEWS[view].statuses
  const { rows } = await getDbPool().query(
    `SELECT m.*, c.name AS campaign_name, p.caption, p.thumbnail_url, p.permalink,
            (m.commented_at > NOW() - INTERVAL '7 days' + INTERVAL '1 minute') AS dm_window
       FROM meta.comments m
       LEFT JOIN meta.campaigns c ON c.id = m.campaign_id
       LEFT JOIN meta.media p ON p.account_id = m.account_id AND p.external_id = m.media_id
      WHERE m.account_id = $1 AND ($2::text[] IS NULL OR m.status = ANY($2))
      ORDER BY m.received_at DESC LIMIT $3`,
    [accountId, statuses, limit]
  )
  const ids = rows.map((r) => r.id)
  const sends = ids.length
    ? (
        await getDbPool().query(
          `SELECT id, comment_row_id, kind, source, status, text, error, COALESCE(sent_at, created_at) AS at
             FROM meta.response_queue WHERE comment_row_id = ANY($1) ORDER BY created_at`,
          [ids]
        )
      ).rows
    : []

  return rows.map(
    (r): IgComment => ({
      id: r.id,
      commentId: r.comment_id,
      mediaId: r.media_id,
      isReply: Boolean(r.parent_id),
      username: r.commenter_username,
      text: r.text,
      status: r.status,
      campaign: r.campaign_name,
      matchedBy: r.matched_by,
      note: r.note,
      aiStatus: r.ai_status,
      category: r.ai_category,
      sentiment: r.ai_sentiment,
      risk: r.ai_risk,
      language: r.ai_language,
      needsHuman: r.ai_needs_human,
      reason: r.ai_reason,
      draft: r.ai_draft,
      handledBy: r.handled_by,
      receivedAt: r.received_at.toISOString(),
      commentedAt: r.commented_at.toISOString(),
      dmWindowOpen: Boolean(r.dm_window),
      post: r.media_id ? { caption: r.caption, thumbnail: r.thumbnail_url, permalink: r.permalink } : null,
      sends: sends
        .filter((s) => s.comment_row_id === r.id)
        .map((s) => ({ id: s.id, kind: s.kind, source: s.source, status: s.status, text: s.text, error: s.error, at: s.at.toISOString() })),
    })
  )
}

export async function loadMedia(accountId: string): Promise<IgMediaRow[]> {
  const { rows } = await getDbPool().query(
    `SELECT p.*,
            (SELECT COUNT(*) FROM meta.comments m WHERE m.account_id = p.account_id AND m.media_id = p.external_id)::int AS comments,
            (SELECT COUNT(*) FROM meta.campaigns c WHERE c.account_id = p.account_id AND c.status = 'active'
                AND (c.media_ids IS NULL OR p.external_id = ANY(c.media_ids)))::int AS campaigns
       FROM meta.media p WHERE p.account_id = $1
      ORDER BY p.posted_at DESC NULLS LAST LIMIT 100`,
    [accountId]
  )
  return rows.map((r) => ({
    mediaId: r.external_id,
    caption: r.caption,
    permalink: r.permalink,
    productType: r.product_type,
    thumbnail: r.thumbnail_url,
    postedAt: iso(r.posted_at),
    notes: r.notes,
    comments: r.comments,
    campaigns: r.campaigns,
  }))
}

export async function loadConversations(accountId: string, limit = 80): Promise<IgConversation[]> {
  const { rows } = await getDbPool().query(
    `SELECT c.*, (c.last_inbound_at > NOW() - INTERVAL '24 hours') AS window_open,
            (SELECT g.text FROM meta.messages g WHERE g.conversation_id = c.id ORDER BY g.sent_at DESC LIMIT 1) AS preview
       FROM meta.conversations c WHERE c.account_id = $1
      ORDER BY c.last_message_at DESC LIMIT $2`,
    [accountId, limit]
  )
  return rows.map((r) => ({
    id: r.id,
    participantId: r.participant_id,
    username: r.participant_username,
    lastMessageAt: r.last_message_at.toISOString(),
    unread: r.unread,
    windowOpen: Boolean(r.window_open),
    preview: r.preview,
  }))
}

export async function loadThread(accountId: string, conversationId: string): Promise<{ conversation: IgConversation; messages: IgMessage[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return null
  const convs = (await loadConversations(accountId, 500)).filter((c) => c.id === conversationId)
  if (!convs[0]) return null
  const { rows } = await getDbPool().query(
    `SELECT id, direction, text, source, attachments IS NOT NULL AS has_attachment, sent_at
       FROM meta.messages WHERE conversation_id = $1 ORDER BY sent_at LIMIT 300`,
    [conversationId]
  )
  return {
    conversation: convs[0],
    messages: rows.map((r) => ({ id: r.id, direction: r.direction, text: r.text, source: r.source, hasAttachment: r.has_attachment, sentAt: r.sent_at.toISOString() })),
  }
}

export async function loadTemplates(workspace = IG_WORKSPACE): Promise<IgTemplate[]> {
  const { rows } = await getDbPool().query(
    `SELECT id, name, channel, body, updated_at FROM meta.response_templates
      WHERE workspace_id = $1 AND archived_at IS NULL ORDER BY name`,
    [workspace]
  )
  return rows.map((r) => ({ id: r.id, name: r.name, channel: r.channel, body: r.body, updatedAt: r.updated_at.toISOString() }))
}

/** The overview: totals, a 14-day series, how the AI pipeline is behaving, delivery health. */
export async function loadOverview(accountId: string, igUserId: string) {
  const db = getDbPool()
  const totals = (
    await db.query(
      `SELECT
         (SELECT COUNT(*) FROM meta.comments WHERE account_id = $1 AND received_at > NOW() - INTERVAL '7 days')::int AS comments7,
         (SELECT COUNT(*) FROM meta.response_queue WHERE account_id = $1 AND kind = 'dm' AND status = 'sent' AND sent_at > NOW() - INTERVAL '7 days')::int AS dms7,
         (SELECT COUNT(*) FROM meta.response_queue WHERE account_id = $1 AND kind = 'reply' AND status = 'sent' AND sent_at > NOW() - INTERVAL '7 days')::int AS replies7,
         (SELECT COUNT(*) FROM meta.response_queue WHERE account_id = $1 AND status = 'failed' AND created_at > NOW() - INTERVAL '7 days')::int AS failed7,
         (SELECT COUNT(*) FROM meta.response_queue WHERE account_id = $1 AND status IN ('pending','sending'))::int AS queued,
         (SELECT COUNT(*) FROM meta.messages WHERE account_id = $1 AND direction = 'in' AND sent_at > NOW() - INTERVAL '7 days')::int AS messages7`,
      [accountId]
    )
  ).rows[0]

  const daily = (
    await db.query(
      `WITH days AS (
         SELECT generate_series((NOW() AT TIME ZONE 'Asia/Kolkata')::date - 13, (NOW() AT TIME ZONE 'Asia/Kolkata')::date, '1 day')::date AS d)
       SELECT d::text AS date,
         (SELECT COUNT(*) FROM meta.comments m WHERE m.account_id = $1 AND (m.received_at AT TIME ZONE 'Asia/Kolkata')::date = d)::int AS comments,
         (SELECT COUNT(*) FROM meta.response_queue o WHERE o.account_id = $1 AND o.kind = 'dm' AND o.status = 'sent' AND (o.sent_at AT TIME ZONE 'Asia/Kolkata')::date = d)::int AS dms,
         (SELECT COUNT(*) FROM meta.response_queue o WHERE o.account_id = $1 AND o.kind = 'reply' AND o.status = 'sent' AND (o.sent_at AT TIME ZONE 'Asia/Kolkata')::date = d)::int AS replies
       FROM days ORDER BY d`,
      [accountId]
    )
  ).rows as Array<{ date: string; comments: number; dms: number; replies: number }>

  const categories = (
    await db.query(
      `SELECT ai_category AS category, COUNT(*)::int AS n FROM meta.comments
        WHERE account_id = $1 AND ai_category IS NOT NULL AND received_at > NOW() - INTERVAL '30 days'
        GROUP BY ai_category ORDER BY n DESC`,
      [accountId]
    )
  ).rows as Array<{ category: string; n: number }>

  const sources = (
    await db.query(
      `SELECT source, COUNT(*)::int AS n FROM meta.response_queue
        WHERE account_id = $1 AND kind = 'reply' AND status = 'sent' AND sent_at > NOW() - INTERVAL '30 days'
        GROUP BY source`,
      [accountId]
    )
  ).rows as Array<{ source: string; n: number }>

  /* The long view, from the nightly rollup: survives the 180-day purge of the detail. */
  const months = (
    await db.query(
      `SELECT to_char(date_trunc('month', day), 'YYYY-MM') AS month, SUM(comments)::int AS comments, SUM(dms_sent)::int AS dms,
              SUM(replies_sent)::int AS replies, SUM(messages_in)::int AS messages
         FROM meta.analytics_daily
        WHERE account_id = $1 AND campaign_id = '00000000-0000-0000-0000-000000000000' AND day > NOW() - INTERVAL '12 months'
        GROUP BY 1 ORDER BY 1 DESC`,
      [accountId]
    )
  ).rows as Array<{ month: string; comments: number; dms: number; replies: number; messages: number }>

  const events = (
    await db.query(
      `SELECT outcome, COUNT(*)::int AS count, MAX(received_at) AS last FROM meta.webhook_events
        WHERE account_external_id = $1 AND received_at > NOW() - INTERVAL '7 days'
        GROUP BY outcome ORDER BY MAX(received_at) DESC`,
      [igUserId]
    )
  ).rows.map((r) => ({ outcome: r.outcome as string, count: r.count as number, last: (r.last as Date).toISOString() }))

  return { totals, daily, categories, sources, months, events }
}
