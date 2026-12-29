//
//  WhatsNew.swift
//  Sinced2
//
//  Once after updating, a sheet with the best of the new version. iPhones
//  update apps by themselves, so most people never learn what changed.
//
//  Not shown to someone who just installed Sinced: it's all new to them.
//
//  For a release worth telling about, change `version` and the rows in
//  WhatsNewSheet. For a small one, leave both alone: people who skipped the
//  last big one still get it, and nobody sees it twice.
//

import Combine
import Foundation

@MainActor
final class WhatsNew: ObservableObject {
    static let shared = WhatsNew()

    /// The release the sheet is about
    nonisolated static let version = "2.2"
    nonisolated private static let seenKey = "whatsNew.seen"

    @Published var isPresented = false
    /// The icon picker, opened from the sheet once it has closed
    @Published var showsIcons = false
    private var wantsIcons = false

    private init() {}

    /// At launch, before anything shows: a new person has nothing to catch up on
    nonisolated static func noteLaunch(defaults: UserDefaults = .standard) {
        guard defaults.string(forKey: seenKey) == nil, !defaults.bool(forKey: "hasCompletedOnboarding") else { return }
        defaults.set(version, forKey: seenKey)
    }

    nonisolated static func isDue(defaults: UserDefaults = .standard) -> Bool {
        guard let seen = defaults.string(forKey: seenKey) else { return true }
        return AppVersion.isNewer(version, than: seen)
    }

    /// Call when Home is clear. Isn't an ask, so it doesn't use up the week's one.
    func showIfDue() -> Bool {
        guard Self.isDue() else { return false }
        isPresented = true
        return true
    }

    // MARK: - From the sheet

    func recordShown() {
        UserDefaults.standard.set(Self.version, forKey: Self.seenKey)
        Analytics.track("whats_new_shown", ["version": Self.version])
    }

    func pickIcon() {
        Analytics.track("whats_new_action", ["action": "icons"])
        wantsIcons = true
        isPresented = false
    }

    func didClose() {
        showsIcons = wantsIcons
        wantsIcons = false
    }
}
