---
type: object
cluster: data
universe: live
status: verified
verified: 2026-12-06 @ 888d364
entity: Shared/SinceEvent.swift
description: one tracked moment and its reset history (SinceEvent, Reset)
---

# Counter

What people call a counter or event is `SinceEvent`; each reset is a `Reset` kept in its `history`.

## Why this shape

Every field except `id`, `title` and `startedAt` decodes with a fallback, so a file written by a newer or older build still loads instead of wiping the list. Resets keep `previousStart`, which is what makes runs, "best run" and undo possible.

## Shape

- `SinceEvent`: `id`, `title`, `startedAt`, `colorHex`, `goalDays`, `history: [Reset]`, `isArchived`, `imageData`, `widgetTimeUnit`, `reminderSettings`, `cardTheme`, `cardStyle`, `isPrivate`, `undoneResets` (ids of undone resets, nil until there is one)
- Tolerant decoder; only three keys are required
- `Reset`: `id`, `at`, `note`, `previousStart` (nil on old entries; migrated on load)
- Enums stored as raw strings: `CardTheme`, `CardStyle`, `WidgetTimeUnit`, `ReminderType`

Citations: `Shared/SinceEvent.swift:245` (struct), `Shared/SinceEvent.swift:387` (CodingKeys), `Shared/SinceEvent.swift:395` (decoder), `Shared/SinceEvent.swift:496` (Reset), `Shared/SinceEvent.swift:175` (ReminderSettings), `Shared/SinceEvent.swift:12` (CardTheme), `Shared/CardStyle.swift:12`

## Connected to

- **owns:** resets, reminder settings, theme/style, the photo
- **owned-by:** [events-file](events-file.md) (one JSON array of these)
- **joins:** [cloud-record](cloud-record.md) (one record per counter, keyed by `id`); private masking in `Shared/PrivateCounters.swift:29`; runs in `Shared/EventRuns.swift:13`; milestones in `Shared/Milestones.swift:11`
- **looks-like-but-is-not:** `EventEntity` in `Shared/EventIntents.swift:15` is the Siri/Shortcuts view of a counter, not the stored one

## If you change this

- **Hits:** adding a field → add it to `CodingKeys` and give it a fallback in the decoder, or old files fail; the widget (compiled from `Shared/`) reads it too; the iCloud payload (whole counter as JSON) carries it; `Analytics.describe` (`Shared/AnalyticsEvents.swift:13`) if it should be measured. Renaming an enum raw value → existing saved files fall back to the default theme/style/unit.
- **Does not hit:** the events-file safety rules (they work on any JSON array); the CloudKit schema (fields ride inside `payload`, not as record fields).

## Surfaces

| Surface | Role |
|---|---|
| app (`EventViewModel`) | reads, writes |
| widgets, control, Siri | read; reset writes |
| iCloud | carries a copy |

## See

- Source: [SinceEvent.swift](../../../Shared/SinceEvent.swift)
- Tests: `Sinced2Tests/Sinced2Tests.swift:332` (private counters), `:279` (merge)
