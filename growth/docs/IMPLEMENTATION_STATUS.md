# Implementation status

The project log: what works, what doesn’t yet, and what’s waiting for something only the owner has. Last updated 29 December 2026.

## At a glance

| Part | Status | Notes |
|---|---|---|
| Today | Done | Leads with the most useful job, then numbers, then what’s coming up |
| Strategy | Done | Editable, with sources and confidence |
| Campaigns | Done | Status follows the dates |
| Content | Done | 53 pieces, AI rewrites with undo, a filming view, a check on whether each bet held |
| Videos | Done | Turns a script into a finished vertical video with sound, in the browser, with nothing to install. 15 characters. January’s 14 are ready. Tested in Chromium on Linux only, not in Safari or on a Mac |
| AI writing scripts for the video maker | Written | The instructions are in. Never run with the real AI |
| Calendar | Done | Month, week and agenda. Drag, or use the Move menu |
| Pictures | Done | Cards that count, in three sizes. Eight studio photos. Upload works |
| Making new pictures with AI inside the app | Waiting | Written for OpenAI and Google. Never run with a real key |
| Experiments | Done | The decision rule locks when a test starts |
| Numbers | Done by hand and by CSV | Automatic syncs are waiting, below |
| App Store | Done | Live page beside the draft, search positions, competitors |
| Advisor and AI writing | Done | Tried with real answers, through the Claude login on this computer |
| Monday routine | Done | On the first opening each week it fetches connected numbers, then the AI reviews the week. Tested with stand-ins for the AI and PostHog, not real keys |
| Public “How long has it really been?” page | Built, not published | Needs an address and a provider token |
| Share a milestone, in the iPhone app | Written, not built | Needs Xcode and a real iPhone |

## Waiting for the owner

| What | Why | Where |
|---|---|---|
| Fix the two untrue privacy lines on the live App Store page | They say no analytics and that everything stays on the iPhone. Neither is true since 2.1 | App Store Connect, then `/store/listings/listing-1` |
| App Store numbers before January | Nobody has written down page views or downloads, and they set the stop rule | `/numbers?add=1` |
| How many new people made a counter on day one | It decides whether to film or to fix the first session | `/numbers?add=activated` |
| PostHog personal key, App Store Connect key | For automatic numbers | Connections |
| Image key, only if wanted | For new AI pictures inside the app | Connections |
| Provider token | So links from the page and the app show up in App Store Connect | App Store Connect, Analytics, Campaigns |
| Build in Xcode and try the milestone change | It can’t be compiled in the cloud | Checklist below |

## What was checked, and how

| Check | Result |
|---|---|
| `npm test` | 71 pass |
| `npm run test:e2e` | 27 pass, in Chromium, at computer and phone size, with a stand-in for AI |
| `npx tsc -p tsconfig.json`, `npm run build` | Clean |
| Every page at 1440 and 390 wide | Looked at. Nothing runs off the side |
| Real AI answers | Pieces, listings, experiments, advice. Rewrites undone afterwards |
| Real Apple lookups | Listing, ratings, competitors and search positions |
| A fresh clone | Set up and passed from nothing, before the last round of fixes |

**Not checked:** Safari, a real phone, a screen reader, the Docker image, PostHog and App Store Connect syncs with real keys, a real App Store Connect export, making a picture with a real key, the phone share sheet, macOS.

**Known limits**
- Search positions jump about. The same search gave 127, 127 and 41 in a row. Watch the direction over weeks.
- Two copies of the workspace on different ports shouldn’t share one data folder. Each can mark the other’s AI jobs as failed.
- App icons from Apple couldn’t be loaded in the cloud. Ones that fail are hidden.

## The iPhone change, to try in Xcode

1. Build both targets and run the unit tests.
2. In the debug page, reach a milestone and a goal. Each should offer a share.
3. Name a counter “Dad passed away”. It should never offer one.
4. Try a private counter, and cancel Face ID.
5. Tap “Share it” on a notification with the app closed, in the background and open.
6. Check ordinary sharing, Tell a friend and the tip line still work.
7. Paste the provider token from App Store Connect.

## How it was made

Work was split between 18 separate agents and one lead. No two edited the same file at the same time.

| Role in the brief | Who did it |
|---|---|
| Chief Growth Officer | The lead: decisions, server, shared code, Today, the iPhone change, final checks |
| Market research | One agent |
| Audience research and consumer psychology | One agent |
| Growth marketing and social media | One agent |
| App Store | One agent |
| Viral growth and product growth engineering | One agent |
| Creative direction, brand and content production | One agent |
| Analytics and experiments | One agent |
| Building the pages | Four agents: content and calendar; strategy, campaigns and experiments; numbers, App Store and advisor; pictures and the public page |
| Server tests and security | One agent |
| Reviews | A designer, a growth strategist, an engineer, a tester, a founder, and a last reviewer |

The strategist and the engineer went on to fix what they and the other reviewers had found.

**What the critics changed**
- Videos now end on the real app. Before, most never showed it.
- One decision day, 28 February, with a rule that can say stop.
- The last reviewer found that “17 installs in a month” covers about 15 days, because usage data only began with 2.1. The stop rule was reset. Its lines are provisional until App Store downloads replace the estimate.
- Today leads with the job that matters most, which isn’t always a video.
- The untrue App Store lines were found, and moved to the top.
- Typed words survive a failed save, a reload and a closed tab. Double clicks make one thing. Every AI rewrite can be undone.
