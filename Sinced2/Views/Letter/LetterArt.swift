//
//  LetterArt.swift
//  Sinced2
//
//  What's pressed into the letter, the envelope and the seal, drawn in the
//  channels LetterPress reads: red raised, green foil, blue pattern.
//

import CoreGraphics
import CoreText
import Foundation

nonisolated enum LetterArt {
    private static func ink(_ red: CGFloat, _ green: CGFloat = 0, _ blue: CGFloat = 0) -> CGColor {
        CGColor(srgbRed: red, green: green, blue: blue, alpha: 1)
    }

    // MARK: Monsters

    /// A monster from the shoulders up: a dome with two eyes sunk into it
    private static func monster(_ c: CGContext, x: CGFloat, top: CGFloat, radius r: CGFloat, bottom: CGFloat, eyes: CGFloat,
                                body: CGColor, eye: CGColor, gap: CGColor) {
        let path = CGMutablePath()
        path.move(to: CGPoint(x: x - r, y: bottom))
        path.addLine(to: CGPoint(x: x - r, y: top + r))
        path.addArc(center: CGPoint(x: x, y: top + r), radius: r, startAngle: .pi, endAngle: 2 * .pi, clockwise: false)
        path.addLine(to: CGPoint(x: x + r, y: bottom))
        path.closeSubpath()
        c.addPath(path)
        c.setStrokeColor(gap)
        c.setLineWidth(3.5)
        c.strokePath()
        c.addPath(path)
        c.setFillColor(body)
        c.fillPath()
        for side in [-1.0, 1.0] {
            let w = 11 * eyes, h = 17 * eyes
            let ex = x + side * (w + 2.4 * eyes) / 2, ey = top + 15 * eyes
            pill(c, ex, ey, w, h, eye)
        }
    }

    private static func pill(_ c: CGContext, _ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ color: CGColor) {
        c.addPath(CGPath(roundedRect: CGRect(x: x - w / 2, y: y - h / 2, width: w, height: h), cornerWidth: w / 2, cornerHeight: w / 2, transform: nil))
        c.setFillColor(color)
        c.fillPath()
    }

    /// Overlapping scales with a ring inside each. Look twice: some are monsters.
    static func pattern(_ c: CGContext, size: CGSize, step: CGFloat = 38) {
        let r = step / 2, row = step * 0.42
        for j in -1...Int(size.height / row) + 1 {
            for i in -1...Int(size.width / step) + 1 {
                let x = (CGFloat(i) + (j.isMultiple(of: 2) ? 0 : 0.5)) * step, y = CGFloat(j) * row + r
                func disc(_ radius: CGFloat, _ height: CGFloat) {
                    c.setFillColor(ink(0, 0, height))
                    c.fillEllipse(in: CGRect(x: x - radius, y: y - radius, width: radius * 2, height: radius * 2))
                }
                disc(r, 0)
                disc(r - step * 0.022, 1)
                if (i * 5 + j * 3) % 7 == 0 {
                    for side in [-1.0, 1.0] { pill(c, x + side * step * 0.085, y - r * 0.58, step * 0.115, step * 0.18, ink(0)) }
                } else {
                    disc(r * 0.76, 0)
                    disc(r * 0.76 - step * 0.03, 1)
                    disc(r * 0.46, 0)
                    disc(r * 0.46 - step * 0.03, 1)
                }
            }
        }
    }

    /// Smooths the pattern away towards the middle, leaving quiet paper
    private static func clear(_ c: CGContext, around box: CGRect, reach: CGFloat) {
        let colors = [ink(0), ink(0), CGColor(srgbRed: 0, green: 0, blue: 0, alpha: 0)] as CFArray
        guard let fade = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: colors, locations: [0, 0.55, 1]) else { return }
        c.saveGState()
        c.translateBy(x: box.midX, y: box.midY)
        c.scaleBy(x: box.width / 2 + reach, y: box.height / 2 + reach)
        c.drawRadialGradient(fade, startCenter: .zero, startRadius: 0, endCenter: .zero, endRadius: 1, options: [])
        c.restoreGState()
    }

    // MARK: The pieces

    /// The front of the envelope: the name in foil on a field of monsters
    static func front(_ c: CGContext, size: CGSize, name: String) {
        pattern(c, size: size)
        let width = size.width - 72
        var points: CGFloat = 44
        var path = outline(name, font: "Allo-SemiBold", size: points)
        if path.boundingBoxOfPath.width > width {
            points = max(24, points * width / path.boundingBoxOfPath.width)
            path = outline(name, font: "Allo-SemiBold", size: points)
        }
        let box = path.boundingBoxOfPath
        guard !box.isNull else { return }
        var move = CGAffineTransform(translationX: size.width / 2 - box.midX, y: size.height / 2 - box.midY)
        guard let placed = path.copy(using: &move) else { return }
        clear(c, around: placed.boundingBoxOfPath, reach: 62)
        c.addPath(placed)
        // Foil lies nearly flat, pushed in only a touch
        c.setFillColor(ink(0.16, 1))
        c.fillPath()
    }

    /// The letter: a pressed frame, and the three monsters coming up in the corner
    static func letter(_ c: CGContext, size: CGSize) {
        pattern(c, size: size, step: 44)
        clear(c, around: CGRect(x: size.width - 130, y: size.height - 110, width: 130, height: 130), reach: 50)
        c.saveGState()
        c.translateBy(x: size.width - 134, y: size.height - 128)
        c.scaleBy(x: 1.1, y: 1.1)
        // Each one a little higher than the one behind it
        for (x, top, r, height) in [(64.0, 30.0, 42.0, 0.8), (26.0, 56.0, 36.0, 0.9), (72.0, 76.0, 38.0, 1.0)] {
            monster(c, x: x, top: top, radius: r, bottom: 150, eyes: 1, body: ink(height), eye: ink(0), gap: ink(0))
        }
        c.restoreGState()
    }

    /// The seal: a blob of wax, pushed down in the middle by the stamp
    static func seal(_ c: CGContext, size: CGSize) {
        c.addPath(wax(in: CGRect(origin: .zero, size: size), inset: 0.06))
        c.setFillColor(ink(1))
        c.fillPath()
        let middle = CGPoint(x: size.width / 2, y: size.height / 2), r = size.width * 0.335
        c.setFillColor(ink(0.42))
        c.fillEllipse(in: CGRect(x: middle.x - r, y: middle.y - r, width: r * 2, height: r * 2))
        let inner = r * 0.86
        c.setFillColor(ink(0.62))
        c.fillEllipse(in: CGRect(x: middle.x - inner, y: middle.y - inner, width: inner * 2, height: inner * 2))
    }

    /// Wax spreads unevenly
    static func wax(in rect: CGRect, inset: CGFloat = 0) -> CGPath {
        let path = CGMutablePath(), unit = rect.width / 84 * (1 - inset * 2)
        for i in 0..<120 {
            let a = Double(i) / 120 * 2 * .pi
            let r = (37.5 + 1.5 * sin(3 * a + 0.8) + 1.2 * sin(5 * a + 2.4) + 0.7 * sin(8 * a)) * unit
            let p = CGPoint(x: rect.midX + r * cos(a), y: rect.midY + r * sin(a))
            if i == 0 { path.move(to: p) } else { path.addLine(to: p) }
        }
        path.closeSubpath()
        return path
    }

    /// The flap, point down, for a size that includes its tip
    static func flap(in size: CGSize) -> CGPath {
        let w = size.width, h = size.height, path = CGMutablePath()
        // Rounded less on the small one in Settings
        let k = min(1, w / 300)
        // The corners at the fold match the envelope's
        path.move(to: CGPoint(x: 0, y: 11 * k))
        path.addQuadCurve(to: CGPoint(x: 11 * k, y: 0), control: CGPoint(x: 0, y: 0))
        path.addLine(to: CGPoint(x: w - 11 * k, y: 0))
        path.addQuadCurve(to: CGPoint(x: w, y: 11 * k), control: CGPoint(x: w, y: 0))
        path.addQuadCurve(to: CGPoint(x: w - 6 * k, y: 20 * k), control: CGPoint(x: w, y: 16 * k))
        path.addLine(to: CGPoint(x: w / 2 + 20 * k, y: h - 9 * k))
        path.addQuadCurve(to: CGPoint(x: w / 2 - 20 * k, y: h - 9 * k), control: CGPoint(x: w / 2, y: h + 8 * k))
        path.addLine(to: CGPoint(x: 6 * k, y: 20 * k))
        path.addQuadCurve(to: CGPoint(x: 0, y: 11 * k), control: CGPoint(x: 0, y: 16 * k))
        path.closeSubpath()
        return path
    }

    /// The front of the pocket, with the V the letter shows through
    static func pocket(in size: CGSize, flap: CGFloat) -> CGPath {
        let w = size.width, h = size.height, path = CGMutablePath()
        path.move(to: CGPoint(x: 0, y: 0))
        path.addLine(to: CGPoint(x: 7, y: 5))
        path.addLine(to: CGPoint(x: w / 2, y: flap * 0.9))
        path.addLine(to: CGPoint(x: w - 7, y: 5))
        path.addLine(to: CGPoint(x: w, y: 0))
        path.addLine(to: CGPoint(x: w, y: h))
        path.addLine(to: CGPoint(x: 0, y: h))
        path.closeSubpath()
        return path
    }

    /// The bottom fold of the pocket, over the two sides
    static func pocketFold(_ c: CGContext, size: CGSize, flap: CGFloat) {
        let w = size.width, h = size.height, path = CGMutablePath()
        path.move(to: CGPoint(x: -20, y: h + 12))
        path.addLine(to: CGPoint(x: w / 2 - 18, y: flap * 0.8 + 8))
        path.addQuadCurve(to: CGPoint(x: w / 2 + 18, y: flap * 0.8 + 8), control: CGPoint(x: w / 2, y: flap * 0.8 - 8))
        path.addLine(to: CGPoint(x: w + 20, y: h + 12))
        path.closeSubpath()
        pattern(c, size: size)
        raise(c, path)
    }

    /// Raised all over, so the edges of the shape turn down
    static func sheet(_ c: CGContext, _ path: CGPath, size: CGSize) {
        pattern(c, size: size)
        raise(c, path)
    }

    /// Lifts a shape and leaves the pattern in it alone
    private static func raise(_ c: CGContext, _ path: CGPath) {
        c.saveGState()
        c.setBlendMode(.plusLighter)
        c.addPath(path)
        c.setFillColor(ink(0.7))
        c.fillPath()
        c.restoreGState()
    }

    // MARK: Type

    /// Text as a shape, y down, with its baseline at zero
    static func outline(_ text: String, font: String, size: CGFloat) -> CGPath {
        let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: [
            NSAttributedString.Key(kCTFontAttributeName as String): CTFontCreateWithName(font as CFString, size, nil),
        ]))
        let path = CGMutablePath()
        for run in CTLineGetGlyphRuns(line) as? [CTRun] ?? [] {
            let attributes = CTRunGetAttributes(run) as NSDictionary
            guard let runFont = attributes[kCTFontAttributeName as String] else { continue }
            let count = CTRunGetGlyphCount(run)
            var glyphs = [CGGlyph](repeating: 0, count: count), places = [CGPoint](repeating: .zero, count: count)
            CTRunGetGlyphs(run, CFRange(location: 0, length: 0), &glyphs)
            CTRunGetPositions(run, CFRange(location: 0, length: 0), &places)
            for (glyph, place) in zip(glyphs, places) {
                guard let shape = CTFontCreatePathForGlyph(runFont as! CTFont, glyph, nil) else { continue }
                path.addPath(shape, transform: CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: place.x, ty: -place.y))
            }
        }
        return path
    }
}
