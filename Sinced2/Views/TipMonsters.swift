//
//  TipMonsters.swift
//  Sinced2
//
//  The three tip amounts, wherever tips are offered: Settings and the tip
//  sheet. The monsters from the Pile-up icon peek over the bottom of each
//  tile, one for the smallest amount, two for the next, all three for the
//  largest. They blink and glance around, turn to the tile being pressed, and
//  climb up while a tip is on its way. One tap opens Apple's payment sheet.
//

import StoreKit
import SwiftUI

struct TipTiles: View {
    let action: (TipJar.Tier) -> Void

    @ObservedObject private var jar = TipJar.shared
    /// The icon sheet's clock, for the blinks and glances
    @State private var life = IconCarousel(count: 1, start: 0, idle: true)
    @State private var pressed: Int?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        HStack(spacing: 8) {
            ForEach(Array(TipJar.tiers.enumerated()), id: \.element.id) { i, tier in
                let isBusy = jar.purchasing == tier.id
                TipTile(
                    index: i,
                    price: jar.products[tier.id]?.displayPrice ?? TipJar.previewPrice(tier),
                    isBusy: isBusy,
                    isDimmed: jar.purchasing != nil && !isBusy,
                    attention: pressed ?? TipJar.tiers.firstIndex { $0.id == jar.purchasing },
                    life: life,
                    onPress: { pressed = $0 ? i : (pressed == i ? nil : pressed) },
                    action: { action(tier) }
                )
            }
        }
        // Full height, so the tiles never shrink to fit a sheet
        .fixedSize(horizontal: false, vertical: true)
        .disabled(jar.purchasing != nil)
        .onAppear {
            life.reduceMotion = reduceMotion
            life.start()
        }
        .onDisappear { life.stop() }
        .onChange(of: reduceMotion) { life.reduceMotion = reduceMotion }
    }
}

private struct TipTile: View {
    let index: Int
    /// Nil until the App Store has answered
    let price: String?
    let isBusy: Bool
    let isDimmed: Bool
    /// The tile everyone is looking at, if any
    let attention: Int?
    let life: IconCarousel
    let onPress: (Bool) -> Void
    let action: () -> Void

    private var isLifted: Bool { attention == index }

    /// Up at its own price, or across at the tile being pressed
    private var gaze: CGPoint {
        guard let attention else { return .zero }
        if attention == index { return CGPoint(x: 0, y: -1) }
        return CGPoint(x: attention < index ? -1 : 1, y: -0.2)
    }

    var body: some View {
        Button(action: action) {
            ZStack(alignment: .top) {
                TipMonsters(count: index + 1, life: life, gaze: gaze, attention: attention == nil ? 0 : 1, lift: isLifted ? 1 : 0)
                    .animation(isLifted ? .press : .enter, value: attention)

                ZStack {
                    Text(price ?? "00.00")
                        .font(.text(.body, weight: .semibold))
                        .foregroundStyle(Color.ink)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                        .redacted(reason: price == nil ? .placeholder : [])
                        .opacity(isBusy ? 0 : 1)
                    if isBusy { ProgressView() }
                }
                .frame(height: 20)
                .padding(.horizontal, 8)
                .padding(.top, 14)
            }
            .frame(maxWidth: .infinity)
            .aspectRatio(100 / 124, contentMode: .fit)
            .background(Color.fieldFill)
            .clipShape(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
            .contentShape(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
        }
        .buttonStyle(TipTileStyle(onPress: onPress))
        .disabled(price == nil)
        .opacity(isDimmed ? 0.45 : 1)
        .animation(.enter, value: isDimmed)
        .accessibilityLabel(price.map { "Tip \($0)" } ?? "Tip")
    }
}

private struct TipTileStyle: ButtonStyle {
    let onPress: (Bool) -> Void

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.press, value: configuration.isPressed)
            .onChange(of: configuration.isPressed) { _, isPressed in onPress(isPressed) }
    }
}

/// Drawn on a tile 100 wide and 124 high.
struct TipMonsters: View, Animatable {
    let count: Int
    let life: IconCarousel
    /// Where they look when something has their attention
    var gaze: CGPoint
    /// 0 glancing around on their own, 1 looking at `gaze`
    var attention: Double
    /// 1 while this tile is pressed or paying
    var lift: Double

    var animatableData: AnimatablePair<AnimatablePair<CGFloat, CGFloat>, AnimatablePair<Double, Double>> {
        get { .init(.init(gaze.x, gaze.y), .init(attention, lift)) }
        set {
            gaze = CGPoint(x: newValue.first.first, y: newValue.first.second)
            attention = newValue.second.first
            lift = newValue.second.second
        }
    }

    private struct Monster {
        let x, top, radius: Double
        var eyes = 1.0
        let body, pupil: String
    }

    private static let yellow = ("FFD45E", "3B2A00"), orange = ("FF7A2F", "3E1500"), red = ("F03234", "4A0A10")

    /// Back to front
    private static let piles: [[Monster]] = [
        [Monster(x: 50, top: 70, radius: 58, eyes: 1.3, body: yellow.0, pupil: yellow.1)],
        [Monster(x: 34, top: 62, radius: 42, body: orange.0, pupil: orange.1),
         Monster(x: 67, top: 84, radius: 38, body: yellow.0, pupil: yellow.1)],
        [Monster(x: 64, top: 48, radius: 44, body: red.0, pupil: red.1),
         Monster(x: 28, top: 68, radius: 40, body: orange.0, pupil: orange.1),
         Monster(x: 68, top: 90, radius: 38, body: yellow.0, pupil: yellow.1)],
    ]

    var body: some View {
        let frame = life.frame
        let pile = Self.piles[min(count, Self.piles.count) - 1]
        Canvas { context, size in
            context.scaleBy(x: size.width / 100, y: size.height / 124)
            let look = CGPoint(
                x: frame.look.x * (1 - attention) + gaze.x * attention,
                y: frame.look.y * (1 - attention) + gaze.y * attention
            )
            for (i, monster) in pile.enumerated() {
                let n = Double(i)
                var c = context
                // The ones at the back climb a little higher
                c.translateBy(x: look.x * (1 + n * 0.8), y: sin(frame.time * 1.8 + n * 1.4) * 0.9 - lift * (6 - n))
                // Longer than round, so nothing shows underneath when they climb
                let r = monster.radius
                c.fill(Path(roundedRect: CGRect(x: monster.x - r, y: monster.top, width: r * 2, height: r * 2 + 40), cornerRadius: r),
                       with: .color(Color(hex: monster.body)))
                AppIconArt.eyes(c, x: monster.x, y: monster.top + 15 * monster.eyes,
                                width: 11 * monster.eyes, height: 17 * monster.eyes, gap: 2.4 * monster.eyes,
                                white: "FFFFFF", pupil: monster.pupil, look: look, blink: frame.blink)
            }
        }
        .accessibilityHidden(true)
    }
}
