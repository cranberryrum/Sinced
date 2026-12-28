//
//  EventIntents.swift
//  Sinced (app and widget extension)
//
//  Event entity and the reset / undo / time-since intents used by the
//  Home Screen widget button, the Control Center control and Siri.
//

import AppIntents
import Foundation
import UserNotifications
import WidgetKit

// MARK: - Event Entity
struct EventEntity: AppEntity {
    var id: String
    var title: String
    var themeName: String

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Counter"
    static var defaultQuery = EventEntityQuery()

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(title)")
    }

    init(id: String, title: String, themeName: String) {
        self.id = id
        self.title = title
        self.themeName = themeName
    }

    /// Private counters are just "Private" here: Siri, Shortcuts and widget
    /// pickers can't ask for Face ID first
    init(event: SinceEvent) {
        self.init(id: event.id.uuidString, title: event.publicTitle, themeName: event.cardTheme.rawValue)
    }
}

// MARK: - Event Query
/// Active (non-archived) events. String matching lets Siri resolve spoken names.
struct EventEntityQuery: EntityStringQuery {
    func entities(for identifiers: [String]) async throws -> [EventEntity] {
        activeEvents()
            .filter { identifiers.contains($0.id.uuidString) }
            .map(EventEntity.init(event:))
    }

    func entities(matching string: String) async throws -> [EventEntity] {
        let query = string.trimmingCharacters(in: .whitespacesAndNewlines)
        return activeEvents()
            .filter { $0.publicTitle.localizedCaseInsensitiveContains(query) }
            .map(EventEntity.init(event:))
    }

    func suggestedEntities() async throws -> [EventEntity] {
        activeEvents().map(EventEntity.init(event:))
    }

    func defaultResult() async -> EventEntity? {
        activeEvents().first.map(EventEntity.init(event:))
    }

    private func activeEvents() -> [SinceEvent] {
        StorageManager.shared.loadEvents().filter { !$0.isArchived }
    }
}

// MARK: - Errors
enum SincedIntentError: Error, CustomLocalizedStringResourceConvertible {
    case eventNotFound
    case nothingToUndo
    case couldNotSave

    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .eventNotFound: return "Couldn’t find that counter. Add or choose one in Sinced."
        case .nothingToUndo: return "There’s no recent reset to undo."
        case .couldNotSave: return "Couldn’t save the reset. Open Sinced and try again."
        }
    }
}

// MARK: - Reset Event
struct ResetEventIntent: AppIntent {
    static let title: LocalizedStringResource = "Reset Counter"
    static let description = IntentDescription("Resets a counter to now. The previous run is kept in its history.")

    @Parameter(title: "Counter")
    var event: EventEntity

    static var parameterSummary: some ParameterSummary {
        Summary("Reset \(\.$event)")
    }

    init() {}

    init(event: EventEntity) {
        self.event = event
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let dialog = try await Self.reset(event, source: "shortcut")
        return .result(dialog: "\(dialog)")
    }

    /// Shared by Siri and Shortcuts and Control Center.
    /// `source` only goes to analytics.
    static func reset(_ event: EventEntity, source: String) async throws -> String {
        let storage = StorageManager.shared
        guard let id = UUID(uuidString: event.id), let stored = storage.getEvent(byId: id) else {
            throw SincedIntentError.eventNotFound
        }

        let previousRun = SincedDurationText.text(for: Date().timeIntervalSince(stored.startedAt))
        let resetAt = Date()
        guard storage.resetEvent(stored, at: resetAt) else { throw SincedIntentError.couldNotSave }
        Analytics.track("event_reset", event: stored, [
            "source": source,
            "run_days": max(0, Int(resetAt.timeIntervalSince(stored.startedAt) / 86400)),
            "has_note": false,
            "backdated_hours": 0,
        ])
        // The app asks about it next time it opens, in case it was a mis-tap
        OutsideResets.record(eventID: id, at: resetAt)
        await ExternalEventChanges.didChange(eventID: id)

        return "Reset \(stored.publicTitle.lowercased()). Your last run was \(previousRun)."
    }
}

/// The reset button on the Home Screen widgets. Resets nothing itself: it opens
/// the app on the reset card, where it's held to confirm. Hidden from Shortcuts.
struct WidgetResetEventIntent: AppIntent {
    static let title: LocalizedStringResource = "Reset Counter from Widget"
    static let isDiscoverable = false
    /// Also makes iOS run this in the app, which is where the card is
    static let openAppWhenRun = true

    @Parameter(title: "Counter")
    var event: EventEntity

    init() {}
    init(event: EventEntity) { self.event = event }

    @MainActor
    func perform() async throws -> some IntentResult {
        ResetRequest.shared.eventID = UUID(uuidString: event.id)
        return .result()
    }
}

/// The Control Center button. Hidden from Shortcuts, like the widget's.
/// Right after a reset the control turns into Undo, so `undo` says which of
/// the two the tapped control was showing.
struct ControlResetEventIntent: AppIntent {
    static let title: LocalizedStringResource = "Reset Counter from Control Center"
    static let isDiscoverable = false

    @Parameter(title: "Counter")
    var event: EventEntity

    @Parameter(title: "Undo", default: false)
    var undo: Bool

    init() {}
    init(event: EventEntity, undo: Bool = false) {
        self.event = event
        self.undo = undo
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        if undo {
            let dialog = try await UndoResetIntent.undo(event, source: "control_center")
            return .result(dialog: "\(dialog)")
        }
        let dialog = try await ResetEventIntent.reset(event, source: "control_center")
        return .result(dialog: "\(dialog)")
    }
}

// MARK: - Undo Reset
/// Shown on the widget for a short while after a reset, in case it was a mis-tap
struct UndoResetIntent: AppIntent {
    static let title: LocalizedStringResource = "Undo Reset"
    static let description = IntentDescription("Puts back the run that was just reset.")
    static let isDiscoverable = false

    @Parameter(title: "Counter")
    var event: EventEntity

    init() {}

    init(event: EventEntity) {
        self.event = event
    }

    func perform() async throws -> some IntentResult {
        _ = try await Self.undo(event, source: "widget")
        return .result()
    }

    /// Puts back the run a widget, Control Center or Siri reset ended.
    /// A control can show Undo for longer than the widget's window (iOS
    /// decides when it refreshes), so this allows anything the app itself
    /// still offers to undo.
    static func undo(_ event: EventEntity, source: String) async throws -> String {
        guard let id = UUID(uuidString: event.id) else { throw SincedIntentError.eventNotFound }
        let storage = StorageManager.shared
        guard let stored = storage.getEvent(byId: id),
              let reset = stored.undoableReset(at: Date(), requiringWindow: false),
              let previousStart = reset.previousStart,
              Date().timeIntervalSince(reset.at) < OutsideResets.undoWithin,
              storage.undoRecentReset(eventID: id, requiringWindow: false) else {
            throw SincedIntentError.nothingToUndo
        }
        Analytics.track("reset_undone", event: stored, ["source": source])
        OutsideResets.forget(eventID: id)
        await ExternalEventChanges.didChange(eventID: id)
        let run = SincedDurationText.text(for: reset.at.timeIntervalSince(previousStart))
        return "Undid the reset. \(stored.publicTitle) is back to \(run)."
    }
}

// MARK: - Time Since
struct TimeSinceIntent: AppIntent {
    static let title: LocalizedStringResource = "Time Since Counter Started"
    static let description = IntentDescription("Tells you how long it’s been since a counter started.")

    @Parameter(title: "Counter")
    var event: EventEntity

    static var parameterSummary: some ParameterSummary {
        Summary("Time since \(\.$event)")
    }

    init() {}

    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        guard let id = UUID(uuidString: event.id), let stored = StorageManager.shared.getEvent(byId: id) else {
            throw SincedIntentError.eventNotFound
        }

        let elapsed = SincedDurationText.text(for: Date().timeIntervalSince(stored.startedAt), units: 2)
        return .result(value: elapsed, dialog: "\(elapsed) since \(stored.isPrivate ? "your private counter" : stored.title.lowercased()).")
    }
}

// MARK: - Undo Support
extension SinceEvent {
    /// How long the widget offers to undo a reset: long enough to notice a
    /// mis-tap and come back to it, short enough that the button goes back
    /// to Reset before the next real one
    static let undoWindow: TimeInterval = 10 * 60

    /// The latest reset, if it can be reverted and happened within the undo
    /// window. In the app a reset can be backdated, so the banner shown right
    /// after it skips the window check (`requiringWindow: false`).
    func undoableReset(at date: Date, requiringWindow: Bool = true) -> Reset? {
        guard let reset = history.first,
              reset.previousStart != nil,
              reset.at == startedAt else { return nil }
        if requiringWindow, date.timeIntervalSince(reset.at) >= Self.undoWindow { return nil }
        return reset
    }
}

extension StorageManager {
    /// Reverts the latest reset if it's still within the undo window
    func undoRecentReset(eventID: UUID, now: Date = Date(), requiringWindow: Bool = true) -> Bool {
        var events = loadEvents()
        guard let index = events.firstIndex(where: { $0.id == eventID }),
              let reset = events[index].undoableReset(at: now, requiringWindow: requiringWindow),
              events[index].undoReset(reset.id) else { return false }
        return saveEvents(events)
    }

    /// Reverts any one reset, however long ago it was
    func undoReset(_ resetID: UUID, eventID: UUID) -> Bool {
        var events = loadEvents()
        guard let index = events.firstIndex(where: { $0.id == eventID }),
              events[index].undoReset(resetID) else { return false }
        return saveEvents(events)
    }
}

// MARK: - Duration Text
enum SincedDurationText {
    /// "12 days" or, with 2 units, "12 days, 4 hours"
    static func text(for interval: TimeInterval, units: Int = 1, now: Date = Date()) -> String {
        let interval = max(0, interval)
        let formatter = DateComponentsFormatter()
        formatter.unitsStyle = .full
        guard interval >= 60 else {
            formatter.allowedUnits = [.second]
            return formatter.string(from: interval) ?? ""
        }
        // DateComponentsFormatter rounds the last unit it shows (47 days →
        // "2 months"), so drop the smaller units first to always round down
        let all: [Calendar.Component] = [.year, .month, .day, .hour, .minute]
        let full = Calendar.current.dateComponents(Set(all), from: now.addingTimeInterval(-interval), to: now)
        var shown = DateComponents()
        for unit in all.filter({ (full.value(for: $0) ?? 0) > 0 }).prefix(units) {
            shown.setValue(full.value(for: unit), for: unit)
        }
        formatter.allowedUnits = [.year, .month, .day, .hour, .minute]
        return formatter.string(from: shown) ?? ""
    }
}

// MARK: - Changes Made Outside the App's UI
/// Intents can run in the widget extension while the app is open, so they tell
/// the app to reload over a Darwin notification.
enum ExternalEventChanges {
    static let darwinName = "com.adityakolte.sinced2.eventsChanged"

    static func didChange(eventID: UUID) async {
        await refreshReminders(for: eventID)

        ControlCenter.shared.reloadAllControls()
        CFNotificationCenterPostNotification(
            CFNotificationCenterGetDarwinNotifyCenter(),
            CFNotificationName(darwinName as CFString),
            nil, nil, true
        )
    }

    /// Reminders carry day counts worked out when they were queued, so after
    /// a reset each of this event's queued reminders is rewritten with the new
    /// count, at the same time. Before, they were deleted and only came back
    /// once the app was opened.
    private static func refreshReminders(for eventID: UUID) async {
        let center = UNUserNotificationCenter.current()
        // A reset moves the next milestone; the app schedules the new one when it opens
        center.removePendingNotificationRequests(withIdentifiers: ["milestone-\(eventID.uuidString)"])
        let prefix = "sinced-\(eventID.uuidString)"
        let queued = await center.pendingNotificationRequests()
            .filter { $0.identifier.hasPrefix(prefix) }
        guard !queued.isEmpty else { return }

        guard let event = StorageManager.shared.loadEvents().first(where: { $0.id == eventID }),
              !event.isArchived else {
            center.removePendingNotificationRequests(withIdentifiers: queued.map(\.identifier))
            return
        }

        let userName = SharedSettings.userName
        for request in queued {
            guard let trigger = request.trigger as? UNCalendarNotificationTrigger,
                  let fireDate = trigger.nextTriggerDate(),
                  let content = request.content.mutableCopy() as? UNMutableNotificationContent else {
                center.removePendingNotificationRequests(withIdentifiers: [request.identifier])
                continue
            }
            let copy = NotificationCopy.make(for: event, firingAt: fireDate, userName: userName)
            content.title = copy.title
            content.body = copy.body
            // Same identifier, so this replaces the queued one
            try? await center.add(UNNotificationRequest(identifier: request.identifier, content: content, trigger: trigger))
        }
    }
}
