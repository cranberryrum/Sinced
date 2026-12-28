---
type: object
cluster: extensions
universe: live
status: verified
verified: 2026-12-06 @ 888d364
entity: Shared/EventIntents.swift
description: Siri, Shortcuts, widget-button and control actions that reset or read a counter
---

# App Intents

The actions that run outside the app's UI: reset, undo reset, "time since". Shared by Siri/Shortcuts, the widget button and the Control Center control.

## Why this shape

One `ResetEventIntent.reset` serves Siri, Shortcuts and the control so they behave the same (the widget button only opens the app on the reset card, through `ResetRequest`); a `source` string only tells analytics which one it was. It lives in `Shared/` because both the app and the widget extension can run it.

## Shape

- `EventEntity` / query (what Siri sees, private names masked) — `Shared/EventIntents.swift:15`
- `ResetEventIntent.reset` — `Shared/EventIntents.swift:108`
- `WidgetResetEventIntent`, `ControlResetEventIntent`, `UndoResetIntent`, `TimeSinceIntent` — `Shared/EventIntents.swift:134`, `:151`, `:169`, `:194`
- `ExternalEventChanges` (rewrite queued reminders, ping the app) — `Shared/EventIntents.swift:275`
- Siri phrases — `Sinced2/Services/SincedShortcuts.swift:10`

## Connected to

- **owns:** nothing stored
- **owned-by:** `Shared/` (both targets)
- **joins:** [events-file](../data/events-file.md) via `StorageManager.shared` (app or widget copy, by target); [app-group-settings](../data/app-group-settings.md) (`OutsideResets`); [notifications](notifications.md); [analytics](../services/analytics.md)
- **looks-like-but-is-not:** `Sinced2/Services/QuickActions.swift` (Home Screen long-press menu) is app-only and not an intent

## If you change this

- **Hits:** intent type names or parameters → users' saved Shortcuts and Siri phrases break; the Darwin name `ExternalEventChanges.darwinName` → the observer in `Sinced2/Sinced2App.swift:37`; reset behaviour → the control too.
- **Does not hit:** the in-app reset (the floating reset card goes through `EventViewModel`).

## Surfaces

| Surface | Role |
|---|---|
| Siri, Shortcuts, Action button, widget, control | trigger |

## See

- Source: [EventIntents.swift](../../../Shared/EventIntents.swift)
- Process: [reset-a-counter](../../processes/reset-a-counter.md)
