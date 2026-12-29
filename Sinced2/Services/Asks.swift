//
//  Asks.swift
//  Sinced2
//
//  Sinced asks for things in six places: the widget card on Home, the update
//  card there, the widget notification, the reminder offer, the App Store
//  review and the tip sheet.
//  Together they get one ask a week. Each keeps its own rules about whether
//  it's worth asking; this file only decides whose turn it is.
//
//  The tip jar in Settings isn't an ask: people go there themselves. Nor are
//  the quiet tip lines (see SupportPrompter), which only open when tapped.
//  "What's new" and an important update aren't asks either, and come first.
//
//  Everything is stored on this device only.
//

import SwiftUI

/// The one clock every ask shares
struct AskBudget {
    enum Kind: String {
        case widgetCard = "widget_card"
        case widgetNotification = "widget_notification"
        case reminderOffer = "reminder_offer"
        case review
        case tip
        case update
    }

    static let week: TimeInterval = 7 * 24 * 3600
    static let shared = AskBudget(defaults: .standard)

    private static let lastAskKey = "asks.lastAskAt"
    /// Where the review and tip asks kept their dates before they shared a
    /// clock, so someone asked just before updating isn't asked again
    private static let olderKeys = ["reviewPrompter.lastPromptAt", "supportPrompter.lastAskAt"]

    let defaults: UserDefaults

    var lastAskAt: Date? {
        ([Self.lastAskKey] + Self.olderKeys)
            .compactMap { defaults.object(forKey: $0) as? Date }
            .max()
    }

    /// The earliest the next ask may come
    func nextAllowed(now: Date = Date()) -> Date {
        // A date in the future means the phone's clock was moved back; ignore it
        guard let last = lastAskAt, last <= now else { return now }
        return max(now, last.addingTimeInterval(Self.week))
    }

    func isOpen(now: Date = Date()) -> Bool {
        nextAllowed(now: now) <= now
    }

    func record(_ kind: Kind, at date: Date = Date()) {
        // A notification is noticed late, so it may be older than the last ask
        if let last = defaults.object(forKey: Self.lastAskKey) as? Date, last > date, last <= Date() { return }
        defaults.set(date, forKey: Self.lastAskKey)
        // A widget notification waiting to go out moves to a later week
        if kind != .widgetNotification { WidgetNudge.sync(hasEvents: true) }
    }
}

/// Picks at most one ask when the app is opened
@MainActor
final class Asks {
    static let shared = Asks()

    /// Set by the tab view: asks only appear over Home
    var homeVisible = true
    /// This visit began with a widget, notification or link: they came to do something
    private var arrivedWithPurpose = false
    private var pendingCheck: Task<Void, Never>?

    private init() {}

    func noteBackground() {
        arrivedWithPurpose = false
        pendingCheck?.cancel()
    }

    /// Opened from a widget, notification or link
    func noteArrivedWithPurpose() {
        arrivedWithPurpose = true
    }

    /// Call when the app comes to the foreground, after milestones are checked
    func consider(viewModel: EventViewModel) {
        pendingCheck?.cancel()
        pendingCheck = Task { [weak self, weak viewModel] in
            // Let Home settle, and let any milestone claim the screen first
            try? await Task.sleep(for: .seconds(1.5))
            guard let self, let viewModel else { return }
            let isClear = { !Task.isCancelled && self.isClear(viewModel) }

            #if DEBUG
            let arguments = ProcessInfo.processInfo.arguments
            // -SincedDemoReminderOffer and -SincedDemoSupportAsk show those sheets now
            if arguments.contains("-SincedDemoReminderOffer") {
                if isClear() { ReminderOffer.shared.showDemo(viewModel: viewModel) }
                return
            }
            if arguments.contains("-SincedDemoSupportAsk") || arguments.contains("-SincedDemoWidgetAsk") {
                if isClear() { SupportPrompter.shared.showDemo(viewModel: viewModel) }
                return
            }
            if EventViewModel.screenshotMode { return }
            #endif

            if isClear(), UpdateCheck.shared.showImportantIfDue() { return }
            if isClear(), WhatsNew.shared.showIfDue() { return }

            WidgetNudge.recordIfDelivered()
            let mayAsk = { isClear() && AskBudget.shared.isOpen() }
            guard mayAsk() else { return }

            // What helps them comes before what helps Sinced
            if await ReminderOffer.shared.showIfDue(viewModel: viewModel, mayAsk: mayAsk) { return }
            if ReviewPrompter.askIfDue(events: viewModel.events, mayAsk: mayAsk) { return }
            _ = await SupportPrompter.shared.showIfDue(viewModel: viewModel, mayAsk: mayAsk)
        }
    }

    /// Home is on screen with nothing over it
    private func isClear(_ viewModel: EventViewModel) -> Bool {
        viewModel.hasCompletedOnboarding
            && viewModel.celebration == nil && viewModel.eventToOpen == nil
            && !AddFlow.shared.isPresented && AddFlow.shared.deleting == nil && AddFlow.shared.resetting == nil
            && homeVisible && !arrivedWithPurpose
            && !Self.somethingPresented
    }

    static var activeScene: UIWindowScene? {
        UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .first { $0.activationState == .foregroundActive }
    }

    /// A sheet or alert is up (reset, share, permission)
    static var somethingPresented: Bool {
        activeScene?.windows.first(where: \.isKeyWindow)?.rootViewController?.presentedViewController != nil
    }

    /// Closes whatever is over the tabs. The scene may still be on its way to
    /// the foreground, so this doesn't ask for an active one.
    static func dismissPresented() {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let root = scenes.flatMap(\.windows).first(where: \.isKeyWindow)?.rootViewController
        guard root?.presentedViewController != nil else { return }
        root?.dismiss(animated: true)
    }
}
