//
//  NotificationCopy.swift
//  Shared (app + widget)
//
//  The words in reminder notifications. Plain sentences, deliberately
//  neutral, so they read right whether the counter is a chore, a habit, an
//  anniversary or a breakup. Some lines use the person's name; none use
//  emoji or exclamation marks.
//

import Foundation

struct NotificationCopy {
    let title: String
    let body: String

    /// Words for one reminder about `event`, delivered at `fireDate`.
    /// The same event and day always get the same line, so rebuilding the
    /// schedule never reshuffles reminders that are already queued.
    static func make(for event: SinceEvent, firingAt fireDate: Date, userName: String) -> NotificationCopy {
        let days = max(0, Int(fireDate.timeIntervalSince(event.startedAt) / 86400))
        let name = firstName(from: userName)
        let fill = Filler(
            name: name ?? "",
            // A private counter is never named on the Lock Screen
            event: event.isPrivate ? event.publicTitleInSentence : event.title.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(),
            days: days
        )
        let seed = stableHash(event.id.uuidString)
        let dayNumber = Calendar.current.ordinality(of: .day, in: .era, for: fireDate) ?? 0

        if let milestone = milestoneLines(for: days) {
            // Use the name on milestones only some of the time too
            let useName = name != nil && (seed &+ UInt64(days)) % 2 == 0
            return fill(useName ? milestone.named : milestone.plain)
        }

        // Each event walks through its own shuffled order of lines, one per day,
        // so the same event never repeats a line until it has used them all
        var pool = name == nil ? lines.filter { !$0.usesName } : lines
        // "your private counter was 16 days ago" reads oddly: keep to "since …"
        if event.isPrivate { pool = pool.filter { !$0.body.contains("{event}") || $0.body.lowercased().contains("since {event}") } }
        let order = shuffledIndices(count: pool.count, seed: seed)
        return fill(pool[order[dayNumber % order.count]])
    }

    // MARK: - Lines

    /// {name}, {count} ("16 days"), {day} ("16") and {event} are filled in
    private struct Line {
        let title: String
        let body: String
        /// The line starts with the event, so its first letter is capitalised
        var capitalizeEvent = false
        var usesName: Bool { title.contains("{name}") || body.contains("{name}") }

        init(_ title: String, _ body: String, capitalizeEvent: Bool = false) {
            self.title = title
            self.body = body
            self.capitalizeEvent = capitalizeEvent
        }
    }

    private static let lines: [Line] = [
        // No name
        Line("{count}", "Since {event}."),
        Line("Still counting", "{count} since {event}."),
        Line("Day {day}", "Since {event}."),
        Line("Quick update", "{count} since {event}."),
        Line("{count} and counting", "Since {event}."),
        Line("A small number check", "It’s day {day} since {event}."),
        Line("For the record", "{event} was {count} ago.", capitalizeEvent: true),
        Line("{count} so far", "Since {event}. Carry on."),

        // With the name
        Line("{name}, it’s been {count}", "Since {event}."),
        Line("Still counting, {name}", "{count} since {event}."),
        Line("Day {day}, {name}", "Since {event}."),
        Line("Quick update, {name}", "{count} since {event}."),
    ]

    private static func milestoneLines(for days: Int) -> (plain: Line, named: Line)? {
        switch days {
        case 0:
            return (Line("Day one", "The count for {event} has started."),
                    Line("Day one, {name}", "The count for {event} has started."))
        case 7:
            return (Line("One week", "7 days since {event}."),
                    Line("One week, {name}", "7 days since {event}."))
        case 30:
            return (Line("30 days", "A whole month since {event}."),
                    Line("30 days, {name}", "A whole month since {event}."))
        case 100:
            return (Line("100 days", "Triple digits since {event}."),
                    Line("100 days, {name}", "Triple digits since {event}."))
        case let d where d >= 365 && d % 365 == 0:
            let years = d / 365
            let span = years == 1 ? "a year" : "\(years) years"
            return (Line("It’s been \(span)", "{count} since {event}."),
                    Line("{name}, it’s been \(span)", "{count} since {event}."))
        default:
            return nil
        }
    }

    // MARK: - Helpers

    private struct Filler {
        let name: String
        let event: String
        let days: Int

        func callAsFunction(_ line: Line) -> NotificationCopy {
            NotificationCopy(title: fill(line.title, capitalizeEvent: false), body: fill(line.body, capitalizeEvent: line.capitalizeEvent))
        }

        private func fill(_ text: String, capitalizeEvent: Bool) -> String {
            let event = capitalizeEvent ? self.event.prefix(1).uppercased() + self.event.dropFirst() : self.event
            return text.replacingOccurrences(of: "{name}", with: name)
                .replacingOccurrences(of: "{count}", with: "\(days) \(days == 1 ? "day" : "days")")
                .replacingOccurrences(of: "{day}", with: "\(days)")
                .replacingOccurrences(of: "{event}", with: event)
        }
    }

    /// First word of the stored name, capitalised; nil if no name is set
    private static func firstName(from userName: String) -> String? {
        let first = userName
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .split(separator: " ")
            .first
            .map { $0.prefix(1).uppercased() + $0.dropFirst() }
        return first?.isEmpty == false ? first : nil
    }

    /// FNV-1a: stable across launches, unlike Swift's Hasher
    private static func stableHash(_ string: String) -> UInt64 {
        var hash: UInt64 = 0xcbf29ce484222325
        for byte in string.utf8 {
            hash ^= UInt64(byte)
            hash = hash &* 0x100000001b3
        }
        return hash
    }

    /// The same shuffle every time for a given seed
    private static func shuffledIndices(count: Int, seed: UInt64) -> [Int] {
        var generator = SplitMix64(state: seed)
        return Array(0..<count).shuffled(using: &generator)
    }

    private struct SplitMix64: RandomNumberGenerator {
        var state: UInt64

        mutating func next() -> UInt64 {
            state &+= 0x9e3779b97f4a7c15
            var z = state
            z = (z ^ (z >> 30)) &* 0xbf58476d1ce4e5b9
            z = (z ^ (z >> 27)) &* 0x94d049bb133111eb
            return z ^ (z >> 31)
        }
    }
}
