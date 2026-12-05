//
//  AppAnalytics.swift
//  Sinced2
//
//  The app's side of analytics: opens, installs and updates, a once-a-day
//  picture of how Sinced is set up, and sending what's queued.
//

import UIKit
import WidgetKit
import UserNotifications

@MainActor
enum AppAnalytics {
    private static let defaults = UserDefaults.standard

    /// The app came to the front
    static func didBecomeActive(viewModel: EventViewModel) {
        Analytics.appDidBecomeActive()
        noteInstallOrUpdate()
        let events = viewModel.events
        Analytics.track("app_opened", [
            "event_count": events.count,
            "archived_count": viewModel.archivedEvents.count,
            "onboarding_completed": viewModel.hasCompletedOnboarding,
        ])
        sendDailySnapshot(events: events, archived: viewModel.archivedEvents.count)
        Analytics.flush()
    }

    /// The app went to the background: send what's left while iOS gives us a moment
    static func didEnterBackground() {
        Analytics.appDidEnterBackground()
        Analytics.track("app_backgrounded")
        var task: UIBackgroundTaskIdentifier = .invalid
        task = UIApplication.shared.beginBackgroundTask(withName: "analytics") {
            UIApplication.shared.endBackgroundTask(task)
        }
        Analytics.flush {
            DispatchQueue.main.async { UIApplication.shared.endBackgroundTask(task) }
        }
    }

    // MARK: Install and update

    private static func noteInstallOrUpdate() {
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        let last = defaults.string(forKey: "analytics.lastVersion")
        guard last != version else { return }
        defaults.set(version, forKey: "analytics.lastVersion")
        if let last {
            Analytics.track("app_updated", ["previous_version": last])
        } else {
            // People who had Sinced before analytics existed already finished onboarding
            let existing = defaults.bool(forKey: "hasCompletedOnboarding")
            Analytics.track(existing ? "analytics_first_seen" : "app_installed", [:])
        }
    }

    // MARK: Daily snapshot

    /// Once a day: how many counters, what kinds, which widgets, whether reminders can reach them
    private static func sendDailySnapshot(events: [SinceEvent], archived: Int) {
        let today = Calendar.current.startOfDay(for: Date())
        if let last = defaults.object(forKey: "analytics.lastSnapshot") as? Date, last >= today { return }
        defaults.set(today, forKey: "analytics.lastSnapshot")

        let described = events.map { EventCategorizer.categorize($0.title) }
        let categories = Array(Set(described.map(\.category))).sorted()
        let intents = Dictionary(grouping: described, by: \.intent).mapValues(\.count)

        Task {
            let widgets = (try? await WidgetCenter.shared.currentConfigurations()) ?? []
            let settings = await UNUserNotificationCenter.current().notificationSettings()
            let families = Dictionary(grouping: widgets) { familyName($0.family) }.mapValues(\.count)
            Analytics.track("daily_snapshot", [
                "active_events": events.count,
                "archived_events": archived,
                "categories": categories,
                "quit_events": intents["quit"] ?? 0,
                "build_events": intents["build"] ?? 0,
                "moment_events": intents["moment"] ?? 0,
                "events_with_goal": events.filter { $0.goalDays != nil }.count,
                "events_with_reminder": events.filter { $0.reminderSettings.isEnabled }.count,
                "events_with_photo": events.filter { $0.imageData != nil }.count,
                "private_events": events.filter(\.isPrivate).count,
                "longest_run_days": events.map { $0.daysElapsed() }.max() ?? 0,
                "widget_count": widgets.count,
                "has_widget": !widgets.isEmpty,
                "home_small_widgets": families["small"] ?? 0,
                "home_medium_widgets": families["medium"] ?? 0,
                "lock_screen_widgets": (families["circular"] ?? 0) + (families["rectangular"] ?? 0) + (families["inline"] ?? 0),
                "widget_families": families.keys.sorted(),
                "notifications": authorizationName(settings.authorizationStatus),
                "reminders_on_in_app": NotificationManager.shared.notificationsEnabled,
                "shares_event_names": Analytics.sharesEventNames,
                "icloud_sync": cloudStatusName(),
            ])
            Analytics.flush()
        }
    }

    private static func cloudStatusName() -> String {
        switch CloudSync.shared.status {
        case .off: return "off"
        case .noAccount: return "no_account"
        case .storageFull: return "storage_full"
        case .failed: return "failed"
        case .syncing, .upToDate: return "on"
        }
    }

    private static func familyName(_ family: WidgetFamily) -> String {
        switch family {
        case .systemSmall: return "small"
        case .systemMedium: return "medium"
        case .systemLarge: return "large"
        case .systemExtraLarge: return "extra_large"
        case .accessoryCircular: return "circular"
        case .accessoryRectangular: return "rectangular"
        case .accessoryInline: return "inline"
        default: return "other"
        }
    }

    private static func authorizationName(_ status: UNAuthorizationStatus) -> String {
        switch status {
        case .authorized: return "authorized"
        case .denied: return "denied"
        case .notDetermined: return "not_asked"
        case .provisional: return "provisional"
        case .ephemeral: return "ephemeral"
        @unknown default: return "unknown"
        }
    }
}
