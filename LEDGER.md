# Sinced ledger

One list of everything to fix, refine, build or tidy, with the reason each item is here. Work top to bottom inside a section; tick items off as they land and move them to **Done**.

Each item has an ID so you can say "do F3" in a session. Size: **S** under an hour, **M** about a day, **L** several days.

_Last reviewed 2026-12-22._

## Where we are

- **Live:** 2.1 (build 9), since 2026-12-08.
- **In review:** 2.2 (build 11), submitted 2026-12-29, tag `v2.2-11`, out automatically once approved. Build 10 was pulled the same day to add What's new. The next upload must be build **12 or higher**, archived with Xcode 27. Items below marked "not released" up to that date are in it.
- **On `main` but not released:** long-press actions on notifications (3ee30d2) and refreshed landing-page images (0c77029).
- **On `main` but not released (2026-12-22):** quiet undo for resets made outside the app (R3) and the chore reminder's "Did it today" button. There is also an untracked `AppStoreScreenshots/` folder.

## What the data says

From PostHog (project 792146, `build_type = appstore`, last 30 days to 2026-12-22). The numbers are small, so treat them as hints, not proof.

| Signal | Number | What it suggests |
|---|---|---|
| People | 39 active, 17 new installs | |
| Came back on another day | 18 of 39 (21 only seen on one day) | Widget-only users never open the app, so they don't show up here. Retention is understated, but by how much is unknown. |
| Counters per person | 1.8 on average | Most people track one or two things. |
| Has a widget | 36% | The core feature works for about a third. |
| Has a goal | 18% | |
| Has a photo | 15% | |
| Has a reminder | 13% | Notification permission was only *granted* by 7 of 39. Most were never asked. |
| Private counters | 1 person | |
| iCloud sync on | 97% | It's on by default. **4 people hit `quota_exceeded`** (their iCloud storage is full). |
| Add flow | 77 opens → 16 counters created | 11 people closed it without typing a name. **5 people closed it 15 times after typing a name in add mode.** That may be work they lost. |
| Tips | 4 people started a tip, 4 cancelled, 0 bought | Too few to judge. Don't change prices on this alone. |
| Feature votes | Countdowns 2, then 1 each: large widget, dark mode, Apple Watch, languages, daily check-ins, Face ID lock | "Lock with Face ID" already shipped as private counters but is still on the vote list. |

## Fix (things that are wrong now)

Nothing open. F1–F5 are done (see **Done**).


## Refine (make what exists work better)

- [x] **R2 · Ship and test the notification actions (S).** They're on `main`. Try every button on a real iPhone (the simulator doesn't deliver Sinced's notifications), then include them in the next build. _Confirmed on a real iPhone 2026-12-23._
- [x] **R3b · Try the outside-reset undo on a real iPhone (S).** Reset from the widget, Control Center and a notification, then undo from each place (widget within 10 minutes, Control Center, the home card pill). _Confirmed on a real iPhone 2026-12-23._
- [ ] **R8 · New widget styles on tinted and clear Home Screens (S).** Look at Halftone, Beads and Puffy in both on a real iPhone. (Picking a style in Edit Widget was confirmed on an iPhone 17 on 2026-12-23; unsigned simulator builds ignore that setting.)
- [ ] **R4 · Goal progress on the home card (M, design call).** 18% set a goal, but it's only visible on the event page.


- [ ] **R9 · Try quiet big-day notes on a real iPhone (S).** A note should reach Notification Center with no prompt, sound or banner, offer Keep and Turn Off, and turning on a reminder afterwards should still bring up the iOS prompt.

- [ ] **R10 · Try milestone sharing on an iPhone (S).** Not compiled yet: build it and run the tests first. Use a counter started exactly 30 days ago as the only one, then debug page → Show now → Milestone, and Goal reached: the message only says “Just hit 30 days” within three days of the day itself. Check "Share it" alone, and as an icon beside "Leave a tip" under a card in the left column. Then a counter called "Dad passed away" (no buttons, no count up), and "Share it" on a notification with the app closed, on Home, and with that counter's page already open.
- [ ] **R11 · Provider token for campaign links (S).** App Store Connect → Analytics → Campaigns: make one link and paste its `pt` into `AppStoreLinks.providerToken`. Until then shares use the plain link and nothing is counted.
- [ ] **R12 · What arrives when a card is shared (S).** Send one to WhatsApp, Instagram, Messages and Telegram and write down whether the text and link come with the picture. Old developer threads say WhatsApp and Instagram drop them.
- [ ] **R13 · First session (M, design call).** An intro of up to 8 seconds and a name question both come before the first counter, and "Last breakup" can be the first idea shown. Add an event for the widget card appearing: today only its buttons are tracked.
- [ ] **R14 · `sinced://` links (S).** Every one is logged as `widget_tapped`, and one that arrives before onboarding is finished is lost (`Sinced2App.swift`). Fix both before the website links into the app.
- [ ] **R15 · A milestone notification opens the counter, not the moment (S).** The comment in `openEvent` says a milestone comes first, but nothing there checks, so the moment waits until the page closes.

## Accessibility (polish that is also App Store quality)

- [ ] **A1 · Dynamic Type (L).** `.allo(size)` uses a fixed size (`AlloFont.swift:33`): there are 155 fixed-size calls and 49 `.system(size:)`, against 10 that scale. Move text to `.allo(.body)`-style text styles, starting with the add flow, event page and settings.
- [ ] **A2 · VoiceOver on home cards (M).** Each card should read count and title, with a custom "Reset" action. The app has only 1 `accessibilityAction` today.

## Deslop (audit 2026-12-22)

Things that make Sinced read as a generated app rather than a designed one. Worst first. The add-flow sentence, card themes and runs calendar are the app's own voice: keep them.

- [x] **D1 · Celebrations (S).** Confetti and a ✦ on milestones (`MilestoneSpotlight.swift:52,71,157`), flying hearts after a tip (`TipThankYouSheet.swift:119–157`). Keep the count-up and one haptic; drop the confetti, hearts and ✦.
- [x] **D2 · Notification voice (S).** "yayy", "!!", 🎉 👀 💅, "not to be dramatic", all lowercase (`Shared/NotificationCopy.swift:64–105`), "Open Sinced to celebrate." Cut to about 8 plain sentence-case lines, no emoji.
- [x] **D3 · Dashed lines everywhere (S).** Dashed dividers in settings, the event page's actions and stats, and the share card's inner border. Use hairlines; keep dashes only for the + tile and the editable words in the add flow.
- [x] **D4 · Icons in tinted circles (S).** Reminder offer, support ask, tip jar, tip thank-you, and the About sheet's five-row feature list. Drop the circles; About becomes the logo plus one paragraph.
- [x] **D5 · Tip jar and support copy (S).** Coffee / Lunch / Dinner tiers; "no ads, made by one person" said 7 times; "Share the love" with a star; "Thank you for the tip!". Say the pitch once, in the tip card; "Tell a friend"; no "!".
- [x] **D6 · Toast (S).** Grows out of the Dynamic Island with blur, bouncing icon in a circle, blur-in title, springing button, heavy shadow, and the only SF text in the app (`ToastManager.swift:203–295`). One fade-and-slide, Allo text, no icon bounce.
_D1–D6 and D8–D10 done on 2026-12-22 (not released). Left as they were on purpose: the + tile and add-flow word underlines stay dashed; the widget-guide mock placeholders stay dashed; the Lock Screen inline widget keeps "·"; tip tiers keep their old names in analytics (`tier` = coffee/lunch/dinner)._

- [x] **D7 · Motion system (M).** 79 different curves, bounce up to 0.45, blur-in reveals and staggered sheet rows (`sheetEntrance()` ×34). Four named curves (enter, exit, press, layout), bounce ≤ 0.15; sheets arrive whole. _Done 2026-12-23 (not released): `Sinced2/Utilities/Motion.swift` has `.press`, `.enter`, `.exit`, `.layout`, none of them bouncy. Exceptions: progress rings, the "no" shake, the widget guide's demo finger. Also fixed: the name showing twice as the add card changed step, card contents lagging behind the card, and the goal wheel opening on a different goal than its note named._
- [x] **D8 · Words (S).** "event" still shows in places ("Add an event", "No event", Siri and widget titles, "Reset Event"); "Undo Reset" vs "Undo reset"; "Since Started the gym" on cards; "on Puffs" in the add flow; D/H/M/Y letters on the event page; "Your first run, and going strong"; "…in sight" ×7 and "the moments that matter" ×3; straight and curly apostrophes mixed; "Later" / "Not now" / "Skip" / "Got it" for the same thing. Use "counter", sentence case, curly apostrophes, one dismiss word.
- [x] **D9 · Badges and glyphs (S).** "★ Best" capsule on home cards, "·" joining half-sentences (10 strings), share watermark "Tracked using the Sinced app" in a pill. "Best" without the star, whole sentences, watermark just "Sinced".
- [x] **D10 · Chrome (S).** System-blue tab bar with filled stock icons, the only non-brand colour on home; blurred pattern smear behind the event page's top buttons; the goal meter's grey placeholder bars when there's no goal.
- [x] **D11 · Tokens (M).** 15 corner radii, 29 font sizes (12.5, 13.5, 15.5…), 33 opacities, 67 hex colours, 33 paddings, 22 different shadows, ~70 haptics (nearly every tap buzzes). Radius scale 12/20/28, ~7 type sizes, named greys, two shadows, haptics only on save, reset and milestones. _Done 2026-12-23 (not released): `Sinced2/Utilities/Tokens.swift` has text sizes 12/14/16/20/26 plus the two big counts, corners 12/20/28, named greys, and resting/floating shadows. `Haptics.swift` only offers saved, save failed, reset and milestone; the hold-to-reset ramp stays. Artwork, widgets and share cards keep their own numbers. Paddings not touched._
- [x] **D12 · Prompts (S).** Reminder offer, support ask, widget nudge card and notification, review prompt and tip jar. At most one ask a week. _Done 2026-12-23 (not released): `Sinced2/Services/Asks.swift` holds one shared weekly clock. Order on open: reminder offer, review, tip. The widget card has one week, then goes; its notification waits for a later week. The tip jar in Settings is not an ask, so it stays._

## Build (new features, by demand)

- [ ] **B1 · Countdowns, "days until" (L).** The most-voted idea, and parked since 2026-12-06. Steps: decide the model (a direction on `SinceEvent` or a new type); add a since/until switch to the add flow; make cards, the event page and widgets count down, and decide what happens at zero; remind on the day and the day before; check that sync and old data decode safely (default "since").
- [ ] **B2 · Medium single-counter and large widgets (M–L).** Voted, and widgets are the core. The large one could show several counters, or one counter with its run calendar.
- [ ] **B3 · Dark mode (L).** Voted. The app forces light (`Info.plist` `UIUserInterfaceStyle = Light` plus 4 `.preferredColorScheme(.light)` calls). Every theme needs a dark variant, so this is a design job first.
- [ ] **B4 · Daily check-ins (M–L).** Voted. A note or mood per day of a run; it fits the existing runs calendar.
- [ ] **B5 · Apple Watch (L).** Voted. Complications first; a full watch app later, if ever.
- [ ] **B6 · More languages (M + translation).** Voted. Move strings into a string catalog first (there is none today); that part is useful even before any translation.
- [ ] **B8 · Web page for shared links (M).** A "how many days since" calculator at `/sinced/since` that also shows the live count from a shared link, with the data only in the `#fragment`. Never for private, tender or quit counters.
- [ ] **B7 · Remote themes (M).** New widget themes without an app update: a theme manifest (colours + SVG) fetched like `ideas.json` and cached in the App Group. The 8 built-in themes stay as the fallback.

## Clean up

- [ ] **C6 · Tests (M).** 48 unit tests cover storage, dates, milestones, sync merge and privacy. Nothing covers `CloudSync` (needed for F1), widget timelines, intents or the tip jar, and the UI tests are empty templates.

## You (only you can do these)

- [ ] **Y1 · App Store privacy label.** Add Product Interaction, Coarse Location, Device ID and Other User Content, each "not linked to you" and "not used for tracking". Analytics shipped in 2.1, so this is overdue if it isn't done yet.
- [ ] **Y2 · Framer.** Paste `website/SincedPrivacy.tsx`, `website/SincedSupport.tsx` and `website/SincedLanding.tsx`. Once 2.2 is live, also upload the pictures with the Horizon icon: `sinced-icon.png`, `sinced-widgets.jpg` and `sinced-share.jpg` from `website/assets/`, and `website/og/sinced-og.png` as the page's social image, and change "Settings → Privacy & data" to "Settings → Data" in the privacy and support pages (2.2 renames it).
- [ ] **Y3 · Two-iPhone sync test.** Same Apple Account on both; add, edit, reset and delete on each.
- [ ] **Y4 · Retire GitHub `PRIVACY.md` and `SUPPORT.md`** once most people are on 2.0 or later.
- [ ] **Y5 · EU consent call.** Usage data is on by default with an opt-out, and each install keeps a lasting ID. Decide whether EU installs should ask first.

## Parked

- Paywall / "Sinced Plus": decided against on 2026-12-05. Revisit only after a few weeks of App Store data show what people value.
- Over-the-air code updates: not possible for a Swift app. Content (ideas, themes, copy) can be updated remotely; see B7.

## Done (recent)

- **Sharing at a milestone (2026-12-29, not compiled, not released; build 12 or later).** The wording for milestones and goals was written but never used: nothing passed the moment to the share sheet, so `moment` was always `manual`. Now "Share it" under the celebrated card, and on the notification, opens the share cards with it. With a tip line it shrinks to an icon beside "Leave a tip", since both in words don't fit under a card in the left column. Never offered for private or tender counters (`ShareMessage.mayOffer`); the counter's own page still shares anything. Tender counters keep their milestones, without the count up, the words, the haptic or any buttons, and a goal's note says "100 days since…" rather than "You reached your goal". "Share it" on a private counter followed by a cancelled Face ID no longer leaves a share sheet waiting. App Store links are ready for campaign tokens (R11). Watch `celebration_action` (share) and `share_completed` by `moment`.

- **What's new and update notices (2026-12-29, not released, build 11).** "What's new" opens once after updating (never for new installs): four features, one at a time, acted out on a coloured stage with the person's own counter. For later versions: a Settings row while there's an update; "16 days since Sinced 2.3" as a counter on Home for someone two weeks behind (one of the weekly asks, and gone for that version after "Not now"), which opens the new version's features; and an important-update sheet. The version comes from Apple's public listing, the features and the important switch from `app-update.json` on `main`. Only helps from 2.2 on. See them in the debug page: Pretend → Update, and Show now → What's new. **With each big release:** change `WhatsNew.version` and the features in `WhatsNewSheet`, and once it's live add its features and pictures to `app-update.json` (format in `UpdateCheck.swift`).
- **Widget reset opens the reset card (2026-12-28, not released).** In 2.1, 24 of the 29 people who reset from the widget undid it, and ten had tapped away runs of 90 days or more. The arrow now opens Sinced on the same hold-to-reset card as the event page, over Home, with the "when" and the note; nothing resets from the widget itself. Undo still works on the widget. Small and two-counter widgets; Control Center still resets in one tap. Compare `widget_tapped` (target reset) → `event_reset` (source widget_card) → `reset_undone`.
- **Furry app icons (2026-12-28, not released).** Ember, Cloud, Daisy and Stripes: the monster in plush, rendered in 3D by our own small fur renderer (`design-explorations/app-icons/fur/`, no 3D app needed). The app gets a version with blank eyes and draws the pupils, so they look around and blink like the rest.
- **Debug page (2026-12-28).** Tap the version number in Settings five times. Tip states, pretend payments, no or sample counters, widget, notification permission, iCloud status, "as a new person", and any ask or milestone on demand, with "Put everything back". Debug builds only: it isn't compiled into the App Store build (hidden features are against App Review rules). Pretend counters live in their own file, so yours and iCloud aren't touched. A new setting that should be put back needs its key prefix in `DebugSnapshot.prefixes`.
- **Settings in labelled trays (2026-12-28, not released).** Each group is a white card in a grey tray with its name in small mono capitals on the rim, after Couch Remote's About sheet. Used on Settings, every page inside it and the "Made by" sheet. One component: `SettingsTray` / `SettingsCard("Label")` in `Sinced2/Views/SettingsView.swift`. "Rate or recommend" was a menu; its two actions are now rows, so `share_the_love_opened` is no longer sent.
- **Seven share cards (2026-12-28, not released).** Look, Horizon, Rings, Pile, Spiral, Receipt and Bloom replace Stamp, Month and Sentence. "Share the card" opens a sheet as tall as its content: swipe the cards or tap one in the row, then Save or Share. Designs in `design-explorations/share-cards/` (`build.py` makes the pages), drawings in `Sinced2/Views/ShareCardArt.swift`. Rings, Pile and Bloom draw one mark a day up to 56, then a week, a month or a year each, and the caption says which. Photo counters take their colours from the photo rather than showing it. The share-card picture on the website and in the App Store screenshots is still the old Stamp card.
- **Russian counter names are understood (2026-12-28, not released).** About half the new installs since 24 Dec are Russian-language phones. The category, quit/build/moment guess, reminder buttons, tip lines and the lowercase after "Since" now work from Russian names too. In both languages, a loss, breakup or illness no longer gets "Start over" or "I slipped, reset". The app itself is still in English only.
- **Tip lines at happy moments (2026-12-28, not released).** Tips so far came from Settings (2 people, 10 started); the sheet that opens by itself reached 4 people and got none. So: a "Leave a tip" line under a goal or a milestone of 30+ days, right as the count lands (that milestone isn't asked about again later), and one in the app icon sheet once an icon is picked. The sheet that opens by itself gets a new reason, a week with a widget, once, still inside one ask a week. Lines never show to someone who tipped, opted out or reset in the last 48 hours. No tip is ever mentioned next to a loss, a breakup or the like (`EventCategorizer.isTender`, English and Russian); before this the sheet could follow "30 days since Dad passed away". Compare places with `tip_line_shown` → `tip_line_tapped` → `tip_started` → `tip_purchased` by `source`.

- **A letter for tippers (2026-12-28, not released).** `Sinced2/Views/Letter/` replaces the thank-you sheet; the words are in `TipLetterText`. A monster in red wax keeps the envelope shut (picked from `design-explorations/thank-you/`). The paper is lit by a small Metal shader that follows the phone's tilt, compiled on the phone because this Mac doesn't have Xcode's Metal download. Opens from an envelope after a tip, and from the tip card in Settings after that, where anyone who tipped on an earlier version finds one unread. The count lives on the phone only, so reinstalling loses the letter. See it with `-SincedDemoLetter` (first tip) or `-SincedDemoLetters` (third); add `-SincedLetterSlow` to watch it slowly.

- **Tip tiles redesigned (2026-12-28, not released).** `Sinced2/Views/TipMonsters.swift` draws them for Settings and the tip sheet, using the eyes from `AppIconArt` and a slower `IconCarousel` clock for blinks and glances. Still to check on an iPhone: the movement, and the sheet's height.

- **Undo any reset, any time (2026-12-26, not released).** The counter's page has "Undo last reset", and picking a reset on the calendar shows Undo beside its note. Both ask first and say what changes: the latest puts the count back, an older one joins the runs on either side. Undone resets are remembered (`undoneResets`) so iCloud or a backup file can't bring one back; a phone still on 2.1 drops that list when it edits the counter. Not yet tried with two iPhones (Y3).
- **App icon picker (2026-12-26, not released).** Settings → App icon opens a sheet with twelve icons in a carousel (`Sinced2/Views/AppIcon/`). The icons are redrawn in layers so their eyes follow the finger, and it has its own springs, the one place in the app that bounces. The feel was tuned in `design-explorations/app-icons/picker/sheet.html`; the numbers are in `IconCarousel.Tuning`. iOS always shows its own "You have changed the icon" message. Swiping ticks, a new haptic. Checked in the simulator, and the feel was confirmed on an iPhone 17 on 2026-12-26. Not yet confirmed with Dark and Tinted Home Screen looks. Horizon is the icon Sinced installs with (`AppIconChoice.standard`); the green one stays as Classic. Anyone updating from 2.1 gets Horizon until they pick another. Share cards always show Horizon, and the website pictures were updated to match (`website/swap-icon.swift`).

- **Halftone, Beads and Puffy styles (2026-12-23, not released).** Three new choices in the card style picker, the small widget and the two-counter widget; existing cards and widgets don't change. Drawn once in `Shared/PlayfulStyles.swift`, on their own flat colours per theme. Halftone's ink and Beads' tray both track the next milestone; past 400 days a bead is a week. The drawings leave room for the widget's reset button and for home's Best, Undo and lock pills. An older app version shows these cards as Classic.

- **C5 · Old branches and folders (2026-12-22).** Only `main` is left on GitHub. Releases are tagged instead: `v1.1-5`, `v2.0-6`, `v2.1-9`. Deleted 18 remote branches (incl. unmerged Cursor experiments from March and August), 12 local branches, 2 old worktrees and `design-explorations/` (in git history). Rescued the system map (`AGENTS.md`, `map/`), which had only been on `release-2.1`, and brought it up to date. From now on, tag each release (`vX.Y-build`) when it goes to review.

- **Feature voting page polish (2026-12-22, not released).** Everyone gets 3 votes, shown as dots that empty as they're spent, so votes say what matters most rather than everything. Out-of-votes taps shake the dots and say how to move a vote. Ideas marked `"shipped": true` in ideas.json move to an "Out now" list with a tick and can't be voted on (votes on them are given back). Sent ideas stay listed under "Your ideas". The idea box opens from a tap anywhere on it, scrolls with its Send button above the keyboard, and shows a characters-left count near the 1,000 limit. `idea_voted` gains `votes_left`. Note: people who voted for more than 3 in 2.1 keep those votes and see "All votes used" until they take some back.

- **A3 · Gesture-only controls (2026-12-22, not released).** Audit: hold-to-reset already had a VoiceOver action, the goal ruler is adjustable, home long-press menus are system context menus (VoiceOver reaches them). The gap was closing things: the add card, floating cards (reset, delete, reminders) and the milestone moment closed only by a drag or a tap on a background VoiceOver can't reach. All three now close with VoiceOver's two-finger scrub (escape), and the milestone moment holds VoiceOver focus. Try it with VoiceOver on a device.
- **A4 · Reduce Motion (2026-12-22, not released).** Most motion was already handled (28 places). Fixed the rest on the event page: the count no longer rolls up from 0 on arrival, switching units fades instead of springing, and the goal ticks light at once instead of in a wave. Symbol bounces and the zoom into a counter follow the system setting by themselves.
- **R3 · Undo a reset made outside the app (2026-12-22, not released).** The lifting "was it a mistake?" strip and its 6-second timer are gone. After a reset from a widget, Control Center or a notification: the home card shows a quiet "Undo reset" pill for 24 hours (also in its long-press menu), the widget keeps Undo for 10 minutes (was 2), and the Control Center button turns into "Undo reset". `reset_undone` carries the source (app, widget, control_center, home_card); `outside_reset_banner_shown` and `outside_reset_kept` are gone. Card undo checked in the simulator; widget and Control Center not yet (R3b).
- **Chore reminders (2026-12-22, not released).** The long-press button is "Did it today" with a tick, no longer red; quit counters keep the red "I slipped, reset".

- **R5 · Widget-only people counted (2026-12-22, not released).** The widget now sends a `widget_heartbeat` (widget_kind, active_events, days_since_app_opened) at most once a day while refreshing its timeline, and sends the queue with it, so widget resets also arrive without the app being opened. Checked end to end in the simulator. Once 2.2 is out, "retained" = any event on a later day, including heartbeats; `days_since_app_opened` ≥ 7 marks people who live on the widget.

- **Quiet big-day notes (2026-12-26, not released).** Most people were never asked about notifications, so their milestones passed in silence. Now anyone with a counter who hasn't been asked gets the next milestone or goal as a quiet note (iOS provisional permission): no prompt, no sound, straight to Notification Center with Keep and Turn Off. Only big days: reminders and the widget note still need a real yes, and picking a reminder still brings up the iOS prompt. New counters queue their first big day on saving, not on the next open. Watch `notifications` in `daily_snapshot` move from `provisional` to `authorized` or `denied`, and `notification_opened` with `quiet`. Device check is R9. Rejected on the way: a reminder line in the add card (more friction), four ideas on the event page.

- **R1 · Reminder offer (2026-12-22, not released).** Once, ever: on a visit at least 20 hours after first seeing Sinced, someone with a counter, no reminders and notifications never asked gets a sheet: "Want a nudge for No caffeine?" with Every day (9 am) / Once a week / Not now. iOS asks for permission only after a choice. Not shown right after the first save, since that moment belongs to the widget nudge. Watch `reminder_offer_shown` → `reminder_offer_answered` → `notification_permission_answered`. Try it with `-SincedDemoReminderOffer` in a debug build.

- **R7 · Decimal months and years (2026-12-22, not released).** Home cards, the event page, every widget style and the Lock Screen show "1.4 years" (tenths rounded down; "1 year" exactly on the day). Widgets update at each tenth. Milestones, notifications, share messages and Control Center keep whole numbers.

- **F4 · Feature board (2026-12-22).** "Lock with Face ID" moved to the end with an "Out now" badge in both copies of `ideas.json`; a unit test fails if the two copies differ. Vote counts left off: 1–2 votes each looks thinner than no number. Goes live for everyone once merged to `main`, since the app fetches it from there.
- **F5 · StoreKit path (2026-12-22).** The scheme now points at `../Sinced.storekit`. Check that tips work in a debug run from Xcode.
- **R6 · Pair widget reset (2026-12-22, not released).** New "Reset buttons" option, off unless turned on, with Undo like the small widget.
- **C1–C4 · Cleanup (2026-12-22).** Removed about 2,200 lines of unused screens (`EventDetailView`, the old add sheet, reset and delete sheets, `TabButton` and others); the bits still in use moved to `AddFields.swift`. Removed the 18 GeistMono font files, `SinceEvent.colorHex` (old files still read fine), and rewrote `CHANGELOG.md` from 1.0 to now.

- **F1 · iCloud full (2026-12-22, not released).** A counter iCloud refused for lack of space was dropped by the sync engine and never retried. Now it's marked unsent and tried again each time the app opens; the "iCloud full" status clears as soon as a save gets through; `cloud_sync_error` is sent once per spell instead of once per counter; the iCloud backup page says the counters are on this iPhone and how to fix it. Photos were already shrunk before upload.
- **F2 · Typed names lost on close (2026-12-22, not released).** Closing the add card after typing a name keeps the draft in memory; opening it again within 15 minutes picks up where it was left (a tapped name idea starts fresh instead). `add_flow_closed` and `event_created` carry `restored_draft`, so the next build shows whether it helps.
- **F3 · Lock Screen widget options (2026-12-22, not released).** `SelectEventIntent` now has a parameter summary that shows Style and Reset button only for the small widget. The intent itself is unchanged, so widgets already placed keep their counter. Gallery names: "Counter", "Two Counters", "Lock Screen counter".

- 2.1: private counters with Face ID, iCloud sync and backup, quick actions, calendar-accurate months and years (`Shared/ElapsedTime.swift` + tests), the widget's `SinceEvent` merged into `Shared/`, old root notes deleted.
- 2.0: tip jar, support ask, new event page, home card styles, square share cards, widget nudge, widget styles (Big number, Sentence, Milestone ring).
- Goals: picker, event-page meter, celebration, "Set the next goal", `goal_reached` analytics.
- Notification long-press actions (on `main`, not yet released).
- "20 days run" → "20-day run" in the runs calendar.
