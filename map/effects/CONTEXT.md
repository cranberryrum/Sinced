# Change impact: open these cards before you change X

A catalog, not a copy: the card owns the waterfall, including what a change does **not** hit. If this table and a card disagree, fix the card, then this row.

## Inside the repo

| If you are changing | Open first | Then |
|---|---|---|
| a field on `SinceEvent` or `Reset` | [counter](../objects/data/counter.md) | [icloud-sync](../processes/icloud-sync.md), [widgets](../objects/extensions/widgets.md) |
| anything in `Shared/` | the card for that file; remember it builds into **both** app and widget | [events-file](../objects/data/events-file.md) |
| `EventsFile`, either `StorageManager.swift`, the App Group ID | [events-file](../objects/data/events-file.md) | [save-and-load](../processes/save-and-load.md), [app-group-settings](../objects/data/app-group-settings.md) |
| reset, undo, widget/control buttons, Siri phrases | [app-intents](../objects/extensions/app-intents.md) | [reset-a-counter](../processes/reset-a-counter.md), [notifications](../objects/extensions/notifications.md) |
| a widget, its `kind`, its config intent, `sinced://` links | [widgets](../objects/extensions/widgets.md) | [elapsed-time](../objects/services/elapsed-time.md) |
| how "days / months / years" are counted | [elapsed-time](../objects/services/elapsed-time.md) | — |
| reminders or milestone notifications | [notifications](../objects/extensions/notifications.md) | [app-intents](../objects/extensions/app-intents.md) |
| the share message, "Share it", App Store links | [share-a-milestone](../processes/share-a-milestone.md) | [analytics](../objects/services/analytics.md) |
| iCloud sync, the `Counter` record | [cloud-record](../objects/data/cloud-record.md) | [icloud-sync](../processes/icloud-sync.md) |
| an analytics event or property | [analytics](../objects/services/analytics.md) | [analytics-send](../processes/analytics-send.md) |
| the feature-request list, either `ideas.json` | [idea-board](../objects/services/idea-board.md) | — |
| update notices, "What's new", `app-update.json` | [update-check](../objects/services/update-check.md) | [analytics](../objects/services/analytics.md) |

## Outside the repo, pointing in

Nothing in the code names these, so a change breaks them silently.

| Outside consumer | Depends on | Card |
|---|---|---|
| every installed app | root `ideas.json` on GitHub `cranberryrum/Sinced` branch `main` | [idea-board](../objects/services/idea-board.md) |
| every installed app from 2.2 | root `app-update.json` on GitHub `cranberryrum/Sinced` branch `main` | [update-check](../objects/services/update-check.md) |
| CloudKit Production schema (deployed by hand) | record type `Counter`, its fields, zone `Sinced` | [cloud-record](../objects/data/cloud-record.md) |
| PostHog project 792146: dashboard, insights, "Keep country only" transform | event and property names | [analytics](../objects/services/analytics.md) |
| widgets people already placed | widget `kind` strings and config-intent parameters | [widgets](../objects/extensions/widgets.md) |
| users' Shortcuts and Siri phrases | intent type names and parameters | [app-intents](../objects/extensions/app-intents.md) |
| Framer site (pasted by hand) | `website/*.tsx` | none: copy by hand after editing |
| App Store Connect campaigns | the tokens in `AppStoreLinks.Campaign` | [share-a-milestone](../processes/share-a-milestone.md) |
| App Store privacy label, `PRIVACY.md` | what analytics collects | [analytics](../objects/services/analytics.md) |
