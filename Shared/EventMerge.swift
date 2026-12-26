//
//  EventMerge.swift
//  Shared (app + widget)
//
//  When the same counter changed in two places (two iPhones, or a phone
//  and a restored copy), keep both sides' resets instead of picking one.
//

import Foundation

enum EventMerge {
    /// Merge two versions of the same counter. `local` is the one changed on
    /// this phone most recently, so its name, goal, look and reminders win.
    /// Resets from both are kept, except ones either side has undone, and the
    /// run starts at the newest reset.
    static func merge(local: SinceEvent, remote: SinceEvent) -> SinceEvent {
        var local = local, remote = remote
        let undone = Set((local.undoneResets ?? []) + (remote.undoneResets ?? []))
        for id in undone {
            local.undoReset(id)
            remote.undoReset(id)
        }
        var merged = local
        // Sorted, so both phones end up with the same counter
        merged.undoneResets = undone.isEmpty ? nil : undone.sorted { $0.uuidString < $1.uuidString }

        var resets: [UUID: Reset] = [:]
        for reset in remote.history { resets[reset.id] = reset }
        for reset in local.history { resets[reset.id] = reset }
        merged.history = resets.values.sorted { $0.at > $1.at }

        // A reset only the other side has, newer than any here, means the
        // other side's run is the current one
        let localIDs = Set(local.history.map(\.id))
        let newestLocal = local.history.map(\.at).max() ?? .distantPast
        if let newestRemote = remote.history.max(by: { $0.at < $1.at }),
           !localIDs.contains(newestRemote.id),
           newestRemote.at > newestLocal {
            merged.startedAt = remote.startedAt
        }

        if merged.imageData == nil, local.cardTheme == .custom {
            merged.imageData = remote.imageData
        }
        return merged
    }

    /// Bring `incoming` counters into `local`: new ones are added at the end,
    /// ones already here are merged. Nothing here is ever removed.
    static func merge(local: [SinceEvent], incoming: [SinceEvent]) -> (events: [SinceEvent], added: Int, updated: Int) {
        var events = local
        var added = 0
        var updated = 0
        for other in incoming {
            if let index = events.firstIndex(where: { $0.id == other.id }) {
                let merged = merge(local: events[index], remote: other)
                if merged != events[index] {
                    events[index] = merged
                    updated += 1
                }
            } else {
                events.append(other)
                added += 1
            }
        }
        return (events, added, updated)
    }
}
