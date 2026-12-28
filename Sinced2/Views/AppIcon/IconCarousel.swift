//
//  IconCarousel.swift
//  Sinced2
//
//  The movement behind the app icon sheet. While a finger is down the icons
//  are the finger; when it lifts, a spring carries on at its speed. Also moves
//  the eyes, the blinks and the bounce when an icon is chosen.
//
//  Stepped by the screen's refresh rather than by SwiftUI animations, because
//  the drawings need the in-between values on every frame.
//

import SwiftUI

@MainActor @Observable
final class IconCarousel {
    /// Tuned in design-explorations/app-icons/picker/sheet.html
    enum Tuning {
        static let iconSize: CGFloat = 170
        static let sideScale = 0.81
        static let spacing = 172.0
        /// Degrees the neighbours are turned away
        static let turn = 50.0
        static let cornerRatio = 0.2
        static let blurRadius: CGFloat = 2
        static let blurWidth: CGFloat = 44
        /// Points of drag that move one icon along
        static let dragDistance = 190.0
        /// Seconds of its own speed a flick travels before it settles
        static let flickReach = 0.15
        static let settle = (duration: 0.4, bounce: 0.23)
        /// How far the neighbours gather behind the middle icon while the sheet is down
        static let gather = 0.7
        static let choosePop = 9.0
        static let pushNeighbours = 90.0
        static let blinkEvery = 3.9
    }

    /// What a frame of the stage is drawn from
    struct Frame: Equatable {
        var position = 0.0
        var look = CGPoint(x: 0, y: -0.5)
        var blink = 0.0
        var pop = 0.0
        /// 0 with the sheet down, 1 with it fully up
        var shown = 0.0
        /// Drives the idle movement. Stands still with Reduce Motion.
        var time = 0.0
    }

    let count: Int
    private(set) var frame = Frame()
    /// The same position on its own, so the name and dots only redraw when it moves
    private(set) var position: Double
    /// The icon in the middle, or nearest to it. Changes only as one passes, so the button doesn't redraw in between.
    private(set) var front: Int

    @ObservationIgnored var reduceMotion = false
    /// Reads how far up the sheet is, 0...1
    @ObservationIgnored var sheetShown: @MainActor () -> Double = { 1 }
    /// A different icon reached the middle
    @ObservationIgnored var onPass: @MainActor () -> Void = {}

    @ObservationIgnored private(set) var target: Double
    @ObservationIgnored private var velocity = 0.0
    @ObservationIgnored private var isHeld = false
    @ObservationIgnored private var dragStart = 0.0
    /// Only a flick bounces: a tap put no force into it
    @ObservationIgnored private var bounces = false
    @ObservationIgnored private var hasOpened = false

    @ObservationIgnored private var clock = 0.0
    @ObservationIgnored private var lookVelocity = CGPoint.zero
    @ObservationIgnored private var glance = CGPoint(x: 0, y: -0.5)
    @ObservationIgnored private var lookUntil = 0.5
    @ObservationIgnored private var finger: CGPoint?
    @ObservationIgnored private var popVelocity = 0.0
    @ObservationIgnored private var blinkStart = -9.0
    @ObservationIgnored private var nextBlink = 2.0
    @ObservationIgnored private var ticker: Ticker?

    /// Only blinks and glances (the tip tiles), so it can run slower
    @ObservationIgnored private let isIdle: Bool

    init(count: Int, start: Int, idle: Bool = false) {
        isIdle = idle
        self.count = count
        position = Double(start)
        front = start
        target = Double(start)
        frame.position = Double(start)
    }

    /// How many places icon `i` is from the middle, the short way round
    func distance(to i: Int, from position: Double) -> Double {
        let n = Double(count)
        let d = (Double(i) - position + n / 2).truncatingRemainder(dividingBy: n)
        return (d < 0 ? d + n : d) - n / 2
    }

    private func index(of position: Double) -> Int {
        let i = Int(position.rounded()) % count
        return i < 0 ? i + count : i
    }

    // MARK: Touch

    /// A finger landed: catch the icons where they are
    func hold() {
        isHeld = true
        velocity = 0
        target = position.rounded()
    }

    func letGo() { isHeld = false }

    func beginDrag() {
        hold()
        dragStart = position
    }

    func drag(by points: Double) {
        move(to: dragStart - points / Tuning.dragDistance)
    }

    /// `speed` is the finger's, in points a second
    func endDrag(speed: Double) {
        isHeld = false
        velocity = min(max(-speed / Tuning.dragDistance, -13), 13)
        bounces = true
        let nearest = position.rounded()
        var landing = (position + velocity * Tuning.flickReach).rounded()
        // A quick flick always moves on, however short it was
        if abs(velocity) > 1.2, landing == dragStart.rounded() { landing += velocity > 0 ? 1 : -1 }
        target = min(max(landing, nearest - 2), nearest + 2)
    }

    func step(by places: Int) {
        bounces = false
        target = target.rounded() + Double(places)
    }

    /// Where the finger is, from the middle of the stage. The eyes follow it.
    func watch(_ point: CGPoint) {
        finger = CGPoint(x: point.x / 170, y: point.y / 190)
        lookUntil = clock + 1.4
    }

    // MARK: Reactions

    func poke() { react(Tuning.choosePop * 0.55) }
    func celebrate() { react(Tuning.choosePop) }

    private func react(_ force: Double) {
        guard !reduceMotion else { return }
        blinkStart = clock
        popVelocity = force
    }

    // MARK: Frames

    func start() {
        guard ticker == nil else { return }
        ticker = Ticker(rate: isIdle ? 60 : 120) { [weak self] in self?.advance($0) }
    }

    func stop() {
        ticker?.stop()
        ticker = nil
    }

    /// Moves everything on by `elapsed` seconds, in steps small enough to keep the springs steady
    func advance(_ elapsed: Double) {
        let shown = sheetShown()
        if shown > 0.99 { hasOpened = true }
        var left = min(elapsed, 0.05)
        var next = frame
        while left > 0 {
            let dt = min(left, 0.008)
            tick(dt, shown: shown, &next)
            left -= dt
        }
        next.position = position
        next.shown = shown
        if next != frame { frame = next }
    }

    private func tick(_ dt: Double, shown: Double, _ next: inout Frame) {
        clock += dt
        if !reduceMotion { next.time += dt }

        if !isHeld, position != target || velocity != 0 {
            let w = 2 * .pi / (1.2 * Tuning.settle.duration)
            let bounce = bounces && !reduceMotion ? Tuning.settle.bounce : 0
            var x = position
            Self.spring(&x, &velocity, to: target, stiffness: w * w, damping: 2 * w * (1 - bounce), dt)
            if abs(target - x) < 0.0005, abs(velocity) < 0.005 {
                x = target
                velocity = 0
            }
            move(to: x)
        }

        let to = lookTarget(shown: shown)
        Self.spring(&next.look.x, &lookVelocity.x, to: to.x, stiffness: 260, damping: 26, dt)
        Self.spring(&next.look.y, &lookVelocity.y, to: to.y, stiffness: 260, damping: 26, dt)
        Self.spring(&next.pop, &popVelocity, to: 0, stiffness: 320, damping: 15, dt)

        if clock > nextBlink, !reduceMotion {
            blinkStart = clock
            nextBlink = clock + Tuning.blinkEvery * .random(in: 0.6...1.4)
        }
        let blink = (clock - blinkStart) / 0.2
        next.blink = blink < 1 ? sin(blink * .pi) : 0
    }

    /// The finger first, then a sheet being pulled down, then where the icons are heading, then a glance around
    private func lookTarget(shown: Double) -> CGPoint {
        func unit(_ value: Double) -> Double { min(max(value, -1), 1) }
        if hasOpened, shown < 0.99 { return CGPoint(x: 0, y: unit((1 - shown) * 5)) }
        if let finger, clock < lookUntil { return CGPoint(x: unit(finger.x * 1.2), y: unit(finger.y * 1.2)) }
        if !isHeld, abs(target - position) > 0.02 { return CGPoint(x: unit(velocity * 0.3), y: 0) }
        if clock > lookUntil + 1.4, !reduceMotion {
            lookUntil = clock + .random(in: 0...1.8)
            finger = nil
            glance = CGPoint(x: .random(in: -0.8...0.8), y: .random(in: -0.8...0.5))
        }
        return glance
    }

    private func move(to new: Double) {
        position = new
        let nearest = index(of: new)
        guard nearest != front else { return }
        front = nearest
        onPass()
    }

    private static func spring<Value: BinaryFloatingPoint>(_ x: inout Value, _ v: inout Value, to: Value, stiffness: Double, damping: Double, _ dt: Double) {
        v += ((to - x) * Value(stiffness) - v * Value(damping)) * Value(dt)
        x += v * Value(dt)
    }
}

/// Calls back on every screen refresh with the seconds since the last one.
/// The thank-you letter runs on it too.
@MainActor final class Ticker: NSObject {
    private let onTick: @MainActor (Double) -> Void
    private var link: CADisplayLink?
    private var last: CFTimeInterval?

    init(rate: Float, onTick: @escaping @MainActor (Double) -> Void) {
        self.onTick = onTick
        super.init()
        let link = CADisplayLink(target: self, selector: #selector(tick))
        link.preferredFrameRateRange = CAFrameRateRange(minimum: min(rate, 60) / (rate < 120 ? 2 : 1), maximum: rate, preferred: rate)
        link.add(to: .main, forMode: .common)
        self.link = link
    }

    /// The link holds on to the ticker until this is called
    func stop() { link?.invalidate() }

    @objc private func tick(_ link: CADisplayLink) {
        defer { last = link.timestamp }
        if let last { onTick(link.timestamp - last) }
    }
}
