---
type: object
cluster: services
universe: live
status: verified
verified: 2026-12-06 @ 888d364
entity: Shared/ElapsedTime.swift
description: the one helper for "how many hours/days/months/years since"
---

# Elapsed time

The single, calendar-accurate count of units since a start date (`WidgetTimeUnit.count`, `SinceEvent.count`).

## Why this shape

The same math used to be copied in seven places with 30-day months, so "1 year" could show a day off. Every number on cards, widgets and share text now comes from here so they agree. Milestones stay day-based on purpose.

## Shape

- `count(from:to:)` — `Shared/ElapsedTime.swift:19`
- `date(adding:to:)` — `Shared/ElapsedTime.swift:36`
- `SinceEvent.count(at:)` — `Shared/ElapsedTime.swift:64`

## Connected to

- **owns:** nothing stored
- **owned-by:** `Shared/` (both targets)
- **joins:** [counter](../data/counter.md) (`widgetTimeUnit`); used by `Sinced2/Views/EventListView.swift`, `Sinced2/Views/EventPage/EventPageView.swift`, `Sinced2/Views/AnimatedTickerView.swift`, `Sinced2/Services/ShareMessage.swift`, `WidgetSinced2/WidgetStyles.swift`, `WidgetSinced2/LockScreenWidget.swift`, `WidgetSinced2/ResetControl.swift`
- **looks-like-but-is-not:** `Shared/Milestones.swift` (day-based milestones and goals) and `SinceEvent.relativeTimeString` (`Shared/SinceEvent.swift:270`, "3d 4h" text)

## If you change this

- **Hits:** every number on home cards, event page, share text and every widget at once; tests at `Sinced2Tests/Sinced2Tests.swift:381`.
- **Does not hit:** milestone or goal timing; reminder day counts (`Shared/NotificationCopy.swift:21` divides by 86400 itself).

## Surfaces

| Surface | Role |
|---|---|
| app and widgets | read |

## See

- Source: [ElapsedTime.swift](../../../Shared/ElapsedTime.swift)
