---
type: object
cluster: services
universe: live
status: verified
verified: 2026-12-29 @ 06bfe5d
entity: Sinced2/Services/UpdateCheck.swift
description: knows when the App Store has a newer version, and the important-update switch fetched live from app-update.json on GitHub main
---

# Update check

Tells people about a newer Sinced: a Settings row, a Home card for someone two weeks behind, and a sheet for an important fix.

## Why this shape

Most phones update by themselves, so it stays quiet. The version comes from Apple's public listing, so there's nothing to keep up to date by hand. The important sheet is switched on by hand, for a bug that could cost people their counters, and only shows once the fix is on the App Store.

## Shape

- The rules, without any UI: `UpdateState` in `Sinced2/Services/UpdateCheck.swift`
- Switch: root `app-update.json`, `{ "important": { "below": "2.3.1", "message": "…" } }`, or `null` for off
- Card and sheet: `Sinced2/Views/UpdateNotice.swift`; row: `Sinced2/Views/SettingsView.swift`
- "What's new", once after updating, is separate: `Sinced2/Services/WhatsNew.swift` and `Sinced2/Views/WhatsNewSheet.swift`

## Connected to

- **owns:** `app-update.json` (repo root, live remote)
- **owned-by:** the app
- **joins:** [analytics](analytics.md) (`update_tapped`, `update_card_shown`, `important_update_shown`, `whats_new_shown`)
- **looks-like-but-is-not:** [idea-board](idea-board.md), the other file installed apps read from GitHub

## If you change this

- **Hits:** `app-update.json` on `main` → every installed app from 2.2 on, within about 12 hours of its next open; moving or breaking it means the switch can't be used (fails silently). A new big release needs `WhatsNew.version` and the rows in `WhatsNewSheet` changed together.
- **Does not hit:** anything in `Shared/`; the widget; people on 2.1 or earlier.

## Surfaces

| Surface | Role |
|---|---|
| Apple's lookup for the app's ID | says the live version, its date and the iOS it needs |
| GitHub `main` | serves the important switch |
| Settings, Home | show it |

## See

- Source: [UpdateCheck.swift](../../../Sinced2/Services/UpdateCheck.swift), live switch [app-update.json](../../../app-update.json)
