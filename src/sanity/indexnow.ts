import type { DocumentActionComponent, DocumentActionProps } from "sanity"

import { notifyKnowledgeChange } from "./indexnow-actions"

/**
 * IndexNow from the Knowledge CMS.
 *
 * The Studio's own Publish, Unpublish and Delete buttons are wrapped: each still does exactly what
 * it did, and when pressed also tells the backend which public page that changes, so Bing hears
 * about it within minutes (OPS → Search & AI → IndexNow shows what went out). The editor sees no
 * difference.
 *
 * What counts as a page, and where it lives on the storefront:
 *   article, remedy, practice  /knowledge/<slug>
 *   concern                    /knowledge/for/<slug>
 *   category                   /knowledge/topic/<slug>
 *   author                     /knowledge/author/<slug>
 *
 * The rules, from the published version (before) and the version being published (after):
 *   first publish                       → added
 *   publish again, same slug            → updated
 *   publish with a new slug             → old address removed, new one added
 *   publish with "Hide from search" on  → removed (if it was indexable before), nothing otherwise
 *   unpublish or delete a published doc → removed
 *   anything on a never-published draft → nothing (drafts are not public)
 * An entry being added or removed also changes the /knowledge hub, so that goes too.
 */

const PATHS: Record<string, string> = {
  article: "/knowledge/",
  remedy: "/knowledge/",
  practice: "/knowledge/",
  concern: "/knowledge/for/",
  category: "/knowledge/topic/",
  author: "/knowledge/author/",
}
const ENTRY = new Set(["article", "remedy", "practice"])

type Doc = { slug?: { current?: string }; noIndex?: boolean } | null | undefined
type Change = { path: string; reason: "added" | "updated" | "removed" }

const pathOf = (type: string, doc: Doc) => (doc?.slug?.current ? `${PATHS[type]}${doc.slug.current}` : null)
const indexable = (type: string, doc: Doc) => (doc && !doc.noIndex ? pathOf(type, doc) : null)

function changesFor(kind: "publish" | "unpublish" | "delete", props: DocumentActionProps): Change[] {
  const type = props.type
  if (!PATHS[type]) return []
  const before = indexable(type, props.published as Doc)
  const out: Change[] = []
  if (kind === "publish") {
    const after = indexable(type, (props.draft ?? props.published) as Doc)
    if (after) out.push({ path: after, reason: before === after ? "updated" : "added" })
    if (before && before !== after) out.push({ path: before, reason: "removed" })
  } else if (before) {
    out.push({ path: before, reason: "removed" })
  }
  if (ENTRY.has(type) && out.some((c) => c.reason !== "updated")) out.push({ path: "/knowledge", reason: "updated" })
  return out
}

function withIndexNow(Action: DocumentActionComponent, kind: "publish" | "unpublish" | "delete", site: string): DocumentActionComponent {
  const Wrapped: DocumentActionComponent = (props) => {
    const result = Action(props)
    if (!result) return result
    return {
      ...result,
      onHandle: () => {
        /* Read before the original handler runs: publishing replaces the published version. */
        const changes = changesFor(kind, props)
        result.onHandle?.()
        if (changes.length) void notifyKnowledgeChange(site, changes)
      },
    }
  }
  Wrapped.action = Action.action
  Wrapped.displayName = `IndexNow(${Action.displayName ?? Action.action ?? "action"})`
  return Wrapped
}

/** For `document.actions` in the Studio config. */
export function indexNowActions(site: string) {
  return (prev: DocumentActionComponent[]) =>
    prev.map((a) =>
      a.action === "publish" || a.action === "unpublish" || a.action === "delete" ? withIndexNow(a, a.action, site) : a
    )
}
