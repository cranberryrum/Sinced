//
//  PrivacyLock.swift
//  Sinced2
//
//  Face ID for private counters. One unlock shows every private counter
//  until Sinced goes to the background, which locks them again.
//

import Combine
import LocalAuthentication
import SwiftUI

@MainActor
final class PrivacyLock: ObservableObject {
    static let shared = PrivacyLock()

    /// Private counters show their names and photos
    @Published private(set) var isUnlocked = false
    private var unlocking = false

    private init() {}

    /// The counter as it should be drawn right now: private ones stay
    /// masked until unlocked
    func display(_ event: SinceEvent) -> SinceEvent {
        isUnlocked ? event : event.masked
    }

    /// Whether this counter can be opened without asking first
    func canOpen(_ event: SinceEvent) -> Bool {
        !event.isPrivate || isUnlocked
    }

    /// Asks for Face ID (or the passcode). Returns true once unlocked.
    @discardableResult
    func unlock() async -> Bool {
        if isUnlocked { return true }
        guard !unlocking else { return false }
        unlocking = true
        defer { unlocking = false }
        let context = LAContext()
        context.localizedCancelTitle = "Not now"
        var error: NSError?
        // Face ID, Touch ID, or the passcode when neither is set up
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else {
            // No passcode on this phone: nothing to check against
            isUnlocked = true
            return true
        }
        do {
            let ok = try await context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Show your private counters")
            if ok {
                withAnimation(.layout) { isUnlocked = true }
                Analytics.track("private_unlocked")
            }
            return ok
        } catch {
            return false
        }
    }

    /// Runs `action` once unlocked, or `onCancel` if Face ID is cancelled
    func whenUnlocked(_ event: SinceEvent, _ action: @escaping () -> Void, onCancel: (() -> Void)? = nil) {
        guard !canOpen(event) else { return action() }
        Task {
            if await unlock() { action() } else { onCancel?() }
        }
    }

    func lock() {
        guard isUnlocked else { return }
        isUnlocked = false
    }
}
