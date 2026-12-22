---
type: object
cluster: services
universe: live
status: verified
verified: 2026-12-06 @ 888d364
entity: Shared/Analytics.swift
description: anonymous PostHog events, queued in the App Group, sent by the app only
---

# Analytics

A small PostHog client (no SDK) that queues events in the App Group and POSTs them in batches; the event list and properties are documented in `ANALYTICS.md`.

## Why this shape

The widget extension may not do network work reliably, so it only queues; the app flushes on open and on background. Counter names are never sent unless the person opts in and the counter is not private.

## Shape

- Endpoint, queue key, suite — `Shared/Analytics.swift:20`
- `track` — `Shared/Analytics.swift:67`; `flush` (skipped in the extension) — `Shared/Analytics.swift:92`
- Counter properties `describe` — `Shared/AnalyticsEvents.swift:13`; categories — `Shared/EventCategorizer.swift:12`
- App lifecycle hooks — `Sinced2/Services/AppAnalytics.swift:14`

## Connected to

- **owns:** the event queue in [app-group-settings](../data/app-group-settings.md)
- **owned-by:** both targets (send: app only)
- **joins:** [counter](../data/counter.md); [idea-board](idea-board.md) (votes and requests are sent even with usage data off)
- **looks-like-but-is-not:** `ANALYTICS.md` is documentation, not config

## If you change this

- **Hits:** an event or property name → the PostHog dashboard "Sinced launch", insights and the "Keep country only" transformation (outside the repo), and `ANALYTICS.md`; anything in `describe` → `Sinced2Tests/Sinced2Tests.swift:374` (never sends the name); `PRIVACY.md` and the App Store privacy label if new data is collected.
- **Does not hit:** `events.json`; iCloud.

## Surfaces

| Surface | Role |
|---|---|
| PostHog project 792146 | receives |
| Settings → Privacy & data | opt-ins |

## See

- Source: [Analytics.swift](../../../Shared/Analytics.swift)
