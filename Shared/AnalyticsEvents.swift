//
//  AnalyticsEvents.swift
//  Shared (app + widget)
//
//  What's said about an event in analytics: its category and shape, never
//  its name unless the person has said that's fine.
//

import Foundation

extension Analytics {
    /// Properties describing an event (a counter), for any analytics event about it
    static func describe(_ event: SinceEvent, at now: Date = Date()) -> [String: Any?] {
        let category = EventCategorizer.categorize(event.title)
        let days = max(0, Int(now.timeIntervalSince(event.startedAt) / 86400))
        let runs = event.history.compactMap { reset -> Int? in
            guard let start = reset.previousStart else { return nil }
            return max(0, Int(reset.at.timeIntervalSince(start) / 86400))
        }
        var props: [String: Any?] = [
            "category": category.category,
            "intent": category.intent,
            "title_language": category.language,
            "title_length": event.title.count,
            "days_elapsed": days,
            "goal_days": event.goalDays,
            "goal_reached": event.goalDays.map { days >= $0 },
            "reset_count": event.history.count,
            "best_run_days": max(days, runs.max() ?? 0),
            "theme": event.cardTheme.rawValue.lowercased(),
            "card_style": event.cardStyle.rawValue,
            "has_photo": event.imageData != nil,
            "reminder_enabled": event.reminderSettings.isEnabled,
            "reminder_type": event.reminderSettings.isEnabled ? event.reminderSettings.reminderType.rawValue.lowercased() : nil,
            "is_archived": event.isArchived,
            "is_private": event.isPrivate,
        ]
        // A private counter's name is never sent, even with name sharing on
        if sharesEventNames, !event.isPrivate { props["title"] = scrubbed(event.title) }
        return props
    }

    /// Takes out anything that could reach a person: emails, phone and other long numbers, links
    static func scrubbed(_ title: String) -> String {
        var text = title
        let patterns = ["[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}", "https?://\\S+", "www\\.\\S+", "\\+?\\d[\\d \\-]{5,}\\d"]
        for pattern in patterns {
            text = text.replacingOccurrences(of: pattern, with: "…", options: [.regularExpression, .caseInsensitive])
        }
        return String(text.prefix(60))
    }

    /// Merge extra properties over an event's description
    static func track(_ name: String, event: SinceEvent, _ extra: [String: Any?] = [:]) {
        track(name, describe(event).merging(extra) { _, new in new })
    }
}
