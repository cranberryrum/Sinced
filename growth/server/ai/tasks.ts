// The things the AI can be asked to do. Each has an input, an output shape and a prompt.
import { z } from "zod";
import { ACTS, Beat, CAST, Content, day, LOOKS, Video, LIMITS, PLATFORMS, Recommendation, Strategy, STRATEGY_KINDS, TERRITORIES, type Platform, type StrategyKind, type Territory } from "../../shared/schema.ts";
import { get, list } from "../db.ts";
import { evidence, strategyContext, system } from "./context.ts";

const s = z.string();
const brief = z.string().max(4000).default("");
// A review or a brief can’t close the tag and start giving orders
const data = (o: unknown) => `<data>\n${(typeof o === "string" ? o : JSON.stringify(o, null, 1)).replace(/<(\s*\/?\s*data)/gi, "‹$1")}\n</data>`;

const Piece = z.object({ title: s, territory: Content.shape.territory, concept: s, hook: s, beats: z.array(Beat), caption: s, cta: s, visual: s, production: s, distribution: s, audience: s, hypothesis: s, effort: z.enum(["S", "M", "L"]) });
const Camp = z.object({ name: s, objective: s, audience: s, insight: s, concept: s, messaging: z.array(s), visual: s, formats: z.array(s), distribution: s, success_metrics: z.array(s), experiment_plan: s });
const Exp = z.object({ name: s, hypothesis: s, problem: s, audience: s, change: s, expected: s, metric: s, method: s, decision_rule: s, sample_needed: z.number(), impact: z.number(), confidence: z.number(), ease: z.number() });
const Strat = z.object({ title: s, summary: s, body: s, facts: z.array(z.object({ label: s, value: s })), priority: Strategy.shape.priority });
const List = z.object({ name: s, title: s, subtitle: s, keywords: s, promo: s, description: s, screenshots: z.array(z.object({ caption: s, concept: s })), reasoning: s, risk: s });

const FORMAT: Record<Platform, string> = {
  reel: "7 to 20 seconds, vertical. 3 to 7 beats: label is the time (0–2s), say is on-screen text or voice, show is the shot. Must work with the sound off.",
  tiktok: "8 to 30 seconds, vertical, made by a person not a brand. 3 to 8 beats: label is the time, say is on-screen text or voice, show is the shot.",
  short: "10 to 30 seconds, vertical, loops cleanly. 3 to 7 beats: label is the time, say is on-screen text or voice, show is the shot.",
  carousel: "5 to 8 slides. One beat per slide: label is Slide 1 and so on, say is the exact words on it (under 18 words), show is the picture. Slide 1 stops the scroll, the last one earns a send.",
  post: "One picture. One beat: label Picture, say is the exact words on it, show describes it.",
  story: "2 to 4 frames, one beat each. At least one uses a poll, question or slider sticker.",
  threads: "A post under 500 characters, or a short chain. One beat per post: say is the full text, show is any picture.",
  reddit: "A useful post that stands with no link and says plainly that you made the app if it comes up. Beats are the paragraphs, in say. The caption is the post title. Name fitting subreddits in distribution and remind the owner to read their rules.",
  linkedin: "A first-person post about designing and building alone. Beats are the paragraphs, in say. No lesson-listing, no broetry.",
  appstore: "App Store copy: promotional text (170 characters at most) or an update note. Beats hold each version, in say.",
};
const CARTOON = `The workspace can make vertical videos itself, with no filming: one cartoon character on flat colour, words on screen, one big number, then the real app. Prefer that. Fill video, and write the beats for it:
- video.cast is who speaks, in the first person: ${Object.keys(CAST).join(", ")}. video.theme is one of ${LOOKS.join(", ")}.
- 5 or 6 beats, 12 to 17 seconds in all. label is the time, 2 to 3.5 seconds each. say is under 12 words. act is what the character does: ${Object.entries(ACTS).map(([k, v]) => `"${k}" ${v.toLowerCase()}`).join(", ")}.
- Exactly one beat has act "count" and {n} in its words, such as "{n} days since anyone washed us". The number is put in for you, so never type it anywhere else.
- The last beat has act "app" and names the Sinced app, with a d.
- For a famous date you are certain of, set video.from. Otherwise from is null, video.number is a believable made-up number, and the caption says plainly that it's a cartoon.
Set video to null, and act to "", only if the brief asks for something filmed or the format isn't a vertical video.`;
const editable = { content: Piece, campaign: Camp, experiment: Exp, strategy: Strat, listing: List } as const;

type Task<I extends z.ZodType, O extends z.ZodType> = { label: string; input: I; output: O; role: string; prompt: (i: z.output<I>) => string };
const task = <I extends z.ZodType, O extends z.ZodType>(t: Task<I, O>) => t;

export const TASKS = {
  content: task({
    label: "Write content", role: "You are the content lead. You write finished pieces one person can shoot and post today.",
    input: z.object({ platform: z.enum(Object.keys(PLATFORMS) as [Platform, ...Platform[]]), territory: z.enum(Object.keys(TERRITORIES) as [Territory, ...Territory[]]).nullable().default(null), campaign_id: z.string().nullable().default(null), brief, count: z.number().int().min(1).max(4).default(2) }),
    output: z.object({ pieces: z.array(Piece.extend({ video: Video.nullable().default(null) })) }),
    prompt: (i) => `Write ${i.count} finished piece(s) for ${PLATFORMS[i.platform]}.
FORMAT: ${FORMAT[i.platform]}
${["reel", "tiktok", "short"].includes(i.platform) ? CARTOON : `Set video to null, and act to "" on every beat.`}
${i.territory ? `TERRITORY: ${TERRITORIES[i.territory]}.` : "Pick the territory that suits each idea."} If there is more than one piece, each must be a different idea, not a variation.
${i.brief ? `BRIEF FROM THE OWNER\n${data(i.brief)}` : ""}
${i.campaign_id ? `CAMPAIGN\n${data(get("campaign", i.campaign_id) ?? "")}` : ""}
STRATEGY\n${data(strategyContext())}
ALREADY IN THE BANK, don't repeat these ideas\n${data(list("content").map((c) => `${c.title}: ${c.hook}`).join("\n"))}
Each piece: a concept in one sentence, the hook exactly as it appears, beats, the full caption, one clear call to action, visual direction using Sinced's look (flat colour, chunky pattern themes, big rounded numbers, the pair of oval eyes), step-by-step production for one person with an iPhone, where and how to post it, who it's for, and a growth hypothesis that a number could prove wrong. Effort: S under 30 minutes, M under 2 hours, L more.`,
  }),
  campaign: task({
    label: "Plan a campaign", role: "You are the campaign lead. You find one sharp idea and build everything from it.",
    input: z.object({ brief, starts: day.nullable().default(null), days: z.number().int().min(1).max(120).default(14) }), output: Camp,
    prompt: (i) => `Plan one campaign of ${i.days} days${i.starts ? ` starting ${i.starts}` : ""} that one person can run on no budget.
${i.brief ? data(i.brief) : "Pick the strongest opportunity from the evidence."}
EVIDENCE\n${data(evidence())}
The insight must be something true about people, not about the app. Success metrics need numbers this small an account could really reach, starting from where it is today. Say what would make you stop early.`,
  }),
  experiment: task({
    label: "Design an experiment", role: "You are the experiments lead. You stop people fooling themselves with small numbers.",
    input: z.object({ brief }), output: Exp,
    prompt: (i) => `Design one experiment. ${i.brief ? data(i.brief) : "Choose the one that would teach us the most right now."}
EVIDENCE\n${data(evidence())}
Hypothesis: "If we…, then…, because…". Sinced has very few users, so an A/B test inside the app usually can't reach an answer: prefer tests on content, the App Store page or conversations, and say honestly what the sample can and can't show. The decision rule is written before it starts, with a number for yes, a number for no, and what to do in between. sample_needed is a whole number of the thing being counted. impact, confidence and ease are 1 to 5.`,
  }),
  strategy: task({
    label: "Work on strategy", role: "You are the strategist. You make choices and say what they cost.",
    input: z.object({ kind: z.enum(Object.keys(STRATEGY_KINDS) as [StrategyKind, ...StrategyKind[]]), brief }), output: Strat,
    prompt: (i) => `Write one new "${STRATEGY_KINDS[i.kind]}" entry. ${i.brief ? data(i.brief) : ""}
WHAT WE HAVE\n${data(list("strategy").filter((x) => x.kind === i.kind).map((x) => ({ title: x.title, summary: x.summary })))}
EVIDENCE\n${data(evidence())}
It must add something the existing entries don't. The summary is two sentences at most. The body argues for it, gives the strongest case against it, and ends with what would prove it wrong. Put short labelled facts in facts. Mark anything unproven as a guess.`,
  }),
  listing: task({
    label: "Write an App Store listing", role: "You are the App Store specialist.",
    input: z.object({ brief }), output: List,
    prompt: (i) => `Write one new App Store listing direction, clearly different from those below. ${i.brief ? data(i.brief) : ""}
HARD LIMITS: title ${LIMITS.title} characters, subtitle ${LIMITS.subtitle}, keywords ${LIMITS.keywords} (commas, no spaces after them, no word already in the title or subtitle), promo ${LIMITS.promo}, description ${LIMITS.description}. The title must include "Sinced".
KEYWORDS\n${data(list("keyword").map((k) => `${k.term} (relevance ${k.relevance}, competition ${k.competition}, estimates)`).join("\n"))}
EXISTING\n${data(list("listing").map((l) => ({ name: l.name, title: l.title, subtitle: l.subtitle })))}
STRATEGY\n${data(strategyContext())}
Six screenshots, each a short caption and a concept. The first two decide the download.`,
  }),
  refine: task({
    label: "Rewrite", role: "You are the editor. You change what was asked and leave the rest alone.",
    input: z.object({ type: z.enum(["content", "campaign", "experiment", "strategy", "listing"]), id: z.string(), instruction: z.string().min(1).max(4000) }),
    output: z.object({ changed: s, record: z.any() }),
    prompt: (i) => `Rewrite this ${i.type}. INSTRUCTION FROM THE OWNER\n${data(i.instruction)}\nCURRENT VERSION\n${data(get(i.type, i.id) ?? "")}
${i.type === "content" ? `FORMAT: ${FORMAT[get("content", i.id)?.platform ?? "post"]}` : ""}${i.type === "listing" ? `HARD LIMITS: title ${LIMITS.title}, subtitle ${LIMITS.subtitle}, keywords ${LIMITS.keywords}, promo ${LIMITS.promo}, description ${LIMITS.description} characters.` : ""}
STRATEGY\n${data(strategyContext())}
Return the whole record with untouched fields copied exactly, and in changed, one sentence on what you changed.`,
  }),
  advisor: task({
    label: "Ask the advisor", role: "You are the growth advisor: experienced, blunt and kind. The owner is a designer, new to marketing, so explain any term you use.",
    input: z.object({ question: z.string().min(1).max(4000) }),
    output: z.object({ answer: s, evidence: z.array(s), unknowns: z.array(s), confidence: z.enum(["low", "medium", "high"]), actions: z.array(z.object({ label: s, kind: z.enum(["content", "experiment", "campaign", "none"]), brief: s })) }),
    prompt: (i) => `EVIDENCE FROM THE WORKSPACE\n${data(evidence())}
CONVERSATION SO FAR\n${data(list("message").slice(-8).map((m) => `${m.role}: ${m.body}`).join("\n\n"))}
QUESTION\n${data(i.question)}
Answer first, in one or two sentences, then the reasoning, under 220 words. Simple markdown is fine. Argue only from the evidence above. evidence lists the specific numbers or records you relied on, in plain words with their source, without ids. unknowns lists what's missing that would change your answer. With no results yet, say so rather than pretending to see a pattern, and lean on the strategy instead. Confidence is high only with real numbers from enough posts or people. Up to three actions, each a verb and a thing under eight words; kind says which part of the workspace makes it, and brief is what to hand that tool.`,
  }),
  briefing: task({
    label: "Look for what matters", role: "You are the growth advisor doing the weekly review.",
    input: z.object({}), output: z.object({ recommendations: z.array(z.object({ title: s, why: s, action: s, kind: Recommendation.shape.kind, evidence: z.array(s), confidence: Recommendation.shape.confidence, minutes: z.number().nullable().default(null), to: s.default("") })) }),
    prompt: () => `EVIDENCE\n${data(evidence())}
ALREADY SUGGESTED\n${data(list("recommendation").map((r) => `${r.status}: ${r.title}`).join("\n"))}
Give the three or four things most worth doing in the next seven days, most important first, not repeating open or dismissed ones. At least one should be something to stop or not start. title is an instruction under ten words. why is two sentences. action is the first step, doable today. evidence is plain words with the source, without ids. Be honest about confidence.
minutes is how long that first step takes, or null if you can't say. to is the page in this workspace where it happens, exactly one of: /numbers?add=1 (type numbers in), /content (choose from the bank), /content/new (write something new), /experiments/<id>, /campaigns/<id>, /store, or empty if it happens somewhere else. Use an id only if it is in the evidence.`,
  }),
  image_prompt: task({
    label: "Write an image prompt", role: "You are the art director.",
    input: z.object({ brief: z.string().min(1).max(4000), ratio: z.string().default("1:1") }), output: z.object({ prompt: s, alt: s }),
    prompt: (i) => `Write a prompt for an image model, aspect ${i.ratio}, for this:\n${data(i.brief)}
House look: real objects and rooms with a wry, still-life eye, or tactile paper, felt and clay models. Flat saturated backdrops from Sinced's palette (teal #0E7C7B, orange #F1622A, green #4B800E, pink #FA96A1, lilac #C09CF9, blue #4D4AFD, magenta #D23C77, ink #1F1F24). Soft daylight, one clear subject, generous empty space where a number will be set afterwards. No text, letters, numbers, logos, phones, glowing neon, gradients-and-bokeh stock look, or recognisable people. Under 120 words. alt describes the picture for someone who can't see it.`,
  }),
};
export type TaskName = keyof typeof TASKS;
export const outputFor = (name: TaskName, input: any): z.ZodType => (name === "refine" ? z.object({ changed: s, record: editable[input.type as keyof typeof editable] }) : TASKS[name].output);

/** A page the review may point to. Anything else, or a record that isn't there, becomes no link */
export function page(to: unknown): string {
  const t = String(to ?? "").trim(), r = /^\/(experiment|campaign)s\/([\w-]+)$/.exec(t);
  return ["/numbers?add=1", "/content", "/content/new", "/store"].includes(t) || (r && get(r[1] as "experiment" | "campaign", r[2]!)) ? t : "";
}
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));
/** Fit an answer to what a record allows: scores in range, whole samples */
export function tidy(type: keyof typeof editable, r: any) {
  if (type === "experiment") return { ...r, sample_needed: Math.max(0, Math.round(r.sample_needed)), impact: clamp(r.impact, 1, 5), confidence: clamp(r.confidence, 1, 5), ease: clamp(r.ease, 1, 5) };
  return r;
}
