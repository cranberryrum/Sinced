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

    private static func notify(_ type: UINotificationFeedbackGenerator.FeedbackType) {
        UINotificationFeedbackGenerator().notificationOccurred(type)
    }
}
