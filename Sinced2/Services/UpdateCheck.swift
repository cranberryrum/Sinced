//
//  UpdateCheck.swift
//  Sinced2
//
//  Knows when the App Store has a newer Sinced than this one. Most phones
//  update by themselves, so it stays quiet:
//
//  - Settings has a row for as long as there's an update.
//  - Home has one card, only for someone two weeks behind. It takes its turn
//    with the other asks (see Asks), and once put away stays away for that version.
//  - An important update opens a sheet, at most once a day. That's for a bug
//    that could cost people their counters, and is switched on by hand:
//    app-update.json at the root of the public GitHub repo (main branch), e.g.
//      { "important": { "below": "2.3.1", "message": "Why it matters." } }
//    reaches everyone under 2.3.1, once 2.3.1 is on the App Store. `null` is off.
//
//  The version comes from Apple's public listing. Neither request says
//  anything about the person or their counters.
//

import Combine
import SwiftUI

/// What's known about updates, and what follows from it
struct UpdateState: Codable, Equatable {
    struct Release: Codable, Equatable {
        let version: String
        let releasedAt: Date
        let minimumOS: String
    }

    struct Important: Codable, Equatable {
        /// Versions under this one should update
        let below: String
        let message: String
    }

    static let patience: TimeInterval = 14 * 24 * 3600

    var release: Release?
    var important: Important?
    /// The version that was installed when an update first came out, and when that was
    var behindVersion: String?
    var behindSince: Date?

    /// The newer version, if this phone can run it
    func available(installed: String, os: String) -> Release? {
        guard let release, AppVersion.isNewer(release.version, than: installed),
              !AppVersion.isNewer(release.minimumOS, than: os) else { return nil }
        return release
    }

    /// Counted from the first update missed, so frequent releases don't keep restarting the wait
    mutating func noteRelease(_ new: Release, installed: String) {
        release = new
        if !AppVersion.isNewer(new.version, than: installed) {
            behindVersion = nil
            behindSince = nil
        } else if behindVersion != installed {
            behindVersion = installed
            behindSince = new.releasedAt
        }
    }

    func isFarBehind(installed: String, now: Date) -> Bool {
        guard behindVersion == installed, let behindSince else { return false }
        return now >= behindSince.addingTimeInterval(Self.patience)
    }

    /// Only once the fix can be had
    func importantMessage(installed: String, os: String) -> String? {
        guard let important, AppVersion.isNewer(important.below, than: installed),
              let release = available(installed: installed, os: os),
              !AppVersion.isNewer(important.below, than: release.version) else { return nil }
        return important.message
    }

    // MARK: Reading the two answers

    static func release(from data: Data) -> Release? {
        struct Listing: Decodable {
            struct App: Decodable {
                let version: String
                let currentVersionReleaseDate: Date
                let minimumOsVersion: String
            }
            let results: [App]
        }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        guard let app = try? decoder.decode(Listing.self, from: data).results.first else { return nil }
        return Release(version: app.version, releasedAt: app.currentVersionReleaseDate, minimumOS: app.minimumOsVersion)
    }

    struct Notice: Decodable { let important: Important? }

    static func notice(from data: Data) -> Notice? { try? JSONDecoder().decode(Notice.self, from: data) }
}

@MainActor
final class UpdateCheck: ObservableObject {
    static let shared = UpdateCheck()

    private static let listingURL = URL(string: "https://itunes.apple.com/lookup?id=\(AppStoreLinks.appID)")!
    private static let noticeURL = URL(string: "https://raw.githubusercontent.com/cranberryrum/Sinced/main/app-update.json")!

    private static let stateKey = "update.state"
    private static let checkedKey = "update.checkedAt"
    private static let cardVersionKey = "update.cardVersion"
    private static let cardShownKey = "update.cardShownAt"
    private static let cardDismissedKey = "update.cardDismissed"
    private static let importantShownKey = "update.importantShownAt"

    struct ImportantUpdate: Identifiable {
        let id = UUID()
        let message: String
    }

    @Published private(set) var state: UpdateState
    /// The important update's sheet, while it's up
    @Published var important: ImportantUpdate?

    private var defaults: UserDefaults { .standard }
    private let installed = AppVersion.number
    private let os: String = {
        let v = ProcessInfo.processInfo.operatingSystemVersion
        return "\(v.majorVersion).\(v.minorVersion).\(v.patchVersion)"
    }()

    private init() { state = Self.saved }

    private static var saved: UpdateState {
        UserDefaults.standard.data(forKey: stateKey)
            .flatMap { try? JSONDecoder().decode(UpdateState.self, from: $0) } ?? UpdateState()
    }

    /// The update on offer, if there is one
    var available: UpdateState.Release? { state.available(installed: installed, os: os) }

    /// Twice a day at most. Keeps what it knew when a request fails.
    func refreshIfDue(now: Date = Date()) {
        #if DEBUG
        if pretend != .real { return }
        #endif
        if let last = defaults.object(forKey: Self.checkedKey) as? Date, last <= now, now < last.addingTimeInterval(12 * 3600) { return }
        Task {
            async let listing = Self.fetch(Self.listingURL)
            async let notice = Self.fetch(Self.noticeURL)
            let (listingData, noticeData) = await (listing, notice)
            #if DEBUG
            if pretend != .real { return }
            #endif

            var new = state
            if let release = listingData.flatMap(UpdateState.release) {
                new.noteRelease(release, installed: installed)
                defaults.set(now, forKey: Self.checkedKey)
            }
            if let answer = noticeData.flatMap(UpdateState.notice) { new.important = answer.important }
            guard new != state else { return }
            withAnimation(.layout) { state = new }
            defaults.set(try? JSONEncoder().encode(new), forKey: Self.stateKey)
        }
    }

    private nonisolated static func fetch(_ url: URL) async -> Data? {
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        request.setValue("Sinced-iOS", forHTTPHeaderField: "User-Agent")
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200 else { return nil }
        return data
    }

    // MARK: - The card on Home

    /// The update to show a card for. It has its week once it has shown;
    /// before that it waits its turn.
    var cardRelease: UpdateState.Release? {
        let now = Date()
        guard let release = available, state.isFarBehind(installed: installed, now: now),
              defaults.string(forKey: Self.cardDismissedKey) != release.version else { return nil }
        if defaults.string(forKey: Self.cardVersionKey) == release.version,
           let shownAt = defaults.object(forKey: Self.cardShownKey) as? Date {
            return now < shownAt.addingTimeInterval(AskBudget.week) ? release : nil
        }
        return AskBudget.shared.isOpen(now: now) ? release : nil
    }

    func recordCardShown(_ release: UpdateState.Release) {
        guard defaults.string(forKey: Self.cardVersionKey) != release.version else { return }
        defaults.set(release.version, forKey: Self.cardVersionKey)
        defaults.set(Date(), forKey: Self.cardShownKey)
        AskBudget.shared.record(.update)
        Analytics.track("update_card_shown", ["to_version": release.version])
    }

    func dismissCard(_ release: UpdateState.Release) {
        Analytics.track("update_card_dismissed", ["to_version": release.version])
        objectWillChange.send()
        defaults.set(release.version, forKey: Self.cardDismissedKey)
    }

    // MARK: - The important one

    /// Call when Home is clear
    func showImportantIfDue(now: Date = Date()) -> Bool {
        guard let message = state.importantMessage(installed: installed, os: os) else { return false }
        if let last = defaults.object(forKey: Self.importantShownKey) as? Date, last <= now,
           now < last.addingTimeInterval(24 * 3600) { return false }
        important = ImportantUpdate(message: message)
        return true
    }

    func recordImportantShown() {
        defaults.set(Date(), forKey: Self.importantShownKey)
        Analytics.track("important_update_shown", ["to_version": available?.version ?? ""])
    }

    /// Before going to the App Store
    func noteTapped(from source: String) {
        Analytics.track("update_tapped", ["source": source, "to_version": available?.version ?? ""])
        Analytics.flush()
    }

    // MARK: - Debug page

    #if DEBUG
    enum Pretend: String, CaseIterable { case real = "Real", justOut = "Just out", behind = "Weeks behind", important = "Important" }
    @Published private(set) var pretend = Pretend.real

    func debugSet(_ choice: Pretend) {
        pretend = choice
        guard choice != .real else { return debugReload() }
        for key in [Self.cardVersionKey, Self.cardShownKey, Self.cardDismissedKey, Self.importantShownKey] {
            defaults.removeObject(forKey: key)
        }
        let days: Double = choice == .justOut ? 1 : 30
        let since = Date().addingTimeInterval(-days * 86400)
        state = UpdateState(
            release: .init(version: "9.9", releasedAt: since, minimumOS: "18.0"),
            important: choice == .important ? .init(below: "9.9", message: "This version can lose a counter when iCloud is full. The new one fixes it.") : nil,
            behindVersion: installed, behindSince: since
        )
        if choice == .behind {
            // Straight away, even if something else was asked this week
            defaults.set("9.9", forKey: Self.cardVersionKey)
            defaults.set(Date(), forKey: Self.cardShownKey)
        }
    }

    func debugReload() {
        pretend = .real
        important = nil
        state = Self.saved
    }
    #endif
}
