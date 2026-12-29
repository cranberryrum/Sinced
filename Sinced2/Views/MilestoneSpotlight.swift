//
//  MilestoneSpotlight.swift
//  Sinced2
//
//  A milestone celebrated where the counter lives. Home dims and steps back,
//  the card that reached it lifts a little and counts up from 0 to the
//  milestone, then lands with one firm tap and a line of words. No confetti:
//  the number is the celebration. Under the card there's a quiet "Share it",
//  and a big one also gets "Leave a tip", with sharing drawn in to an icon
//  beside it. A counter about a loss gets neither, no count up and no tap:
//  only how long it's been. Tap the card to open the counter; tap anywhere
//  else to carry on.
//

import SwiftUI
import UIKit
import Combine

struct MilestoneSpotlight: View {
    let celebration: MilestoneCelebration
    let event: SinceEvent
    /// Where the card sits on home, in window coordinates
    let cardFrame: CGRect?
    /// About a loss: the number is simply there
    let isQuiet: Bool
    /// Not for a private counter, or one about a loss
    let offersShare: Bool
    /// Whether this one gets the tip line; asked once, when the count lands
    let offersTip: () -> Bool
    let onOpen: () -> Void
    let onShare: () -> Void
    let onTip: () -> Void
    let onDismiss: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var dimmed = false
    @State private var lifted = false
    @State private var count = 0
    @State private var showsWords = false
    @State private var showsShare = false
    @State private var showsTip = false

    private var words: String {
        Milestones.words(for: celebration.days, isGoal: celebration.isGoal && !isQuiet,
                         isComeback: celebration.isComeback && !isQuiet)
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
                    countOverride: isQuiet ? celebration.days : count,
                    subtitleOverride: showsWords ? words : nil
                )
                .frame(width: card.width, height: card.height)
                .scaleEffect(lifted ? 1.04 : 1)
                .elevation(lifted ? .floating : .resting)
                // Only the card itself opens the event; the rest closes
                .contentShape(RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
                .onTapGesture {
                    finish(onOpen)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(event.title), \(Milestones.label(celebration.days)). \(words)")
                .accessibilityHint("Opens the counter")
                .accessibilityAddTraits(.isButton)
                .position(x: card.midX - screen.minX, y: card.midY - screen.minY)

                if showsShare || showsTip {
                    HStack(spacing: 4) {
                        if showsTip { tipButton }
                        if showsShare { shareButton }
                    }
                    .position(x: card.midX - screen.minX, y: card.maxY - screen.minY + 38)
                    .transition(.opacity)
                }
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

    private var tipButton: some View {
        Button { finish(onTip) } label: {
            Text("Leave a tip")
                .font(.text(.note, weight: .semibold))
                .foregroundStyle(.white)
                .padding(.horizontal, 16)
                .frame(height: 36)
                .background(Capsule().fill(Color.ink))
                // Easier to hit than it looks
                .frame(minHeight: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("Shows the tip amounts")
    }

    /// Words when it's alone, an icon when there's a tip line: both in words
    /// would run off the screen under a card in the left column
    private var shareButton: some View {
        Button { finish(onShare) } label: {
            Group {
                if showsTip {
                    Image(systemName: "square.and.arrow.up")
                        .font(.icon(.small, weight: .semibold))
                        .frame(width: 36)
                } else {
                    Text("Share it")
                        .font(.text(.note, weight: .semibold))
                        .padding(.horizontal, 16)
                }
            }
            .foregroundStyle(Color.ink)
            .frame(height: 36)
            .background(Capsule().fill(Color.white))
            .frame(minWidth: 44, minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Share it")
        .accessibilityHint("Opens the share cards")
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
        withAnimation(.enter) { dimmed = true }
        withAnimation(reduceMotion ? .enter : .layout) {
            lifted = !reduceMotion
        }
        withAnimation(.layout) { count = 0 }
        try? await Task.sleep(for: .seconds(0.45))
        guard !Task.isCancelled else { return }

        let days = celebration.days
        if isQuiet {
            count = days
        } else if reduceMotion {
            withAnimation(.enter) { count = days }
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
                withAnimation(.press) { count = Int((Double(days) * p).rounded()) }
            }
        }

        // Land: one firm tap and the words
        guard !Task.isCancelled else { return }
        if !isQuiet { Haptics.milestone() }
        withAnimation(.enter) {
            showsWords = !isQuiet
            showsShare = offersShare
            showsTip = offersTip()
        }
        AccessibilityNotification.Announcement(isQuiet
            ? "\(Milestones.label(days)) since \(event.titleAfterSince)"
            : "\(event.title) reached \(Milestones.label(days)). \(words)").post()

        try? await Task.sleep(for: .seconds(3.6))
        guard !Task.isCancelled else { return }
        withAnimation(.exit) { showsWords = false }
    }

    private func finish(_ action: () -> Void) {
        withAnimation(.enter) {
            lifted = false
            dimmed = false
            showsShare = false
            showsTip = false
            count = celebration.days
        }
        action()
    }
}
