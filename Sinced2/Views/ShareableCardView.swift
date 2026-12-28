//
//  ShareableCardView.swift
//  Sinced2
//
//  The cards people share. Seven square designs in the counter's own colours,
//  each with a small Sinced mark. In Rings, Pile and Bloom the picture is the
//  count itself. Drawn 360 points wide and saved at 3x, so 1080 pixels.
//  Designed in design-explorations/share-cards. The drawings are in
//  ShareCardArt.swift.
//

import SwiftUI

enum ShareDesign: String, CaseIterable, Identifiable {
    case look, horizon, rings, pile, spiral, receipt, bloom
    var id: String { rawValue }
    var name: String { rawValue.capitalized }
}

struct ShareCard: View {
    static let side: CGFloat = 360

    let event: SinceEvent
    let design: ShareDesign
    var now = Date()

    private var colors: SharePalette { .of(event) }
    private var streak: (count: Int, word: String) { ShareMessage.count(for: event, at: now) }
    private var number: String { streak.count.formatted() }
    private var title: String { event.titleAfterSince }
    private var sentence: String { "\(streak.word) since \(title)" }
    private var marks: ShareMarks { ShareMarks(days: WidgetTimeUnit.days.count(from: event.startedAt, to: now)) }

    var body: some View {
        Group {
            switch design {
            case .look: look
            case .horizon: horizon
            case .rings: rings
            case .pile: pile
            case .spiral: spiral
            case .receipt: receipt
            case .bloom: bloom
            }
        }
        .frame(width: Self.side, height: Self.side)
        .clipped()
        // The picture is the same whatever the phone's settings
        .environment(\.colorScheme, .light)
        .environment(\.layoutDirection, .leftToRight)
    }

    // MARK: Pieces

    private func figure(_ size: CGFloat, weight: Font.Weight = .semibold) -> some View {
        Text(number)
            .font(.allo(size, weight: weight))
            .tracking(-size * 0.035)
            .lineLimit(1)
            .minimumScaleFactor(0.3)
    }

    private func words(_ text: String, _ size: CGFloat, center: Bool = false) -> some View {
        Text(text)
            .font(.allo(size, weight: .semibold))
            .tracking(-size * 0.01)
            .multilineTextAlignment(center ? .center : .leading)
            .lineLimit(2)
            .minimumScaleFactor(0.6)
    }

    private func caption(_ thing: String) -> some View {
        Text(marks.isFirst ? "The first \(thing)" : "A \(thing) for every \(marks.unit)")
            .font(.allo(12, weight: .medium))
            .lineLimit(1)
            .opacity(0.8)
    }

    // MARK: Look

    /// Each digit is the pupil of an eye, glancing down at the words
    private var look: some View {
        let digits = Array(String(streak.count))
        let gap: CGFloat = 10
        let width = min(132, (312 - gap * CGFloat(digits.count - 1)) / CGFloat(digits.count))
        let height = min(178, width * 1.72)
        let pupil = CGSize(width: width * 0.76, height: height * 0.74)
        return VStack(spacing: 0) {
            Spacer(minLength: 0)
            HStack(spacing: gap) {
                ForEach(Array(digits.enumerated()), id: \.offset) { i, digit in
                    // Outer eyes look in a little, so they all meet on the words
                    let side = digits.count == 1 ? 0 : 1 - 2 * CGFloat(i) / CGFloat(digits.count - 1)
                    Capsule().fill(.white)
                        .frame(width: width, height: height)
                        .overlay {
                            Capsule().fill(colors.pupil)
                                .overlay {
                                    Text(String(digit))
                                        .font(.allo(pupil.width * 0.92, weight: .bold))
                                        .foregroundStyle(.white)
                                }
                                .frame(width: pupil.width, height: pupil.height)
                                .offset(x: side * (width - pupil.width) * 0.28, y: (height - pupil.height) * 0.3)
                        }
                }
            }
            Text("\(streak.word) since")
                .font(.allo(15, weight: .semibold))
                .opacity(0.8)
                .padding(.top, 18)
            words(title, 27, center: true)
                .padding(.horizontal, 28)
                .padding(.top, 2)
            Spacer(minLength: 12)
            ShareWatermark(color: colors.on)
        }
        .foregroundStyle(colors.on)
        .padding(.top, 24)
        .padding(.bottom, 20)
        .frame(maxWidth: .infinity)
        .background(colors.background)
    }

    // MARK: Horizon

    /// The app icon's glow
    private var horizon: some View {
        let glow = colors.glow
        return VStack(spacing: 0) {
            Spacer(minLength: 0)
            figure(138)
                .foregroundStyle(LinearGradient(colors: [.white, colors.glowText], startPoint: UnitPoint(x: 0.5, y: 0.25), endPoint: UnitPoint(x: 0.5, y: 0.85)))
                .background { figure(138).foregroundStyle(glow).blur(radius: 16) }
                .frame(height: 122)
                .padding(.horizontal, 36)
            words(sentence, 20, center: true)
                .foregroundStyle(.white)
                .frame(height: 52, alignment: .top)
                .padding(.horizontal, 36)
                .padding(.top, 6)
            ShareWatermark(color: .white.opacity(0.85))
                .padding(.top, 14)
        }
        .padding(.bottom, 22)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            ZStack {
                Color(hex: "050506")
                RadialGradient(stops: [
                    .init(color: glow.opacity(0), location: 0.12),
                    .init(color: glow.opacity(0.16), location: 0.42),
                    .init(color: glow.opacity(0.42), location: 0.66),
                    .init(color: glow, location: 0.81),
                    .init(color: .white.opacity(0.92), location: 0.862),
                    .init(color: glow.opacity(0.55), location: 0.91),
                    .init(color: glow.opacity(0), location: 1),
                ], center: UnitPoint(x: 0.5, y: 1.22), startRadius: 0, endRadius: 430)
                GrainOverlay(intensity: 0.35).blendMode(.overlay)
            }
        }
    }

    // MARK: Rings

    private var rings: some View {
        ZStack(alignment: .bottomLeading) {
            RingsArt(marks: marks, colors: colors)
            VStack(alignment: .leading, spacing: 0) {
                // Kept clear of the trunk
                figure(74)
                    .frame(maxWidth: 140, alignment: .leading)
                    .frame(height: 66)
                words(sentence, 19).frame(maxWidth: 300, alignment: .leading)
                HStack {
                    caption("ring")
                    Spacer()
                    ShareWatermark(color: colors.on)
                }
                .padding(.top, 10)
            }
            .foregroundStyle(colors.on)
            .padding(.horizontal, 22)
            .padding(.bottom, 18)
        }
        .background(colors.background)
    }

    // MARK: Pile

    private var pile: some View {
        ZStack(alignment: .topLeading) {
            PileArt(marks: marks, colors: colors)
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .top) {
                    figure(88)
                        .frame(maxWidth: 220, alignment: .leading)
                        .frame(height: 78)
                    Spacer(minLength: 8)
                    ShareWatermark(color: colors.on).padding(.top, 8)
                }
                words(sentence, 19).frame(maxWidth: 300, alignment: .leading)
                caption("face").padding(.top, 4)
            }
            .foregroundStyle(colors.on)
            .padding(.horizontal, 22)
            .padding(.top, 14)
        }
        .background(colors.background)
    }

    // MARK: Spiral

    private var spiral: some View {
        ZStack {
            SpiralArt(sentence: "\(number) \(sentence)", color: colors.on)
            VStack(spacing: 0) {
                figure(68)
                    .frame(width: 128, height: 62)
                Text(streak.word)
                    .font(.allo(14, weight: .semibold))
                ShareWatermark(color: colors.onAccent)
                    .padding(.top, 9)
            }
            .foregroundStyle(colors.onAccent)
            .frame(width: 164, height: 164)
            .background(Circle().fill(colors.accent))
        }
        .background(colors.background)
    }

    // MARK: Receipt

    private var receipt: some View {
        let lines = ReceiptLine.lines(from: event.startedAt, to: now, unit: streak.word)
        return VStack(spacing: 0) {
            ShareWatermark(color: Color.ink)
                .padding(.top, 16)
            words(event.title, 20, center: true)
                .padding(.top, 10)
            Text("Since \(event.startedAt.sincedShortDate)")
                .font(.allo(12, weight: .medium))
                .foregroundStyle(Color.label)
                .padding(.top, 2)
            Hairline().padding(.vertical, 9)
            VStack(spacing: 4) {
                ForEach(lines.items) { line in
                    HStack {
                        Text(line.name)
                        Spacer()
                        Text(line.amount.formatted()).monospacedDigit()
                    }
                    .font(.allo(14, weight: .medium))
                }
            }
            Hairline().padding(.top, 9)
            HStack(alignment: .center) {
                Text("Total \(lines.totalWord)")
                    .font(.allo(15, weight: .semibold))
                    .fixedSize()
                Spacer(minLength: 10)
                Text(lines.total.formatted())
                    .font(.allo(56, weight: .bold))
                    .tracking(-2)
                    .lineLimit(1)
                    .minimumScaleFactor(0.4)
                    .foregroundStyle(colors.onPaper)
            }
            .frame(height: 56)
            Barcode(seed: lines.total)
                .frame(height: 24)
                .padding(.top, 14)
                .padding(.bottom, 20)
        }
        .foregroundStyle(Color.ink)
        .padding(.horizontal, 18)
        // As long as what's on it, so it grows with the run
        .frame(width: 250)
        .background {
            TornPaper().fill(.white)
                .shadow(color: .black.opacity(0.2), radius: 12, y: 6)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(colors.background)
    }

    // MARK: Bloom

    private var bloom: some View {
        ZStack(alignment: .bottom) {
            BloomArt(marks: marks, colors: colors)
            figure(48, weight: .bold)
                .foregroundStyle(colors.onDeep)
                .frame(width: 72, height: 72)
                .position(x: BloomArt.center.x, y: BloomArt.center.y)
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 3) {
                    words(sentence, 18)
                    caption("petal")
                }
                Spacer(minLength: 12)
                ShareWatermark(color: colors.onDeep)
            }
            .foregroundStyle(colors.onDeep)
            .padding(.horizontal, 22)
            .frame(height: BloomArt.ground)
        }
        .background(colors.background)
    }
}

/// The app icon and its name, small, so the card says where it came from
struct ShareWatermark: View {
    var color = Color.label

    var body: some View {
        HStack(spacing: 6) {
            // Always the App Store icon, so whoever gets the card can recognise it there
            AppIconImage(icon: .standard)
                .frame(width: 20, height: 20)
            Text("Sinced")
                .font(.allo(12.5, weight: .semibold))
                .foregroundStyle(color)
                .lineLimit(1)
        }
        .fixedSize()
    }
}

// MARK: - Image Rendering

extension View {
    /// Renders the view to a UIImage
    @MainActor
    func renderToImage(size: CGSize, scale: CGFloat = 2.0) -> UIImage? {
        let renderer = ImageRenderer(content: self.frame(width: size.width, height: size.height))
        renderer.scale = scale
        renderer.isOpaque = true
        return renderer.uiImage
    }
}
