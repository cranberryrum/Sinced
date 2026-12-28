//
//  Haptics.swift
//  Sinced2
//
//  The moments the phone taps back. Only these: when every button buzzes,
//  the ones that matter can't be felt.
//

import UIKit

enum Haptics {
    /// Something was kept: a counter, a photo, a reminder
    static func saved() { notify(.success) }
    /// It couldn't be kept
    static func saveFailed() { notify(.warning) }
    /// A counter went back to zero, or the reset was undone
    static func reset() { notify(.success) }
    static func milestone() { notify(.success) }
    /// An app icon or a share card reached the middle of its carousel, like a dial clicking round
    static func tick() { ticker.selectionChanged() }
    /// Kept, since ticks come quickly one after another
    private static let ticker = UISelectionFeedbackGenerator()

    /// The thank-you letter: it lands on its back, the seal lets go, and a
    /// poke at the monster
    static func letterLands() { UIImpactFeedbackGenerator(style: .soft).impactOccurred(intensity: 0.8) }
    static func sealOpens() { UIImpactFeedbackGenerator(style: .rigid).impactOccurred() }
    static func poke() { UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.7) }

    private static func notify(_ type: UINotificationFeedbackGenerator.FeedbackType) {
        UINotificationFeedbackGenerator().notificationOccurred(type)
    }
}
