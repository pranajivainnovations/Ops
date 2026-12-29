import type { IgCampaign } from "@/lib/pranajiva/instagram"

/* Plain values, not in the client form file: a server page importing from a "use client" module
   receives a client reference, not the object. */

export type CampaignDraft = Omit<IgCampaign, "id" | "updatedAt" | "stats" | "status"> & { id?: string; status: string }

/**
 * The first campaign anyone here will make: the 2027 Aahar Calendar reel. Saved paused.
 * Two triggers — keywords answer instantly; intent catches the people who ask in their own words.
 */
export const CALENDAR_DEFAULTS: CampaignDraft = {
  name: "2027 Aahar Calendar",
  status: "paused",
  triggers: [
    { kind: "keyword", matchMode: "word", keywords: ["CALENDAR", "कैलेंडर", "aahar calendar"], intent: null },
    {
      kind: "intent",
      matchMode: "word",
      keywords: [],
      intent: "Wants the free PranaJiva 2027 Aahar Calendar PDF (asks for the calendar, the PDF, the link, 'send', 'mujhe bhi chahiye', etc.)",
    },
  ],
  mediaIds: null,
  dmTemplates: [
    "Namaste {username} 🌿\n\nHere is your {resource}: a month-by-month guide to what to eat, what to pair, and the traditional parhez for each month.\n\nDownload: {link}\n\nSave it, and share it with whoever cooks at home.",
    "Hi {username} 🌿 Thank you for asking!\n\nYour {resource} is here: {link}\n\nOne page per month: what suits the season, good food pairings, and the traditional don'ts.",
  ],
  replyTemplates: [
    "Sent! Check your DMs 🌿",
    "Done, the calendar is in your DMs 📩",
    "Check your inbox {username} 🌿",
    "Bhej diya! DM check kijiye 🌿",
    "Thank you for asking 🙏 It's in your DMs now",
    "Awesome, check the DM we just sent 🌾",
  ],
  lateTemplates: [
    "Thank you {username} 🌿 Send us the word CALENDAR in a DM and we'll share it right away",
    "Hi {username}! DM us CALENDAR and the calendar comes straight to you 📩",
    "Bas humein DM mein CALENDAR likh dijiye, turant bhej denge 🌾",
  ],
  hideAfter: false,
  linkUrl: "https://pranajiva.in/downloads/ritucharya-2027.pdf?utm_source=instagram&utm_medium=dm&utm_campaign=aahar-calendar-2027",
  resourceName: "PranaJiva 2027 Aahar Calendar",
  offerCampaignId: null,
  oncePerPerson: true,
  dailyDmCap: 500,
  priority: 100,
  startsAt: null,
  endsAt: null,
}

export const BLANK: CampaignDraft = {
  ...CALENDAR_DEFAULTS,
  name: "",
  triggers: [{ kind: "keyword", matchMode: "word", keywords: [], intent: null }],
  dmTemplates: [""],
  replyTemplates: [""],
  lateTemplates: [],
  linkUrl: "",
  resourceName: "",
  offerCampaignId: null,
}
