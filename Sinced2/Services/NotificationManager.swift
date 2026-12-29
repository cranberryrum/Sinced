//
//  NotificationManager.swift
//  Sinced2
//
//  Handles push notification scheduling and permissions
//

import Foundation
import UserNotifications
import UIKit
import Combine

/// Manager for handling local push notifications
class NotificationManager: NSObject, ObservableObject {
    static let shared = NotificationManager()
    private static let notificationsEnabledKey = "notificationsEnabled"
    
    @Published var isAuthorized: Bool = false
    @Published var authorizationStatus: UNAuthorizationStatus = .notDetermined
    /// Allowed, but with banners and the Lock Screen off (what "Keep" on a
    /// quiet note can lead to): reminders only reach Notification Center
    @Published private(set) var arrivesQuietly = false
    @Published var notificationsEnabled: Bool = UserDefaults.standard.object(forKey: NotificationManager.notificationsEnabledKey) as? Bool ?? true
    
    private let notificationCenter = UNUserNotificationCenter.current()
    
    override private init() {
        super.init()
        notificationCenter.delegate = self
        NotificationActions.register()
        checkAuthorizationStatus()
    }
    
    // MARK: - Authorization
    
    /// Request notification permissions from the user
    func requestAuthorization(completion: @escaping (Bool) -> Void) {
        notificationCenter.requestAuthorization(options: [.alert, .sound, .badge]) { [weak self] granted, error in
            DispatchQueue.main.async {
                self?.isAuthorized = granted
                #if DEBUG
                // A pretend "never asked" has now been answered
                if self?.debugStatus != nil { self?.debugStatus = granted ? .authorized : .denied }
                #endif
                self?.checkAuthorizationStatus()
                Analytics.track("notification_permission_answered", ["granted": granted])
                completion(granted)
            }
            
            if let error = error {
                print("NotificationManager: Authorization error - \(error.localizedDescription)")
            }
        }
    }
    
    #if DEBUG
    /// Shown instead of the real permission, from the debug page. What goes
    /// out still follows the real one.
    var debugStatus: UNAuthorizationStatus?
    #endif

    /// Check current authorization status
    func checkAuthorizationStatus() {
        notificationCenter.getNotificationSettings { [weak self] settings in
            DispatchQueue.main.async {
                var status = settings.authorizationStatus
                #if DEBUG
                status = self?.debugStatus ?? status
                #endif
                self?.authorizationStatus = status
                self?.isAuthorized = status == .authorized
                self?.arrivesQuietly = status == .authorized
                    && settings.alertSetting != .enabled && settings.lockScreenSetting != .enabled
            }
        }
    }
    
    // MARK: Quiet notes

    /// Someone never asked about notifications still gets big-day notes, the
    /// quiet way: iOS shows no prompt, and puts them in Notification Center
    /// without a sound or banner, with its own Keep and Turn Off buttons.
    /// The real question waits until they turn on a reminder.
    static func shouldStartQuietNotes(status: UNAuthorizationStatus, enabled: Bool, hasCounters: Bool) -> Bool {
        status == .notDetermined && enabled && hasCounters
    }

    /// Only big days go out quietly. A reminder is something they ask for, so
    /// one synced from another iPhone waits here until they've said yes.
    static func sendsReminders(status: UNAuthorizationStatus) -> Bool {
        status != .provisional
    }

    /// Starts quiet notes if they're due, then says where permission stands
    private func currentStatus(hasCounters: Bool) async -> UNAuthorizationStatus {
        let status = await notificationCenter.notificationSettings().authorizationStatus
        guard Self.shouldStartQuietNotes(status: status, enabled: notificationsEnabled, hasCounters: hasCounters) else { return status }
        _ = try? await notificationCenter.requestAuthorization(options: [.provisional, .alert, .sound, .badge])
        checkAuthorizationStatus()
        return await notificationCenter.notificationSettings().authorizationStatus
    }

    /// Open app settings for notification permissions
    func openSettings() {
        if let settingsURL = URL(string: UIApplication.openSettingsURLString) {
            UIApplication.shared.open(settingsURL)
        }
    }
    
    // MARK: - Schedule Notifications
    
    /// iOS keeps at most 64 pending local notifications per app; leave some headroom.
    private static let maxPendingNotifications = 60
    private static let identifierPrefix = "sinced-"
    
    private var pendingRefresh: DispatchWorkItem?
    
    /// Schedule reminders for an event based on its settings.
    /// All events share the system's pending-notification budget, so this
    /// rebuilds the whole schedule rather than just this event.
    func scheduleReminders(for event: SinceEvent) {
        refreshAllReminders()
    }
    
    /// Upcoming fire dates for an event, soonest first
    private func upcomingFireDates(for event: SinceEvent, limit: Int, from now: Date) -> [Date] {
        let calendar = Calendar.current
        let settings = event.reminderSettings
        var dates: [Date] = []
        
        switch settings.reminderType {
        case .daily:
            var dayOffset = 0
            while dates.count < limit {
                guard let day = calendar.date(byAdding: .day, value: dayOffset, to: now),
                      let fireDate = calendar.date(bySettingHour: settings.dailyHour, minute: settings.dailyMinute, second: 0, of: day) else { break }
                if fireDate > now { dates.append(fireDate) }
                dayOffset += 1
            }
            
        case .weekly:
            let weekdays = Set(settings.weeklyDays.map(\.rawValue))
            guard !weekdays.isEmpty else { return [] }
            var dayOffset = 0
            while dates.count < limit {
                guard let day = calendar.date(byAdding: .day, value: dayOffset, to: now) else { break }
                dayOffset += 1
                guard weekdays.contains(calendar.component(.weekday, from: day)) else { continue }
                let (hour, minute) = weeklyReminderTime(for: event, on: day)
                guard let fireDate = calendar.date(bySettingHour: hour, minute: minute, second: 0, of: day) else { break }
                if fireDate > now { dates.append(fireDate) }
            }
        }
        
        return dates
    }
    
    /// A "random" time between 9:00 and 20:59 that is stable for a given event
    /// and day, so rebuilding the schedule never moves (or duplicates) a reminder.
    private func weeklyReminderTime(for event: SinceEvent, on day: Date) -> (hour: Int, minute: Int) {
        let components = Calendar.current.dateComponents([.year, .month, .day], from: day)
        let key = "\(event.id.uuidString)-\(components.year ?? 0)-\(components.month ?? 0)-\(components.day ?? 0)"
        // FNV-1a: deterministic across launches, unlike Swift's Hasher
        var hash: UInt64 = 0xcbf29ce484222325
        for byte in key.utf8 {
            hash ^= UInt64(byte)
            hash = hash &* 0x100000001b3
        }
        let minutesAfterNine = Int(hash % 720)
        return (9 + minutesAfterNine / 60, minutesAfterNine % 60)
    }
    
    /// Create notification content for an event as of the moment it will be delivered
    private func createNotificationContent(for event: SinceEvent, firingAt fireDate: Date) -> UNMutableNotificationContent {
        let content = UNMutableNotificationContent()
        
        // Day count is for the delivery date; the line is picked per event and day
        let copy = NotificationCopy.make(
            for: event,
            firingAt: fireDate,
            userName: UserDefaults.standard.string(forKey: "userName") ?? ""
        )
        content.title = copy.title
        content.body = copy.body
        
        // Use custom notification sound
        content.sound = UNNotificationSound(named: UNNotificationSoundName("NotifSound.wav"))
        content.badge = nil
        
        // Add event ID to userInfo for deep linking
        content.userInfo = ["eventId": event.id.uuidString]
        
        // Set thread identifier for grouping
        content.threadIdentifier = "sinced-reminders"
        // The buttons a long-press shows
        content.categoryIdentifier = NotificationActions.reminderKind(for: event).rawValue
        
        return content
    }
    
    /// Generate a unique identifier for a notification
    private func notificationIdentifier(for event: SinceEvent, fireDate: Date) -> String {
        return "\(Self.identifierPrefix)\(event.id.uuidString)-\(Int(fireDate.timeIntervalSince1970))"
    }
    
    // MARK: - Cancel Notifications
    
    /// Cancel all reminders for a specific event, including ones already in
    /// Notification Center (so they can't be tapped after a delete/archive)
    func cancelReminders(for event: SinceEvent) {
        let baseIdentifier = "\(Self.identifierPrefix)\(event.id.uuidString)"
        let milestoneIdentifier = Self.milestoneIdentifier(for: event.id)
        
        notificationCenter.getPendingNotificationRequests { [weak self] requests in
            let identifiersToRemove = requests
                .filter { $0.identifier.hasPrefix(baseIdentifier) || $0.identifier == milestoneIdentifier }
                .map { $0.identifier }
            self?.notificationCenter.removePendingNotificationRequests(withIdentifiers: identifiersToRemove)
        }
        notificationCenter.getDeliveredNotifications { [weak self] notifications in
            let identifiersToRemove = notifications
                .map { $0.request.identifier }
                .filter { $0.hasPrefix(baseIdentifier) }
            self?.notificationCenter.removeDeliveredNotifications(withIdentifiers: identifiersToRemove)
        }
    }
    
    /// Cancel all scheduled notifications
    func cancelAllReminders() {
        pendingRefresh?.cancel()
        notificationCenter.removeAllPendingNotificationRequests()
    }
    
    // MARK: - Refresh All Notifications
    
    /// Rebuild the notification schedule for all events.
    /// Each reminder is a one-shot notification whose day count is computed for
    /// its own delivery date, so call this whenever the app becomes active to
    /// keep the schedule topped up.
    func refreshAllReminders() {
        #if DEBUG
        // Stand-in counters shouldn't push out the real reminders
        if StorageManager.usesStandIn { return }
        #endif
        // Coalesce bursts of calls (e.g. update + settings save) into one rebuild.
        // Events are read when the rebuild runs, so it never uses a stale list.
        pendingRefresh?.cancel()
        let work = DispatchWorkItem { [weak self] in
            Task { @MainActor [weak self] in
                guard let self else { return }
                let hasCounters = StorageManager.shared.loadEvents().contains { !$0.isArchived }
                let status = await self.currentStatus(hasCounters: hasCounters)
                self.rebuildSchedule(events: StorageManager.shared.loadEvents(), status: status)
            }
        }
        pendingRefresh = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3, execute: work)
    }
    
    private func rebuildSchedule(events: [SinceEvent], status: UNAuthorizationStatus) {
        notificationCenter.removeAllPendingNotificationRequests()
        // Clearing everything also took the widget guide nudge, so put it back if it's still due
        defer { WidgetNudge.sync(hasEvents: events.contains { !$0.isArchived }) }
        
        guard notificationsEnabled else { return }
        
        let reminderEvents = Self.sendsReminders(status: status)
            ? events.filter { !$0.isArchived && $0.reminderSettings.isEnabled } : []
        let now = Date()

        // One note for each event's next milestone or goal, for everyone who
        // hasn't turned notifications off (quietly if never asked). These come first; reminders share what's left.
        let milestones = scheduleMilestoneNotifications(for: events.filter { !$0.isArchived }, from: now)
        let reminderBudget = max(0, Self.maxPendingNotifications - milestones)
        
        // Share the budget by date rather than per event: take the soonest
        // reminders across all events, so busy schedules stay covered for as
        // long as possible.
        let upcoming = reminderEvents
            .flatMap { event in
                upcomingFireDates(for: event, limit: Self.maxPendingNotifications, from: now)
                    .map { (event: event, fireDate: $0) }
            }
            .sorted { $0.fireDate < $1.fireDate }
            .prefix(reminderBudget)
        
        // "Remind me later" pushes come first, so the budget never drops them
        for snooze in Snoozes.upcoming(from: now) {
            guard let event = reminderEvents.first(where: { $0.id == snooze.eventID }) else { continue }
            let components = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: snooze.date)
            notificationCenter.add(UNNotificationRequest(
                identifier: "\(Self.identifierPrefix)\(event.id.uuidString)-snooze",
                content: createNotificationContent(for: event, firingAt: snooze.date),
                trigger: UNCalendarNotificationTrigger(dateMatching: components, repeats: false)
            ))
        }

        for (event, fireDate) in upcoming {
            let components = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: fireDate)
            let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: false)
            let request = UNNotificationRequest(
                identifier: notificationIdentifier(for: event, fireDate: fireDate),
                content: createNotificationContent(for: event, firingAt: fireDate),
                trigger: trigger
            )
            notificationCenter.add(request) { error in
                if let error = error {
                    print("NotificationManager: Error scheduling reminder - \(error.localizedDescription)")
                }
            }
        }
    }
    
    // MARK: - Milestone Notifications

    static func milestoneIdentifier(for eventID: UUID) -> String {
        "milestone-\(eventID.uuidString)"
    }

    /// Schedules each event's next milestone (or its goal, if that comes
    /// first). Returns how many were scheduled.
    private func scheduleMilestoneNotifications(for events: [SinceEvent], from now: Date) -> Int {
        var count = 0
        for event in events {
            let days = event.daysElapsed(at: now)
            // The same milestones the app celebrates: none in the first week
            var target = Milestones.next(after: max(days, MilestoneLedger.smallestCelebrated - 1))
            var isGoal = false
            if let goal = event.goalDays, goal > days, goal <= target {
                target = goal
                isGoal = true
            }
            let reached = event.startedAt.addingTimeInterval(Double(target) * 86400)
            let fireDate = Self.politeTime(for: reached)
            guard fireDate > now else { continue }

            let content = UNMutableNotificationContent()
            // After a loss it only says how long it's been
            if isGoal, !EventCategorizer.isTender(event.title) {
                content.title = "You reached your \(Milestones.goalAdjective(target)) goal"
                content.body = "\(Milestones.label(target)) since \(event.publicTitleInSentence)."
            } else {
                content.title = "\(Milestones.label(target)) since \(event.publicTitleInSentence)"
                content.body = "\(Milestones.words(for: target, isGoal: false, isComeback: false))"
            }
            content.sound = UNNotificationSound(named: UNNotificationSoundName("NotifSound.wav"))
            // A tap opens the app, which shows the milestone moment. "Share it" says which day it was.
            content.userInfo = ["eventId": event.id.uuidString, "milestoneDays": target, "isGoal": isGoal]
            content.threadIdentifier = "sinced-milestones"
            content.categoryIdentifier = NotificationActions.bigDayKind(for: event, isGoal: isGoal).rawValue

            let components = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: fireDate)
            notificationCenter.add(UNNotificationRequest(
                identifier: Self.milestoneIdentifier(for: event.id),
                content: content,
                trigger: UNCalendarNotificationTrigger(dateMatching: components, repeats: false)
            ))
            count += 1
        }
        return count
    }

    /// The moment it's reached, unless that's in the night: then 9:00
    private static func politeTime(for date: Date) -> Date {
        let calendar = Calendar.current
        let hour = calendar.component(.hour, from: date)
        if hour >= 22 {
            let next = calendar.date(byAdding: .day, value: 1, to: date) ?? date
            return calendar.date(bySettingHour: 9, minute: 0, second: 0, of: next) ?? date
        }
        if hour < 9 {
            return calendar.date(bySettingHour: 9, minute: 0, second: 0, of: date) ?? date
        }
        return date
    }
    
    func setNotificationsEnabled(_ enabled: Bool) {
        notificationsEnabled = enabled
        UserDefaults.standard.set(enabled, forKey: NotificationManager.notificationsEnabledKey)
        Analytics.track("reminders_master_toggled", ["enabled": enabled])
        
        if enabled {
            refreshAllReminders()
        } else {
            cancelAllReminders()
        }
    }
}

// MARK: - UNUserNotificationCenterDelegate

extension NotificationManager: UNUserNotificationCenterDelegate {
    /// Handle notification when app is in foreground
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        // Show notification even when app is in foreground
        completionHandler([.banner, .sound])
    }
    
    /// Handle notification tap
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        // A button from a long-press: handled without opening the event, unless the button asks to
        if NotificationActions.isAction(response) {
            Task { @MainActor in
                _ = await NotificationActions.handle(response)
                completionHandler()
            }
            return
        }

        let userInfo = response.notification.request.content.userInfo
        let identifier = response.notification.request.identifier
        let kind = userInfo[WidgetNudge.userInfoKey] as? String == WidgetNudge.userInfoValue ? "widget_nudge"
            : identifier.hasPrefix("milestone-") ? "milestone" : "reminder"
        Analytics.track("notification_opened", [
            "kind": kind,
            "quiet": authorizationStatus == .provisional,
        ])

        if userInfo[WidgetNudge.userInfoKey] as? String == WidgetNudge.userInfoValue {
            WidgetGuideRouter.shared.isRequested = true
        } else if let eventIdString = userInfo["eventId"] as? String,
           let eventId = UUID(uuidString: eventIdString) {
            // Post notification for app to handle navigation
            NotificationCenter.default.post(
                name: .didTapEventNotification,
                object: nil,
                userInfo: ["eventId": eventId]
            )
        }
        
        completionHandler()
    }
}

extension UNAuthorizationStatus {
    /// iOS hasn't put the question to them yet, so asking still shows the
    /// prompt. True during quiet notes too.
    var isNeverAsked: Bool { self == .notDetermined || self == .provisional }
}

// MARK: - Notification Name Extension

extension Notification.Name {
    static let didTapEventNotification = Notification.Name("didTapEventNotification")
}

