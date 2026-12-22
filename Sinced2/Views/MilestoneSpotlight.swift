//
//  MilestoneSpotlight.swift
//  Sinced2
//
//  A milestone celebrated where the counter lives. Home dims and steps back,
//  the card that reached it lifts a little and counts up from 0 to the
//  milestone, then lands with one firm tap and a line of words. No confetti:
//  the number is the celebration. Tap the card to open the counter; tap
//  anywhere else to carry on.
//

import SwiftUI
import UIKit
import Combine

struct MilestoneSpotlight: View {
    let celebration: MilestoneCelebration
    let event: SinceEvent
    /// Where the card sits on home, in window coordinates
    let cardFrame: CGRect?
    let onOpen: () -> Void
    let onDismiss: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var dimmed = false
    @State private var lifted = false
    @State private var count = 0
    @State private var showsWords = false

    private var words: String {
        Milestones.words(for: celebration.days, isGoal: celebration.isGoal, isComeback: celebration.isComeback)
    }

    var body: some View {
        GeometryReader { proxy in
            let screen = proxy.frame(in: .global)
            let card = placement(in: screen)
            ZStack(alignment: .topLeading) {
                // Everything else steps back
                Color.black
                    .opacity(dimmed ? 0.42 : 0)
                    .contentShape(Rectangle())
                    .onTapGesture { finish(onDismiss) }
                    .accessibilityLabel("Close")
                    .accessibilityAddTraits(.isButton)

                HomeEventCardView(
                    event: event,
                    countOverride: count,
                    subtitleOverride: showsWords ? words : nil
                )
                .frame(width: card.width, height: card.height)
                .scaleEffect(lifted ? 1.04 : 1)
                .shadow(color: .black.opacity(lifted ? 0.18 : 0.1), radius: lifted ? 20 : 9, y: lifted ? 12 : 8)
                // Only the card itself opens the event; the rest closes
                .contentShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
                .onTapGesture {
                    HapticManager.shared.light()
                    finish(onOpen)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(event.title), \(Milestones.label(celebration.days)). \(words)")
                .accessibilityHint("Opens the counter")
                .accessibilityAddTraits(.isButton)
                .position(x: card.midX - screen.minX, y: card.midY - screen.minY)
            }
        }
        .ignoresSafeArea()
        // VoiceOver stays on the moment, and its two-finger scrub closes it
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isModal)
        .accessibilityAction(.escape) { finish(onDismiss) }
        .transition(.opacity)
        .task { await play() }
    }

    /// The card's own place on home when it's in view; otherwise the middle
    /// of the screen, so the moment never plays off-screen
    private func placement(in screen: CGRect) -> CGRect {
        if let frame = cardFrame, frame.width > 0,
           frame.minY > screen.minY + 80, frame.maxY < screen.maxY - 110 {
            return frame
        }
        let side = min(screen.width * 0.56, 240)
        return CGRect(x: screen.midX - side / 2, y: screen.midY - side / 2 - 30, width: side, height: side)
    }

    private func play() async {
        // Home dims and the card lifts, its number dropping to 0 to start
        withAnimation(.timingCurve(0.23, 1, 0.32, 1, duration: 0.45)) { dimmed = true }
        withAnimation(reduceMotion ? .easeOut(duration: 0.2) : .spring(duration: 0.5, bounce: 0.1)) {
            lifted = !reduceMotion
        }
        withAnimation(.snappy(duration: 0.3)) { count = 0 }
        try? await Task.sleep(for: .seconds(0.45))
        guard !Task.isCancelled else { return }

        let days = celebration.days
        if reduceMotion {
            withAnimation(.easeOut(duration: 0.2)) { count = days }
        } else {
            // Quick at first, slowing into the milestone. Long milestones
            // count in jumps, so it's never more than 40 steps.
            let steps = min(days, 40)
            let total = 1.6
            var elapsed = 0.0
            for k in 1...max(steps, 1) {
                let p = Double(k) / Double(max(steps, 1))
                let at = total * pow(p, 1.8)
                try? await Task.sleep(for: .seconds(max(0, at - elapsed)))
                elapsed = at
                guard !Task.isCancelled else { return }
                withAnimation(.snappy(duration: 0.22)) { count = Int((Double(days) * p).rounded()) }
            }
        }

        // Land: one firm tap and the words
        guard !Task.isCancelled else { return }
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        withAnimation(.easeOut(duration: 0.25)) { showsWords = true }
        AccessibilityNotification.Announcement("\(event.title) reached \(Milestones.label(days)). \(words)").post()

        try? await Task.sleep(for: .seconds(3.6))
        guard !Task.isCancelled else { return }
        withAnimation(.easeOut(duration: 0.25)) { showsWords = false }
    }

    private func finish(_ action: () -> Void) {
        withAnimation(.timingCurve(0.23, 1, 0.32, 1, duration: 0.3)) {
            lifted = false
            dimmed = false
            count = celebration.days
        }
        action()
    }
}
