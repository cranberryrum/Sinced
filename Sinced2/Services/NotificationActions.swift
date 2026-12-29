//
//  NotificationActions.swift
//  Sinced2
//
//  The buttons under a notification when it's long-pressed. What a reminder
//  offers depends on the counter: a quit counter can be reset after a slip,
//  a chore starts over when it's done again, and a one-off moment is never
//  reset from here. Actions that change a counter need the phone unlocked,
//  so no one can reset a counter from a locked phone.
//

import Foundation
import UserNotifications

enum NotificationActions {
    // MARK: - Categories

    enum Kind: String, CaseIterable {
        case reminderQuit = "reminder-quit"
        case reminderBuild = "reminder-build"
        case reminderChore = "reminder-chore"
        case reminderMoment = "reminder-moment"
        case reminderOther = "reminder-other"
        case milestone
        case goal
        /// A big day for a counter that's never offered for sharing
        case milestoneQuiet = "milestone-quiet"
        case goalQuiet = "goal-quiet"
        case widgetNudge = "widget-nudge"
    }

    private enum Action: String {
        case stillGoing = "still-going"
        case reset
        case later
        case fewer
        case share
        case nextGoal = "next-goal"
        case widgetGuide = "widget-guide"

        var analyticsName: String { rawValue.replacingOccurrences(of: "-", with: "_") }
    }

    /// Registered once, when the app starts
    static func register() {
        let categories = Kind.allCases.map { kind in
            UNNotificationCategory(identifier: kind.rawValue, actions: actions(for: kind), intentIdentifiers: [], options: [])
        }
        UNUserNotificationCenter.current().setNotificationCategories(Set(categories))
    }

    static func actions(for kind: Kind) -> [UNNotificationAction] {
        let stillGoing = action(.stillGoing, "Still going", icon: "hand.thumbsup")
        let later = action(.later, "Remind me later", icon: "clock")
        let fewer = action(.fewer, "Fewer reminders", icon: "bell.slash", options: [.authenticationRequired])
        func reset(_ title: String) -> UNNotificationAction {
            action(.reset, title, icon: "arrow.counterclockwise", options: [.authenticationRequired, .destructive])
        }
        // Doing a chore again is good news, so it isn't red, and it ticks rather than rewinds
        let didIt = action(.reset, "Did it today", icon: "checkmark.circle", options: [.authenticationRequired])

        switch kind {
        case .reminderQuit: return [stillGoing, reset("I slipped, reset"), later]
        case .reminderBuild: return [stillGoing, reset("Start over"), later]
        case .reminderChore: return [didIt, later]
        case .reminderMoment: return [later, fewer]
        case .reminderOther: return [reset("Start over"), later, fewer]
        case .milestone:
            return [action(.share, "Share it", icon: "square.and.arrow.up", options: [.foreground])]
        case .goal:
            return [action(.share, "Share it", icon: "square.and.arrow.up", options: [.foreground]),
                    action(.nextGoal, "Set the next goal", icon: "flag", options: [.foreground])]
        case .milestoneQuiet:
            return []
        case .goalQuiet:
            return [action(.nextGoal, "Set the next goal", icon: "flag", options: [.foreground])]
        case .widgetNudge:
            return [action(.widgetGuide, "Show me how", icon: "square.grid.2x2", options: [.foreground])]
        }
    }

    private static func action(_ action: Action, _ title: String, icon: String,
                               options: UNNotificationActionOptions = []) -> UNNotificationAction {
        UNNotificationAction(identifier: action.rawValue, title: title, options: options,
                             icon: UNNotificationActionIcon(systemImageName: icon))
    }

    /// Which buttons a reminder for `event` gets
    static func reminderKind(for event: SinceEvent) -> Kind {
        let result = EventCategorizer.categorize(event.title)
        let title = " " + event.title.lowercased() + " "
        if result.intent == "quit" { return .reminderQuit }
        // "Last haircut", "Последняя стрижка"
        let isLastTime = title.contains(" last ") || title.contains(" последн")
        // Nothing to start over after a loss, a breakup or an illness
        if !isLastTime, EventCategorizer.isTender(event.title) { return .reminderMoment }
        if isLastTime || ["home_chores", "pets_plants", "car_money", "health"].contains(result.category) {
            return .reminderChore
        }
        if result.intent == "build" { return .reminderBuild }
        if ["grief", "relationships", "life_moments"].contains(result.category) { return .reminderMoment }
        return .reminderOther
    }

    /// Which buttons a big day gets. A loss gets none, goal or not; a private
    /// counter isn't offered for sharing.
    static func bigDayKind(for event: SinceEvent, isGoal: Bool) -> Kind {
        if EventCategorizer.isTender(event.title) { return .milestoneQuiet }
        guard ShareMessage.mayOffer(event) else { return isGoal ? .goalQuiet : .milestoneQuiet }
        return isGoal ? .goal : .milestone
    }

    // MARK: - Handling a button

    static func isAction(_ response: UNNotificationResponse) -> Bool {
        Action(rawValue: response.actionIdentifier) != nil
    }

    /// Returns true if the response was one of these buttons. A plain tap
    /// (or dismissing) is left to the caller.
    @MainActor
    static func handle(_ response: UNNotificationResponse) async -> Bool {
        guard let action = Action(rawValue: response.actionIdentifier) else { return false }
        let content = response.notification.request.content
        let kind = content.categoryIdentifier
        Analytics.track("notification_action", ["action": action.analyticsName, "kind": kind])

        if action == .widgetGuide {
            WidgetGuideRouter.shared.isRequested = true
            return true
        }

        guard let raw = content.userInfo["eventId"] as? String, let id = UUID(uuidString: raw),
              var event = StorageManager.shared.getEvent(byId: id) else { return true }

        switch action {
        case .stillGoing:
            // Nothing to change: it's a nod, and the count speaks for itself
            break
        case .reset:
            _ = try? await ResetEventIntent.reset(EventEntity(event: event), source: "notification")
        case .later:
            Snoozes.add(eventID: id, at: Date().addingTimeInterval(Snoozes.delay))
            NotificationManager.shared.refreshAllReminders()
        case .fewer:
            event.reminderSettings = fewer(than: event.reminderSettings)
            StorageManager.shared.updateEvent(event)
            Analytics.track("reminder_changed", [
                "enabled": event.reminderSettings.isEnabled,
                "was_enabled": true,
                "weekly_day_count": event.reminderSettings.isEnabled ? 1 : 0,
                "source": "notification",
            ])
            await ExternalEventChanges.didChange(eventID: id)
            NotificationManager.shared.refreshAllReminders()
        case .share:
            NotificationCenter.default.post(name: .didTapEventNotification, object: nil,
                                            userInfo: ["eventId": id, "then": "share",
                                                       "days": content.userInfo["milestoneDays"] as? Int ?? 0,
                                                       "isGoal": content.userInfo["isGoal"] as? Bool ?? false])
        case .nextGoal:
            NotificationCenter.default.post(name: .didTapEventNotification, object: nil,
                                            userInfo: ["eventId": id, "then": "goal"])
        case .widgetGuide:
            break
        }
        return true
    }

    /// Daily becomes once a week, on today's weekday. Several days a week
    /// becomes one. Once a week already: reminders turn off.
    static func fewer(than settings: ReminderSettings) -> ReminderSettings {
        var settings = settings
        let today = Weekday(rawValue: Calendar.current.component(.weekday, from: Date())) ?? .monday
        switch settings.reminderType {
        case .daily:
            settings.reminderType = .weekly
            settings.weeklyDays = [today]
        case .weekly where settings.weeklyDays.count > 1:
            settings.weeklyDays = [settings.weeklyDays.contains(today) ? today : settings.weeklyDays[0]]
        case .weekly:
            settings.isEnabled = false
        }
        return settings
    }
}

// MARK: - "Remind me later"

/// A reminder pushed back by a couple of hours. Kept in UserDefaults because
/// the schedule is rebuilt from scratch whenever the app opens.
enum Snoozes {
    static let delay: TimeInterval = 2 * 3600
    private static let key = "notificationSnoozes"

    static func add(eventID: UUID, at date: Date) {
        var all = stored()
        all[eventID.uuidString] = date.timeIntervalSince1970
        UserDefaults.standard.set(all, forKey: key)
    }

    /// Snoozes still to come; past ones are dropped
    static func upcoming(from now: Date = Date()) -> [(eventID: UUID, date: Date)] {
        let all = stored().filter { $0.value > now.timeIntervalSince1970 }
        UserDefaults.standard.set(all, forKey: key)
        return all.compactMap { key, time in UUID(uuidString: key).map { ($0, Date(timeIntervalSince1970: time)) } }
    }

    private static func stored() -> [String: Double] {
        UserDefaults.standard.dictionary(forKey: key) as? [String: Double] ?? [:]
    }
}
