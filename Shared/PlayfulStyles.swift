//
//  PlayfulStyles.swift
//  Shared (app + widget)
//
//  Halftone, Beads and Puffy: the card styles where the count is the
//  picture. Drawn once here, for home cards and widgets alike, on flat
//  colours of their own rather than the theme's pattern.
//
//  Everything is laid out on a 170-point square and scaled to the card.
//

import CoreText
import SwiftUI
import WidgetKit

// MARK: - Colours

struct PlayfulPalette {
    let background: Color
    /// The main pieces: ink dots, beads, digits
    let main: Color
    /// Every other digit, and today's bead
    let second: Color
    /// Shadows, and marks on the main pieces
    let dark: Color
    /// Beads still to fill
    let empty: Color
    /// Words on the background
    let text: Color
    /// The count, where it's set as type
    let number: Color

    init(event: SinceEvent) {
        self.init(theme: event.cardTheme, hasPhoto: event.imageData != nil)
    }

    init(theme: CardTheme, hasPhoto: Bool = false) {
        func make(_ background: String, _ main: String, _ second: String, _ dark: String,
                  darkText: Bool = false, onDark: Bool = false) -> PlayfulPalette {
            PlayfulPalette(
                background: Color(hex: background), main: Color(hex: main),
                second: Color(hex: second), dark: Color(hex: dark),
                // A shade darker than the background, or lighter where it's already dark
                empty: onDark ? Color(hex: main).opacity(0.2) : Color(hex: dark).opacity(0.38),
                text: Color(hex: darkText ? dark : main), number: Color(hex: darkText ? dark : second)
            )
        }
        if hasPhoto {
            self = make("313131", "FFFFFF", "FFD45E", "1D1C1E", onDark: true)
            return
        }
        self = switch theme {
        case .blooms: make("D23C77", "FFB3CF", "FFD45E", "6B1036")
        case .circles: make("4D4AFD", "DEDDFF", "A9A7FF", "2C2B45")
        case .clouds: make("4B800E", "EDF5D3", "BDD47E", "264206")
        case .eyes: make("F03234", "FFDADD", "FA96A1", "5A1418")
        case .mosaic: make("243721", "FFBFB3", "F1622A", "0F190D", onDark: true)
        // Pale backgrounds take dark words
        case .puffs: make("C09CF9", "F3EAFF", "FFD45E", "2A1C57", darkText: true)
        case .steps: make("FF7A2F", "F5E6D3", "FFC48F", "1F1F24", darkText: true)
        case .waves: make("0E7C7B", "DDF8F1", "8FE3CF", "06403F")
        case .custom: make("313131", "FFFFFF", "FFD45E", "111111", onDark: true)
        }
    }

    private init(background: Color, main: Color, second: Color, dark: Color, empty: Color, text: Color, number: Color) {
        self.background = background
        self.main = main
        self.second = second
        self.dark = dark
        self.empty = empty
        self.text = text
        self.number = number
    }
}

extension CardStyle {
    var isPlayful: Bool {
        switch self {
        case .halftone, .beads, .puffy: true
        case .classic, .bigNumber, .sentence, .ring: false
        }
    }

    /// The flat colour behind a card in any style but Classic
    func flatBackground(theme: CardTheme) -> Color {
        isPlayful ? PlayfulPalette(theme: theme).background : theme.backgroundColor
    }
}

// MARK: - The card

struct PlayfulCardFace: View {
    let event: SinceEvent
    let style: CardStyle
    /// The number to show, in the counter's unit
    let value: Double
    /// Words instead of "days since", during a milestone
    var subtitleOverride: String? = nil
    /// Days to fill towards the milestone, while a celebration counts up
    var daysOverride: Double? = nil
    var now = Date()
    var top: TopSpace = .clear

    /// What sits over the top of the card, for the drawing to stay clear of
    enum TopSpace {
        case clear
        /// A widget's reset button, in the right corner
        case button
        /// Home's Best, Undo and lock pills, in either corner
        case pills
    }

    @Environment(\.widgetRenderingMode) private var renderingMode

    var body: some View {
        GeometryReader { proxy in
            let k = min(proxy.size.width, proxy.size.height) / Self.side
            ZStack(alignment: .topLeading) {
                Color.clear
                switch style {
                case .halftone: halftone
                case .beads: beads
                case .puffy: puffy
                case .classic, .bigNumber, .sentence, .ring: EmptyView()
                }
            }
            .frame(width: Self.side, height: Self.side)
            .scaleEffect(k)
            .frame(width: proxy.size.width, height: proxy.size.height)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(countText) \(unitWord) since \(event.titleAfterSince)")
    }

    private static let side: CGFloat = 170
    private static let inset: CGFloat = 13

    private var palette: PlayfulPalette { PlayfulPalette(event: event) }
    private var countText: String { WidgetTimeUnit.text(value) }
    private var unitWord: String {
        let one = WidgetTimeUnit.pluralCount(value) == 1
        // Milestones count up in days, whatever the counter's unit
        return switch daysOverride == nil ? event.widgetTimeUnit : .days {
        case .hours: one ? "hour" : "hours"
        case .days: one ? "day" : "days"
        case .months: one ? "month" : "months"
        case .years: one ? "year" : "years"
        }
    }
    private var smallLine: String { subtitleOverride ?? "\(unitWord) since" }
    private var elapsedDays: Double { max(0, now.timeIntervalSince(event.startedAt)) / 86400 }
    private var filledDays: Double { daysOverride ?? elapsedDays }
    private var target: Int { Milestones.next(after: Int(elapsedDays)) }

    /// "days since" over the title
    private func words(_ alignment: HorizontalAlignment) -> some View {
        VStack(alignment: alignment, spacing: 0) {
            Text(smallLine)
                .font(.allo(11.5, weight: .medium))
                .minimumScaleFactor(0.8)
            Text(event.titleAfterSince)
                .font(.allo(15.5, weight: .semibold))
                .minimumScaleFactor(0.6)
        }
        .lineLimit(1)
        .foregroundStyle(palette.text)
    }

    // MARK: Halftone

    /// The count printed in dots, with solid ink rising through it as the
    /// next milestone gets closer
    private var halftone: some View {
        let center: CGFloat = top == .clear ? 68 : 80
        let glyphs = DigitGlyphs(countText, weight: .heavy, width: 148, maxHeight: top == .clear ? 104 : 82)
        let digits = glyphs.path.offsetBy(dx: Self.side / 2 - glyphs.size.width / 2, dy: center - glyphs.size.height / 2)
        let box = digits.boundingRect
        let previous = Milestones.previous(before: target)
        let fraction = min(max((filledDays - Double(previous)) / Double(max(1, target - previous)), 0), 1)
        let print = Halftone(in: box, inkLine: box.maxY - box.height * fraction)

        return ZStack(alignment: .topLeading) {
            digits.fill(palette.text.opacity(0.22))
            ZStack(alignment: .topLeading) {
                ForEach(print.rows.indices, id: \.self) { i in
                    print.rows[i].path.stroke(palette.text, style: StrokeStyle(lineWidth: print.rows[i].diameter, lineCap: .round))
                }
                Path(print.solid).fill(palette.text)
            }
            .frame(width: Self.side, height: Self.side, alignment: .topLeading)
            .clipShape(digits)
            .widgetAccentable()

            HStack(alignment: .lastTextBaseline, spacing: 8) {
                words(.leading)
                Spacer(minLength: 0)
                Text(verbatim: target >= 365 && target % 365 == 0 ? "\(target / 365)y" : "\(target)d")
                    .font(.allo(11.5, weight: .semibold))
                    .foregroundStyle(palette.text)
                    .fixedSize()
            }
            .padding([.horizontal, .bottom], Self.inset)
            .frame(width: Self.side, height: Self.side, alignment: .bottom)
        }
        .invalidatableContent()
    }

    // MARK: Beads

    /// A bead for every day, filling a tray up to the next milestone
    private var beads: some View {
        let tray = BeadTray(target: target, days: filledDays)
        let layout = BeadTray.layout(
            count: tray.total,
            in: CGSize(width: 146, height: top == .pills ? 74 : 100),
            corner: top == .button ? CGSize(width: 28, height: 28) : .zero
        )
        let last = tray.filled - 1
        let line = StrokeStyle(lineWidth: layout.cell * 0.86, lineCap: .round)

        return ZStack(alignment: .topLeading) {
            ZStack(alignment: .topLeading) {
                Path.dots(layout.centers.dropFirst(tray.filled)).stroke(palette.empty, style: line)
                Path.dots(layout.centers.prefix(max(0, last))).stroke(palette.main, style: line)
                if last >= 0 {
                    Path.dots(layout.centers[last...last]).stroke(palette.second, style: line).widgetAccentable()
                }
            }
            .offset(x: 12, y: top == .pills ? 38 : 12)

            HStack(alignment: .lastTextBaseline, spacing: 6) {
                Text(verbatim: countText)
                    .font(.allo(countText.count > 3 ? 29 : countText.count == 3 ? 37 : 42, weight: .bold).monospacedDigit())
                    .tracking(-1.5)
                    .contentTransition(.numericText(value: value))
                    .foregroundStyle(palette.number)
                    .widgetAccentable()
                    .fixedSize()
                words(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.horizontal, 12)
            .padding(.bottom, 9)
            .frame(width: Self.side, height: Self.side, alignment: .bottom)
        }
        .invalidatableContent()
    }

    // MARK: Puffy

    /// Inflated digits, squeezed together until they overlap
    private var puffy: some View {
        let glyphs = DigitGlyphs(countText, weight: .black, width: 140, maxHeight: top == .clear ? 78 : 68, squeeze: 0.86)
        let origin = CGPoint(x: Self.side / 2 - glyphs.size.width / 2, y: (top == .clear ? 67 : 78) - glyphs.size.height / 2)
        let outline = glyphs.fontSize * 0.17

        return ZStack(alignment: .topLeading) {
            ZStack(alignment: .topLeading) {
                ForEach(glyphs.digits.indices, id: \.self) { i in
                    puffyDigit(glyphs.digits[i], index: i, origin: origin, outline: outline)
                }
            }
            .frame(width: Self.side, height: Self.side, alignment: .topLeading)
            .compositingGroup()
            .widgetAccentable()

            words(.center)
                .padding(.horizontal, Self.inset)
                .padding(.bottom, 10)
                .frame(width: Self.side, height: Self.side, alignment: .bottom)
        }
        .invalidatableContent()
    }

    @ViewBuilder
    private func puffyDigit(_ digit: DigitGlyphs.Digit, index: Int, origin: CGPoint, outline: CGFloat) -> some View {
        let isPoint = digit.character == "." || digit.character == ","
        let tilt: Double = isPoint ? 0 : [-6, 5, -4, 6][index % 4]
        let bob: CGFloat = isPoint ? 0 : (index.isMultiple(of: 2) ? -3 : 4)
        let shape = digit.path.offsetBy(dx: origin.x, dy: origin.y + bob).rotated(degrees: tilt)
        let color = index.isMultiple(of: 2) ? palette.main : palette.second
        let round = { (width: CGFloat) in StrokeStyle(lineWidth: width, lineJoin: .round) }

        if renderingMode == .fullColor {
            let shadow = shape.offsetBy(dx: 0, dy: 4)
            shadow.fill(palette.dark)
            shadow.stroke(palette.dark, style: round(outline))
            shape.fill(color)
            shape.stroke(color, style: round(outline * 0.55))
            shape.offsetBy(dx: -1, dy: -1.5).fill(Color.white.opacity(0.5))
        } else {
            // Tinted and clear Home Screens draw everything in one colour, so
            // the digits are kept apart by a gap instead of a shadow
            shape.stroke(Color.black, style: round(outline * 1.1)).blendMode(.destinationOut)
            shape.fill(color)
            shape.stroke(color, style: round(outline * 0.35))
        }
    }
}

// MARK: - Digits as shapes

/// A number's digits as outlines, fitted to a width and height. The path
/// starts at the top left of the tallest digit.
struct DigitGlyphs {
    struct Digit {
        let character: Character
        let path: Path
    }

    let digits: [Digit]
    let size: CGSize
    let fontSize: CGFloat

    /// `squeeze` below 1 packs the digits closer than the font does
    init(_ text: String, weight: Font.Weight, width: CGFloat, maxHeight: CGFloat, squeeze: CGFloat = 1) {
        let unit: CGFloat = 1000
        let font = CTFontCreateWithName(Allo.name(for: weight) as CFString, unit, nil)
        let cap = CTFontGetCapHeight(font)

        var glyphs: [(Character, CGPath?, CGFloat)] = []
        for character in text {
            var units = Array(String(character).utf16)
            var ids = [CGGlyph](repeating: 0, count: units.count)
            CTFontGetGlyphsForCharacters(font, &units, &ids, units.count)
            var advance = CGSize.zero
            CTFontGetAdvancesForGlyphs(font, .horizontal, ids, &advance, 1)
            glyphs.append((character, CTFontCreatePathForGlyph(font, ids[0], nil), advance.width * squeeze))
        }
        let total = max(1, glyphs.reduce(0) { $0 + $1.2 })
        let scale = min(width / total, maxHeight / cap)

        var x: CGFloat = 0
        digits = glyphs.map { character, path, advance in
            // Font outlines point up; views point down. Squeezed glyphs stay
            // centred in the narrower slot.
            let shift = x - advance * (1 / squeeze - 1) / 2
            let place = CGAffineTransform(a: scale, b: 0, c: 0, d: -scale, tx: shift * scale, ty: cap * scale)
            x += advance
            return Digit(character: character, path: path.map { Path($0).applying(place) } ?? Path())
        }
        size = CGSize(width: total * scale, height: cap * scale)
        fontSize = unit * scale
    }

    var path: Path {
        digits.reduce(into: Path()) { $0.addPath($1.path) }
    }
}

// MARK: - Halftone dots

/// Rows of dots that swell towards the ink line, and solid ink below them
struct Halftone {
    struct Row {
        let path: Path
        let diameter: CGFloat
    }

    let rows: [Row]
    let solid: CGRect

    init(in box: CGRect, inkLine: CGFloat, pitch: CGFloat = 4.6) {
        // Where dots have grown enough to close up
        let solidTop = min(box.maxY, inkLine + 11)
        var rows: [Row] = []
        var y = box.minY - 1
        while y < solidTop {
            let growth = min(1, max(0, 0.5 + (y - inkLine) / 22))
            let start = box.minX - pitch + (rows.count.isMultiple(of: 2) ? 0 : pitch / 2)
            let xs = stride(from: start, through: box.maxX + pitch, by: pitch)
            rows.append(Row(path: .dots(xs.map { CGPoint(x: $0, y: y) }), diameter: 2.3 + 3.5 * growth))
            y += pitch * 0.87
        }
        self.rows = rows
        solid = CGRect(x: box.minX, y: solidTop, width: box.width, height: max(0, box.maxY - solidTop))
    }
}

// MARK: - Beads

struct BeadTray: Equatable {
    let total: Int
    let filled: Int

    /// Past 400 days each bead is a week, so they stay big enough to see.
    /// A counter's first day starts on the week's tray, not on a single bead.
    init(target: Int, days: Double) {
        let target = max(7, target)
        let daysPerBead = target > 400 ? 7 : 1
        total = (target + daysPerBead - 1) / daysPerBead
        filled = min(total, max(0, Int(days) / daysPerBead))
    }

    /// The biggest square cells that fit `count` beads in `size`, row by row,
    /// leaving out any under the reset button in the top right corner
    static func layout(count: Int, in size: CGSize, corner: CGSize) -> (cell: CGFloat, centers: [CGPoint]) {
        guard count > 0 else { return (0, []) }
        for columns in 1...max(count, 1) + 200 {
            let cell = size.width / CGFloat(columns)
            let rows = Int(size.height / cell)
            guard rows * columns >= count else { continue }
            var centers: [CGPoint] = []
            for i in 0..<(rows * columns) where centers.count < count {
                let x = CGFloat(i % columns) * cell, y = CGFloat(i / columns) * cell
                let underButton = x + cell > size.width - corner.width + 0.01 && y < corner.height - 0.01
                if !underButton { centers.append(CGPoint(x: x + cell / 2, y: y + cell / 2)) }
            }
            if centers.count == count { return (cell, centers) }
        }
        return (0, [])
    }
}

private extension Path {
    /// Points to stroke with a round cap: far lighter in a widget's archive
    /// than a circle each
    static func dots(_ centers: some Sequence<CGPoint>) -> Path {
        Path { path in
            for center in centers {
                path.move(to: center)
                path.addLine(to: CGPoint(x: center.x + 0.001, y: center.y))
            }
        }
    }

    func rotated(degrees: Double) -> Path {
        let box = boundingRect
        guard !box.isNull, degrees != 0 else { return self }
        let turn = CGAffineTransform(translationX: box.midX, y: box.midY)
            .rotated(by: degrees * .pi / 180)
            .translatedBy(x: -box.midX, y: -box.midY)
        return applying(turn)
    }
}
