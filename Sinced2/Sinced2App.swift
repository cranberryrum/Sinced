//
//  Sinced2App.swift
//  Sinced2
//
//  Main app entry point
//

import SwiftUI
import UserNotifications
import Combine

@main
struct Sinced2App: App {
    // Home Screen long-press actions
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @StateObject private var viewModel = EventViewModel()
    @Environment(\.scenePhase) private var scenePhase
    
    init() {
        // Fix any existing large images for widgets
        StorageManager.shared.fixLargeImages()
        
        // Initialize notification manager (sets up delegate)
        _ = NotificationManager.shared
        
        ReviewPrompter.noteLaunch()

        // Finishes tips that complete while the app wasn't showing the payment sheet
        TipJar.shared.start()

        // Back up and sync counters through the person's own iCloud
        CloudSync.shared.start()

        Self.applyAlloToNavigationBars()
        
        // Widget, Control Center and Siri resets can happen while the app is open
        CFNotificationCenterAddObserver(
            CFNotificationCenterGetDarwinNotifyCenter(),
            nil,
            { _, _, _, _, _ in
                DispatchQueue.main.async {
                    NotificationCenter.default.post(name: .eventsChangedExternally, object: nil)
                }
            },
            ExternalEventChanges.darwinName as CFString,
            nil,
            .deliverImmediately
        )
    }
    
    /// Navigation titles are drawn by UIKit, so they get Allo through the appearance proxy
    private static func applyAlloToNavigationBars() {
        func scaled(_ name: String, _ size: CGFloat, _ style: UIFont.TextStyle) -> UIFont {
            let base = UIFont(name: name, size: size) ?? .systemFont(ofSize: size)
            return UIFontMetrics(forTextStyle: style).scaledFont(for: base)
        }
        let bar = UINavigationBar.appearance()
        bar.titleTextAttributes = [.font: scaled("Allo-SemiBold", 17, .headline)]
        bar.largeTitleTextAttributes = [.font: scaled("Allo-Bold", 34, .largeTitle)]
    }

    var body: some Scene {
        WindowGroup {
            if !viewModel.hasCompletedOnboarding {
                OnboardingView()
                    .environmentObject(viewModel)
                    // Allo for any text that doesn't set its own font
                    .font(.roundedBody)
                    .preferredColorScheme(.light)
                    .transition(.opacity)
            } else {
                MainTabView()
                    .environmentObject(viewModel)
                    // Allo for any text that doesn't set its own font
                    .font(.roundedBody)
                    .preferredColorScheme(.light)
                    .onReceive(NotificationCenter.default.publisher(for: .didTapEventNotification)) { notification in
                        SupportPrompter.shared.noteArrivedWithPurpose()
                        guard let eventId = notification.userInfo?["eventId"] as? UUID else { return }
                        switch notification.userInfo?["then"] as? String {
                        case "goal":
                            // The goal dial opens over Home, from the counter's card
                            viewModel.loadEvents()
                            viewModel.goalEditRequest = eventId
                        case "share":
                            viewModel.shareRequest = eventId
                            viewModel.openEvent(id: eventId)
                        default:
                            viewModel.openEvent(id: eventId)
                        }
                    }
                    .onReceive(NotificationCenter.default.publisher(for: .eventsChangedExternally)) { _ in
                        viewModel.loadEvents()
                        viewModel.refreshAllNotifications()
                        // e.g. a reset from Control Center pulled down over the app
                        viewModel.checkOutsideResets()
                    }
                    // The latest counter, from the Home Screen long-press menu
                    .onReceive(QuickActions.shared.$counterToOpen.compactMap { $0 }) { id in
                        QuickActions.shared.counterToOpen = nil
                        SupportPrompter.shared.noteArrivedWithPurpose()
                        viewModel.openEvent(id: id)
                    }
                    // Widget taps open sinced://event/<id>; sinced://widget-guide opens the guide
                    .onOpenURL { url in
                        guard url.scheme == "sinced" else { return }
                        SupportPrompter.shared.noteArrivedWithPurpose()
                        Analytics.track("widget_tapped", ["target": url.host ?? "app"])
                        if url.host == "widget-guide" {
                            WidgetGuideRouter.shared.isRequested = true
                            return
                        }
                        guard url.host == "event",
                              let eventId = UUID(uuidString: url.lastPathComponent) else { return }
                        viewModel.openEvent(id: eventId)
                    }
            }
        }
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .active {
                // Pick up resets made from widgets, controls or Siri
                viewModel.loadEvents()
                AppAnalytics.didBecomeActive(viewModel: viewModel)
                CloudSync.shared.appBecameActive()
                QuickActions.shared.refresh(events: viewModel.events)
                // Pick up permission changes made in iOS Settings
                NotificationManager.shared.checkAuthorizationStatus()
                // Reminders are scheduled a limited number of days ahead with
                // pre-computed day counts, so top them up whenever the app is opened
                viewModel.refreshAllNotifications()
                // Hides the guide card once a widget is added, and stops the nudge
                let hasEvents = !viewModel.events.isEmpty
                WidgetStatus.shared.refresh {
                    WidgetNudge.sync(hasEvents: hasEvents)
                }
                // Ask about resets made from a widget, Control Center or Siri
                if viewModel.hasCompletedOnboarding {
                    viewModel.checkOutsideResets()
                    // Only when there was no reset to ask about
                    viewModel.checkMilestones()
                }
                // Someone a week or more into a run may be happy to rate the app
                if viewModel.hasCompletedOnboarding {
                    ReviewPrompter.considerOnForeground(events: viewModel.events)
                    // Now and then, after a milestone or a share, a gentle ask for a tip
                    SupportPrompter.shared.consider(viewModel: viewModel)
                    // Once: a reminder for someone notifications were never asked about
                    ReminderOffer.shared.consider(viewModel: viewModel)
                }
            } else if newPhase == .background {
                // Private counters hide again until the next Face ID
                PrivacyLock.shared.lock()
                // Names, privacy and the latest counter may have changed
                QuickActions.shared.refresh(events: viewModel.events)
                SupportPrompter.shared.noteBackground()
                ReminderOffer.shared.noteBackground()
                AppAnalytics.didEnterBackground()
            }
        }
    }
}

extension Notification.Name {
    /// Posted when an intent outside the app's UI changed events
    static let eventsChangedExternally = Notification.Name("eventsChangedExternally")
}
