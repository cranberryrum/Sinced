---
type: process
status: verified
verified: 2026-12-06 @ 888d364
consumes: [../objects/data/counter.md]
produces: [../objects/data/events-file.md, ../objects/data/app-group-settings.md]
description: a reset from the app, widget, Control Center, Action button or Siri, and how the app catches up
---

# reset-a-counter

A reset starts a counter over and keeps the finished run in its history, from any of five entry points.

## Input → Movement → Output

Input: a counter and a moment. Movement: a `Reset` with `previousStart` is pushed to the front of `history`, `startedAt` moves to now, the file is saved. Output: the saved counter, plus (outside the app) an `OutsideResets` entry, rewritten reminders and a Darwin ping.

## Why this shape

Outside resets can be mis-taps that cost a long run, so the app asks about each one next time it opens, and undo needs `previousStart`. A widget-process reset cannot reach iCloud, so sync catches it by fingerprint when the app next opens.

## Steps

1. In the app: `EventViewModel.resetEvent` → `StorageManager.resetEvent` — `Sinced2/ViewModels/EventViewModel.swift:231`, `Sinced2/Services/StorageManager.swift:188`.
2. The widget button resets nothing: `WidgetResetEventIntent` opens the app and leaves the counter in `ResetRequest` (`Shared/ResetRequest.swift`); `MainTabView.openResetCard` then opens the `ResetCard` over Home, and step 1 follows. Outside the app: control / Siri → `ResetEventIntent.reset(source:)` — `Shared/EventIntents.swift:108` (control: `ControlResetEventIntent`).
3. That calls `StorageManager.shared.resetEvent` of the process it runs in (widget copy: `WidgetSinced2/StorageManager.swift:125`), tracks `event_reset`, records `OutsideResets`, then `ExternalEventChanges.didChange` — `Shared/EventIntents.swift:275`.
4. The app, if running, hears the Darwin ping and reloads — `Sinced2/Sinced2App.swift:37`, `:83`; on next open it asks about outside resets — `Sinced2/ViewModels/EventViewModel.swift:318`.
5. Undo: `StorageManager.undoRecentReset` for the latest (toast, widget, control, home card) or `undoReset` for any one from the event page, both in `Shared/EventIntents.swift`; each calls `SinceEvent.undoReset` in `Shared/EventRuns.swift`, which joins the runs and notes the reset's id in `undoneResets`.

## If you change this

- **Hits:** the `Reset` fields → undo, runs, best run, merge (`Shared/EventMerge.swift:15`) and tests at `Sinced2Tests/Sinced2Tests.swift:76`; the order of history (newest first) → `undoReset` treats index 0 as the current run; `undoneResets` → without it a merge brings an undone reset back.
- **Does not hit:** milestone notifications beyond deleting the pending one (the app reschedules on open).

## Surfaces

| Surface | Role |
|---|---|
| app, widget, control, Action button, Siri | trigger |

## See

- Objects: [counter](../objects/data/counter.md), [app-intents](../objects/extensions/app-intents.md), [notifications](../objects/extensions/notifications.md)
- Source: [EventIntents.swift](../../Shared/EventIntents.swift)
