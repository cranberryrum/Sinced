# Implementation status

The project log: what works, what doesn’t yet, and what’s waiting for something only the owner has. Last updated 29 December 2026.

## At a glance

| Part | Status | Notes |
|---|---|---|
| Today | Done | Leads with the most useful job, then numbers, then what’s coming up |
| Strategy | Done | Editable, with sources and confidence |
| Campaigns | Done | Status follows the dates |
| Content | Done | 52 pieces, AI rewrites with undo, a filming view, a check on whether each bet held |
| Calendar | Done | Month, week and agenda. Drag, or use the Move menu |
| Pictures | Done | Cards that count, in three sizes. Eight studio photos. Upload works |
| Making new pictures with AI inside the app | Waiting | Written for OpenAI and Google. Never run with a real key |
| Experiments | Done | The decision rule locks when a test starts |
| Numbers | Done by hand and by CSV | Automatic syncs are waiting, below |
| App Store | Done | Live page beside the draft, search positions, competitors |
| Advisor and AI writing | Done | Tried with real answers, through the Claude login on this computer |
| Public “How long has it really been?” page | Built, not published | Needs an address and a provider token |
| Share a milestone, in the iPhone app | Written, not built | Needs Xcode and a real iPhone |

## Waiting for the owner

| What | Why | Where |
|---|---|---|
| Fix the two untrue privacy lines on the live App Store page | They say no analytics and that everything stays on the iPhone. Neither is true since 2.1 | App Store Connect, then `/store/listings/listing-1` |
| App Store numbers before January | Nobody has written down page views or downloads | `/numbers?add=1` |
| How many new people made a counter on day one | It decides whether to film or to fix the first session | `/numbers?add=activated` |
| PostHog personal key, App Store Connect key | For automatic numbers | Connections |
| Image key, only if wanted | For new AI pictures inside the app | Connections |
| Provider token | So links from the page and the app show up in App Store Connect | App Store Connect, Analytics, Campaigns |
| Build in Xcode and try the milestone change | It can’t be compiled in the cloud | Checklist below |

## What was checked, and how

| Check | Result |
|---|---|
| `npm test` | 65 pass |
| `npm run test:e2e` | 26 pass, in Chromium, at computer and phone size, with a stand-in for AI |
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

Work was split between real, separate agents. Each owned its own files, and none reviewed its own work.

| Role in the brief | Who did it |
|---|---|
| Chief Growth Officer | The lead: decisions, shared code, Today, final checks |
| Market research, audience research | Two researchers, with sources in `research/` |
| Brand, consumer psychology, growth marketing, social media | One strategist |
| Creative director, viral growth | One concept writer, then the content builder |
| App Store, analytics and experiments | One planner, then the numbers and App Store builder |
| Product engineer | Four builders: server, content, numbers, pictures |
| Quality, and the sceptics | A designer, a growth strategist, an engineer, a tester, a founder and a last reviewer |

**What the critics changed**
- Videos now end on the real app. Before, most never showed it.
- One decision day, 28 February, with a rule that can say stop.
- Today leads with the job that matters most, which isn’t always a video.
- The untrue App Store lines were found, and moved to the top.
- Typed words survive a failed save, a reload and a closed tab. Double clicks make one thing. Every AI rewrite can be undone.
