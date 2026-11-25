import { loadTemplates } from "@/lib/pranajiva/instagram"

import { gate } from "../_gate"
import { TemplateEditor } from "./template-editor"

export const dynamic = "force-dynamic"

/**
 * Saved replies — the answers the team gives again and again ("Thank you 🌿", "Delivery takes 3–5
 * days", "Our team will message you"). Insertable in the inbox and in DM threads; never sent without
 * a person pressing send.
 */
export default async function TemplatesPage() {
  const g = await gate()
  if ("screen" in g) return g.screen
  const templates = await loadTemplates(g.account.workspace)

  return (
    <div className="max-w-3xl space-y-4 p-6">
      <p className="text-xs text-slate-500">
        Answers you give often, ready to insert in the inbox and in DM threads. Public-reply ones cannot contain links.
      </p>
      <TemplateEditor />
      {templates.map((t) => (
        <TemplateEditor key={t.id} template={t} />
      ))}
    </div>
  )
}
