---
type: object
cluster: data
universe: live
status: verified
verified: 2026-12-06 @ 888d364
entity: Shared/SharedSettings.swift
description: the App Group UserDefaults suite the widget and app both read
---

# App Group settings

The `UserDefaults(suiteName: "group.com.kolteaditya.sinced2")` store: the small things both processes need besides the counters.

## Why this shape

The widget cannot read the app's own `UserDefaults.standard`. Anything the widget must know or leave behind for the app goes here; everything else stays in standard defaults.

## Shape

- `userName` (for reminder wording) — `Shared/SharedSettings.swift:15`
- `outsideResets`: resets made outside the app; for a day the home card offers "Undo reset" — `Shared/OutsideResets.swift:19`
- `analytics.queue` and analytics opt-ins — `Shared/Analytics.swift:23`

## Connected to

- **owns:** the keys above
- **owned-by:** both targets
- **joins:** [events-file](events-file.md) (same App Group); [analytics](../services/analytics.md)
- **looks-like-but-is-not:** `UserDefaults.standard` keys such as `cloudSync.enabled` and `ideas.voted` are app-only

## If you change this

- **Hits:** a key name → values saved by older builds are lost silently; the suite name → same as the events-file App Group change, plus both entitlements.
- **Does not hit:** `events.json`; iCloud (none of these sync).

## Surfaces

| Surface | Role |
|---|---|
| app | reads, writes |
| widget, control, Siri | write outside resets and analytics |

## See

- Source: [SharedSettings.swift](../../../Shared/SharedSettings.swift), [OutsideResets.swift](../../../Shared/OutsideResets.swift)
