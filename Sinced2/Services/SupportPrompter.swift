//
//  SupportPrompter.swift
//  Sinced2
//
//  Now and then, asks for a tip in a bottom sheet, always tied to a real
//  moment: a milestone of a week or more, a goal reached, a shared card, or
//  a week with a widget. The moment is remembered, and the ask comes on the
//  *next* app open, so it never piles on top of the celebration itself.
//
//  Rules, all of which must hold:
//  - Sinced first seen 7+ days ago and opened 5+ times
//  - Never tipped, never tapped "Don't ask again"
//  - At most 6 asks ever, at least 20 days apart (6 asks over ~120 days)
//  - No reset in the last 48 hours
//  - Its turn, on a clear Home screen: one ask of any kind a week (see Asks)
//
//  There are also two quiet tip lines, which open the same sheet only when
//  tapped: under a goal or a milestone of 30 days or more, and in the app icon
//  sheet once an icon is picked. A line isn't an ask, so it doesn't use up the
//  week, but it never shows to someone who tipped, opted out or just reset. A
//  milestone that had a line isn't asked about again on the next open.
//
//  Never about a loss, a breakup or the like (EventCategorizer.isTender).
//
//  Everything is stored on this device only.
//

import Combine
import SwiftUI

@MainActor
final class SupportPrompter: ObservableObject {
    static let shared = SupportPrompter()

    /// What the ask is about; shapes its headline
    struct Moment: Codable, Equatable {
        enum Kind: String, Codable { case milestone, goal, share, widget, icon }
        let kind: Kind
        let title: String
        let days: Int
        let recordedAt: Date
    }

    struct Ask: Identifiable {
        let id = UUID()
        let moment: Moment
        /// By itself, or from one of the tip lines
        var source: TipJar.Thanks.Source = .prompt
    }

    /// The ask on screen
    @Published var ask: Ask?
    /// The thank-you after tipping from the ask, shown once the ask has closed
    @Published var thanks: TipJar.Thanks?

    private var queuedThanks: TipJar.Thanks?
    /// When this visit to the app began (came from the background)
    private var sessionStart = Date()

    static let maxAsks = 6
    private static let minimumGap: TimeInterval = 20 * 24 * 3600
    private static let minimumAge: TimeInterval = 7 * 24 * 3600
    private static let minimumLaunches = 5
    private static let quietAfterReset: TimeInterval = 48 * 3600
    private static let momentShelfLife: TimeInterval = 10 * 24 * 3600
    private static let milestoneMinimum = 7
    /// Milestones from here on are big enough for a tip line there and then
    private static let lineMinimum = 30
    private nonisolated static let widgetWeek: TimeInterval = 7 * 24 * 3600

    private enum Key {
        static let firstSeen = "supportPrompter.firstSeen"
        static let askCount = "supportPrompter.askCount"
        static let lastAsk = "supportPrompter.lastAskAt"
        static let optedOut = "supportPrompter.optedOut"
        static let moment = "supportPrompter.pendingMoment"
        static let widgetAsked = "supportPrompter.widgetAsked"
    }

    private var defaults: UserDefaults { .standard }

    private init() {
        if defaults.object(forKey: Key.firstSeen) == nil {
            defaults.set(Date(), forKey: Key.firstSeen)
        }
    }

    // MARK: - Moments

    /// A milestone moment just closed
    func noteCelebration(_ celebration: MilestoneCelebration, event: SinceEvent?) {
        let hadLine = celebrationHadLine
        celebrationHadLine = false
        // Its title may be hidden, so look at the counter's own
        guard !hadLine, !EventCategorizer.isTender(event?.title ?? celebration.title) else { return }
        guard celebration.isGoal || celebration.days >= Self.milestoneMinimum else { return }
        remember(Self.moment(for: celebration))
    }

    private static func moment(for celebration: MilestoneCelebration) -> Moment {
        Moment(kind: celebration.isGoal ? .goal : .milestone, title: celebration.title,
               days: celebration.days, recordedAt: Date())
    }

    /// A card was shared or saved
    func noteShare(_ event: SinceEvent) {
        guard !EventCategorizer.isTender(event.title) else { return }
        // A milestone is the better reason; don't replace one
        if let existing = pendingMoment, existing.kind != .share { return }
        remember(Moment(kind: .share, title: event.publicTitle, days: 0, recordedAt: Date()))
    }

    private func remember(_ moment: Moment) {
        guard let data = try? JSONEncoder().encode(moment) else { return }
        defaults.set(data, forKey: Key.moment)
    }

    private var pendingMoment: Moment? {
        guard let data = defaults.data(forKey: Key.moment) else { return nil }
        let moment = try? JSONDecoder().decode(Moment.self, from: data)
        // Up to 2.1 a moment about a loss could be saved here
        return moment.flatMap { EventCategorizer.isTender($0.title) ? nil : $0 }
    }

    /// A week or more with a widget: a moment of its own, asked about once
    nonisolated static func hasWidgetWeek(since: Date?, asked: Bool, now: Date = Date()) -> Bool {
        guard let since, !asked else { return false }
        return now.timeIntervalSince(since) >= widgetWeek
    }

    /// What to ask about on this visit, if anything
    private func currentMoment(events: [SinceEvent], now: Date = Date()) -> Moment? {
        if let moment = pendingMoment, moment.recordedAt < sessionStart,
           now.timeIntervalSince(moment.recordedAt) < Self.momentShelfLife { return moment }
        // Not about one counter, but not for someone who only counts losses either
        guard WidgetStatus.shared.hasWidget == true,
              Self.hasWidgetWeek(since: WidgetStatus.widgetSince, asked: defaults.bool(forKey: Key.widgetAsked), now: now),
              events.contains(where: { !EventCategorizer.isTender($0.title) }) else { return nil }
        return Moment(kind: .widget, title: "", days: 0, recordedAt: now)
    }

    // MARK: - Tip lines

    /// The celebration on screen showed a line, so it won't be asked about later
    private var celebrationHadLine = false

    /// Whether a quiet line may show at all
    private func mayShowLine(events: [SinceEvent]) -> Bool {
        TipJar.shared.loadState == .loaded && !TipJar.shared.hasTipped
            && !hasOptedOut && !Self.recentlyReset(events)
    }

    /// Big enough for a line, and nothing sad
    static func deservesLine(days: Int, isGoal: Bool, title: String) -> Bool {
        (isGoal || days >= lineMinimum) && !EventCategorizer.isTender(title)
    }

    /// Asked once the count has landed. True means the line is now showing.
    func showsLine(for celebration: MilestoneCelebration, events: [SinceEvent]) -> Bool {
        let title = events.first { $0.id == celebration.eventID }?.title ?? celebration.title
        guard Self.deservesLine(days: celebration.days, isGoal: celebration.isGoal, title: title),
              mayShowLine(events: events) else { return false }
        celebrationHadLine = true
        Analytics.track("tip_line_shown", ["place": TipJar.Thanks.Source.milestone.rawValue, "milestone_days": celebration.days])
        return true
    }

    /// An icon was just picked. True means the line is now showing.
    func showsIconLine(events: [SinceEvent]) -> Bool {
        guard mayShowLine(events: events) else { return false }
        Analytics.track("tip_line_shown", ["place": TipJar.Thanks.Source.appIcon.rawValue])
        return true
    }

    /// The line under a milestone was tapped; Home shows the sheet
    func openLine(for celebration: MilestoneCelebration) {
        ask = lineAsk(Self.moment(for: celebration), from: .milestone)
    }

    /// The line in the app icon sheet was tapped; that sheet shows this one
    func iconAsk() -> Ask {
        lineAsk(Moment(kind: .icon, title: "", days: 0, recordedAt: Date()), from: .appIcon)
    }

    private func lineAsk(_ moment: Moment, from source: TipJar.Thanks.Source) -> Ask {
        Analytics.track("tip_line_tapped", ["place": source.rawValue])
        return Ask(moment: moment, source: source)
    }

    // MARK: - Visits

    func noteBackground() {
        sessionStart = Date()
    }

    // MARK: - Asking

    /// Shows the sheet if it's due and `mayAsk` still says yes
    func showIfDue(viewModel: EventViewModel, mayAsk: () -> Bool) async -> Bool {
        guard isEligible(events: viewModel.events) else { return false }
        await TipJar.shared.loadProducts()
        // Loading takes a moment, so look again before showing
        guard TipJar.shared.loadState == .loaded, isEligible(events: viewModel.events), mayAsk(),
              let moment = currentMoment(events: viewModel.events) else { return false }
        ask = Ask(moment: moment)
        return true
    }

    #if DEBUG
    func debugShow(_ kind: Moment.Kind, title: String) {
        ask = Ask(moment: Moment(kind: kind, title: title, days: 30, recordedAt: .distantPast))
    }

    func showDemo(viewModel: EventViewModel) {
        guard ask == nil else { return }
        let title = viewModel.events.first?.title ?? "No sugar"
        Task {
            await TipJar.shared.loadProducts()
            let forWidget = ProcessInfo.processInfo.arguments.contains("-SincedDemoWidgetAsk")
            ask = Ask(moment: Moment(kind: forWidget ? .widget : .milestone, title: title, days: 30, recordedAt: .distantPast))
        }
    }
    #endif

    private func isEligible(events: [SinceEvent]) -> Bool {
        let now = Date()
        guard currentMoment(events: events, now: now) != nil else { return false }

        guard !TipJar.shared.hasTipped, !hasOptedOut else { return false }

        let firstSeen = defaults.object(forKey: Key.firstSeen) as? Date ?? now
        guard now.timeIntervalSince(firstSeen) >= Self.minimumAge,
              ReviewPrompter.launchCount >= Self.minimumLaunches else { return false }

        guard defaults.integer(forKey: Key.askCount) < Self.maxAsks else { return false }
        if let last = defaults.object(forKey: Key.lastAsk) as? Date,
           now.timeIntervalSince(last) < Self.minimumGap { return false }

        return !Self.recentlyReset(events, now: now)
    }

    private static func recentlyReset(_ events: [SinceEvent], now: Date = Date()) -> Bool {
        events.contains { event in
            event.history.contains { now.timeIntervalSince($0.at) < quietAfterReset }
        }
    }

    // MARK: - From the sheet

    /// The sheet appeared: count the ask and use up its moment. Opened from
    /// a tip line it was their idea, so it doesn't count, but it does mean no
    /// other ask this week.
    func recordAsk(_ ask: Ask) {
        AskBudget.shared.record(.tip)
        guard ask.source == .prompt else { return }
        Analytics.track("support_ask_shown", [
            "ask_number": defaults.integer(forKey: Key.askCount) + 1,
            "moment": ask.moment.kind.rawValue,
        ])
        defaults.set(defaults.integer(forKey: Key.askCount) + 1, forKey: Key.askCount)
        defaults.set(Date(), forKey: Key.lastAsk)
        if ask.moment.kind == .widget {
            defaults.set(true, forKey: Key.widgetAsked)
        } else {
            defaults.removeObject(forKey: Key.moment)
        }
    }

    var hasOptedOut: Bool { defaults.bool(forKey: Key.optedOut) }

    func optOut(from ask: Ask) {
        Analytics.track("support_ask_opted_out", ["source": ask.source.rawValue, "moment": ask.moment.kind.rawValue])
        defaults.set(true, forKey: Key.optedOut)
    }

    /// A tip went through from the ask: thank them once the ask has closed
    func queueThanks(_ thanks: TipJar.Thanks) {
        queuedThanks = thanks
    }

    func askDidClose() {
        guard let queued = queuedThanks else { return }
        queuedThanks = nil
        thanks = queued
    }
}
