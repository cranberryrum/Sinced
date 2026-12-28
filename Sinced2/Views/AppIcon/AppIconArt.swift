//
//  AppIconArt.swift
//  Sinced2
//
//  The app icons drawn in layers, so they can look around, blink and move in
//  the app icon sheet. At rest they match the icon files, which come from
//  design-explorations/app-icons. Drawn on the same 1024-point square.
//

import SwiftUI

struct AppIconArt: View {
    let icon: AppIconChoice
    let frame: IconCarousel.Frame
    /// 1 in the middle of the carousel, 0 a place away
    let near: Double
    /// Only the middle icon reacts to being chosen
    let pop: Double

    var body: some View {
        Canvas { context, size in
            context.scaleBy(x: size.width / 1024, y: size.height / 1024)
            switch icon {
            case .classic: image("IconArt-Classic", context)
            case .growthRings: growthRings(context)
            case .pileUp: pileUp(context)
            case .bloom: bloom(context)
            case .swirl: swirl(context)
            case .riso:
                image("IconArt-Riso", context)
                eyes(context, x: 512, y: 614, width: 246, height: 369, gap: 36, white: nil, pupil: "2117CC")
            case .horizon:
                image("IconArt-Horizon", context)
                eyes(context, x: 512, y: 635, width: 215, height: 338, gap: 46, white: nil, pupil: "030F0D")
            case .hypno: hypno(context)
            case .ember: furry("IconArt-Ember", context, x: 486, y: 445, width: 164, height: 256)
            case .cloud: furry("IconArt-Cloud", context, x: 522, y: 481, width: 159, height: 251)
            case .daisy: furry("IconArt-Daisy", context, x: 543, y: 481, width: 154, height: 241)
            case .stripes: furry("IconArt-Stripes", context, x: 502, y: 492, width: 164, height: 256)
            }
        }
    }

    private var look: CGPoint { frame.look }

    // MARK: The icons

    private func growthRings(_ context: GraphicsContext) {
        fill(context, "7A2408")
        for (i, ring) in Self.rings.enumerated() {
            let n = Double(i)
            let breath = 0.035 * sin(frame.time * 1.6 - n * 0.7) * near
            var c = context
            c.translateBy(x: 430 + look.x * n * 17, y: 590 + look.y * n * 17)
            c.rotate(by: .degrees(frame.position * 24 * (i.isMultiple(of: 2) ? 1 : -1)))
            let scale = 1 + breath + pop * (0.05 + n * 0.06)
            c.scaleBy(x: scale, y: scale)
            c.translateBy(x: -430, y: -590)
            c.fill(ring.path, with: .color(Color(hex: ring.color)))
        }
    }

    private func pileUp(_ context: GraphicsContext) {
        fill(context, "1D1C1E")
        for (i, m) in Self.monsters.enumerated() {
            let n = Double(i)
            // They duck out of the way at the sides and pop up in the middle
            let duck = (1 - near) * (230 - n * 30) * (1 + n * 0.15)
            var c = context
            c.translateBy(x: look.x * (n - 1) * 16, y: duck + sin(frame.time * 2 + n * 1.3) * 7 * near - pop * (90 - n * 20))
            circle(c, x: m.x, y: m.y + 560, radius: 560, m.body)
            eyes(c, x: m.x, y: m.y + 178, width: 124, height: 196, gap: 26, white: "FFFFFF", pupil: m.pupil)
        }
    }

    private func bloom(_ context: GraphicsContext) {
        fill(context, "0B5D3B")
        var petals = context
        petals.translateBy(x: 512, y: 512)
        petals.rotate(by: .degrees(frame.position * 90 + frame.time * 5))
        let scale = 0.72 + 0.28 * near + pop * 0.25
        petals.scaleBy(x: scale, y: scale)
        for i in 0..<8 {
            let angle = Double(i) * .pi / 4 + .pi / 8
            circle(petals, x: 300 * cos(angle), y: 300 * sin(angle), radius: 158, "FF9EC4")
        }
        circle(context, x: 512, y: 512, radius: 318, "F03234")
        var face = context
        face.translateBy(x: look.x * 26, y: look.y * 26)
        eyes(face, x: 512, y: 500, width: 180, height: 290, gap: 34, white: "FFFFFF", pupil: "4A0A10")
    }

    private func swirl(_ context: GraphicsContext) {
        fill(context, "FFD45E")
        var rays = context
        rays.translateBy(x: 512, y: 512)
        rays.rotate(by: .degrees(frame.position * 160 + frame.time * 9))
        rays.fill(Self.rays, with: .color(Color(hex: "FF5A1F")))
        var face = context
        face.translateBy(x: 512 + look.x * 30, y: 512 + look.y * 30)
        face.scaleBy(x: 1 + pop * 0.18, y: 1 + pop * 0.18)
        face.translateBy(x: -512, y: -512)
        circle(face, x: 512, y: 512, radius: 336, "4D4AFD")
        eyes(face, x: 512, y: 500, width: 188, height: 300, gap: 34, white: "FFFFFF", pupil: "1C1A5E")
    }

    private func hypno(_ context: GraphicsContext) {
        fill(context, "F03234")
        var c = context
        c.translateBy(x: 0, y: 512)
        c.scaleBy(x: 1, y: 1 - 0.9 * frame.blink)
        c.translateBy(x: 0, y: -512)
        for x in [284.0, 740.0] {
            for i in 0..<6 {
                let n = Double(i)
                let ripple = i == 0 ? 0 : sin(frame.time * 3 - n * 0.9) * 4 * near
                pill(c, x: x + look.x * n * 17, y: 512 + look.y * n * 19 + ripple, width: 408 - n * 72, height: 720 - n * 72, i.isMultiple(of: 2) ? "FFF1F2" : "1D1C1E")
            }
        }
    }

    /// The furry ones are 3D renders with blank eyes, from design-explorations/app-icons/fur
    private func furry(_ name: String, _ context: GraphicsContext, x: Double, y: Double, width: Double, height: Double) {
        image(name, context)
        eyes(context, x: x, y: y, width: width, height: height, gap: 26, white: nil, pupil: "120D0B")
    }

    // MARK: Pieces

    private func eyes(_ context: GraphicsContext, x: Double, y: Double, width: Double, height: Double, gap: Double, white: String?, pupil: String) {
        Self.eyes(context, x: x, y: y, width: width, height: height, gap: gap, white: white, pupil: pupil, look: look, blink: frame.blink)
    }

    /// A pair of eyes around `x`, `y`. The tip tiles draw theirs with it too.
    static func eyes(_ context: GraphicsContext, x: Double, y: Double, width: Double, height: Double, gap: Double,
                     white: String?, pupil: String, look: CGPoint, blink: Double) {
        var c = context
        c.translateBy(x: 0, y: y)
        c.scaleBy(x: 1, y: 1 - 0.93 * blink)
        c.translateBy(x: 0, y: -y)
        for side in [-1.0, 1.0] {
            let eye = x + side * (width + gap) / 2
            if let white { pill(c, x: eye, y: y, width: width, height: height, white) }
            pill(c, x: eye + look.x * width * 0.17, y: y + look.y * height * 0.18, width: width * 0.56, height: height * 0.54, pupil)
        }
    }

    private func pill(_ context: GraphicsContext, x: Double, y: Double, width: Double, height: Double, _ color: String) {
        Self.pill(context, x: x, y: y, width: width, height: height, color)
    }

    private static func pill(_ context: GraphicsContext, x: Double, y: Double, width: Double, height: Double, _ color: String) {
        let rect = CGRect(x: x - width / 2, y: y - height / 2, width: width, height: height)
        context.fill(Path(roundedRect: rect, cornerRadius: width / 2, style: .circular), with: .color(Color(hex: color)))
    }

    private func circle(_ context: GraphicsContext, x: Double, y: Double, radius: Double, _ color: String) {
        context.fill(Path(ellipseIn: CGRect(x: x - radius, y: y - radius, width: radius * 2, height: radius * 2)), with: .color(Color(hex: color)))
    }

    private static let square = CGRect(x: 0, y: 0, width: 1024, height: 1024)

    private func fill(_ context: GraphicsContext, _ color: String) {
        context.fill(Path(Self.square), with: .color(Color(hex: color)))
    }

    private func image(_ name: String, _ context: GraphicsContext) {
        context.draw(Image(name), in: Self.square)
    }

    // MARK: Shapes that don't change

    private static let monsters: [(x: Double, y: Double, body: String, pupil: String)] = [
        (600, 70, "FFD45E", "3B2A00"), (400, 370, "FF7A2F", "3E1500"), (560, 670, "F03234", "4A0A10")
    ]

    /// Slightly wobbly circles, like the rings of a tree
    private static let rings: [(path: Path, color: String)] = {
        let sizes: [(Double, String)] = [(650, "C94A12"), (520, "FF7A2F"), (395, "FFC48F"), (270, "FFF3E2"), (150, "FF7A2F"), (62, "7A2408")]
        return sizes.enumerated().map { i, ring in
            let n = Double(i), seed = 0.6 + n * 0.25
            let points = (0..<120).map { step in
                let a = Double(step) / 120 * 2 * .pi
                let r = ring.0 * (1 + 0.035 * sin(3 * a + seed) + 0.02 * sin(5 * a - seed))
                return CGPoint(x: 430 - n * 8 + r * cos(a), y: 590 + n * 8 + r * sin(a))
            }
            return (closed(points), ring.1)
        }
    }()

    /// Nine curved rays around the middle
    private static let rays: Path = {
        func edge(_ start: Double) -> [CGPoint] {
            stride(from: 0.0, through: 800, by: 40).map { r in
                CGPoint(x: r * cos(start + r / 760), y: r * sin(start + r / 760))
            }
        }
        var path = Path()
        for i in 0..<9 {
            let a = Double(i) * 2 * .pi / 9
            path.addPath(closed(edge(a) + edge(a + .pi / 9).reversed()))
        }
        return path
    }()

    private static func closed(_ points: [CGPoint]) -> Path {
        var path = Path()
        path.addLines(points)
        path.closeSubpath()
        return path
    }
}
