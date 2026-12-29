---
type: process
status: verified
verified: 2026-12-29 @ e492680
consumes: [../objects/data/counter.md, ../objects/extensions/notifications.md]
produces: [../objects/services/analytics.md]
description: "Share it" on a milestone or goal, from Home or its notification, to the share cards and their message
---

# share-a-milestone

A milestone or goal opens its counter's share cards with words about that day.

## Input → Movement → Output

Input: "Share it" under the celebrated card, or on the notification. Movement: the counter's page opens and picks up a `ShareRequest` with the moment it celebrates. Output: the share sheet, a message with an App Store link, and `share_*` events with `moment` and `milestone_days`.

## Why this shape

The page opens first so a private counter still asks for Face ID, and so there is one share sheet. The request is cleared if that page never opens, or it would come up on a later visit. The moment is checked again when the button is tapped, because a notification can be answered a week later or after a reset.

## Steps

1. Whether it's offered: `ShareMessage.mayOffer`, never for private or tender counters — `Sinced2/Services/ShareMessage.swift:28`; buttons on the note, `bigDayKind` — `Sinced2/Services/NotificationActions.swift:107`.
2. On Home, `MilestoneSpotlight` shows it beside the tip line — `Sinced2/Views/MilestoneSpotlight.swift:117`; `shareFromCelebration` — `Sinced2/ViewModels/EventViewModel.swift:470`.
3. `openToShare` opens the page and leaves the request — `Sinced2/ViewModels/EventViewModel.swift:517`; a cancelled Face ID clears it — `Sinced2/Views/EventListView.swift:293`.
4. The page takes the request and opens `ShareSheetView` — `Sinced2/Views/EventPage/EventPageView.swift:125`.
5. `ShareMessage.text` writes the words, with `AppStoreLinks.link(for: .share)` — `Sinced2/Services/ReviewPrompter.swift:34`.

## If you change this

- **Hits:** the message → `ShareMessageTests`; a campaign token → its history in App Store Connect starts over; `EventCategorizer.isTender` → who gets the button, the tip line and the quiet milestone.
- **Does not hit:** "Share the card" on a counter's own page, which works for every counter; the update and review links, which stay plain.

## Surfaces

| Surface | Role |
|---|---|
| Home, milestone notification | trigger |
| share sheet | output |

## See

- Objects: [counter](../objects/data/counter.md), [notifications](../objects/extensions/notifications.md), [analytics](../objects/services/analytics.md)
- Source: [ShareMessage.swift](../../Sinced2/Services/ShareMessage.swift)
