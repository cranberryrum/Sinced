//
//  StreakText.swift
//  Sinced2
//

import Foundation

/// How long a run lasted, in the words that matter for a streak: whole days
/// once it's at least a day ("62 days", not "2 months")
enum StreakText {
    static func text(for interval: TimeInterval) -> String {
        let days = Int(interval / 86400)
        guard days >= 1 else { return SincedDurationText.text(for: interval) }
        return "\(days) \(days == 1 ? "day" : "days")"
    }
}
