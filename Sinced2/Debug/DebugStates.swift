//
//  DebugStates.swift
//  Sinced2
//
//  Puts the app into states that are hard to get back to: before and after a
//  tip, a brand-new install, iCloud full and so on. Debug builds only; none of
//  this is compiled into the App Store version, so there's no hidden menu in it.
//
//  Your own counters are never touched. Stand-in counters live in a file of
//  their own (StorageManager.standIn), which iCloud and the widgets don't read.
//  Settings such as the tip count do change, so they're copied before the first
//  change and `putBack` restores them.
//

#if DEBUG
import Combine
import StoreKit
import SwiftUI
import UserNotifications
import WidgetKit

/// A copy of the app's own settings, to put back later
struct DebugSnapshot {
    static let key = "debug.before"
    static let dateKey = "debug.beforeAt"
    /// Everything the debug page can change, directly or by what it opens
    static let prefixes = ["tipJar.", "supportPrompter.", "reviewPrompter.", "reminderOffer.", "asks.",
                           "widgetGuide.", "update.", "whatsNew.", "ideas.", "home.", "userName", "hasCompletedOnboarding"]

    let defaults: UserDefaults

    var takenAt: Date? { defaults.object(forKey: Self.dateKey) as? Date }

    private var current: [String: Any] {
        defaults.dictionaryRepresentation().filter { key, _ in Self.prefixes.contains { key.hasPrefix($0) } }
    }

    /// Only the first change takes a copy, so later ones can't replace the real state
    func takeIfNeeded(now: Date = Date()) {
        guard takenAt == nil else { return }
        defaults.set(current, forKey: Self.key)
        defaults.set(now, forKey: Self.dateKey)
    }

    func restore() {
        guard takenAt != nil, let saved = defaults.dictionary(forKey: Self.key) else { return }
        for key in current.keys { defaults.removeObject(forKey: key) }
        for (key, value) in saved { defaults.set(value, forKey: key) }
        defaults.removeObject(forKey: Self.key)
        defaults.removeObject(forKey: Self.dateKey)
    }
}

@MainActor
final class DebugStates: ObservableObject {
    static let shared = DebugStates()

    enum Counters: String, CaseIterable { case real = "Yours", none = "None", sample = "Six samples" }
    enum Widget: String, CaseIterable { case real = "Real", none = "None added", added = "Added" }

    /// Asks the tab view for Home, where most of these play
    let goHome = PassthroughSubject<Void, Never>()

    @Published private(set) var counters = Counters.real
    @Published private(set) var widget = Widget.real
    @Published private(set) var permission: UNAuthorizationStatus?
    @Published private(set) var changedAt: Date?

    private let snapshot = DebugSnapshot(defaults: .standard)
    private var defaults: UserDefaults { .standard }

    private init() { changedAt = snapshot.takenAt }

    /// Before every change
    private func willChange() {
        snapshot.takeIfNeeded()
        changedAt = snapshot.takenAt
    }

    // MARK: Tips

    func setTip(_ state: TipJar.DebugTip) {
        willChange()
        TipJar.shared.debugSet(state)
    }

    func setStore(_ store: TipJar.DebugStore) {
        willChange()
        TipJar.shared.debugSet(store)
    }

    func setOptedOut(_ on: Bool) {
        willChange()
        defaults.set(on, forKey: "supportPrompter.optedOut")
        objectWillChange.send()
    }

    // MARK: Counters

    func setCounters(_ choice: Counters, viewModel: EventViewModel) {
        willChange()
        counters = choice
        if choice != .real {
            StorageManager.standIn.saveEvents(choice == .sample ? EventViewModel.sampleEvents() : [])
        }
        StorageManager.usesStandIn = choice != .real
        withAnimation(.layout) { viewModel.loadEvents() }
        viewModel.checkOutsideResets()
        viewModel.refreshAllNotifications()
    }

    // MARK: Things iOS decides

    func setWidget(_ choice: Widget) {
        willChange()
        widget = choice
        WidgetStatus.shared.debugAnswer = choice == .real ? nil : choice == .added
        WidgetStatus.shared.refresh()
    }

    func setPermission(_ status: UNAuthorizationStatus?) {
        willChange()
        permission = status
        NotificationManager.shared.debugStatus = status
        NotificationManager.shared.checkAuthorizationStatus()
    }

    func setCloud(_ status: CloudSync.Status?) {
        willChange()
        CloudSync.shared.debugStatus = status
    }

    func setUpdate(_ choice: UpdateCheck.Pretend) {
        willChange()
        UpdateCheck.shared.debugSet(choice)
        switch choice {
        case .behind: goHome.send()
        case .important: onHome { _ = UpdateCheck.shared.showImportantIfDue() }
        case .real, .justOut: break
        }
    }

    func showWhatsNew() {
        onHome { WhatsNew.shared.isPresented = true }
    }

    // MARK: Asks

    /// Old enough, and never asked: whichever ask is next in line comes on
    /// the next open, if its own rules hold
    func makeAsksDue() {
        willChange()
        clearAsks()
        defaults.set(Date().addingTimeInterval(-30 * 86400), forKey: "supportPrompter.firstSeen")
        defaults.set(10, forKey: "reviewPrompter.launchCount")
    }

    private func clearAsks() {
        for key in defaults.dictionaryRepresentation().keys
        where ["supportPrompter.", "reviewPrompter.", "reminderOffer.", "asks.", "widgetGuide."].contains(where: key.hasPrefix) {
            defaults.removeObject(forKey: key)
        }
    }

    func clearIdeas() {
        willChange()
        defaults.removeObject(forKey: "ideas.voted")
        defaults.removeObject(forKey: "ideas.sent")
        IdeaBoard.shared.debugReload()
    }

    // MARK: Showing something now

    /// Goes to Home, lets it settle, then plays
    private func onHome(_ show: @escaping @MainActor () -> Void) {
        willChange()
        goHome.send()
        Task {
            try? await Task.sleep(for: .seconds(0.6))
            show()
        }
    }

    func showTipAsk(_ kind: SupportPrompter.Moment.Kind, viewModel: EventViewModel) {
        onHome { SupportPrompter.shared.debugShow(kind, title: viewModel.events.first?.publicTitle ?? "No sugar") }
    }

    /// Sealed, as it comes after a tip
    func showLetter() {
        let jar = TipJar.shared
        onHome {
            jar.debugSet(jar.tipCount > 1 ? .thirdTip : .unread)
            SupportPrompter.shared.thanks = TipJar.Thanks(tier: TipJar.tiers[0], source: .prompt, count: jar.tipCount)
        }
    }

    func showReminderOffer(viewModel: EventViewModel) {
        onHome { ReminderOffer.shared.showDemo(viewModel: viewModel) }
    }

    func showReview() {
        onHome {
            guard let scene = Asks.activeScene else { return }
            AppStore.requestReview(in: scene)
        }
    }

    func showWidgetCard() {
        onHome { [self] in
            defaults.set(false, forKey: "widgetGuide.cardDismissed")
            defaults.set(Date(), forKey: "widgetGuide.cardShownAt")
            setWidget(.none)
        }
    }

    func showWidgetGuide() {
        onHome { WidgetGuideRouter.shared.isRequested = true }
    }

    func celebrate(goal: Bool, viewModel: EventViewModel) {
        onHome { viewModel.debugCelebrate(goal: goal) }
    }

    /// The welcome screen, then an empty Home, as on a new phone. Quitting the
    /// app brings your counters back.
    func startAsNew(viewModel: EventViewModel) {
        willChange()
        clearAsks()
        defaults.set(Date(), forKey: "supportPrompter.firstSeen")
        defaults.set(1, forKey: "reviewPrompter.launchCount")
        TipJar.shared.debugSet(.never)
        setWidget(.none)
        setPermission(.notDetermined)
        goHome.send()
        viewModel.debugShowOnboarding()
        Task {
            // Once Home has faded out, so its "since you joined" count starts
            // when they really arrive there
            try? await Task.sleep(for: .seconds(0.8))
            setCounters(.none, viewModel: viewModel)
            defaults.removeObject(forKey: "home.joinedAt")
        }
    }

    // MARK: Back to normal

    func putBack(viewModel: EventViewModel) {
        snapshot.restore()
        changedAt = nil
        counters = .real
        StorageManager.usesStandIn = false
        widget = .real
        WidgetStatus.shared.debugAnswer = nil
        permission = nil
        NotificationManager.shared.debugStatus = nil
        CloudSync.shared.debugStatus = nil
        TipJar.shared.debugReload()
        UpdateCheck.shared.debugReload()
        IdeaBoard.shared.debugReload()
        withAnimation(.layout) { viewModel.debugReload() }
        viewModel.refreshAllNotifications()
        NotificationManager.shared.checkAuthorizationStatus()
        WidgetStatus.shared.refresh()
    }
}
#endif
