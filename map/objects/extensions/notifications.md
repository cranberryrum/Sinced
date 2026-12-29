---
type: object
cluster: extensions
universe: live
status: verified
verified: 2026-12-06 @ 888d364
entity: Sinced2/Services/NotificationManager.swift
description: local reminders and milestone notifications, pre-written with day counts
---

# Notifications

Local notifications only (no push content): per-counter reminders and the next milestone.

## Why this shape

Notification text is fixed when queued, so each one carries a pre-computed day count. That is why reminders are topped up every time the app becomes active and rewritten after an outside reset.

Someone iOS never asked gets the milestones only, through provisional permission (`shouldStartQuietNotes`, `sendsReminders`). `.provisional` therefore means "not asked yet": use `isNeverAsked`, never `== .notDetermined`.

## Shape

- Schedule reminders — `Sinced2/Services/NotificationManager.swift:76`
- Identifiers `sinced-<id>-<epoch>` and `milestone-<id>` — `Sinced2/Services/NotificationManager.swift:155`, `:248`
- Wording — `Shared/NotificationCopy.swift:13`
- Buttons on a milestone or goal, `bigDayKind` — `Sinced2/Services/NotificationActions.swift:107`; their `userInfo` carries `milestoneDays` and `isGoal` for the share message
- Refresh on foreground — `Sinced2/Sinced2App.swift:121`

## Connected to

- **owns:** the queued requests in `UNUserNotificationCenter`
- **owned-by:** the app; the widget extension only rewrites existing ones
- **joins:** [counter](../data/counter.md) (`reminderSettings`, private masking); [app-intents](app-intents.md) (`ExternalEventChanges.refreshReminders`); [app-group-settings](../data/app-group-settings.md) (`userName`)
- **looks-like-but-is-not:** the `aps-environment` entitlement is for CloudKit sync pushes, not user-facing notifications

## If you change this

- **Hits:** the identifier format → `Shared/EventIntents.swift:297` matches on the `sinced-<id>` prefix; old queued ones linger until rebuilt; wording → `Sinced2Tests/Sinced2Tests.swift:366` (private names never shown).
- **Also hits:** a milestone's buttons or `userInfo` → `EventViewModel.openToShare` and [share-a-milestone](../../processes/share-a-milestone.md).
- **Does not hit:** widgets; iCloud.

## Surfaces

| Surface | Role |
|---|---|
| Notification Center | shows |

## See

- Source: [NotificationManager.swift](../../../Sinced2/Services/NotificationManager.swift)
