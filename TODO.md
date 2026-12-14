# Sinced to-do

Work top to bottom. Tick items off as they land.

## 1. Ship the finished work (release 2.1, build ≥ 8)

Already built and sitting uncommitted on the `paywall` branch: private counters with Face ID, milestone fixes, card digit fix, Big number widget, long-press quick actions, add-sheet underline fix, analytics, iCloud sync.

- [x] Move the work to a `release-2.1` branch and commit it
- [x] Run the tests (38 passing)
- [ ] One pass on a real iPhone
- [x] Bump the version to 2.1 and the build to 8
- [ ] **You:** add Product Interaction, Coarse Location, Device ID and Other User Content to the App Store privacy label, each "not linked to you" and "not used for tracking"
- [ ] **You:** paste `website/SincedPrivacy.tsx` and `website/SincedLanding.tsx` into Framer
- [x] iCloud (CloudKit) with `iCloud.com.kolteaditya.Sinced2` and Push Notifications are in the app's entitlements, and the device build signed with them
- [x] **You:** deploy the CloudKit "Counter" record type to Production (done 2026-12-06)
- [ ] Test sync on two iPhones signed in to the same Apple Account
- [ ] Archive, upload and submit, with release notes

## 2. Calendar-accurate months and years

Months are 30 days and years 365 days, so "1 year" can show a day early or late. The same math is copied in 7 files:

- `Sinced2/Models/SinceEvent.swift` (two places)
- `Sinced2/Views/EventListView.swift` (two places)
- `Sinced2/Views/AnimatedTickerView.swift`
- `Sinced2/Views/EventPage/EventPageView.swift`
- `Sinced2/Services/ShareMessage.swift`
- `Sinced2/Utilities/PromoWidgetExporter.swift`
- the widget's copy in `WidgetSinced2/`

Tasks:

- [x] Add one shared helper (`Shared/ElapsedTime.swift`)
- [x] Replace every copy with it, the widget's included
- [x] Add tests: leap years, month ends (Jan 31 → Feb 28) and an exact anniversary
- [x] Year milestones stay day-based (365, 730…), like every other milestone

## 3. Goals

Already built: goal step in the add and edit flow, goal meter on the event page, goal celebration with "Set the next goal", and `goal_reached` analytics. Only open idea:

- [ ] Maybe: show goal progress on the home card (a design call)

## 4. Countdowns ("days until") — parked for now

- [ ] Decide the model: a direction on `SinceEvent`, or a new type
- [ ] Add flow: a "since / until" switch
- [ ] Cards, event page and widgets count down, then decide what happens at zero
- [ ] Reminders: notify on the day and on the day before
- [ ] Make sure sync and old data decode safely (default is "since")

## 4b. Long-press actions on notifications (next up)

Reminders and milestone notifications have no actions today: a tap opens the counter, and that's all.

- [x] Decide which actions each notification gets (reminder, milestone)
- [x] Register notification categories and handle each action in `NotificationManager`
- [x] Reset from a notification goes through the same path as the widget reset, with `source = notification`
- [x] Buttons that change a counter (reset, fewer reminders) need the phone unlocked; "Still going" and "Remind me later" don't
- [x] Analytics: `notification_action` with the action and kind
- [ ] Try every button on a real iPhone (the simulator here doesn't deliver Sinced's notifications)

## 5. Accessibility

- [ ] VoiceOver labels and actions on home cards (count, title, reset)
- [ ] An accessible alternative to swipe-to-delete
- [ ] Dynamic Type: the add flow, the event page and settings at the largest sizes
- [ ] Reduce Motion: check the celebrations and the morphing text

## 6. Cleanup

- [x] Merge the widget's duplicate `SinceEvent.swift` into `Shared/` (the two `StorageManager.swift` copies do different jobs, so they stay)
- [x] Delete the 44 old notes and 4 scripts from the repo root
- [ ] Remove the `design-explorations/` folders that are no longer needed
- [ ] Rename or delete the `paywall` branch once the release is out

## Later

- Look at monetisation again only after a few weeks of build-8 analytics from App Store users
- Medium and large single-counter widgets
- Dark mode
- Localization (string catalog)
