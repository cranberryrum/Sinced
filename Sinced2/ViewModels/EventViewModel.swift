//
//  EventViewModel.swift
//  Sinced2
//
//  ViewModel for managing event state with reactive updates
//

import Foundation
import SwiftUI
import Combine

/// ObservableObject that manages event state and business logic
class EventViewModel: ObservableObject {
    @Published var events: [SinceEvent] = []
    @Published var archivedEvents: [SinceEvent] = []
    @Published var hasCompletedOnboarding: Bool = false
    @Published var userName: String = ""

    /// "" when they skipped giving a name
    var firstName: String {
        userName.trimmingCharacters(in: .whitespacesAndNewlines)
            .split(separator: " ").first.map(String.init) ?? ""
    }

    /// Event to open from a notification tap or widget tap
    @Published var eventToOpen: SinceEvent?
    /// Resets made from a widget, Control Center, Siri or a notification in
    /// the last day, by event. Their home cards offer "Undo reset".
    @Published private(set) var outsideResets: [UUID: OutsideResetOffer] = [:]
    /// A home card to ring briefly, to show where to look (set when a widget
    /// tap lands on Home instead of opening the event)
    @Published var focusedEventID: UUID?
    /// The milestone moment on screen, if any
    @Published private(set) var celebration: MilestoneCelebration?
    /// Asks Home to open this event's edit sheet with the goal dial open
    @Published var goalEditRequest: UUID?
    /// "Share it" on a big day: the event page opens its share sheet. Cleared
    /// if the page never opens, so it can't come up on a later visit.
    @Published var shareRequest: ShareRequest?
    
    private var storageManager: StorageManager { .shared }
    private let notificationManager = NotificationManager.shared
    private var timer: Timer?
    
    init() {
        loadEvents()
        loadOnboardingState()
        loadUserName()
        startTimer()
        
        // Refresh all notification schedules on app launch
        refreshAllNotifications()
    }
    
    /// Load events from storage
    func loadEvents() {
        let allEvents = storageManager.loadEvents()
        events = allEvents.filter { !$0.isArchived }
        archivedEvents = allEvents.filter { $0.isArchived }
        #if DEBUG
        // Launch with -SincedDemoHistory to give the first counter a few months
        // of resets, in memory only, to see the calendar on its page
        if ProcessInfo.processInfo.arguments.contains("-SincedDemoHistory"), !events.isEmpty {
            let day: TimeInterval = 86400
            var cursor = Date().addingTimeInterval(-23 * day - 3 * 3600)
            let current = cursor
            let notes = [0: "Friday drinks with the team", 1: "Deadline week", 3: "Flight at 6 am", 4: "Visiting home"]
            var history: [Reset] = []
            for (i, length) in [3, 11, 6, 18, 9, 14].enumerated() {
                let start = cursor.addingTimeInterval(-Double(length) * day)
                history.append(Reset(at: cursor, note: notes[i], previousStart: start))
                cursor = start
            }
            events[0].startedAt = current
            events[0].history = history
        }
        // Launch with -SincedScreenshots for App Store screenshots: a full,
        // believable home in memory only (nothing is saved over real data)
        if Self.screenshotMode {
            events = Self.sampleEvents()
            archivedEvents = []
            hasCompletedOnboarding = true
            if userName.isEmpty { userName = "Maya" }
        }
        #endif
    }

    #if DEBUG
    static var screenshotMode: Bool { ProcessInfo.processInfo.arguments.contains("-SincedScreenshots") }

    /// Also the debug page's sample counters
    static func sampleEvents() -> [SinceEvent] {
        let day: TimeInterval = 86400
        let now = Date()
        func ago(_ days: Double) -> Date { now.addingTimeInterval(-days * day - 3 * 3600) }

        // The first counter carries a few months of runs, with notes, for its page
        var cursor = ago(23)
        let caffeineStart = cursor
        let notes = [0: "Friday drinks with the team", 1: "Deadline week", 3: "Flight at 6 am", 4: "Visiting home"]
        var history: [Reset] = []
        for (i, length) in [3, 11, 6, 18, 9, 14].enumerated() {
            let start = cursor.addingTimeInterval(-Double(length) * day)
            history.append(Reset(at: cursor, note: notes[i], previousStart: start))
            cursor = start
        }

        var gymReset = [Reset(at: ago(112), note: "Knee was acting up", previousStart: ago(152))]
        gymReset.append(Reset(at: ago(152), note: nil, previousStart: ago(161)))

        // Fixed ids, so a reload (which rebuilds these) keeps the same counters
        func id(_ n: Int) -> UUID { UUID(uuidString: String(format: "00000000-0000-0000-0000-%012d", n))! }
        return [
            SinceEvent(id: id(1), title: "No caffeine", startedAt: caffeineStart, goalDays: 30, history: history,
                       // -SincedScreenshotsWeekdays shows a "some days" reminder instead
                       reminderSettings: ProcessInfo.processInfo.arguments.contains("-SincedScreenshotsWeekdays")
                           ? ReminderSettings(isEnabled: true, reminderType: .weekly, weeklyDays: [.monday, .wednesday, .friday],
                                              dailyReminderTime: Calendar.current.date(bySettingHour: 18, minute: 0, second: 0, of: now))
                           : ReminderSettings(isEnabled: true, reminderType: .daily),
                       cardTheme: .waves, cardStyle: .classic),
            SinceEvent(id: id(2), title: "Started the gym", startedAt: ago(112), goalDays: 180, history: gymReset,
                       cardTheme: .mosaic, cardStyle: .ring),
            SinceEvent(id: id(3), title: "Moved to Berlin", startedAt: ago(383), cardTheme: .clouds, cardStyle: .bigNumber),
            SinceEvent(id: id(4), title: "Reading before bed", startedAt: ago(47), cardTheme: .puffs, cardStyle: .sentence),
            SinceEvent(id: id(5), title: "Changed the bedsheets", startedAt: ago(9),
                       history: [Reset(at: ago(9), note: nil, previousStart: ago(21))],
                       cardTheme: .eyes, cardStyle: .classic),
            SinceEvent(id: id(6), title: "No doomscrolling", startedAt: ago(4),
                       history: [Reset(at: ago(4), note: "Election night", previousStart: ago(11))],
                       cardTheme: .blooms, cardStyle: .classic),
        ]
    }
    #endif

    /// Add a new event. Returns false if it couldn't be saved.
    @discardableResult
    func addEvent(_ event: SinceEvent) -> Bool {
        let saved = storageManager.addEvent(event)
        loadEvents()
        guard saved else { return false }
        // A backdated event shouldn't celebrate the milestones it starts past
        MilestoneLedger.setBaseline(for: event)
        
        // Its first big day, and any reminder. Queued now, since they may not
        // open the app again before it comes.
        refreshAllNotifications()
        return true
    }
    
    /// Update an existing event. Returns false if it couldn't be saved.
    @discardableResult
    func updateEvent(_ event: SinceEvent) -> Bool {
        let previous = (events + archivedEvents).first { $0.id == event.id }
        let saved = storageManager.updateEvent(event)
        if saved, let previous { Self.trackEdit(from: previous, to: event) }
        loadEvents()
        
        // Reschedule notifications with new settings
        refreshAllNotifications()
        return saved
    }
    
    /// What changed in an edit, for analytics. A reminder change gets its own event.
    private static func trackEdit(from old: SinceEvent, to new: SinceEvent) {
        var fields: [String] = []
        if old.title != new.title { fields.append("title") }
        if old.startedAt != new.startedAt { fields.append("start_date") }
        if old.goalDays != new.goalDays { fields.append("goal") }
        if old.cardTheme != new.cardTheme { fields.append("theme") }
        if old.cardStyle != new.cardStyle { fields.append("card_style") }
        if old.imageData != new.imageData { fields.append("photo") }
        if old.widgetTimeUnit != new.widgetTimeUnit { fields.append("widget_unit") }
        if old.isPrivate != new.isPrivate { fields.append("private") }
        if !fields.isEmpty {
            Analytics.track("event_edited", event: new, [
                "fields_changed": fields,
                "previous_goal_days": old.goalDays,
                "previous_category": EventCategorizer.categorize(old.title).category,
            ])
        }
        let (a, b) = (old.reminderSettings, new.reminderSettings)
        if a.isEnabled != b.isEnabled || a.reminderType != b.reminderType || a.weeklyDays != b.weeklyDays
            || a.dailyHour != b.dailyHour || a.dailyMinute != b.dailyMinute {
            Analytics.track("reminder_changed", event: new, [
                "enabled": b.isEnabled,
                "was_enabled": a.isEnabled,
                "weekly_day_count": b.reminderType == .weekly ? b.weeklyDays.count : nil,
                "hour": b.dailyHour,
            ])
        }
    }

    /// Delete an event
    func deleteEvent(_ event: SinceEvent) {
        Analytics.track("event_deleted", event: event)
        // Cancel any scheduled notifications first
        notificationManager.cancelReminders(for: event)
        
        storageManager.deleteEvent(event)
        loadEvents()
        
        // Give the freed reminder slots to other events
        refreshAllNotifications()
    }
    
    /// Archive an event
    func archiveEvent(_ event: SinceEvent) {
        // This toggles: an archived event comes back
        Analytics.track(event.isArchived ? "event_unarchived" : "event_archived", event: event)
        // Cancel notifications for archived events
        notificationManager.cancelReminders(for: event)
        
        storageManager.toggleArchive(event)
        loadEvents()
        // Coming back isn't a milestone: what it passed while away stays quiet
        if event.isArchived { MilestoneLedger.setBaseline(for: event) }
        
        // Restores reminders if the event was unarchived
        refreshAllNotifications()
    }
    
    /// Bring an archived event back to the home screen
    func unarchiveEvent(_ event: SinceEvent) {
        guard event.isArchived else { return }
        archiveEvent(event)
    }

    /// Reorder active events
    func moveEvent(fromOffsets: IndexSet, toOffset: Int) {
        events.move(fromOffsets: fromOffsets, toOffset: toOffset)
    }

    /// Persist the current active event order
    func persistActiveEventOrder() {
        storageManager.saveActiveEvents(events)
    }
    
    /// Reset an event
    func resetEvent(_ event: SinceEvent, at date: Date = Date(), note: String? = nil, source: String = "app") {
        // Described before the reset, so it carries the run that just ended
        Analytics.track("event_reset", event: event, [
            "source": source,
            "run_days": max(0, Int(date.timeIntervalSince(event.startedAt) / 86400)),
            "has_note": !(note?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? true),
            "backdated_hours": max(0, Int(Date().timeIntervalSince(date) / 3600)),
        ])
        storageManager.resetEvent(event, at: date, note: note)
        loadEvents()
        // A reset made here replaces any from outside that was on offer
        checkOutsideResets()
        Haptics.reset()
        
        // Reschedule notifications after reset (day counts start over)
        refreshAllNotifications()
    }
    
    /// "Counter reset", with the run it saved and a way back
    func showResetToast(for event: SinceEvent) {
        let updated = events.first { $0.id == event.id } ?? event
        let kept = updated.pastRuns.first.map { "Saved your run of \(StreakText.text(for: $0.duration()))" }
        ToastManager.shared.show(Toast(
            title: "Counter reset",
            subtitle: kept,
            icon: "arrow.counterclockwise",
            kind: .info,
            action: .init(title: "Undo") { [self] in
                if undoReset(updated) {
                    ToastManager.shared.show("Reset undone", icon: "arrow.uturn.backward", kind: .success)
                }
            },
            duration: 6
        ))
    }

    /// Put back the run that was just reset, or, from the event page, the one
    /// that `reset` ended, however long ago
    @discardableResult
    func undoReset(_ event: SinceEvent, _ reset: Reset? = nil, source: String = "app") -> Bool {
        // Offered right after a reset, which may be backdated, and on the home card
        let undone = reset.map { storageManager.undoReset($0.id, eventID: event.id) }
            ?? storageManager.undoRecentReset(eventID: event.id, requiringWindow: false)
        guard undone else { return false }
        var details: [String: Any] = ["source": source]
        if let at = (reset ?? event.history.first)?.at { details["days_later"] = max(0, Int(Date().timeIntervalSince(at) / 86400)) }
        Analytics.track("reset_undone", event: event, details)
        loadEvents()
        Haptics.reset()
        refreshAllNotifications()
        // Drops the home card's offer if this was the reset it was for
        checkOutsideResets()
        return true
    }
    
    /// Complete onboarding
    func completeOnboarding() {
        guard !hasCompletedOnboarding else { return }
        Analytics.track("onboarding_completed", ["has_name": !userName.trimmingCharacters(in: .whitespaces).isEmpty])
        // Fades from the name step into the app
        withAnimation(.enter) {
            hasCompletedOnboarding = true
        }
        UserDefaults.standard.set(true, forKey: "hasCompletedOnboarding")
    }

    /// Update the stored user name
    func updateUserName(_ name: String) {
        userName = name
        UserDefaults.standard.set(name, forKey: "userName")
        SharedSettings.userName = name
        // Queued reminders use the name, so rebuild them
        NotificationManager.shared.refreshAllReminders()
    }
    
    /// Load onboarding state
    private func loadOnboardingState() {
        hasCompletedOnboarding = UserDefaults.standard.bool(forKey: "hasCompletedOnboarding")
    }

    /// Load the stored user name
    private func loadUserName() {
        userName = UserDefaults.standard.string(forKey: "userName") ?? ""
        // Names saved before the widget needed them
        if SharedSettings.userName != userName { SharedSettings.userName = userName }
    }
    
    /// Start timer to refresh UI every minute
    private func startTimer() {
        timer = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in
            self?.objectWillChange.send()
        }
    }
    
    
    /// Refresh all notification schedules
    func refreshAllNotifications() {
        notificationManager.refreshAllReminders()
    }
    
    // MARK: - Resets made outside the app

    /// Which home cards offer to undo a reset made outside the app. A reset
    /// that was undone, reset again, edited away or is over a day old drops off.
    func checkOutsideResets() {
        let now = Date()
        var offers: [UUID: OutsideResetOffer] = [:]
        for entry in OutsideResets.all() {
            guard now.timeIntervalSince(entry.at) < OutsideResets.undoWithin,
                  let event = events.first(where: { $0.id == entry.eventID }),
                  let reset = event.undoableReset(at: now, requiringWindow: false),
                  abs(reset.at.timeIntervalSince(entry.at)) < 1,
                  let previousStart = reset.previousStart else {
                OutsideResets.forget(eventID: entry.eventID)
                continue
            }
            offers[event.id] = OutsideResetOffer(
                eventID: event.id,
                resetAt: reset.at,
                lostRun: reset.at.timeIntervalSince(previousStart)
            )
        }
        guard offers != outsideResets else { return }
        withAnimation(.layout) { outsideResets = offers }
    }

    /// "Undo reset" on a home card: put the run back
    func undoOutsideReset(eventID: UUID) {
        guard let offer = outsideResets[eventID],
              let event = events.first(where: { $0.id == eventID }) else { return }
        // The card's count rolls back up
        let restored = withAnimation(.layout) { undoReset(event, source: "home_card") }
        if restored {
            ToastManager.shared.show(
                "Streak restored",
                subtitle: "\(StreakText.text(for: offer.lostRun)) back on \(event.publicTitle)",
                icon: "arrow.uturn.backward",
                kind: .success
            )
        }
    }

    // MARK: - Milestones

    /// Show the biggest milestone (or goal) reached since the app last looked,
    /// across all events. One moment per open, and never during onboarding.
    func checkMilestones() {
        guard hasCompletedOnboarding, celebration == nil else { return }
        // Not over the reset card, or on the way to it; asked again when it closes
        guard AddFlow.shared.resetting == nil, ResetRequest.shared.eventID == nil else { return }
        #if DEBUG
        // Launch with -SincedDemoMilestone to see the celebration on the first counter,
        // and -SincedDemoTipLine too for one old enough to offer a tip
        if ProcessInfo.processInfo.arguments.contains("-SincedDemoMilestone"), !demoMilestoneShown,
           let first = ProcessInfo.processInfo.arguments.contains("-SincedDemoTipLine") ? events.first(where: { $0.daysElapsed() >= 30 }) : events.first {
            demoMilestoneShown = true
            // The last milestone this counter really passed, so the count lands on the truth
            let reached = max(1, Milestones.previous(before: first.daysElapsed() + 1))
            celebration = MilestoneCelebration(eventID: first.id, title: first.title, theme: first.cardTheme, days: reached, isGoal: false, isComeback: false)
            return
        }
        // Screenshots stay still unless a milestone is asked for
        if Self.screenshotMode { return }
        #endif
        guard let found = MilestoneLedger.nextCelebration(in: events) else { return }
        if let event = events.first(where: { $0.id == found.eventID }) {
            Analytics.track(found.isGoal ? "goal_reached" : "milestone_reached", event: event, [
                "milestone_days": found.days,
                "is_comeback": found.isComeback,
            ])
        }
        withAnimation(.enter) { celebration = found }
    }

    #if DEBUG
    private var demoMilestoneShown = false

    // MARK: Debug page

    /// Plays the moment on a counter old enough for a tip line, if there is one
    func debugCelebrate(goal: Bool) {
        guard celebration == nil,
              let event = events.first(where: { $0.daysElapsed() >= 30 }) ?? events.first else { return }
        let reached = max(1, Milestones.previous(before: event.daysElapsed() + 1))
        withAnimation(.enter) {
            celebration = MilestoneCelebration(eventID: event.id, title: event.publicTitle, theme: event.cardTheme,
                                               days: reached, isGoal: goal, isComeback: false)
        }
    }

    /// The welcome screen with no name yet. In memory only, so quitting undoes it.
    func debugShowOnboarding() {
        userName = ""
        withAnimation(.enter) { hasCompletedOnboarding = false }
    }

    /// After the debug page put the saved settings back
    func debugReload() {
        loadOnboardingState()
        loadUserName()
        loadEvents()
        checkOutsideResets()
    }
    #endif

    /// True while home is playing the milestone on its card
    @Published var spotlightShowing = false

    func closeCelebration() {
        // Remembered for the next app open, when a tip might be welcome
        if let celebration {
            SupportPrompter.shared.noteCelebration(celebration, event: events.first { $0.id == celebration.eventID })
        }
        withAnimation(.enter) {
            spotlightShowing = false
            celebration = nil
        }
    }

    /// Tapping the celebrating card: home comes back, then the event opens
    /// from its card as usual
    func openCelebratedEvent() {
        guard let id = celebration?.eventID else { return }
        Analytics.track("celebration_action", ["action": "open_event"])
        closeCelebration()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.28) { [weak self] in
            self?.eventToOpen = self?.events.first { $0.id == id }
        }
    }

    /// "Share it" under the card: close the moment, then the counter's share cards
    func shareFromCelebration() {
        guard let celebration else { return }
        Analytics.track("celebration_action", ["action": "share"])
        closeCelebration()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
            self?.openToShare(id: celebration.eventID, days: celebration.days, isGoal: celebration.isGoal)
        }
    }

    /// "Leave a tip" under the card: close the moment, then the tip sheet
    func tipFromCelebration() {
        guard let celebration else { return }
        Analytics.track("celebration_action", ["action": "leave_tip"])
        closeCelebration()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
            SupportPrompter.shared.openLine(for: celebration)
        }
    }

    /// "Set the next goal": close the moment, then open the goal dial
    func setNextGoal() {
        guard let id = celebration?.eventID else { return }
        Analytics.track("celebration_action", ["action": "set_next_goal"])
        closeCelebration()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
            self?.goalEditRequest = id
        }
    }

    /// Open an event's detail sheet if it still exists and isn't archived.
    /// If it was just reset outside the app, land on Home instead and ring
    /// its card, where "Undo reset" is waiting.
    func openEvent(id: UUID) {
        loadEvents()
        checkOutsideResets()
        shareRequest = nil
        if outsideResets[id] != nil {
            focusedEventID = id
            return
        }
        // A milestone reached since the app last looked takes priority:
        // check now, because a widget tap arrives before the app's own check
        // on becoming active, and the event page would cover the moment
        eventToOpen = events.first { $0.id == id }
    }

    /// Open an event's page with its share cards over it. `days` is the big day it celebrates.
    func openToShare(id: UUID, days: Int, isGoal: Bool) {
        openEvent(id: id)
        guard let event = events.first(where: { $0.id == id }), outsideResets[id] == nil else { return }
        shareRequest = ShareRequest(eventID: id, moment: ShareMessage.moment(days: days, isGoal: isGoal, for: event))
    }
    
    deinit {
        timer?.invalidate()
    }
}

/// A reset made outside the app that its home card offers to undo
struct OutsideResetOffer: Equatable {
    let eventID: UUID
    let resetAt: Date
    /// The run the reset ended, which undo brings back
    let lostRun: TimeInterval
}

/// Which milestone each event's current run has already celebrated, so each
/// one shows exactly once. Kept on this device only, like the rest of the
/// app's settings.
enum MilestoneLedger {
    private struct Entry: Codable {
        /// The run this applies to
        var runStart: Date
        /// Biggest milestone already shown (or passed silently)
        var level: Int
    }

    private static let key = "milestoneLedger"
    private static var defaults: UserDefaults { .standard }

    private static func load() -> [String: Entry] {
        guard let data = defaults.data(forKey: key),
              let entries = try? JSONDecoder().decode([String: Entry].self, from: data) else { return [:] }
        return entries
    }

    private static func save(_ entries: [String: Entry]) {
        guard let data = try? JSONEncoder().encode(entries) else { return }
        defaults.set(data, forKey: key)
    }

    /// What the event has reached right now: the biggest milestone, or its goal
    private static func level(of event: SinceEvent, at date: Date) -> Int {
        let days = event.daysElapsed(at: date)
        let goal = event.goalDays ?? 0
        return max(Milestones.reached(at: days), goal > 0 && days >= goal ? goal : 0)
    }

    /// Count everything already reached as seen, without celebrating
    static func setBaseline(for event: SinceEvent, at date: Date = Date()) {
        var entries = load()
        entries[event.id.uuidString] = Entry(runStart: event.startedAt, level: level(of: event, at: date))
        save(entries)
    }

    /// Smaller milestones pass quietly: a day in, a full-screen moment
    /// feels random rather than earned
    static let smallestCelebrated = 7
    /// A milestone reached longer ago than this passes quietly, so opening
    /// the app after a break doesn't throw an old moment at someone
    static let freshFor: TimeInterval = 3 * 86400

    /// Whether reaching `level` on this run is worth the full moment right now
    private static func worthCelebrating(_ level: Int, of event: SinceEvent, at date: Date) -> Bool {
        let goal = event.goalDays ?? 0
        let isGoal = goal > 0 && level == goal
        guard isGoal || level >= smallestCelebrated else { return false }
        let reachedAt = event.startedAt.addingTimeInterval(Double(level) * 86400)
        return date.timeIntervalSince(reachedAt) <= freshFor
    }

    /// The single biggest new milestone across events, marked as shown
    static func nextCelebration(in events: [SinceEvent], at date: Date = Date()) -> MilestoneCelebration? {
        var entries = load()
        var best: (event: SinceEvent, level: Int, comeback: Bool)?

        for event in events {
            let key = event.id.uuidString
            let reached = level(of: event, at: date)
            guard var entry = entries[key] else {
                // First look at an event from before this version: no backlog
                entries[key] = Entry(runStart: event.startedAt, level: reached)
                continue
            }

            var comeback = false
            if abs(entry.runStart.timeIntervalSince(event.startedAt)) >= 1 {
                // A reset started a new run: its milestones count again.
                // Any other change (an undo, an edited start date) is silent.
                let startedByReset = event.history.first.map { abs($0.at.timeIntervalSince(event.startedAt)) < 1 } ?? false
                if startedByReset, event.startedAt > entry.runStart {
                    entry = Entry(runStart: event.startedAt, level: 0)
                    comeback = true
                } else {
                    entry = Entry(runStart: event.startedAt, level: reached)
                }
                entries[key] = entry
            }

            guard reached > entry.level else { continue }
            guard worthCelebrating(reached, of: event, at: date) else {
                // Too small or too old: counted as seen, without the moment
                entries[key]?.level = reached
                continue
            }
            if reached > (best?.level ?? 0) {
                best = (event, reached, comeback || event.hasBeenReset)
            }
        }

        guard let best else {
            save(entries)
            return nil
        }
        // Everything this event reached is now seen, so only the biggest shows
        entries[best.event.id.uuidString]?.level = best.level
        save(entries)

        let goal = best.event.goalDays ?? 0
        return MilestoneCelebration(
            eventID: best.event.id,
            title: best.event.publicTitle,
            theme: best.event.cardTheme,
            days: best.level,
            isGoal: goal > 0 && best.level == goal,
            isComeback: best.comeback
        )
    }
}
