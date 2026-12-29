# Product loops: what the app does today, and what to build

_2026-12-29. Read from code on `main` (2.2). Nothing was compiled or run. Paths are under `Sinced2/` unless marked._

## The short version

1. **A loop can't start growth at this size.** Illustration: 39 active people × 10% sharing × 3 viewers × 2% installing ≈ 0.2 installs a month [Hypothesis; only the 39 is measured]. Content and search must bring people first.
2. **The best sharing moment has no share button,** and its wording never runs.
3. **No App Store link says where it came from.** Apple only shows a campaign after five people install from it, so use a few broad tokens.
4. **One web page can do two jobs:** a day calculator for searchers, and the live count a shared link opens.

## First session

| Step | What happens | Leak |
|---|---|---|
| Install | `app_installed` sent with no source [Code: Services/AppAnalytics.swift:56] | Source unknown |
| Intro | Animation of up to 8 s; Skip appears after 1 s [Code: Views/OnboardingView.swift:90] | Delay before any value |
| Name | Asked before the person has seen a counter; skippable [Code: Views/OnboardingView.swift:123] | A question ahead of the payoff |
| Empty Home | A live “Since you joined Sinced” counter, five random ideas from 28 [Code: Views/EmptyHomeView.swift:19] | Same start whatever brought them; “Last breakup” can be a first suggestion [Code: Views/AddFields.swift:19] |
| Add | Name, date, goal, theme; `event_created` has `is_first_event` [Code: Views/AddFlow/AddEventFlow.swift:675] | 77 opens led to 16 counters [Code: LEDGER.md] |
| Widget | The first counter flies into a pretend Home Screen [Code: Views/EventListView.swift:388] | No “card shown” event [Code: Services/WidgetNudge.swift:122] |
| Widget note | Needs full permission [Code: Services/WidgetNudge.swift:183]; gone for good if its time passes [Code: Services/WidgetNudge.swift:169] | Only 7 of 39 had granted it [Code: LEDGER.md] |

`widget_added_after_nudge` fires for anyone who once had no widget and now has one [Code: Services/WidgetNudge.swift:59]. It doesn’t show the nudge worked.

## Share path

The picture and the text go as separate items [Code: Views/ShareSheetView.swift:331].

**What the recipient gets**

- **Messages, Mail:** card, sentence and a plain App Store link [Code: Services/ShareMessage.swift:33].
- **WhatsApp, Instagram:** older developer threads say these drop the text when an image comes with it, and Instagram may not appear at all [Reported: https://gist.github.com/christianselig/b272af7bb329e1db7d9d74b940f08900] [Reported: https://forums.macrumors.com/threads/sharing-photos-to-instagram.2033156/]. **Test on a phone first.** If true, all that arrives is a card marked “Sinced” [Code: Views/ShareableCardView.swift:321].

**Where attribution is lost**

- Share text, “Tell a friend” and the website button all use untagged links [Code: Services/ReviewPrompter.swift:14, Views/SettingsView.swift:93, website/SincedLanding.tsx:10].
- “Tell a friend” records the tap, not whether anything was sent [Code: Views/SettingsView.swift:98].
- Every `sinced://` link counts as `widget_tapped`, and is only handled after onboarding [Code: Sinced2App.swift:106].

## Bugs found by reading

1. **Milestone wording is dead code.** `ShareSheetView` accepts a moment, but its only real caller passes none [Code: Views/EventPage/EventPageView.swift:122]. `moment` is always `manual`.
2. **The milestone screen has no Share** [Code: Views/MilestoneSpotlight.swift:71]; its only button is a tip. `setNextGoal()` has no caller either [Code: ViewModels/EventViewModel.swift:479].
3. **“Share it” appears on grief notifications.** Milestone notes never check `isTender` [Code: Services/NotificationManager.swift:349].
4. **A share request can go stale.** It is set before the page opens [Code: Sinced2App.swift:87] and cleared only when that page appears [Code: Views/EventPage/EventPageView.swift:125]. Cancel Face ID, and the share sheet opens by itself next time. If that page is already open, nothing happens.
5. **Tapping a milestone note opens the counter page, not the moment.** The comment in `openEvent` promises a milestone check that isn’t there [Code: ViewModels/EventViewModel.swift:498], and the moment waits until the page closes [Code: Views/EventListView.swift:365].

## Evidence

- **Wrapped:** 200M engaged users and 500M shares in a day, up 41% in shares [Reported: https://techcrunch.com/2025/12/04/spotify-says-wrapped-2025-is-its-biggest-yet-with-200m-users-in-its-first-day]. No install effect was published, and Spotify started huge.
- **Wordle:** the shared grid had no link; people asked what it was [Reported: https://webflow.com/blog/wordle-design]. A picture can work alone.
- **Duolingo:** 5–10x more sharing from better cards [Reported: https://duolingo.deconstructoroffun.com/mechanics/streaks]. No primary source found.
- **App Store links:** need `pt` and `ct`; `ct` is up to 30 characters. A first download counts if it comes within 24 hours of the click. Campaigns appear after five individual users download [Verified: https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links/].
- **Calculator demand:** several sites run dedicated “days since” pages [Reported: https://inchcalculator.com/days-since] [Reported: https://dqydj.com/days-since-date-calculator/]. No search volume was found; check a keyword tool first.

## Ranking

Score = user value × growth ÷ effort, each 1–5. [Hypothesis]

| Loop | V | G | E | Score | Riskiest assumption |
|---|---|---|---|---|---|
| Milestone sharing | 4 | 4 | 2 | 8 | People want to share at the milestone itself |
| Attributed links | 2 | 3 | 1 | 6 | Any token passes five installs |
| Web page: live count + calculator | 4 | 4 | 3 | 5.3 | The page can rank, or senders choose the link |
| Widget as billboard | 5 | 2 | 2 | 5 | Someone asks about a stranger’s widget |
| Shared start date (1 January) | 3 | 3 | 2 | 4.5 | People join a date without a leaderboard |
| Photo and story-size cards | 3 | 3 | 2 | 4.5 | Format is what stops sharing |
| Year recap | 4 | 3 | 3 | 4 | People with about two counters have a year to recap |
| Couples and shared counters | 4 | 4 | 5 | 3.2 | Both people install, and sync holds up |

Run the shared start date as content on 1 January, with no app change.

**Rejected:** guilt or loss messages about streaks; features locked behind invites; contact uploads; posting for people; invented user numbers; a logo on someone’s own widget; leaderboards for quitting; any share prompt after a reset or beside a loss; a public directory of counters; reading the clipboard to link installs to people.

## Spec 1: milestone sharing

**Build**
- `EventViewModel`: replace `shareRequest: UUID?` with `ShareRequest { eventID, moment }`. Clear it in every early return of `openEvent`.
- `NotificationManager.scheduleMilestoneNotifications`: add `milestoneDays` and `isGoal` to `userInfo`. `NotificationActions.handle(.share)` and `Sinced2App` pass them on.
- `NotificationActions.Kind`: add `milestoneQuiet` with no buttons, for tender counters. A tender goal gets “Set the next goal” only.
- `MilestoneSpotlight`: add `offersShare` and `onShare`. `MainTabView` wires it to a new `shareFromCelebration()`, which closes the moment and opens the page with the request.
- `EventPageView`: hold the moment and pass it to `ShareSheetView`. Watch `shareRequest` with `onChange` as well as `onAppear`, for a page that’s already open.
- `PrivacyLock.whenUnlocked`: add an `onCancel` that clears the request.

**Copy:** “Share it”, the notification’s own words. First in the row, with “Leave a tip” second. The message uses the existing milestone and goal lines.

**Analytics:** `celebration_action` with `action: share`; `milestone_days` on the `share_*` events. `moment` starts reporting `milestone` and `goal`.

**Edge cases:** if the counter was reset, or the milestone is over three days old, use the plain sentence.

**Privacy:** no button on private or tender counters. Manual Share stays.

**Tests:** tender milestone kind has no share; request cleared on cancel; stale moment becomes nil.

**Judge by:** shares completed ÷ milestones shown. Under 5% after 100 milestones, stop investing in cards.

## Spec 2: attributed links

**Owner first:** create one campaign link in App Store Connect to get the provider token. It isn’t a secret.

**Build**
- `AppStoreLinks` (`Services/ReviewPrompter.swift`): add `static func listing(campaign: Campaign) -> URL`, giving `https://apps.apple.com/app/apple-store/id6799975298?pt=<PT>&ct=<token>&mt=8`. With no provider token set, return today’s plain link.
- **Four tokens only:** `app-share`, `app-tell`, `web-landing`, `web-since`. No tokens per design or milestone: at 17 installs a month they would stay under Apple’s threshold.
- Use them in `ShareMessage.text`, the Settings `ShareLink` and the website button. Leave update and review links untagged.

**Copy:** unchanged.

**Card mark:** consider “Sinced, days since counter” in place of “Sinced”, for places that drop the link. The owner shortened it on purpose (LEDGER D9), so ask.

**Analytics:** none new. Installs by token appear in App Store Connect only; the app can’t tell which token brought someone.

**Edge cases:** installs after 24 hours aren’t credited, so read numbers as a floor.

**Privacy:** tokens name a channel, never a person or counter.

**Tests:** update the exact string in `streakInTheCardsUnit` (`Sinced2Tests/Sinced2Tests.swift:350`); add plain-link fallback, encoding and a 30-character limit.

## Spec 3: one web page, live count and calculator

**Page:** `website/SincedSince.tsx`, pasted into Framer at `/sinced/since`.

- **No fragment:** a calculator. Heading “How many days since?”, a date field, an optional name, and the result in days, weeks, months and years. Button: “Keep it on your Home Screen”.
- **Fragment** `#v=1&t=<title>&s=<unix seconds, rounded down to the hour>&th=<theme>`: the count on a themed card, “since <title>”. Button: “Keep your own”, tagged `web-since`.
- Days are `floor((now − s) / 86400)`, as the app counts them [Code: Shared/ElapsedTime.swift:23]. Rounding can put the page a day ahead for up to an hour.

**App**
- New `Services/LiveLink.swift`: `static func url(for: SinceEvent) -> URL?`. It returns nil unless the counter is not private, archived or `isTender`; has intent `moment`; and is in `relationships`, `life_moments`, `pets_plants` or `reading_learning`.
- **It fails closed on purpose.** `isTender` only knows English and Russian [Code: Shared/EventCategorizer.swift:31]; unknown names fall into `other`, so they get no link.
- **Quit counters never get one.** The page can’t know about a reset and would go on claiming a run that ended.
- `ShareSheetView`: a switch, off each time. “Send a live count”, with “Anyone with the link sees the name and date. It can’t be taken back.” When on, the page link replaces the App Store link in `ShareMessage.text`.

**Later:** “Already have Sinced? Count this too” opens `sinced://add?…`. That needs `AddFlow.present` to accept a date, `onOpenURL` moved above the onboarding check with the request held, and its own event instead of `widget_tapped`.

**Analytics:** `live_link` (`on`, `off`, `ineligible`) on `share_completed`. On the web, page views only.

**Privacy**
- Browsers don’t send the fragment to the server, but scripts on the page can read it. Inspect network traffic before launch; if Framer’s analytics sends it, host the page elsewhere.
- The messaging app still sees the full link. No shorteners, title logging or saved state.
- Draw the title as text, never HTML. Cap it at 40 characters, as in the app, and don’t make links in it clickable.

**Edge cases:** missing, future or broken data shows the calculator, with “That link didn’t work. Pick a date instead.” Link previews are generic, because servers never see the fragment.

**Tests:** round-trip for emoji, `&`, `#` and Cyrillic; nil for private, archived, tender, quit and `other`; page count matches the app across time zones and daylight saving.

**Judge by:** calculator visits from search after eight weeks, and live links switched on per eligible share. Ship the calculator first.
