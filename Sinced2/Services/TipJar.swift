//
//  TipJar.swift
//  Sinced2
//
//  Voluntary tips through In-App Purchase. Each tier is a consumable, so
//  people can tip more than once. Apple shows each price in the buyer's
//  local currency and handles payment, tax and refunds.
//
//  Product IDs must match the consumables created in App Store Connect
//  (and Sinced.storekit for local testing).
//

import Combine
import StoreKit
import SwiftUI

@MainActor
final class TipJar: ObservableObject {
    static let shared = TipJar()

    struct Tier: Identifiable {
        let id: String
        let name: String
        let symbol: String
        let tint: Color
    }

    /// Smallest to largest; the order they're shown in
    static let tiers: [Tier] = [
        Tier(id: "com.kolteaditya.Sinced2.tip.small", name: "Coffee", symbol: "cup.and.saucer.fill", tint: Color(hex: "C47F4A")),
        Tier(id: "com.kolteaditya.Sinced2.tip.medium", name: "Lunch", symbol: "takeoutbag.and.cup.and.straw.fill", tint: Color(hex: "D9A23B")),
        Tier(id: "com.kolteaditya.Sinced2.tip.large", name: "Dinner", symbol: "fork.knife", tint: Color.primaryGreen)
    ]

    enum LoadState { case loading, loaded, unavailable }

    @Published private(set) var products: [String: Product] = [:]
    @Published private(set) var loadState: LoadState = .loading
    /// The tier being paid for right now, if any
    @Published private(set) var purchasing: String?
    @Published private(set) var tipCount: Int
    /// Nil if the last tip was before 2.2, which didn't keep the day
    private(set) var lastTipDate: Date?
    /// How many tips there were when the letter was last read
    @Published private var letterReadAt: Int
    /// Set when a tip goes through while the tip jar is on screen; shows the thank-you sheet
    @Published var thanks: Thanks?

    struct Thanks: Identifiable {
        /// Where the tip came from, as analytics names it
        enum Source: String {
            case settings
            /// The sheet that opens by itself now and then
            case prompt = "support_ask"
            /// The tip line under a big milestone
            case milestone
            /// The tip line in the app icon sheet
            case appIcon = "app_icon"
        }
        let id = UUID()
        let tier: Tier
        let source: Source
        /// Which tip this is for this person: 1 for their first
        let count: Int
    }

    private static let tipCountKey = "tipJar.tipCount"
    private static let lastTipKey = "tipJar.lastTipDate"
    private static let letterReadKey = "tipJar.letterReadAt"
    private var updatesTask: Task<Void, Never>?
    #if DEBUG
    @Published private(set) var debugStore = DebugStore.real
    #endif

    private init() {
        tipCount = UserDefaults.standard.integer(forKey: Self.tipCountKey)
        lastTipDate = UserDefaults.standard.object(forKey: Self.lastTipKey) as? Date
        letterReadAt = UserDefaults.standard.integer(forKey: Self.letterReadKey)
        #if DEBUG
        // Launch with -SincedDemoLetter to have tipped once, with the letter
        // still unread, or -SincedDemoLetters for a third tip. In memory only.
        if Self.isLetterDemo {
            tipCount = ProcessInfo.processInfo.arguments.contains("-SincedDemoLetters") ? 3 : 1
            lastTipDate = Date()
            letterReadAt = 0
        }
        #endif
    }

    var hasTipped: Bool { tipCount > 0 }

    /// Each tip brings a letter. People who tipped before letters have one waiting too.
    var hasUnreadLetter: Bool { Self.hasUnreadLetter(tipCount: tipCount, readAt: letterReadAt) }

    nonisolated static func hasUnreadLetter(tipCount: Int, readAt: Int) -> Bool { tipCount > readAt }

    func letterRead() {
        guard hasUnreadLetter else { return }
        letterReadAt = tipCount
        #if DEBUG
        if Self.isLetterDemo { return }
        #endif
        UserDefaults.standard.set(tipCount, forKey: Self.letterReadKey)
    }

    /// Call once at launch: finishes purchases that complete outside the
    /// purchase sheet (Ask to Buy, interrupted payments, other devices)
    func start() {
        guard updatesTask == nil else { return }
        updatesTask = Task { [weak self] in
            for await result in Transaction.updates {
                await self?.handle(result)
            }
        }
        Task { await loadProducts() }
    }

    #if DEBUG
    private static var isLetterDemo: Bool {
        !Set(ProcessInfo.processInfo.arguments).isDisjoint(with: ["-SincedDemoLetter", "-SincedDemoLetters"])
    }

    /// Launch with -SincedTipPreview to show the tip jar with its App Store
    /// prices when no store is available (for the App Review screenshot)
    static var previewMode: Bool { ProcessInfo.processInfo.arguments.contains("-SincedTipPreview") || shared.debugStore.pretends }

    // MARK: Debug page

    enum DebugTip: String, CaseIterable {
        case never = "Never", unread = "Once, letter waiting", read = "Once, letter read", thirdTip = "Three times, letter waiting"
    }

    /// How the App Store answers. The pretend ones charge nothing.
    enum DebugStore: String, CaseIterable {
        case real = "Real", paid = "Pretend, goes through", pending = "Pretend, needs approval"
        case failed = "Pretend, fails", loading = "Still loading", unavailable = "Unavailable"
        var pretends: Bool { self == .paid || self == .pending || self == .failed }
    }

    var debugTip: DebugTip {
        guard hasTipped else { return .never }
        return !hasUnreadLetter ? .read : tipCount > 1 ? .thirdTip : .unread
    }

    func debugSet(_ tip: DebugTip) {
        let count = tip == .never ? 0 : tip == .thirdTip ? 3 : 1
        saveTips(count, date: count > 0 ? Date() : nil)
        letterReadAt = tip == .read ? count : 0
        UserDefaults.standard.set(letterReadAt, forKey: Self.letterReadKey)
    }

    func debugSet(_ store: DebugStore) {
        debugStore = store
        loadState = .loading
        Task { await loadProducts() }
    }

    /// Back to what's saved, and to the real App Store
    func debugReload() {
        lastTipDate = UserDefaults.standard.object(forKey: Self.lastTipKey) as? Date
        tipCount = UserDefaults.standard.integer(forKey: Self.tipCountKey)
        letterReadAt = UserDefaults.standard.integer(forKey: Self.letterReadKey)
        debugSet(.real)
    }

    private func pretendTip(_ tier: Tier, from source: Thanks.Source) async {
        purchasing = tier.id
        defer { purchasing = nil }
        try? await Task.sleep(for: .seconds(1.6))
        switch debugStore {
        case .pending: showPending()
        case .failed: showFailed()
        default:
            saveTips(tipCount + 1, date: Date())
            thanks = Thanks(tier: tier, source: source, count: tipCount)
        }
    }
    #endif

    /// The price to show when the store hasn't answered, in preview only
    static func previewPrice(_ tier: Tier) -> String? {
        #if DEBUG
        guard previewMode else { return nil }
        return ["com.kolteaditya.Sinced2.tip.small": "$1.99", "com.kolteaditya.Sinced2.tip.medium": "$4.99", "com.kolteaditya.Sinced2.tip.large": "$9.99"][tier.id]
        #else
        return nil
        #endif
    }

    func loadProducts() async {
        #if DEBUG
        if Self.previewMode { loadState = .loaded; return }
        if debugStore == .loading { loadState = .loading; return }
        if debugStore == .unavailable { loadState = .unavailable; return }
        #endif
        if loadState == .loaded, !products.isEmpty { return }
        loadState = .loading
        do {
            let fetched = try await Product.products(for: Self.tiers.map(\.id))
            products = Dictionary(uniqueKeysWithValues: fetched.map { ($0.id, $0) })
            loadState = fetched.isEmpty ? .unavailable : .loaded
        } catch {
            loadState = .unavailable
        }
    }

    func tip(_ tier: Tier, from source: Thanks.Source = .settings, moment: String? = nil) async {
        guard purchasing == nil else { return }
        #if DEBUG
        if debugStore.pretends { return await pretendTip(tier, from: source) }
        // "Still loading" and "Unavailable" mustn't reach the real App Store
        guard debugStore == .real else { return }
        #endif
        guard let product = products[tier.id] else { return }
        purchasing = tier.id
        defer { purchasing = nil }
        let tipProps: [String: Any?] = [
            "tier": tier.name.lowercased(),
            "source": source.rawValue,
            "moment": moment,
            "price": NSDecimalNumber(decimal: product.price).doubleValue,
            "currency": product.priceFormatStyle.currencyCode,
            "previous_tips": tipCount,
        ]
        Analytics.track("tip_started", tipProps)

        do {
            switch try await product.purchase() {
            case .success(let result):
                if await handle(result, toast: false) {
                    thanks = Thanks(tier: tier, source: source, count: tipCount)
                    Analytics.track("tip_purchased", tipProps)
                }
            case .pending:
                Analytics.track("tip_pending", tipProps)
                // Ask to Buy or a payment that needs approval; Transaction.updates picks it up later
                showPending()
            case .userCancelled:
                Analytics.track("tip_cancelled", tipProps)
            @unknown default:
                break
            }
        } catch {
            Analytics.track("tip_failed", tipProps)
            showFailed()
        }
    }

    private func showPending() {
        ToastManager.shared.show("Waiting for approval", subtitle: "Your tip goes through once it’s approved.", icon: "hourglass")
    }

    private func showFailed() {
        ToastManager.shared.show("Couldn’t send the tip", subtitle: "Nothing was charged. Try again in a bit.", kind: .error)
    }

    private func saveTips(_ count: Int, date: Date?) {
        // The day isn't published, so it goes first
        lastTipDate = date
        tipCount = count
        UserDefaults.standard.set(count, forKey: Self.tipCountKey)
        UserDefaults.standard.set(date, forKey: Self.lastTipKey)
    }

    /// Counts and finishes a tip. Returns whether it was a new, valid tip.
    /// Tips that arrive later (Ask to Buy) get a toast, since the person may be anywhere in the app.
    @discardableResult
    private func handle(_ result: VerificationResult<StoreKit.Transaction>, toast: Bool = true) async -> Bool {
        guard case .verified(let transaction) = result else { return false }
        defer { Task { await transaction.finish() } }
        // A refunded tip is just finished; nothing to take back in the app
        guard transaction.revocationDate == nil else { return false }
        saveTips(tipCount + 1, date: transaction.purchaseDate)
        if toast {
            // Arrived later: Ask to Buy, or a payment finished outside the sheet
            let product = products[transaction.productID]
            Analytics.track("tip_purchased", [
                "tier": Self.tiers.first { $0.id == transaction.productID }?.name.lowercased(),
                "source": "deferred",
                "price": product.map { NSDecimalNumber(decimal: $0.price).doubleValue },
                "currency": product?.priceFormatStyle.currencyCode,
                "previous_tips": tipCount - 1,
            ])
            ToastManager.shared.show("Thank you for the tip", subtitle: "There’s a letter for you in Settings.", icon: "heart.fill", kind: .success)
        }
        return true
    }
}
