---
type: process
status: verified
verified: 2026-12-06 @ 888d364
consumes: [../objects/data/counter.md]
produces: [../objects/data/app-group-settings.md]
description: events queued by app and widget, sent to PostHog by the app on open and background
---

# analytics-send

Usage events are queued wherever they happen and sent in batches by the app.

## Input → Movement → Output

Input: a `track` call with properties. Movement: base properties are added and the event joins the App Group queue; the app flushes up to 100 at a time. Output: a POST to PostHog `/batch/` and a shorter queue.

## Why this shape

The extension only queues, so a widget tap never waits on the network. Suppressed in tests, screenshot/demo launches; debug builds are tagged so the dashboard filters them out.

## Steps

1. `Analytics.track` — `Shared/Analytics.swift:67`.
2. On app active: `app_opened`, daily snapshot, flush — `Sinced2/Services/AppAnalytics.swift:17`.
3. On background: flush inside a background task — `Sinced2/Services/AppAnalytics.swift:32`.
4. `flush` returns at once in the extension — `Shared/Analytics.swift:94`.

## If you change this

- **Hits:** event names → PostHog dashboard and `ANALYTICS.md`; queue key or suite → queued events from older builds are dropped.
- **Does not hit:** anything the person sees.

## Surfaces

| Surface | Role |
|---|---|
| PostHog (outside the repo) | receives |

## See

- Objects: [analytics](../objects/services/analytics.md)
- Source: [Analytics.swift](../../Shared/Analytics.swift)
