//
//  ReviewPrompter.swift
//  Sinced2
//
//  Asks for an App Store rating at happy moments, and never right after a reset.
//  Shares one ask a week with the others (see Asks).
//

import StoreKit
import UIKit

enum AppStoreLinks {
    static let appID = "6799975298"
    static let listing = URL(string: "https://apps.apple.com/app/id\(appID)")!
    static let writeReview = URL(string: "https://apps.apple.com/app/id\(appID)?action=write-review")!

    /// The provider token from App Store Connect: Analytics → Campaigns, make
    /// one link there and copy its `pt`. It isn't a secret. Until it's filled
    /// in, every link is the plain listing.
    static let providerToken = ""

    /// Where a link was sent from. Few and broad on purpose: Apple only shows
    /// a campaign once five people have downloaded from it. The website adds
    /// its own (`web-landing`, `web-since`).
    enum Campaign: String, CaseIterable {
        /// The message sent along with a share card
        case share = "app-share"
        /// "Tell a friend" in Settings
        case friend = "app-tell"
    }

    /// A link to the listing for someone new, which App Store Connect can count.
    /// Updates and reviews are for people who have Sinced, so they use the plain ones.
    static func link(for campaign: Campaign, providerToken: String = AppStoreLinks.providerToken) -> URL {
        guard !providerToken.isEmpty,
              var parts = URLComponents(string: "https://apps.apple.com/app/apple-store/id\(appID)") else { return listing }
        parts.queryItems = [
            URLQueryItem(name: "pt", value: providerToken),
            URLQueryItem(name: "ct", value: campaign.rawValue),
            URLQueryItem(name: "mt", value: "8"),
        ]
        return parts.url ?? listing
    }
}

@MainActor
enum ReviewPrompter {
    private static let launchCountKey = "reviewPrompter.launchCount"
    private static let lastPromptKey = "reviewPrompter.lastPromptAt"
    private static let lastVersionKey = "reviewPrompter.lastPromptVersion"

    private static let minimumLaunches = 3
    private static let milestoneRun: TimeInterval = 7 * 24 * 3600
    private static let quietAfterReset: TimeInterval = 48 * 3600
    private static let minimumGap: TimeInterval = 120 * 24 * 3600

    private static var defaults: UserDefaults { .standard }

    static var launchCount: Int { defaults.integer(forKey: launchCountKey) }

    /// Call once per cold launch
    static func noteLaunch() {
        defaults.set(defaults.integer(forKey: launchCountKey) + 1, forKey: launchCountKey)
    }

    /// On opening the app: ask if someone has a run worth celebrating
    static func askIfDue(events: [SinceEvent], mayAsk: () -> Bool) -> Bool {
        guard events.contains(where: { $0.elapsedTime >= milestoneRun }),
              isDue(events: events), mayAsk() else { return false }
        return ask()
    }

    /// A card was just shared, which is about as happy as it gets
    static func considerAfterShare(events: [SinceEvent]) {
        #if DEBUG
        if EventViewModel.screenshotMode { return }
        #endif
        guard isDue(events: events), AskBudget.shared.isOpen() else { return }
        // Let the screen settle before the system sheet appears
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(1.5))
            // Don't interrupt a sheet (reset, add event, share)
            guard !Asks.somethingPresented, AskBudget.shared.isOpen() else { return }
            _ = ask()
        }
    }

    private static func isDue(events: [SinceEvent]) -> Bool {
        guard launchCount >= minimumLaunches else { return false }

        // Someone who slipped up recently isn't in the mood
        let now = Date()
        let recentlyReset = events.contains { event in
            event.history.contains { now.timeIntervalSince($0.at) < quietAfterReset }
        }
        guard !recentlyReset else { return false }

        // Once per version, and well spaced out
        guard defaults.string(forKey: lastVersionKey) != version else { return false }
        if let last = defaults.object(forKey: lastPromptKey) as? Date,
           now.timeIntervalSince(last) < minimumGap { return false }
        return true
    }

    private static var version: String {
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
    }

    private static func ask() -> Bool {
        guard let scene = Asks.activeScene else { return false }
        AppStore.requestReview(in: scene)
        // iOS decides whether it really shows; this is the ask
        Analytics.track("review_prompt_requested")
        defaults.set(Date(), forKey: lastPromptKey)
        defaults.set(version, forKey: lastVersionKey)
        AskBudget.shared.record(.review)
        return true
    }
}
