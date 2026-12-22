---
type: process
status: verified
verified: 2026-12-06 @ 888d364
consumes: [../objects/data/events-file.md]
produces: [../objects/data/cloud-record.md, ../objects/data/events-file.md]
description: CKSyncEngine sync of counters between events.json and the person's private CloudKit zone
---

# icloud-sync

Counters go up to and come down from the person's private iCloud, matched by counter `id`.

## Input → Movement → Output

Input: `events.json` and the last-synced fingerprints. Movement: changed counters are queued as record saves, removed ones as deletes; fetched records are merged in and saved with `fromCloud: true`. Output: matching CloudKit records and a matching local file.

## Why this shape

Comparing fingerprints of the file, rather than hooking every edit, is what lets widget and Siri resets sync too. A missing or unreadable file is never taken as "no counters", so a locked phone cannot delete the cloud copy.

## Steps

1. Start at launch; on each activation note local changes and fetch — `Sinced2/Sinced2App.swift:31`, `Sinced2/Services/CloudSync.swift:101`.
2. `noteLocalChanges` diffs fingerprints (payload + photo + position) — `Sinced2/Services/CloudSync.swift:128`, `:396`.
3. Records built for sending — `Sinced2/Services/CloudSync.swift:158`.
4. Fetched changes merged (both sides' resets kept) and saved `fromCloud` — `Sinced2/Services/CloudSync.swift:203`, `Shared/EventMerge.swift:41`.
5. Server conflicts resolved by merge — `Sinced2/Services/CloudSync.swift:264`.

## If you change this

- **Hits:** the fingerprint inputs → every counter re-uploads once; the `fromCloud` flag → a save loop (download triggers upload); merge rules → tests at `Sinced2Tests/Sinced2Tests.swift:279`.
- **Does not hit:** the widget (it never syncs itself).

## Surfaces

| Surface | Role |
|---|---|
| app | runs it |
| CloudKit (outside the repo) | stores |
| Settings → iCloud backup | turns it on/off (`cloudSync.enabled`) |

## See

- Objects: [cloud-record](../objects/data/cloud-record.md), [events-file](../objects/data/events-file.md)
- Source: [CloudSync.swift](../../Sinced2/Services/CloudSync.swift)
