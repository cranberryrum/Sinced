//
//  ShareCardArt.swift
//  Sinced2
//
//  What the share cards are made of: their colours, how many days one ring,
//  face or petal stands for, the receipt's sums, and the drawings. All drawn
//  on the card's 360-point square, and the same count always draws the same
//  picture.
//

import SwiftUI

// MARK: - Colours

struct SharePalette {
    /// The theme's colour, and text on it
    let background: Color, on: Color
    /// The theme's second colour, and text on it
    let accent: Color, onAccent: Color
    let deep: Color
    let pale: Color
    var onDeep: Color = .white
    var pupil: Color
    /// Horizon's light, and the tint at the foot of its number
    let glow: Color, glowText: Color
    /// The receipt's total, readable on white
    let onPaper: Color

    private init(_ background: String, on: String = "FFFFFF", accent: String, onAccent: String? = nil, deep: String, pale: String,
                 pupil: String? = nil, glow: String? = nil, glowText: String? = nil, onPaper: String? = nil) {
        self.background = Color(hex: background)
        self.on = Color(hex: on)
        self.accent = Color(hex: accent)
        self.onAccent = Color(hex: onAccent ?? deep)
        self.deep = Color(hex: deep)
        self.pale = Color(hex: pale)
        self.pupil = Color(hex: pupil ?? deep)
        self.glow = Color(hex: glow ?? background)
        self.glowText = Color(hex: glowText ?? accent)
        self.onPaper = Color(hex: onPaper ?? background)
    }

    /// Built around a photo's average colour
    private init(hue: Double, saturation s: Double) {
        func shade(_ saturation: Double, _ brightness: Double) -> Color { Color(hue: hue, saturation: s * saturation, brightness: brightness) }
        background = shade(0.8, 0.46)
        on = .white
        accent = shade(0.42, 0.9)
        deep = shade(0.85, 0.17)
        onAccent = shade(0.85, 0.17)
        pale = shade(0.07, 0.98)
        pupil = shade(0.85, 0.17)
        glow = shade(0.85, 0.7)
        glowText = shade(0.42, 0.9)
        onPaper = shade(0.8, 0.46)
    }

    static func of(_ event: SinceEvent) -> SharePalette {
        switch event.cardTheme {
        case .mosaic: return SharePalette("F1622A", accent: "FFC66B", deep: "243721", pale: "FFF0E6", glowText: "FFE3CF")
        case .eyes: return SharePalette("FA96A1", on: "4A0C12", accent: "F03234", onAccent: "FFFFFF", deep: "4A0C12", pale: "FFF1F2", glowText: "FFDDE1", onPaper: "F03234")
        case .circles: return SharePalette("4D4AFD", accent: "A9B8FF", deep: "1B1A3A", pale: "EEEEFF")
        case .clouds: return SharePalette("4B800E", accent: "BDD47E", deep: "1E3606", pale: "F3F8E4")
        case .puffs: return SharePalette("C09CF9", on: "2A1C57", accent: "6E45D8", onAccent: "FFFFFF", deep: "2A1C57", pale: "F5EFFF", glowText: "E6D8FF", onPaper: "6E45D8")
        case .waves: return SharePalette("0E7C7B", accent: "8FE3CF", deep: "063B3C", pale: "E8F8F3")
        case .blooms: return SharePalette("D23C77", accent: "FFD45E", deep: "5E0F31", pale: "FFF0F5")
        case .steps: return SharePalette("1F1F24", accent: "FF7A2F", onAccent: "1F1F24", deep: "43434E", pale: "FFF1E4", pupil: "1F1F24", glow: "FF7A2F", glowText: "FFC29E", onPaper: "E4601A")
        case .custom: return photo(event)
        }
    }

    private static let photos = NSCache<NSString, Average>()
    private final class Average { let hue, saturation: Double; init(_ h: Double, _ s: Double) { hue = h; saturation = s } }

    private static func photo(_ event: SinceEvent) -> SharePalette {
        guard let data = event.imageData else { return SharePalette(hue: 0, saturation: 0) }
        let key = "\(event.id)-\(data.count)" as NSString
        if let known = photos.object(forKey: key) { return SharePalette(hue: known.hue, saturation: known.saturation) }
        let average = average(of: data) ?? Average(0, 0)
        photos.setObject(average, forKey: key)
        return SharePalette(hue: average.hue, saturation: average.saturation)
    }

    /// Colourful parts count for more, so a red coat on a grey street gives red
    private static func average(of data: Data) -> Average? {
        let side = 24
        guard let image = UIImage(data: data)?.preparingThumbnail(of: CGSize(width: side, height: side))?.cgImage,
              let context = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4,
                                      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        context.draw(image, in: CGRect(x: 0, y: 0, width: side, height: side))
        guard let pixels = context.data?.bindMemory(to: UInt8.self, capacity: side * side * 4) else { return nil }
        var sum = (r: 0.0, g: 0.0, b: 0.0, weight: 0.0)
        for i in 0..<side * side {
            let r = Double(pixels[i * 4]), g = Double(pixels[i * 4 + 1]), b = Double(pixels[i * 4 + 2])
            let weight = max(r, g, b) - min(r, g, b) + 4
            sum = (sum.r + r * weight, sum.g + g * weight, sum.b + b * weight, sum.weight + weight)
        }
        var hue: CGFloat = 0, saturation: CGFloat = 0
        UIColor(red: sum.r / sum.weight / 255, green: sum.g / sum.weight / 255, blue: sum.b / sum.weight / 255, alpha: 1)
            .getHue(&hue, saturation: &saturation, brightness: nil, alpha: nil)
        // Black-and-white photos stay grey; anything with a colour shows it
        return Average(hue, saturation < 0.08 ? saturation : min(max(saturation * 1.4, 0.5), 0.95))
    }
}

// MARK: - Counting

/// One mark a day while they can be told apart, then one a week, a month or a year
struct ShareMarks: Equatable {
    static let most = 56
    let count: Int
    let unit: String
    /// The first day isn't over yet
    var isFirst = false

    init(days: Int) {
        let months = Int(Double(days) / 30.44)
        if days <= Self.most {
            (count, unit, isFirst) = (max(1, days), "day", days < 1)
        } else if days / 7 <= Self.most {
            (count, unit) = (days / 7, "week")
        } else if months <= Self.most {
            (count, unit) = (months, "month")
        } else {
            (count, unit) = (Int(Double(days) / 365.2425), "year")
        }
    }
}

struct ReceiptLine: Identifiable, Equatable {
    let name: String
    let amount: Int
    var id: String { name }

    /// The run split up so the lines add up to the total. `unit` is the word the other cards use.
    static func lines(from start: Date, to now: Date, unit: String, calendar: Calendar = .current) -> (items: [ReceiptLine], total: Int, totalWord: String) {
        if unit.hasPrefix("minute") {
            let minutes = max(1, Int(now.timeIntervalSince(start) / 60))
            return ([ReceiptLine(name: "So far", amount: minutes)], minutes, "minutes")
        }
        if unit.hasPrefix("hour") {
            // The newest days first, each with its own hours
            let total = WidgetTimeUnit.hours.count(from: start, to: now)
            var items: [ReceiptLine] = [], left = total, end = now
            while left > 0, items.count < 3 {
                let midnight = calendar.startOfDay(for: end.addingTimeInterval(-1))
                // Counted from the total's own hours, so rounding never loses one
                let before = max(0, WidgetTimeUnit.hours.count(from: start, to: midnight))
                let name = ["Today", "Yesterday"].indices.contains(items.count) ? ["Today", "Yesterday"][items.count] : midnight.formatted(.dateTime.weekday(.wide))
                items.append(ReceiptLine(name: name, amount: left - before))
                left = before
                end = midnight
            }
            if left > 0 { items.append(ReceiptLine(name: "Before that", amount: left)) }
            return (items, total, "hours")
        }
        let total = WidgetTimeUnit.days.count(from: start, to: now)
        var items: [ReceiptLine] = []
        if total <= 28 {
            let full = max(0, total - 1) / 7
            items = (0..<full).map { ReceiptLine(name: "Week \($0 + 1)", amount: 7) }
            items.append(ReceiptLine(name: "Week \(full + 1)", amount: total - full * 7))
        } else {
            var left = total, day = now
            while left > 0, items.count < 3 {
                let days = min(left, calendar.component(.day, from: day))
                items.append(ReceiptLine(name: day.formatted(.dateTime.month(.wide)), amount: days))
                left -= days
                // The last day of the month before
                day = calendar.date(byAdding: .day, value: -calendar.component(.day, from: day), to: day) ?? day
            }
            if left > 0 { items.append(ReceiptLine(name: "Before that", amount: left)) }
        }
        return (items, total, "days")
    }
}

/// The same numbers every time for the same seed
private struct Dice {
    private var state: UInt64
    init(_ seed: Int) { state = UInt64(truncatingIfNeeded: seed) &* 0x9E37_79B9_7F4A_7C15 }
    /// 0..<1
    mutating func roll() -> Double {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return Double((z ^ (z >> 31)) >> 11) / Double(1 << 53)
    }
}

// MARK: - Drawings

/// A cut trunk, one ring a day, growing out from the corner
struct RingsArt: View {
    let marks: ShareMarks
    let colors: SharePalette

    var body: some View {
        Canvas { context, _ in
            var dice = Dice(marks.count + 11)
            let phase = (0..<3).map { _ in dice.roll() * 6.28 }
            let center = CGPoint(x: 254, y: 88)
            let n = marks.count
            // Young trunks are thinner
            let radius = 138 * (0.5 + 0.5 * min(1, Double(n) / 14).squareRoot())

            func ring(_ r: Double, _ i: Double) -> Path {
                var path = Path()
                for step in 0..<120 {
                    let a = Double(step) / 120 * 2 * .pi
                    let wobble = 1 + 0.045 * sin(2 * a + phase[0]) + 0.026 * sin(3 * a + phase[1] + i * 0.05) + 0.01 * sin(7 * a + phase[2])
                    let p = CGPoint(x: center.x + r * wobble * cos(a), y: center.y + r * wobble * sin(a))
                    step == 0 ? path.move(to: p) : path.addLine(to: p)
                }
                path.closeSubpath()
                return path
            }

            // The bark
            context.fill(ring(radius + 9, Double(n)), with: .color(colors.deep))
            for i in stride(from: n, through: 1, by: -1) {
                let part = Double(i) / Double(n)
                // Early rings a little wider apart, as in a real tree
                let r = radius * (0.5 * part.squareRoot() + 0.5 * part)
                let isLight = (n - i).isMultiple(of: 2)
                context.fill(ring(r, Double(i)), with: .color(isLight ? colors.accent : colors.background))
            }
            context.fill(ring(min(max(3, radius / Double(n) * 0.35), 12), 0), with: .color(colors.deep))
        }
    }
}

/// Little faces dropped in from above, one a day
struct PileArt: View {
    let marks: ShareMarks
    let colors: SharePalette

    var body: some View {
        Canvas { context, _ in
            let fills = [colors.accent, colors.pale, colors.deep]
            for (i, ball) in Self.settled(marks.count).enumerated() {
                let isDark = i % 3 == 2 || (i % 3 == 0 && colors.onAccent == .white)
                let eye = isDark ? colors.pale : colors.deep
                var c = context
                c.translateBy(x: ball.x, y: ball.y)
                c.rotate(by: .degrees(ball.tilt))
                c.scaleBy(x: ball.r / 20, y: ball.r / 20)
                c.fill(Path(ellipseIn: CGRect(x: -19.6, y: -19.6, width: 39.2, height: 39.2)), with: .color(fills[i % 3]))
                // One in nine is blinking
                let isBlinking = i % 9 == 4
                for x in [-9.0, 2.0] {
                    let rect = isBlinking ? CGRect(x: x - 0.5, y: -2, width: 8, height: 3) : CGRect(x: x, y: -9, width: 7, height: 13)
                    c.fill(Path(roundedRect: rect, cornerRadius: 3.5), with: .color(eye))
                }
            }
        }
    }

    struct Ball { var x, y, r, tilt: Double }
    @MainActor private static var known: [Int: [Ball]] = [:]

    /// Where the faces come to rest
    @MainActor static func settled(_ count: Int) -> [Ball] {
        if let done = known[count] { return done }
        var dice = Dice(count * 7 + 1)
        let side = Double(ShareCard.side)
        let size = min(54, (side * 172 * 0.8 / (Double(count) * .pi)).squareRoot())
        let perRow = max(1, Int(side / (size * 2)))
        var balls = (0..<count).map { i in
            Ball(x: size + dice.roll() * (side - 2 * size), y: side - size - Double(i / perRow) * size * 2.1,
                 r: size * (0.86 + dice.roll() * 0.2), tilt: dice.roll() * 64 - 32)
        }
        balls.withUnsafeMutableBufferPointer { b in
            for _ in 0..<320 {
                for i in 0..<count { b[i].y += 1.1 }
                for _ in 0..<3 {
                    for i in 0..<count {
                        for j in i + 1..<max(i + 1, count) {
                            let dx = b[j].x - b[i].x, dy = b[j].y - b[i].y, reach = b[i].r + b[j].r
                            let square = dx * dx + dy * dy
                            guard square < reach * reach else { continue }
                            let d = max(square.squareRoot(), 0.01), push = (reach - d) / 2 / d
                            b[i].x -= dx * push; b[i].y -= dy * push
                            b[j].x += dx * push; b[j].y += dy * push
                        }
                    }
                    for i in 0..<count {
                        b[i].x = min(max(b[i].x, b[i].r), side - b[i].r)
                        b[i].y = min(b[i].y, side - b[i].r)
                    }
                }
            }
        }
        known[count] = balls
        return balls
    }
}

/// The sentence winding in to the middle, always ending on a whole one
struct SpiralArt: View {
    let sentence: String
    let color: Color

    var body: some View {
        Canvas { context, _ in
            let size = 21.0, outer = 262.0, inner = 101.0, turns = 5.0
            let letters = Array(sentence + "   ")
            let font = UIFont(name: Allo.name(for: .bold), size: size) ?? .boldSystemFont(ofSize: size)
            let widths = letters.map { Double((String($0) as NSString).size(withAttributes: [.font: font]).width) }
            let drawn = letters.map { context.resolve(Text(String($0)).font(.allo(size, weight: .bold)).foregroundStyle(color)) }

            // How far along the line each point of the spiral is
            let steps = 1400
            func radius(_ part: Double) -> Double { outer - (outer - inner) * part }
            func angle(_ part: Double) -> Double { -.pi / 2 + part * turns * 2 * .pi }
            func point(_ part: Double) -> CGPoint { CGPoint(x: 180 + radius(part) * cos(angle(part)), y: 180 + radius(part) * sin(angle(part))) }
            var along = [0.0]
            var last = point(0)
            for i in 1...steps {
                let p = point(Double(i) / Double(steps))
                along.append(along[i - 1] + hypot(p.x - last.x, p.y - last.y))
                last = p
            }
            let length = along[steps], one = widths.reduce(0, +)
            // Whole sentences only: spread what's left over between the letters
            let times = max(1, Int((length / one).rounded(.down)))
            let extra = (length / Double(times) - one) / Double(letters.count)

            var at = 0.0, i = 0
            for _ in 0..<times {
                for (n, width) in widths.enumerated() {
                    let middle = at + (width + extra) / 2
                    while i < steps - 1, along[i + 1] < middle { i += 1 }
                    let part = (Double(i) + (middle - along[i]) / max(along[i + 1] - along[i], 0.001)) / Double(steps)
                    let p = point(part)
                    at += width + extra
                    guard letters[n] != " ", p.x > -20, p.x < 380, p.y > -20, p.y < 380 else { continue }
                    var c = context
                    // Clearer towards the middle, where it's read
                    c.opacity = 0.5 + 0.5 * min(1, part * 1.3)
                    c.translateBy(x: p.x, y: p.y)
                    c.rotate(by: .radians(angle(part) + .pi / 2))
                    c.draw(drawn[n], at: .zero)
                }
            }
        }
    }
}

/// A flower with a petal a day, from a sprout up
struct BloomArt: View {
    static let center = CGPoint(x: 180, y: 136)
    /// Height of the ground, where the words are
    static let ground: CGFloat = 82

    let marks: ShareMarks
    let colors: SharePalette

    var body: some View {
        Canvas { context, _ in
            let center = Self.center, floor = ShareCard.side - Self.ground
            var stem = Path()
            stem.move(to: CGPoint(x: 176, y: floor + 4))
            stem.addQuadCurve(to: center, control: CGPoint(x: 190, y: 220))
            context.stroke(stem, with: .color(colors.deep), style: StrokeStyle(lineWidth: 8, lineCap: .round))
            for side in [-1.0, 1.0] {
                var leaf = Path()
                let foot = CGPoint(x: 180, y: floor - (side < 0 ? 4 : 10))
                let tip = CGPoint(x: 180 + side * 62, y: floor - (side < 0 ? 40 : 48))
                leaf.move(to: foot)
                leaf.addQuadCurve(to: tip, control: CGPoint(x: 180 + side * 14, y: tip.y - 6))
                leaf.addQuadCurve(to: foot, control: CGPoint(x: 180 + side * 58, y: foot.y + 4))
                context.fill(leaf, with: .color(colors.deep))
            }
            context.fill(Path(CGRect(x: 0, y: floor, width: 360, height: Self.ground)), with: .color(colors.deep))

            let n = marks.count
            let fills = [colors.accent, colors.pale]
            // Outer petals first, each a golden angle round from the last
            for i in stride(from: n, through: 1, by: -1) {
                let part = (Double(i) / Double(n)).squareRoot()
                let tip = n < 9 ? 104 : 74 + 54 * part
                let width = n < 9 ? 27.0 : 14 + 9 * part
                var petal = Path()
                petal.move(to: CGPoint(x: 26, y: 0))
                petal.addCurve(to: CGPoint(x: tip, y: 0), control1: CGPoint(x: 50, y: -width * 1.15), control2: CGPoint(x: tip, y: -width * 1.2))
                petal.addCurve(to: CGPoint(x: 26, y: 0), control1: CGPoint(x: tip, y: width * 1.2), control2: CGPoint(x: 50, y: width * 1.15))
                var c = context
                c.translateBy(x: center.x, y: center.y)
                c.rotate(by: .radians(-.pi / 2 + Double(i - 1) * 2.399963))
                c.fill(petal, with: .color(fills[i % 2]))
                c.stroke(petal, with: .color(colors.background), lineWidth: 2)
            }
            context.fill(Path(ellipseIn: CGRect(x: center.x - 44, y: center.y - 44, width: 88, height: 88)), with: .color(colors.deep))
        }
    }
}

/// Hangs from the top of the card, torn off along the bottom
struct TornPaper: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.minY - 20))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY - 20))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        let teeth = 30, width = rect.width / CGFloat(teeth)
        for i in 0..<teeth {
            let x = rect.maxX - CGFloat(i) * width
            path.addLine(to: CGPoint(x: x - width / 2, y: rect.maxY - 6))
            path.addLine(to: CGPoint(x: x - width, y: rect.maxY))
        }
        path.closeSubpath()
        return path
    }
}

struct Barcode: View {
    let seed: Int

    var body: some View {
        Canvas { context, size in
            var dice = Dice(seed)
            var x = 0.0
            while x < size.width {
                let width = min(1 + (dice.roll() * 3).rounded(.down), size.width - x)
                context.fill(Path(CGRect(x: x, y: 0, width: width, height: size.height)), with: .color(Color.ink))
                x += width + 1.5 + (dice.roll() * 2.5).rounded(.down)
            }
        }
    }
}
