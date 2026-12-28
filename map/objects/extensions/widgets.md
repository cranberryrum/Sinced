---
type: object
cluster: extensions
universe: live
status: verified
verified: 2026-12-06 @ 888d364
entity: WidgetSinced2/WidgetSinced2Bundle.swift
description: the four widgets and one Control Center control in the widget extension
---

# Widgets

The widget extension `WidgetSinced2`: small, pair, Lock Screen widgets and the reset control.

## Why this shape

Widgets run in their own process with no Face ID, so they read counters through `WidgetEvents`, which drops archived ones and masks private ones. They are rebuilt by timeline, so the app must call `reloadAllTimelines()` after every save.

## Shape

- Bundle — `WidgetSinced2/WidgetSinced2Bundle.swift:12`
- Kinds: `SinceSmallWidget` `WidgetSinced2/WidgetSinced2.swift:706`, `SincePairWidget` `WidgetSinced2/PairWidget.swift:137`, `SinceLockScreenWidget` `WidgetSinced2/LockScreenWidget.swift:195`, `SinceResetControl` `WidgetSinced2/ResetControl.swift:61`
- Configuration intents (which counter, style) — `WidgetSinced2/AppIntent.swift:15`, `:89`
- Counter lookups — `WidgetSinced2/WidgetHelpers.swift:98`
- Tap opens `sinced://event/<id>` — `WidgetSinced2/WidgetHelpers.swift:91`; scheme in `Info.plist`

## Connected to

- **owns:** widget styles and themes (`WidgetStyles.swift`, `WidgetTheme.swift`, theme SVGs), except Halftone, Beads and Puffy, which are shared with home cards (`Shared/PlayfulStyles.swift`)
- **owned-by:** the extension target
- **joins:** [events-file](../data/events-file.md); [counter](../data/counter.md); [app-intents](app-intents.md) (the reset button); [elapsed-time](../services/elapsed-time.md)
- **looks-like-but-is-not:** `Sinced2/Views/WidgetGuideView.swift` and `WidgetNudge` are app screens that teach widgets, not widgets

## If you change this

- **Hits:** a `kind` string → every widget people already placed disappears; a configuration intent's parameters → placed widgets lose their chosen counter; the URL format → `Sinced2/Sinced2App.swift:96` (deep-link handler).
- **Does not hit:** the app's home cards (`Sinced2/Views/HomeCardStyles.swift` draws those separately), except through `Shared/PlayfulStyles.swift`, which draws both; iCloud.

## Surfaces

| Surface | Role |
|---|---|
| Home Screen, StandBy, Lock Screen, Control Center, Action button | show; control resets, button opens the reset card in the app |

## See

- Source: [WidgetSinced2Bundle.swift](../../../WidgetSinced2/WidgetSinced2Bundle.swift)
