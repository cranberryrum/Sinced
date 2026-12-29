# Project brief: the Sinced growth engine

_Started 2026-12-29. Everything here was read from this repo unless marked otherwise._

## The product, as it is

**Sinced: Days Since Counter** (App Store id 6799975298) is an iPhone app (iOS 18+) that counts the time since moments people pick. SwiftUI and WidgetKit, made by one person who designs and builds it.

| Area | What exists today |
|---|---|
| Core | Counters ("days since") in minutes to decimal years, private counters behind Face ID, archive, runs calendar, resets with notes, undo for a reset (any reset from 2.2) |
| Widgets | Small, two-counter, Lock Screen, and a Control Center button |
| Look | 8 pattern themes (Mosaic, Eyes, Circles, Clouds, Puffs, Waves, Blooms, Steps), photo backgrounds, 4 card styles (7 from 2.2), the Allo typeface. From 2.2: 12 app icons with eyes that follow your finger |
| Moments | Milestones at 1, 7, 14, 30, 60, 90, 100, 180, 365, 500, 730 days, then each hundred and each year. Goals use the same numbers |
| Sharing | From 2.2: seven share cards (Look, Horizon, Rings, Pile, Spiral, Receipt, Bloom), sent with "62 days since “No sugar”. Counting mine with Sinced: <App Store link>" |
| Money | Free. Tips only (three sizes). A paywall was decided against on 2026-12-05 |
| Privacy | No account, no ads. Anonymous usage data to PostHog, on by default with an opt-out. Counter names never leave the phone unless the person opts in |
| Status | First released 2026-11-05. 2.1 is live since 2026-12-07 on Apple’s page. 2.2 (build 11) went to App Review on 2026-12-29 |

**Does not exist** (never promise these in marketing): countdowns or "days until", dark mode, Apple Watch, Android, iPad layout, a large widget, any language but English, yearly recaps, accounts, friends or social features, referral rewards, deep links from the web into a counter.

## Where it stands

PostHog, App Store builds, about 15 days to 2026-12-22, since 2.1 went live. `LEDGER.md` calls it 30 days, but analytics only arrived with 2.1. Small numbers: hints, not proof.

- 39 active people, 17 new installs, or about 32 in an ordinary 28 days, give or take a lot
- 18 of 39 came back on another day (widget-only people are invisible, so this is understated)
- 1.8 counters each. 36% have a widget, 18% a goal, 15% a photo, 13% a reminder
- Add flow: 77 opens led to 16 counters
- Tips: 4 started, 0 bought. (A later ledger entry says 2 people have tipped from Settings.)
- About half of new installs since 24 December are phones set to Russian
- No App Store ratings, and between 41st and 127th in the US for “days since counter” (Apple’s public listing and search, 2026-12-29)
- The live description says “no analytics” and “Everything stays on your iPhone”. Both are untrue since 2.1, and fixing them comes first

## What we are doing

1. **Goal:** recognition first, a meaningful independent business later.
2. **Capacity:** one person, with a day job. Five hours a week after a longer first one, with three videos a week until 21 February.
3. **Tone:** playful, emotional, relatable, a bit odd, polished.
4. **Budget:** assume close to zero until the owner says otherwise.

## Assumptions made without asking

- The growth workspace is for one person and runs on their Mac. It can also be deployed behind a password.
- It uses the owner's Claude login through the Claude CLI by default, or an API key if one is set.
- Work accounts connected to this session (Slack, Mixpanel, Vercel and so on) are not used for Sinced.
- This repo is public, so nothing secret goes in it, and the workspace's database is never committed.

## Words we use

counter (never "event" in public copy), days since, a run (time between two resets), theme, card. Sentence case, curly apostrophes, no exclamation marks, no emoji in product copy.
