//
//  ShareMessage.swift
//  Sinced2
//
//  The words that go out with a shared card: the streak, the event, and a
//  link to Sinced. Short enough to read in a chat bubble, written in the
//  first person because the person sharing is the one saying it.
//

import UIKit
import LinkPresentation

enum ShareMessage {
    /// What a milestone or goal share is celebrating
    enum Moment: Equatable {
        case milestone(days: Int)
        case goal(days: Int)

        var days: Int {
            switch self {
            case let .milestone(days), let .goal(days): return days
            }
        }
    }

    /// Whether a big day may offer to share this counter. Never a private one,
    /// and never one about a loss. Sharing from its own page is always there.
    static func mayOffer(_ event: SinceEvent) -> Bool {
        !event.isPrivate && !EventCategorizer.isTender(event.title)
    }

    /// What "Share it" on a big day celebrates. Nil, for the plain sentence, if
    /// that day isn't fresh anymore: a note answered a week later, or after a reset.
    static func moment(days: Int, isGoal: Bool, for event: SinceEvent, at date: Date = Date()) -> Moment? {
        guard days > 0, mayOffer(event) else { return nil }
        let since = date.timeIntervalSince(event.startedAt.addingTimeInterval(Double(days) * 86400))
        guard (0...MilestoneLedger.freshFor).contains(since) else { return nil }
        return isGoal ? .goal(days: days) : .milestone(days: days)
    }

    /// e.g. "62 days since “No sugar”. Counting mine with Sinced:
    /// https://apps.apple.com/app/id6799975298"
    static func text(for event: SinceEvent, moment: Moment? = nil, at date: Date = Date()) -> String {
        let title = "“\(event.title.trimmingCharacters(in: .whitespacesAndNewlines))”"
        let line: String
        switch moment {
        case let .goal(days):
            line = "Reached my \(Milestones.goalAdjective(days)) goal: \(title)."
        case let .milestone(days):
            line = "Just hit \(Milestones.label(days)) since \(title)."
        case nil:
            line = "\(streak(for: event, at: date)) since \(title)."
        }
        return "\(line)\nCounting mine with Sinced: \(AppStoreLinks.link(for: .share).absoluteString)"
    }

    /// The streak in the unit the card shows: "62 days", "5 hours", "3 months"
    static func streak(for event: SinceEvent, at date: Date = Date()) -> String {
        let (count, word) = Self.count(for: event, at: date)
        return "\(count) \(word)"
    }

    /// The same number and word the share cards draw
    static func count(for event: SinceEvent, at date: Date = Date()) -> (count: Int, word: String) {
        let elapsed = max(0, date.timeIntervalSince(event.startedAt))
        var (count, unit) = (event.count(at: date), String(event.widgetTimeUnit.rawValue.lowercased().dropLast()))
        // "0 months since…" reads oddly; fall back to days, hours or minutes
        if count == 0 {
            let hours = Int(elapsed / 3600)
            if hours >= 24 { (count, unit) = (hours / 24, "day") }
            else if hours > 0 { (count, unit) = (hours, "hour") }
            else { (count, unit) = (max(1, Int(elapsed / 60)), "minute") }
        }
        return (count, count == 1 ? unit : unit + "s")
    }
}

/// "Share it" was tapped on a big day, or "Share the card" on the counter's
/// page: which counter's cards to open, and what they celebrate
struct ShareRequest: Identifiable, Equatable {
    let eventID: UUID
    var moment: ShareMessage.Moment?
    var id: UUID { eventID }
}

/// The message as a share item. Messages, WhatsApp and Mail get the full
/// text; the link preview in the share sheet's header shows the event name.
final class ShareMessageItem: NSObject, UIActivityItemSource {
    private let message: String
    private let subject: String
    private let image: UIImage

    init(message: String, subject: String, image: UIImage) {
        self.message = message
        self.subject = subject
        self.image = image
    }

    func activityViewControllerPlaceholderItem(_ activityViewController: UIActivityViewController) -> Any {
        message
    }

    func activityViewController(_ activityViewController: UIActivityViewController, itemForActivityType activityType: UIActivity.ActivityType?) -> Any? {
        message
    }

    func activityViewController(_ activityViewController: UIActivityViewController, subjectForActivityType activityType: UIActivity.ActivityType?) -> String {
        subject
    }

    /// The card and the event name at the top of the share sheet
    func activityViewControllerLinkMetadata(_ activityViewController: UIActivityViewController) -> LPLinkMetadata? {
        let metadata = LPLinkMetadata()
        metadata.title = subject
        metadata.imageProvider = NSItemProvider(object: image)
        return metadata
    }
}
