---
type: object
cluster: data
universe: live
status: verified
verified: 2026-12-06 @ 888d364
entity: Shared/EventsFile.swift
description: events.json in the App Group, the one store the app and widget share
---

# Events file

`events.json` in the App Group container, written and read through `EventsFile`, behind two classes both named `StorageManager`.

## Why this shape

The app and the widget extension are separate processes; a shared file in the App Group is how both see the same counters. `EventsFile` exists so no save can destroy history: a file it cannot read is never overwritten, unreadable records are carried through saves, and the last good copy is kept.

## Shape

- Location: App Group `group.com.kolteaditya.sinced2`, file `events.json` — `Sinced2/Services/StorageManager.swift:16`, `WidgetSinced2/StorageManager.swift:17`
- Load: `Shared/EventsFile.swift:28` (never throws; empty list if unreadable)
- Save: `Shared/EventsFile.swift:61` (refuses if existing file unreadable; writes `events.previous.json` first)
- Side files: `events.previous.json`, `events.unreadable.json`, `events.damaged-<hash>.json` — `Shared/EventsFile.swift:108`
- App save also reloads widgets, controls, Siri names and tells iCloud — `Sinced2/Services/StorageManager.swift:57`
- Debug builds can swap in stand-in counters, a separate file the widget and iCloud never read: `StorageManager.shared` then gives `standIn`, while `CloudSync` always uses `StorageManager.own` — `Sinced2/Services/StorageManager.swift:16`
- Widget save only reloads widgets — `WidgetSinced2/StorageManager.swift:50`

## Connected to

- **owns:** the list of [counters](counter.md)
- **owned-by:** both targets equally
- **joins:** [app-group-settings](app-group-settings.md) (same container, different store); [cloud-record](cloud-record.md) reads it to find local changes
- **looks-like-but-is-not:** CloudSync's `engine-state.json` / `meta.json` are app-only, in Application Support, not the App Group

## If you change this

- **Hits:** the App Group ID or file name → must change in both `StorageManager.swift` files and both `.entitlements`, or the widget sees an empty list; anything in `Shared/EventsFile.swift` → both processes and the tests at `Sinced2Tests/Sinced2Tests.swift:12` and `:92`; the app `saveEvents` → widget reload, Control Center reload, Siri vocabulary and iCloud upload all hang off it.
- **Does not hit:** CloudKit records directly (sync compares fingerprints, see [icloud-sync](../../processes/icloud-sync.md)); `UserDefaults` settings.

## Surfaces

| Surface | Role |
|---|---|
| app | reads, writes |
| widget extension (incl. intents run there) | reads, writes on reset |

## See

- Source: [EventsFile.swift](../../../Shared/EventsFile.swift)
