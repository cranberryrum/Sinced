//
//  WidgetNudge.swift
//  Sinced2
//
//  Knows whether a Sinced widget is installed, and nudges people who
//  haven't added one towards the guide
//

import Combine
import SwiftUI
import UserNotifications
import WidgetKit

/// Whether any Sinced widget is on the Home Screen or Lock Screen
final class WidgetStatus: ObservableObject {
    static let shared = WidgetStatus()

    /// nil until iOS has answered once
    @Published private(set) var hasWidget: Bool?

    private static let sawNoWidgetKey = "widgetGuide.sawNoWidget"
    private static let celebratedKey = "widgetGuide.celebrated"
    private static let widgetSinceKey = "widgetGuide.widgetSince"

    /// When Sinced first noticed the widget that's there now. For people who
    /// had one before this was kept, that's their first open after updating.
    static var widgetSince: Date? { UserDefaults.standard.object(forKey: widgetSinceKey) as? Date }

    private init() {}

    #if DEBUG
    /// Said instead of what iOS says, from the debug page
    var debugAnswer: Bool?
    #endif

    /// Ask iOS which widgets are installed. Call when the app becomes active.
    func refresh(then completion: (() -> Void)? = nil) {
        WidgetCenter.shared.getCurrentConfigurations { result in
            // On failure keep the last answer rather than guessing
            let answer = (try? result.get()).map { !$0.isEmpty }
            DispatchQueue.main.async {
                var installed = answer
                #if DEBUG
                installed = self.debugAnswer ?? answer
                #endif
                if let installed {
                    self.apply(installed)
                }
                completion?()
            }
        }
    }

    private func apply(_ installed: Bool) {
        let defaults = UserDefaults.standard
        if installed {
            if Self.widgetSince == nil { defaults.set(Date(), forKey: Self.widgetSinceKey) }
            // Someone who had none and now has one just followed the guide
            if defaults.bool(forKey: Self.sawNoWidgetKey), !defaults.bool(forKey: Self.celebratedKey) {
                defaults.set(true, forKey: Self.celebratedKey)
                Analytics.track("widget_added_after_nudge")
                ToastManager.shared.show("Widget added", subtitle: "Your count is on your Home Screen.",
                                         icon: "checkmark", kind: .success)
            }
        } else {
            defaults.set(true, forKey: Self.sawNoWidgetKey)
            defaults.removeObject(forKey: Self.widgetSinceKey)
        }

        guard hasWidget != installed else { return }
        withAnimation(.layout) {
            hasWidget = installed
        }
    }
}

/// Requests to show the widget guide from outside the UI
/// (a notification tap or the sinced://widget-guide link)
final class WidgetGuideRouter: ObservableObject {
    static let shared = WidgetGuideRouter()

    /// Stays true until the home screen picks it up, so a tap that
    /// launches the app cold isn't lost
    @Published var isRequested = false

    private init() {}
}

/// Two asks to add a widget: the card on Home, for a week from the first
/// counter, then one notification in a later week, for people who allow
/// notifications and still have no widget. Both take their turn (see Asks).
enum WidgetNudge {
    static let notificationIdentifier = "widget-guide-nudge"
    static let userInfoKey = "open"
    static let userInfoValue = "widgetGuide"

    private static let introShownKey = "widgetGuide.introShown"
    private static let fireDateKey = "widgetGuide.nudgeFireDate"
    private static let finishedKey = "widgetGuide.nudgeFinished"
    /// iOS is holding the notification, so it goes out at the stored date
    private static let scheduledKey = "widgetGuide.nudgeScheduled"
    private static let cardShownKey = "widgetGuide.cardShownAt"

    private static var defaults: UserDefaults { .standard }

    /// The guide is offered once on its own, right after the first event
    static var introShown: Bool {
        get { defaults.bool(forKey: introShownKey) }
        set { defaults.set(newValue, forKey: introShownKey) }
    }

    // MARK: Card

    /// The card has its week once it has shown; before that it waits its turn
    static func cardMayShow(now: Date = Date(), budget: AskBudget = .shared) -> Bool {
        guard let shownAt = budget.defaults.object(forKey: cardShownKey) as? Date else {
            return budget.isOpen(now: now)
        }
        return now < shownAt.addingTimeInterval(AskBudget.week)
    }

    static func recordCardShown(now: Date = Date(), budget: AskBudget = .shared) {
        guard budget.defaults.object(forKey: cardShownKey) == nil else { return }
        budget.defaults.set(now, forKey: cardShownKey)
        budget.record(.widgetCard, at: now)
    }

    // MARK: Notification

    /// The notification went out while the app was closed: that was the week's ask
    static func recordIfDelivered(now: Date = Date()) {
        guard defaults.bool(forKey: scheduledKey),
              let fireDate = defaults.object(forKey: fireDateKey) as? Date, fireDate <= now else { return }
        defaults.set(false, forKey: scheduledKey)
        defaults.set(true, forKey: finishedKey)
        AskBudget.shared.record(.widgetNotification, at: fireDate)
    }

    /// Bring the pending nudge in line with what's true now. Safe to call
    /// often; rebuilding reminders clears every pending notification, so
    /// that calls this too.
    static func sync(hasEvents: Bool) {
        #if DEBUG
        if StorageManager.usesStandIn { return }
        #endif
        let center = UNUserNotificationCenter.current()
        recordIfDelivered()
        guard !defaults.bool(forKey: finishedKey) else { return }
        // Don't decide anything until iOS has said whether a widget exists
        guard let hasWidget = WidgetStatus.shared.hasWidget else { return }

        if hasWidget {
            center.removePendingNotificationRequests(withIdentifiers: [notificationIdentifier])
            defaults.set(false, forKey: scheduledKey)
            defaults.set(true, forKey: finishedKey)
            return
        }
        guard hasEvents else { return }

        let now = Date()
        var fireDate = defaults.object(forKey: fireDateKey) as? Date
            ?? outOfTheNight(now.addingTimeInterval(24 * 3600))
        // Another ask had this week, so it waits for the next
        let allowed = AskBudget.shared.nextAllowed(now: now)
        if fireDate > now, fireDate < allowed { fireDate = outOfTheNight(allowed) }
        defaults.set(fireDate, forKey: fireDateKey)

        // The moment passed without permission. It only gets one.
        guard fireDate > now else {
            defaults.set(true, forKey: finishedKey)
            return
        }

        guard NotificationManager.shared.notificationsEnabled else {
            center.removePendingNotificationRequests(withIdentifiers: [notificationIdentifier])
            defaults.set(false, forKey: scheduledKey)
            return
        }

        let title = StorageManager.shared.loadEvents().first { !$0.isArchived }?.publicTitle
        center.getNotificationSettings { settings in
            // Never ask for permission just for this
            guard settings.authorizationStatus == .authorized else {
                defaults.set(false, forKey: scheduledKey)
                return
            }

            let content = UNMutableNotificationContent()
            if let title, !title.isEmpty {
                content.title = "Put \u{201C}\(title)\u{201D} on your Home Screen"
            } else {
                content.title = "Put your count on your Home Screen"
            }
            content.body = "Tap to see how to add the widget."
            content.sound = .default
            content.userInfo = [userInfoKey: userInfoValue]
            content.categoryIdentifier = NotificationActions.Kind.widgetNudge.rawValue

            let components = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: fireDate)
            let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: false)
            // Same identifier every time, so adding again replaces rather than duplicates
            center.add(UNNotificationRequest(identifier: notificationIdentifier, content: content, trigger: trigger))
            defaults.set(true, forKey: scheduledKey)
        }
    }

    /// The same time, or the next morning at 10 if that's early or late
    static func outOfTheNight(_ candidate: Date) -> Date {
        let calendar = Calendar.current
        let hour = calendar.component(.hour, from: candidate)
        if hour < 10 {
            return calendar.date(bySettingHour: 10, minute: 0, second: 0, of: candidate) ?? candidate
        }
        if hour >= 21 {
            let nextDay = calendar.date(byAdding: .day, value: 1, to: candidate) ?? candidate
            return calendar.date(bySettingHour: 10, minute: 0, second: 0, of: nextDay) ?? candidate
        }
        return candidate
    }
}
