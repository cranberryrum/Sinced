# App Store search and listing

_2026-12-29. Based on search results only: App Store and Apple pages could not be opened directly, so check anything marked Verified against the live page before relying on small details. "Verified" means an Apple page or the app's own listing says it. "Reported" means someone else says it. "Hypothesis" is our judgement._

## What we don't know

The repo does not hold the current subtitle, keywords, description, promotional text, category or App Store screenshots. We also have no search volume, ranking, impression or conversion data. All keyword scores are estimates.

## The short answer

Keep "Sinced: Days Since Counter". Fill the other fields around it with streak, tracker, widgets, time, habit and quit. Lead the screenshots with colour, because the words alone look like everyone else's. Add a Russian listing. Always market it as "the Sinced app", with a link.

## The name problem

- A search for our exact name returned "Day Counter & Tracker - Since", "Days Since & Countdown – Since" and others, not us. A second search with our app id also missed. [Reported: web search, 2026-12-29; first result https://apps.apple.com/us/app/id1291763003] This was a web search, not the App Store's own.
- Developers say App Store search sometimes swaps an unusual name for a common word: Coriyo became "correo", Frenzz became "Frenzy". Adding "app" to the search is said to help. No confirmed fix was found. [Reported: https://developer.apple.com/forums/thread/838268] [Reported: https://developer.apple.com/forums/thread/825528]
- "Sinced" is one letter from "since", so we may have the same problem. [Hypothesis] Test it on real phones in several countries. Until then, every post should carry the link, and spoken videos should say "Sinced, with a d".

## How search works now

- Apple names text matches in the title, subtitle, keywords and primary category, plus downloads, ratings and reviews. Promotional text does not affect ranking. [Verified: https://developer.apple.com/app-store/search/]
- Limits are 30 characters for the name, 30 for the subtitle and 170 for promotional text. [Verified: https://developer.apple.com/app-store/review/guidelines/] [Verified: https://developer.apple.com/app-store/product-page/]
- One Apple page says 100 characters for keywords, another says 100 bytes. English is safe either way. Russian letters take two bytes each. [Verified: https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/]
- Screenshot captions: Appfigures says Apple reads them for search. AppTweak says there is no conclusive proof. Apple has not said. Write captions for people, with plain words in them. [Reported: https://appfigures.com/resources/guides/app-store-algorithm-update-2025] [Reported: https://www.apptweak.com/en/aso-blog/ai-reshaping-app-store-relevance]
- Apple Ads added a second slot in search results in March 2026, so an organic result can sit lower on screen without losing rank. [Reported: https://adapty.io/blog/apple-ads-multiple-adslots/]
- Avoid "free" and prices in the name, subtitle and screenshots. Apple bars prices there, and developers report rejections for "free". [Verified: https://developer.apple.com/app-store/review/guidelines/] [Reported: https://developer.apple.com/forums/thread/765443]

## Who we sit next to

| Listing | What stands out |
|---|---|
| Daystreak: Days Since Counter | Same ending as ours. US subtitle "Sober, Habit & Streak Tracker". 7 ratings, paid tier [Verified: https://apps.apple.com/us/app/daystreak-days-since-counter/id6754461639] |
| Chronos: Days Since Counter | Same ending again. Widgets are paid [Verified: https://apps.apple.com/cm/app/chronos-days-since-counter/id6743419854] |
| Day Counter & Tracker - Since | Closest name. Free version stops at 3 entries [Verified: https://apps.apple.com/us/app/day-counter-tracker-since/id1291763003] |
| Days Since - Track Memories | 3.3 stars from 158 ratings [Verified: https://apps.apple.com/us/app/days-since-track-memories/id1634218216] |
| Countdown Days Since & Until | 4.8 stars from about 2,600 [Verified: https://apps.apple.com/us/app/countdown-days-since-until/id732814593] |
| I Am Sober | 4.9 stars from about 194,000 [Verified: https://apps.apple.com/us/app/i-am-sober/id672904239] |

What this suggests: [Hypothesis]

- "Days since" is crowded with small apps and looks winnable. "Sober" and "habit tracker" do not, yet.
- Limits on counters and paid widgets are common. We have no paid tier, but cannot lead with "free". "No account, no ads" is the safe line.
- "Last time" apps (Ago, LastTap, Last Time) are a growing group. Chores are a good use for us and carry little emotional risk.
- Many rivals count down as well. We must never use that word.

## Three directions

Full text is in `listings.json`.

| | Name | Subtitle | Verdict |
|---|---|---|---|
| Clear counter | Sinced: Days Since Counter | Streak tracker with widgets | **Recommended** |
| How long has it been | Sinced: How long has it been | Day counter and time widget | Best voice. Use it in captions and social |
| Quit and keep going | Sinced: Sober & habit counter | Days since, streaks, widgets | Try later as a custom page |

The recommended keywords leave no spaces and repeat nothing from the name or subtitle:

`time,habit,sober,sobriety,quit,smoking,without,last,elapsed,date,log,milestone,relationship,love,ago`

## Russian

About half of recent new installs are phones set to Russian. That is a small number, and phone language does not tell us the store country.

- In Russia, Apple's default listing language is Russian, with English (U.K.) and Ukrainian also supported. Ukraine defaults to English (U.K.) with Russian supported. Kazakhstan shows only English (U.K.). [Verified: https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations/]
- Russian is also reported as one of the extra languages searched in the US store. Words are not joined into phrases across languages. [Reported: https://www.apptweak.com/en/aso-blog/how-to-benefit-from-cross-localization-on-the-app-store]
- App Store payments in Russia stopped on 1 April 2026, apart from existing balances. Expect recognition there, not tips. [Reported: https://www.macrumors.com/2026/04/02/apple-turns-off-payments-in-russia/]

So yes, a Russian listing is worth doing. It is cheap, and it helps people as well as search. The app is still in English, and the description must say so near the top. Version 2.2 does understand Russian counter names.

Draft, needs a native speaker:

- Name: `Sinced: счётчик дней` (20)
- Subtitle: `Сколько прошло с того дня` (25)
- Keywords: `дни,время,привычки,курить,бросить,трезвость,виджет,отношения,вместе,годовщина,без,серия,давно,дата` (98 characters, 183 bytes). If App Store Connect counts bytes, stop after `виджет`.

Do not fill other language slots with English words for extra reach. Those people would see the wrong listing.

## Apple's other tools

| Tool | What it does | Our call |
|---|---|---|
| Search image and header | iOS 27 lets an app show its own image or video in search results and at the top of its page, in place of screenshots in search [Verified: https://developer.apple.com/videos/play/wwdc2026/205/] | **Do this first.** Our look is our edge. Check that it is available to us |
| Custom product pages | Up to 70. Each can be tied to words from our keyword field and shown in normal search [Verified: https://developer.apple.com/help/app-store-connect/create-custom-product-pages/configure-multiple-product-page-versions/]. Words in the title or subtitle reportedly can't be used [Reported: https://www.apptweak.com/en/aso-blog/guide-to-custom-product-pages-cpp] | Two, after the main page: quitting (sober, quit, smoking) and love (love, relationship) |
| Page tests | Up to three versions, up to 90 days [Verified: https://developer.apple.com/help/app-store-connect/create-product-page-optimization-tests/overview-of-product-page-optimization/] | Wait. At 17 installs a month no test will give an answer [Hypothesis] |
| In-App Events | Shown in search. Apple lists daily tasks and general awareness as poor fits [Verified: https://developer.apple.com/app-store/in-app-events/] | Skip until the app has a real event |

## What to do, in order

1. Search for the app by name on several phones.
2. Record the current listing and the last 90 days of numbers.
3. Change the promotional text for January. It needs no new version. [Verified: https://developer.apple.com/app-store/product-page/]
4. Once 2.2 is live, prepare the new subtitle, keywords, description and screenshots for the next version. Show the seven new share cards. The website picture still shows the old three.
5. Add the search image, then Russian, then the two custom pages.
6. Change words once, wait about four weeks, then compare impressions, page views and downloads by country. [Hypothesis]
