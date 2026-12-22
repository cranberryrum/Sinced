---
type: process
status: verified
verified: 2026-12-06 @ 888d364
consumes: [../objects/data/counter.md]
produces: [../objects/data/events-file.md]
description: how a change in the app reaches events.json, then the widgets, controls, Siri and iCloud
---

# save-and-load

A change made in the app is written to the shared file, then every other reader is told to look again.

## Input → Movement → Output

Input: the view model's edited list of counters. Movement: `EventsFile.save` writes it safely to the App Group, then the app `StorageManager` pings widgets, controls, Siri and iCloud. Output: an updated `events.json` that both processes read on their next load.

## Why this shape

There is no shared memory between the app and the extension, only the file, so every reader re-loads rather than being handed data. The fan-out lives in one `saveEvents` so no caller can forget a reader.

## Steps

1. The view model edits its list and calls `storageManager` — e.g. `Sinced2/ViewModels/EventViewModel.swift:239`.
2. `StorageManager.saveEvents` → `EventsFile.save` (backup, then atomic write) — `Sinced2/Services/StorageManager.swift:57`, `Shared/EventsFile.swift:61`.
3. On success: `reloadAllTimelines`, `reloadAllControls`, `SincedShortcuts.updateAppShortcutParameters`, and `CloudSync.noteLocalChanges` unless the save came from the cloud — `Sinced2/Services/StorageManager.swift:75`.
4. On failure: a "Couldn't save" toast; nothing else moves — `Sinced2/Services/StorageManager.swift:61`.
5. Load: the app re-loads whenever it becomes active — `Sinced2/Sinced2App.swift:113`; widgets load in their timeline providers via `WidgetEvents` — `WidgetSinced2/WidgetHelpers.swift:98`.

## If you change this

- **Hits:** skipping step 3 → widgets show old numbers until iOS refreshes them, and the change never syncs; making save throw differently → every `saveEvents` caller's `Bool` check.
- **Does not hit:** notifications (scheduled separately by the view model).

## Surfaces

| Surface | Role |
|---|---|
| app | writes |
| widgets, controls, Siri, iCloud | re-read after |

## See

- Objects: [counter](../objects/data/counter.md), [events-file](../objects/data/events-file.md), [widgets](../objects/extensions/widgets.md)
- Source: [StorageManager.swift](../../Sinced2/Services/StorageManager.swift)
