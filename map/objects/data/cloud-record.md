---
type: object
cluster: data
universe: live
status: verified
verified: 2026-12-06 @ 888d364
entity: Sinced2/Services/CloudSync.swift
description: the CloudKit Counter record, one per counter, in the person's private iCloud
---

# Cloud record

A CloudKit record of type `Counter` in zone `Sinced` of container `iCloud.com.kolteaditya.Sinced2`; the record name is the counter's `id`.

## Why this shape

The whole counter (minus its photo) travels as one JSON `payload`, so adding a counter field needs no CloudKit schema change. The photo goes as a `CKAsset`. `schema: 1` leaves room for a future format.

## Shape

- Container, type, zone — `Sinced2/Services/CloudSync.swift:26`
- Fields `payload`, `position`, `schema`, `image` — `Sinced2/Services/CloudSync.swift:158`
- Local sync state (app only): Application Support `CloudSync/engine-state.json` and `meta.json` — `Sinced2/Services/CloudSync.swift:432`

## Connected to

- **owns:** nothing local; mirrors [counter](counter.md)
- **owned-by:** the app only (the widget never talks to iCloud)
- **joins:** [events-file](events-file.md); merge rules in `Shared/EventMerge.swift:15`
- **looks-like-but-is-not:** an iCloud Drive file; this is CloudKit

## If you change this

- **Hits:** record type, field names or zone → the CloudKit **Production** schema (outside the repo, deployed by hand) and every installed build already syncing; the payload encoding → older builds must still decode it (the counter decoder is tolerant, keep it so); the container ID → `Sinced2/Sinced2.entitlements`.
- **Does not hit:** the widget; `events.json` format on disk.

## Surfaces

| Surface | Role |
|---|---|
| app (`CloudSync`) | reads, writes |
| CloudKit Dashboard | schema owner, outside the repo |

## See

- Source: [CloudSync.swift](../../../Sinced2/Services/CloudSync.swift)
- Process: [icloud-sync](../../processes/icloud-sync.md)
