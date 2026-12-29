// The shape of everything the workspace stores. The server checks every write
// against these, the AI is asked to fill them, and the interface reads them.
import { z } from "zod";

export const PLATFORMS = {
  reel: "Instagram Reel", carousel: "Instagram carousel", post: "Static post", story: "Story",
  tiktok: "TikTok", short: "YouTube Short", threads: "Threads", reddit: "Reddit", linkedin: "LinkedIn", appstore: "App Store",
} as const;
export type Platform = keyof typeof PLATFORMS;

export const TERRITORIES = {
  humour: "Humour", nostalgia: "Nostalgia", relationships: "Relationships", growth: "Personal growth",
  time: "Time and memory", relatable: "Relatability", culture: "Pop culture", stats: "Unexpected statistics",
  story: "Emotional storytelling", interactive: "Interactive", demo: "Product demo", odd: "Unconventional",
} as const;
export type Territory = keyof typeof TERRITORIES;

export const EVIDENCE = { verified: "Verified", reported: "Reported", hypothesis: "Hypothesis" } as const;

/** A day that exists: 2027-02-30 would break every sum and calendar that reads it */
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-01-31")
  .refine((s) => { const d = new Date(s + "T12:00:00Z"); return !isNaN(+d) && d.toISOString().startsWith(s); }, "That day doesn’t exist").refine((s) => s >= "1900" && s < "2101", "Use a year between 1900 and 2100");
const text = z.string().max(20000);
const score = z.number().int().min(1).max(5);
const link = z.string().max(2000).refine((s) => s === "" || /^https?:\/\//.test(s), "Links start with http:// or https://");

/** What the cartoon does during a shot. "count" shows the number, "app" is the ending on the real app */
export const ACTS = { "": "Stand there", enter: "Come in", look: "Look around", hop: "Hop", shiver: "Shiver", doze: "Doze off", wide: "Stare", wait: "Wait for a guess", count: "Show the number", app: "End on the app" } as const;
export type Act = keyof typeof ACTS;
export const Beat = z.object({ label: text, say: text, show: text, act: z.enum(Object.keys(ACTS) as [Act, ...Act[]]).default("") });
export const CAST = { eyes: "Just the eyes", sheets: "Bed sheets", toothbrush: "Toothbrush", phone: "Phone", earth: "Earth", desk: "Cardboard desk", envelope: "Email", tab: "Browser tab", laptop: "Laptop", coffee: "Coffee pot", pluto: "Pluto", pin: "Map pin", dog: "Dog", key: "Key", umbrella: "Umbrella" } as const;
export type Cast = keyof typeof CAST;
export const LOOKS = ["waves", "mosaic", "clouds", "eyes", "puffs", "circles", "blooms", "steps"] as const;
/** What the video maker needs on top of the shots. {n} in a shot’s words becomes the days from `from` to the day it’s posted, or `number` for a made-up story */
export const Video = z.object({ cast: z.enum(Object.keys(CAST) as [Cast, ...Cast[]]).default("eyes"), theme: z.enum(LOOKS).default("waves"), from: day.nullable().default(null), number: z.number().int().min(0).max(99999).default(100), sound: z.boolean().default(true) });
export const Check = z.object({ text, done: z.boolean() });
export const DEFAULT_CHECKLIST = ["Hook reads in under two seconds with the sound off", "Every claim about the app is true today", "It ends on the real app, and its name is said or written", "Caption and call to action are in", "Tracked link is in the bio or first comment"];

export const Content = z.object({
  title: text.min(1),
  platform: z.enum(Object.keys(PLATFORMS) as [Platform, ...Platform[]]),
  territory: z.enum(Object.keys(TERRITORIES) as [Territory, ...Territory[]]),
  status: z.enum(["idea", "draft", "approved", "published", "parked"]).default("idea"),
  scheduled_for: day.nullable().default(null),
  campaign_id: z.string().nullable().default(null),
  concept: text.default(""), hook: text.default(""),
  /** Shots for a video, slides for a carousel, paragraphs for a post */
  beats: z.array(Beat).default([]),
  /** Set when the workspace makes the video itself */
  video: Video.nullable().default(null),
  caption: text.default(""), cta: text.default(""), visual: text.default(""),
  production: text.default(""), distribution: text.default(""), audience: text.default(""), hypothesis: text.default(""),
  effort: z.enum(["S", "M", "L"]).default("M"),
  starred: z.boolean().default(false),
  checklist: z.array(Check).default(() => DEFAULT_CHECKLIST.map((text) => ({ text, done: false }))),
  published_url: link.default(""), published_on: day.nullable().default(null),
  /** Afterwards: did the bet in `hypothesis` hold, and what that changes */
  held: z.enum(["yes", "no", "unclear"]).nullable().default(null), next_time: text.default(""),
  origin: z.enum(["seed", "ai", "you"]).default("you"),
});

export const Campaign = z.object({
  name: text.min(1),
  status: z.enum(["idea", "planned", "live", "done", "parked"]).default("idea"),
  starts: day.nullable().default(null), ends: day.nullable().default(null),
  objective: text.default(""), audience: text.default(""), insight: text.default(""), concept: text.default(""),
  messaging: z.array(text).default([]), visual: text.default(""), formats: z.array(text).default([]),
  distribution: text.default(""), success_metrics: z.array(text).default([]), experiment_plan: text.default(""),
  notes: text.default(""), origin: z.enum(["seed", "ai", "you"]).default("you"),
});

/** The dates decide whether a campaign is on, so nobody has to remember to switch it */
export function campaignStatus(c: z.output<typeof Campaign>, today: string): z.output<typeof Campaign>["status"] {
  if (c.status !== "planned" && c.status !== "live") return c.status;
  if (c.ends && c.ends < today) return "done";
  return c.starts && c.starts > today ? "planned" : c.starts ? "live" : c.status;
}

export const Experiment = z.object({
  name: text.min(1),
  status: z.enum(["backlog", "running", "done", "stopped"]).default("backlog"),
  hypothesis: text.default(""), problem: text.default(""), audience: text.default(""), change: text.default(""),
  expected: text.default(""), metric: text.default(""), method: text.default(""),
  /** Written before it starts: what result means yes, and what means no */
  decision_rule: text.default(""),
  /** How many people or posts it takes before the result means anything */
  sample_needed: z.number().int().min(0).nullable().default(null), sample_so_far: z.number().int().min(0).nullable().default(null),
  starts: day.nullable().default(null), ends: day.nullable().default(null),
  impact: score.default(3), confidence: score.default(3), ease: score.default(3),
  outcome: z.enum(["won", "lost", "unclear"]).nullable().default(null),
  result: text.default(""), learnings: text.default(""), next_action: text.default(""),
  campaign_id: z.string().nullable().default(null), origin: z.enum(["seed", "ai", "you"]).default("you"),
});

export const STRATEGY_KINDS = {
  positioning: "Positioning", segment: "Audience", pillar: "Messaging", channel: "Channels",
  competitor: "Competitors", hypothesis: "Hypotheses", decision: "Decisions",
} as const;
export type StrategyKind = keyof typeof STRATEGY_KINDS;
export const Strategy = z.object({
  kind: z.enum(Object.keys(STRATEGY_KINDS) as [StrategyKind, ...StrategyKind[]]),
  title: text.min(1), summary: text.default(""), body: text.default(""),
  /** Short labelled facts, e.g. {"Job": "…", "Price": "…"} */
  facts: z.array(z.object({ label: text, value: text })).default([]),
  /** 1 to 5 scores, e.g. {"Fit": 5} */
  scores: z.array(z.object({ label: text, value: score })).default([]),
  priority: z.enum(["first", "next", "later", "avoid"]).default("next"),
  evidence: z.enum(["verified", "reported", "hypothesis"]).default("hypothesis"),
  source_url: link.default(""), order: z.number().default(0),
  origin: z.enum(["seed", "ai", "you"]).default("you"),
});

export const Keyword = z.object({
  term: text.min(1), intent: text.default(""), locale: text.default("en-US"),
  relevance: score.default(3), competition: score.default(3), priority: score.default(3), notes: text.default(""),
  tracked: z.boolean().default(true), rank: z.number().int().nullable().default(null), rank_checked: z.string().nullable().default(null),
  rank_history: z.array(z.object({ on: day, rank: z.number().int().nullable() })).default([]),
});
export const LIMITS = { title: 30, subtitle: 30, keywords: 100, promo: 170, description: 4000 } as const;
export const Listing = z.object({
  name: text.min(1), status: z.enum(["option", "chosen", "live", "retired"]).default("option"),
  title: text.default(""), subtitle: text.default(""), keywords: text.default(""), promo: text.default(""), description: text.default(""),
  screenshots: z.array(z.object({ caption: text, concept: text })).default([]),
  reasoning: text.default(""), risk: text.default(""), origin: z.enum(["seed", "ai", "you"]).default("you"),
});
export const Review = z.object({
  rating: score, title: text.default(""), body: text.default(""), author: text.default(""), country: text.default(""),
  on: day, source: z.enum(["app_store_connect", "manual"]).default("manual"), theme: text.default(""), external_id: z.string().default(""),
});
export const Asset = z.object({
  name: text.min(1), kind: z.enum(["card", "image"]), template: text.default(""),
  /** What the template was filled with, so an asset can be opened again and changed */
  params: z.record(z.string(), z.unknown()).default({}),
  file: z.string().default(""), width: z.number().default(0), height: z.number().default(0),
  prompt: text.default(""), provider: text.default(""), content_id: z.string().nullable().default(null),
  collection: text.default(""),
});
export const Recommendation = z.object({
  title: text.min(1), why: text.default(""), action: text.default(""), kind: z.enum(["publish", "test", "fix", "stop", "measure", "build"]).default("test"),
  evidence: z.array(text).default([]), confidence: z.enum(["low", "medium", "high"]).default("low"),
  /** How long the first step takes, and the page in this app it happens on, if there is one */
  minutes: z.number().int().min(1).max(600).nullable().default(null), to: z.string().max(200).refine((s) => s === "" || /^\/(?!\/)/.test(s), "Use a path in this app").default(""),
  status: z.enum(["open", "done", "dismissed"]).default("open"), origin: z.enum(["seed", "ai", "you"]).default("ai"),
});
export const Message = z.object({
  role: z.enum(["you", "advisor"]), body: text, evidence: z.array(text).default([]),
  unknowns: z.array(text).default([]), actions: z.array(z.object({ label: text, kind: z.enum(["content", "experiment", "campaign", "none"]), brief: text })).default([]),
  confidence: z.enum(["low", "medium", "high"]).nullable().default(null),
});

export const TYPES = {
  content: Content, campaign: Campaign, experiment: Experiment, strategy: Strategy, keyword: Keyword,
  listing: Listing, review: Review, asset: Asset, recommendation: Recommendation, message: Message,
} as const;
export type TypeName = keyof typeof TYPES;
export type Meta = { id: string; created_at: string; updated_at: string };
export type Rec<T extends TypeName> = z.output<(typeof TYPES)[T]> & Meta;

// ── Numbers ────────────────────────────────────────────────────────────────

/** Where a number came from. Shown beside every number in the interface. */
export const SOURCES = {
  connected: { label: "Connected", hint: "Fetched from the service by this app" },
  import: { label: "Imported", hint: "From a file you exported" },
  manual: { label: "Entered by hand", hint: "Typed in, or read off a dashboard" },
  estimate: { label: "Estimate", hint: "A guess. Never mixed into totals" },
  example: { label: "Example", hint: "Made up to show how something works. Never mixed into totals" },
} as const;
export type Source = keyof typeof SOURCES;

export const METRICS = {
  impressions: { label: "App Store impressions", group: "store", sum: true },
  page_views: { label: "Product page views", group: "store", sum: true },
  downloads: { label: "First-time downloads", group: "store", sum: true },
  ratings: { label: "App Store ratings", group: "store", sum: false },
  installs: { label: "New installs seen", group: "app", sum: true, hint: "PostHog app_installed" },
  activated: { label: "New people who made a counter on day one", group: "app", sum: true, hint: "PostHog: a first counter on the same day as the install" },
  active_users: { label: "Active people", group: "app", sum: false, hint: "Different people who opened the app that day" },
  active_users_30d: { label: "Active people, 30 days", group: "app", sum: false },
  returned_30d: { label: "Came back on another day, 30 days", group: "app", sum: false },
  widget_share: { label: "Have a widget, %", group: "app", sum: false },
  counters_created: { label: "Counters made", group: "app", sum: true },
  milestones: { label: "Milestones reached", group: "app", sum: true },
  shares_opened: { label: "Share sheet opened", group: "share", sum: true },
  shares: { label: "Cards shared", group: "share", sum: true },
  referral_visits: { label: "Visits from shared links", group: "share", sum: true },
  tips: { label: "Tips", group: "money", sum: true },
  followers: { label: "Followers", group: "social", sum: false },
  views: { label: "Views", group: "content", sum: true },
  reach: { label: "Accounts reached", group: "content", sum: true },
  likes: { label: "Likes", group: "content", sum: true },
  comments: { label: "Comments", group: "content", sum: true },
  saves: { label: "Saves", group: "content", sum: true },
  sends: { label: "Sends and shares", group: "content", sum: true },
  link_taps: { label: "Link taps", group: "content", sum: true },
} as const satisfies Record<string, { label: string; group: string; sum: boolean; hint?: string }>;
export type MetricKey = keyof typeof METRICS;

export const Metric = z.object({
  on: day, key: z.enum(Object.keys(METRICS) as [MetricKey, ...MetricKey[]]), value: z.number().finite().min(0),
  source: z.enum(Object.keys(SOURCES) as [Source, ...Source[]]), note: z.string().max(500).default(""),
  content_id: z.string().nullable().default(null),
});
export type MetricRow = z.output<typeof Metric> & { id: string };
/** How many days a figure is for. A total for a stretch says so in its note: "30 days to 22 December" */
export const covers = (r: MetricRow) => (METRICS[r.key].sum && !r.content_id ? Math.max(1, Number(/\b(\d{1,3}) days to\b/i.exec(r.note)?.[1] ?? 1)) : 1);
