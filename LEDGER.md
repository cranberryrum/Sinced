# Sinced ledger

One list of everything to fix, refine, build or tidy, with the reason each item is here. Work top to bottom inside a section; tick items off as they land and move them to **Done**.

Each item has an ID so you can say "do F3" in a session. Size: **S** under an hour, **M** about a day, **L** several days.

_Last reviewed 2026-12-22._

## Where we are

- **Live:** 2.1 (build 9), since 2026-12-08. The next upload must be build **10 or higher**, archived with Xcode 27.
- **On `main` but not released:** long-press actions on notifications (3ee30d2) and refreshed landing-page images (0c77029).
- **In progress, not committed:** the main checkout (`/Users/apple/Sinced`) has edits that remove `OutsideResetBanner.swift` and rework resets made outside the app (widget, Control Center, Siri), across `EventViewModel`, `EventListView`, `EventIntents`, `OutsideResets` and `ResetControl`. There is also an untracked `AppStoreScreenshots/` folder. Finish or park this before starting anything that touches resets.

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

- [ ] **F4 · Feature board is out of date (S, no app update needed).** The idea list is fetched from `ideas.json` on GitHub. Mark `face_id_lock` as shipped (or remove it) and add the current vote counts from PostHog. Then delete the second copy at `Sinced2/ideas.json`, or make the build copy the root file so the two can't drift.
- [ ] **F5 · StoreKit test file path (S).** The scheme points at `../../Sinced.storekit`; it should be `../Sinced.storekit` (`Sinced2.xcscheme:74`).

## Refine (make what exists work better)

- [ ] **R1 · Ask for notifications at a good moment (S–M).** Only 7 of 39 granted permission and 13% use reminders. After the first counter is saved, offer one reminder ("Want a nudge each week?") and ask for permission only then. This was already an open item from the November audit.
- [ ] **R2 · Ship and test the notification actions (S).** They're on `main`. Try every button on a real iPhone (the simulator doesn't deliver Sinced's notifications), then include them in the next build.
- [ ] **R3 · Finish the outside-reset rework (M).** This is the uncommitted work described under **Where we are**. Finish it, test resets from a widget, Control Center and Siri, then commit it on its own branch.
- [ ] **R4 · Goal progress on the home card (M, design call).** 18% set a goal, but it's only visible on the event page.
- [ ] **R5 · Measure widget-only people (S).** Add a `has_widget` breakdown to retention, or a lightweight widget-render ping through the existing widget event queue, so the "one day only" number becomes trustworthy.
- [ ] **R6 · Pair widget reset (S).** The two-counter widget has no reset button option. The small one does.

## Accessibility (polish that is also App Store quality)

- [ ] **A1 · Dynamic Type (L).** `.allo(size)` uses a fixed size (`AlloFont.swift:33`): there are 155 fixed-size calls and 49 `.system(size:)`, against 10 that scale. Move text to `.allo(.body)`-style text styles, starting with the add flow, event page and settings.
- [ ] **A2 · VoiceOver on home cards (M).** Each card should read count and title, with a custom "Reset" action. The app has only 1 `accessibilityAction` today.
- [ ] **A3 · Gesture-only controls (S).** Hold-to-confirm reset and long-press menus need a VoiceOver-friendly alternative.
- [ ] **A4 · Reduce Motion pass (S).** It's handled in 28 places. Check the celebrations, confetti and morphing text on a device with Reduce Motion on.

## Build (new features, by demand)

- [ ] **B1 · Countdowns, "days until" (L).** The most-voted idea, and parked since 2026-12-06. Steps: decide the model (a direction on `SinceEvent` or a new type); add a since/until switch to the add flow; make cards, the event page and widgets count down, and decide what happens at zero; remind on the day and the day before; check that sync and old data decode safely (default "since").
- [ ] **B2 · Medium single-counter and large widgets (M–L).** Voted, and widgets are the core. The large one could show several counters, or one counter with its run calendar.
- [ ] **B3 · Dark mode (L).** Voted. The app forces light (`Info.plist` `UIUserInterfaceStyle = Light` plus 4 `.preferredColorScheme(.light)` calls). Every theme needs a dark variant, so this is a design job first.
- [ ] **B4 · Daily check-ins (M–L).** Voted. A note or mood per day of a run; it fits the existing runs calendar.
- [ ] **B5 · Apple Watch (L).** Voted. Complications first; a full watch app later, if ever.
- [ ] **B6 · More languages (M + translation).** Voted. Move strings into a string catalog first (there is none today); that part is useful even before any translation.
- [ ] **B7 · Remote themes (M).** New widget themes without an app update: a theme manifest (colours + SVG) fetched like `ideas.json` and cached in the App Group. The 8 built-in themes stay as the fallback.

## Clean up

- [ ] **C1 · Dead code, about 2,200 lines (S).** `EventDetailView.swift` (and everything only it uses: `ResetSheetView`, `DeleteConfirmationSheet`, `ReminderToggleSection`, `EventRunsViews`, `AnimatedTimeDisplay`, `SwipeToDeleteButton`, `TimelineItemView`), most of `AddEventBottomSheet.swift` (move `nameIdeas` and `fieldFill` out first), `EmptyEventsView.swift`, `ThemeMiniPreview`, `TabButton`.
- [ ] **C2 · Unused fonts (S).** 9 GeistMono files are bundled in both the app and the widget, and nothing uses them.
- [ ] **C3 · Unused model field (S).** `SinceEvent.colorHex` is decoded and never read. Keep decoding it for old files, but stop writing it.
- [ ] **C4 · CHANGELOG.md (S).** It stops at 1.0.0 and claims dark mode and VoiceOver support. Rewrite it from 2.0 onward, or delete it.
- [ ] **C5 · Old folders and branches (S).** Remove the `design-explorations/` folders no longer needed and the ~18 merged remote branches (`cursor/*`, `release-*`, `feature/*` and others).
- [ ] **C6 · Tests (M).** 43 unit tests cover storage, dates, milestones, sync merge and privacy. Nothing covers `CloudSync` (needed for F1), widget timelines, intents or the tip jar, and the UI tests are empty templates.

## You (only you can do these)

- [ ] **Y1 · App Store privacy label.** Add Product Interaction, Coarse Location, Device ID and Other User Content, each "not linked to you" and "not used for tracking". Analytics shipped in 2.1, so this is overdue if it isn't done yet.
- [ ] **Y2 · Framer.** Paste `website/SincedPrivacy.tsx` and `website/SincedLanding.tsx`.
- [ ] **Y3 · Two-iPhone sync test.** Same Apple Account on both; add, edit, reset and delete on each.
- [ ] **Y4 · Retire GitHub `PRIVACY.md` and `SUPPORT.md`** once most people are on 2.0 or later.
- [ ] **Y5 · EU consent call.** Usage data is on by default with an opt-out, and each install keeps a lasting ID. Decide whether EU installs should ask first.

## Parked

- Paywall / "Sinced Plus": decided against on 2026-12-05. Revisit only after a few weeks of App Store data show what people value.
- Over-the-air code updates: not possible for a Swift app. Content (ideas, themes, copy) can be updated remotely; see B7.

## Done (recent)

- **F1 · iCloud full (2026-12-22, not released).** A counter iCloud refused for lack of space was dropped by the sync engine and never retried. Now it's marked unsent and tried again each time the app opens; the "iCloud full" status clears as soon as a save gets through; `cloud_sync_error` is sent once per spell instead of once per counter; the iCloud backup page says the counters are on this iPhone and how to fix it. Photos were already shrunk before upload.
- **F2 · Typed names lost on close (2026-12-22, not released).** Closing the add card after typing a name keeps the draft in memory; opening it again within 15 minutes picks up where it was left (a tapped name idea starts fresh instead). `add_flow_closed` and `event_created` carry `restored_draft`, so the next build shows whether it helps.
- **F3 · Lock Screen widget options (2026-12-22, not released).** `SelectEventIntent` now has a parameter summary that shows Style and Reset button only for the small widget. The intent itself is unchanged, so widgets already placed keep their counter. Gallery names: "Counter", "Two Counters", "Lock Screen counter".

- 2.1: private counters with Face ID, iCloud sync and backup, quick actions, calendar-accurate months and years (`Shared/ElapsedTime.swift` + tests), the widget's `SinceEvent` merged into `Shared/`, old root notes deleted.
- 2.0: tip jar, support ask, new event page, home card styles, square share cards, widget nudge, widget styles (Big number, Sentence, Milestone ring).
- Goals: picker, event-page meter, celebration, "Set the next goal", `goal_reached` analytics.
- Notification long-press actions (on `main`, not yet released).
- "20 days run" → "20-day run" in the runs calendar.
