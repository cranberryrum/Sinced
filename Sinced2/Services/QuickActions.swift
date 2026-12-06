//
//  QuickActions.swift
//  Sinced2
//
//  The menu that appears when the app icon is long-pressed on the Home Screen.
//  Set on every launch and every trip to the background, so the latest
//  counter stays current. Write feedback sits last, right above Delete App,
//  for anyone who long-presses to delete the app.
//

import UIKit
import Combine

@MainActor
final class QuickActions: ObservableObject {
    static let shared = QuickActions()

    private enum Kind: String {
        case openCounter = "open-counter"
        case newCounter = "new-counter"
        case widgetGuide = "widget-guide"
        case featureRequests = "feature-requests"
        case feedback

        var analyticsName: String { rawValue.replacingOccurrences(of: "-", with: "_") }
    }

    private static let eventIDKey = "eventId"
    private static let recentKey = "quickActions.recentEventIDs"
    private static let feedbackEmailURL = URL(string: "mailto:adityakoltedes@gmail.com?subject=Sinced%20feedback")!

    // Requests wait here until the screen that handles them is up, so an
    // action that launches the app cold isn't lost
    @Published var counterToOpen: UUID?
    @Published var newCounterRequested = false
    @Published var featureRequestsRequested = false

    private init() {}

    // MARK: - The menu

    /// The latest counter is the one opened most recently that isn't private,
    /// so a locked counter's name never shows on the Home Screen
    /// iOS shows only four of an app's own items, so Request a feature stays
    /// in Settings (and its handling stays here in case it comes back)
    func refresh(events: [SinceEvent]) {
        let visible = events.filter { !$0.isPrivate && !$0.isArchived }
        let recent = UserDefaults.standard.stringArray(forKey: Self.recentKey) ?? []
        let latest = recent.lazy.compactMap { id in visible.first { $0.id.uuidString == id } }.first

        var items: [UIApplicationShortcutItem] = []
        if let latest {
            items.append(item(.openCounter, latest.title, subtitle: "Your latest counter", icon: "clock",
                              userInfo: [Self.eventIDKey: latest.id.uuidString as NSString]))
        }
        items.append(item(.newCounter, "New counter", icon: "plus"))
        items.append(item(.widgetGuide, "Add a widget", icon: "square.grid.2x2"))
        items.append(item(.feedback, "Write feedback", subtitle: "I read everything", icon: "envelope"))
        UIApplication.shared.shortcutItems = items
    }

    /// Called when an event page opens
    func noteOpened(_ event: SinceEvent) {
        var recent = UserDefaults.standard.stringArray(forKey: Self.recentKey) ?? []
        recent.removeAll { $0 == event.id.uuidString }
        recent.insert(event.id.uuidString, at: 0)
        UserDefaults.standard.set(Array(recent.prefix(20)), forKey: Self.recentKey)
    }

    private func item(_ kind: Kind, _ title: String, subtitle: String? = nil, icon: String,
                      userInfo: [String: NSSecureCoding]? = nil) -> UIApplicationShortcutItem {
        UIApplicationShortcutItem(type: kind.rawValue, localizedTitle: title, localizedSubtitle: subtitle,
                                  icon: UIApplicationShortcutIcon(systemImageName: icon), userInfo: userInfo)
    }

    // MARK: - Handling a tap

    @discardableResult
    func handle(_ shortcut: UIApplicationShortcutItem) -> Bool {
        guard let kind = Kind(rawValue: shortcut.type) else { return false }
        Analytics.track("quick_action_used", ["action": kind.analyticsName])
        switch kind {
        case .openCounter:
            guard let raw = shortcut.userInfo?[Self.eventIDKey] as? String,
                  let id = UUID(uuidString: raw) else { return false }
            counterToOpen = id
        case .newCounter:
            newCounterRequested = true
        case .widgetGuide:
            WidgetGuideRouter.shared.isRequested = true
        case .featureRequests:
            featureRequestsRequested = true
        case .feedback:
            // Wait for the window to be up: on a cold launch the open would be dropped
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
                UIApplication.shared.open(Self.feedbackEmailURL) { accepted in
                    // No mail app set up → open the support page instead
                    if !accepted { UIApplication.shared.open(SettingsView.supportPageURL) }
                }
            }
        }
        return true
    }
}

/// Picks up a quick action that launched the app
final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        if let shortcut = options.shortcutItem {
            MainActor.assumeIsolated { _ = QuickActions.shared.handle(shortcut) }
        }
        let config = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        config.delegateClass = QuickActionSceneDelegate.self
        return config
    }
}

/// Picks up a quick action while the app is already running
final class QuickActionSceneDelegate: NSObject, UIWindowSceneDelegate {
    func windowScene(
        _ windowScene: UIWindowScene,
        performActionFor shortcutItem: UIApplicationShortcutItem,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let handled = MainActor.assumeIsolated { QuickActions.shared.handle(shortcutItem) }
        completionHandler(handled)
    }
}
