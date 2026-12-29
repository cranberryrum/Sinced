//
//  FeaturePager.swift
//  Sinced2
//
//  A release's features, one at a time, each acted out on a coloured stage.
//  Plays through once by itself, then waits. Tap the right side for the next
//  one and the left for the one before, or swipe.
//
//  Used after updating (WhatsNewSheet, with moving scenes) and before
//  (UpdateSheet, with pictures from app-update.json).
//

import SwiftUI

struct Feature: Identifiable {
    enum Scene {
        case styles(SinceEvent)
        case icons
        case undo(SinceEvent)
        case hold
        case picture(UIImage)
        case counter(SinceEvent)
    }

    let title: String
    let detail: String
    let color: Color
    let scene: Scene
    var id: String { title }
}

struct FeaturePager: View {
    let features: [Feature]
    /// Every feature reached, for analytics
    var onReach: (Int) -> Void = { _ in }

    static let stageHeight: CGFloat = 280
    private static let pace: TimeInterval = 4

    @State private var page = 0
    @State private var fill: CGFloat = 0
    /// Stops once someone takes over, or it has played through
    @State private var plays = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver

    private var isPlaying: Bool { plays && !reduceMotion && !voiceOver && features.count > 1 }

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            stage
            words
                .padding(.horizontal, 12)
        }
        .task(id: page) {
            onReach(page)
            guard isPlaying else { fill = 1; return }
            fill = 0
            withAnimation(.linear(duration: Self.pace)) { fill = 1 }
            try? await Task.sleep(for: .seconds(Self.pace))
            guard !Task.isCancelled, isPlaying else { return }
            if page < features.count - 1 { go(to: page + 1) } else { plays = false }
        }
    }

    private func go(to new: Int) {
        guard features.indices.contains(new), new != page else { return }
        withAnimation(.enter) { page = new }
    }

    private func turn(_ step: Int) {
        plays = false
        fill = 1
        go(to: page + step)
    }

    private var stage: some View {
        ZStack {
            ForEach(Array(features.enumerated()), id: \.element.id) { index, feature in
                if index == page {
                    ZStack {
                        feature.color
                        FeatureScene(scene: feature.scene)
                    }
                    .transition(.opacity)
                }
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: Self.stageHeight)
        .overlay(alignment: .top) { if features.count > 1 { segments } }
        .clipShape(RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
        .contentShape(Rectangle())
        .gesture(
            DragGesture(minimumDistance: 24).onEnded { drag in
                guard abs(drag.translation.width) > abs(drag.translation.height) else { return }
                turn(drag.translation.width < 0 ? 1 : -1)
            }
        )
        .overlay {
            GeometryReader { proxy in
                HStack(spacing: 0) {
                    Color.clear.contentShape(Rectangle()).frame(width: proxy.size.width / 3).onTapGesture { turn(-1) }
                    Color.clear.contentShape(Rectangle()).onTapGesture { turn(1) }
                }
            }
        }
        .accessibilityHidden(true)
    }

    private var segments: some View {
        HStack(spacing: 4) {
            ForEach(features.indices, id: \.self) { index in
                Capsule()
                    .fill(Color.black.opacity(0.12))
                    .overlay(alignment: .leading) {
                        GeometryReader { proxy in
                            Rectangle().fill(.white)
                                .frame(width: proxy.size.width * (index < page ? 1 : index == page ? fill : 0))
                        }
                    }
                    .clipShape(Capsule())
                    .frame(height: 4)
            }
        }
        .padding(.horizontal, 18)
        .padding(.top, 14)
    }

    /// Every feature's words take up room, so the sheet keeps its height
    private var words: some View {
        ZStack(alignment: .topLeading) {
            ForEach(Array(features.enumerated()), id: \.element.id) { index, feature in
                VStack(alignment: .leading, spacing: 6) {
                    Text(feature.title)
                        .font(.scaledText(.sentence, weight: .semibold))
                        .foregroundStyle(Color.ink)
                    Text(feature.detail)
                        .font(.scaledText(.body))
                        .foregroundStyle(Color.label)
                        .lineSpacing(3)
                }
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .opacity(index == page ? 1 : 0)
                .accessibilityHidden(index != page)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityValue(features.count > 1 ? "\(page + 1) of \(features.count)" : "")
        .accessibilityAdjustableAction { turn($0 == .increment ? 1 : -1) }
    }
}

// MARK: - Scenes

/// Made anew each time its page comes up, so it plays from the start
private struct FeatureScene: View {
    let scene: Feature.Scene

    var body: some View {
        switch scene {
        case .styles(let event): StylesScene(event: event)
        case .icons: IconsScene()
        case .undo(let event): UndoScene(event: event)
        case .hold: HoldScene()
        case .picture(let image):
            Image(uiImage: image).resizable().scaledToFit()
                .clipShape(RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
                .padding(.top, 40)
                .padding(.bottom, 26)
                .modifier(Arrive(order: 0))
        case .counter(let event):
            MiniCard(event: event, side: 168).modifier(Arrive(order: 0))
        }
    }
}

/// Comes up into place, one after another. With Reduce Motion it only fades.
private struct Arrive: ViewModifier {
    let order: Int
    var tilt: Double = 0
    @State private var here = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .rotationEffect(.degrees(here || reduceMotion ? tilt : 0))
            .scaleEffect(here || reduceMotion ? 1 : 0.9)
            .offset(y: here || reduceMotion ? 0 : 28)
            .opacity(here ? 1 : 0)
            .onAppear {
                withAnimation((reduceMotion ? Animation.enter : .layout).delay(0.1 + Double(order) * 0.07)) { here = true }
            }
    }
}

/// A Home card drawn at Home's size and scaled, so the type stays in proportion
struct MiniCard: View {
    let event: SinceEvent
    let side: CGFloat

    var body: some View {
        HomeEventCardView(event: event)
            .frame(width: 176, height: 176)
            .scaleEffect(side / 176)
            .frame(width: side, height: side)
            .elevation(.resting)
    }
}

private struct StylesScene: View {
    let event: SinceEvent

    var body: some View {
        HStack(spacing: 2) {
            MiniCard(event: event.styled(.halftone, theme: .blooms), side: 100).modifier(Arrive(order: 1, tilt: -6))
            MiniCard(event: event.styled(.puffy), side: 118).modifier(Arrive(order: 0)).zIndex(1)
            MiniCard(event: event.styled(.beads, theme: .circles), side: 100).modifier(Arrive(order: 2, tilt: 6))
        }
    }
}

private struct IconsScene: View {
    private let icons: [[AppIconChoice]] = [[.ember, .cloud, .daisy], [.horizon, .stripes, .riso]]

    var body: some View {
        VStack(spacing: 14) {
            ForEach(icons.indices, id: \.self) { row in
                HStack(spacing: 14) {
                    ForEach(icons[row].indices, id: \.self) { column in
                        AppIconImage(icon: icons[row][column])
                            .frame(width: 80, height: 80)
                            .modifier(Arrive(order: row * 3 + column))
                    }
                }
            }
        }
        .padding(.top, 10)
    }
}

/// Back from nought to where they were
private struct UndoScene: View {
    let event: SinceEvent
    @State private var undone = false
    @State private var pressed = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var days: Int {
        let real = Int(Date().timeIntervalSince(event.startedAt) / 86400)
        return real >= 7 ? real : 128
    }

    var body: some View {
        VStack(spacing: 16) {
            VStack(spacing: 2) {
                Text("\(undone ? days : 0)")
                    .font(.allo(60, weight: .bold))
                    .contentTransition(.numericText(value: Double(undone ? days : 0)))
                    .foregroundStyle(Color.ink)
                Text("days since \(event.publicTitleInSentence)")
                    .font(.text(.note))
                    .foregroundStyle(Color.label)
                    .lineLimit(1)
            }
            Text("Undo reset")
                .font(.text(.note, weight: .semibold))
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity)
                .frame(height: 42)
                .background(RoundedRectangle(cornerRadius: Radius.small, style: .continuous).fill(Color.ink))
                .scaleEffect(pressed ? 0.95 : 1)
        }
        .padding(18)
        .frame(width: 216)
        .background(RoundedRectangle(cornerRadius: Radius.large, style: .continuous).fill(.white))
        .modifier(Arrive(order: 0))
        .task {
            guard !reduceMotion else { undone = true; return }
            try? await Task.sleep(for: .seconds(1.1))
            withAnimation(.press) { pressed = true }
            try? await Task.sleep(for: .seconds(0.15))
            withAnimation(.press) { pressed = false }
            withAnimation(.layout) { undone = true }
        }
    }
}

private struct HoldScene: View {
    @State private var held: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Text("Hold to reset")
            .font(.text(.body, weight: .semibold))
            .foregroundStyle(.white)
            .frame(width: 232, height: 64)
            .background {
                ZStack(alignment: .leading) {
                    Color.black.opacity(0.35)
                    Color.ink.frame(width: 232 * held)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
            .modifier(Arrive(order: 0))
            .task {
                guard !reduceMotion else { held = 0.5; return }
                try? await Task.sleep(for: .seconds(0.8))
                // Let go before the end: nothing is reset
                withAnimation(.linear(duration: 1.2)) { held = 0.6 }
                try? await Task.sleep(for: .seconds(1.2))
                withAnimation(.exit) { held = 0 }
            }
    }
}

extension SinceEvent {
    /// The same counter in another style, for showing it off
    func styled(_ style: CardStyle, theme: CardTheme? = nil) -> SinceEvent {
        var copy = self
        copy.cardStyle = style
        if let theme { copy.cardTheme = theme }
        return copy
    }
}
