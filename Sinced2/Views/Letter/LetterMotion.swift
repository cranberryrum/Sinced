//
//  LetterMotion.swift
//  Sinced2
//
//  How the letter moves: the envelope lands and turns over, the seal wakes up,
//  heaves the flap open (or is pulled up by a finger), rides up on the letter
//  and peeks over it. Springs stepped by the screen's refresh, so everything
//  can be caught partway. Tuned in design-explorations/thank-you/seal.html.
//
//  Also the light on the paper, which follows how the phone is held.
//

import CoreMotion
import SwiftUI

@MainActor @Observable
final class LetterMotion {
    enum Phase { case waiting, arriving, closed, opening, open }

    /// What the letter is drawn from
    struct Frame: Equatable {
        /// 1 waiting below, 0 landed
        var enter = 1.0
        var tilt = 9.0
        /// 0 showing the name, 1 showing the seal
        var turn = 0.0
        /// 0 shut, 1 folded all the way back
        var flap = 0.0
        /// 0 inside the envelope, 1 out and in place
        var letter = 0.0
        /// 1 once the envelope has dropped away
        var drop = 0.0
        /// The seal's bend and sway
        var squash = 0.0
        var lean = 0.0
        /// The letter being tugged at
        var pull = CGSize.zero
        /// Over the top of the letter: how far across (0...1), and how far down it has ducked (0...1)
        var perch = 0.5
        var duck = 1.0
        var sway = 0.0
        var look = CGPoint(x: 0, y: 0.4)
        /// 1 with the eyes shut
        var blink = 1.0
        /// 0 while things are swapped out of sight (Reduce Motion)
        var veil = 1.0
        /// Where the light falls, -1...1 each way
        var light = SIMD2<Double>(0, 0)
    }

    private(set) var frame = Frame()
    private(set) var phase = Phase.waiting
    /// The monster has left the flap for the letter
    private(set) var isPeeking = false
    private(set) var isHeld = false
    /// The sheet makes room as soon as the flap starts to lift
    private(set) var isRoomy = false

    @ObservationIgnored var reduceMotion = false
    @ObservationIgnored var onOpen: @MainActor () -> Void = {}

    /// A duration and a bounce, like SwiftUI's
    private struct Spring {
        var x, v, target: Double
        private var w = 12.0, z = 1.0

        init(_ x: Double, _ duration: Double = 0.5, _ bounce: Double = 0) {
            self.x = x
            v = 0
            target = x
            tune(duration, bounce)
        }

        mutating func tune(_ duration: Double, _ bounce: Double) {
            w = 2 * .pi / duration
            z = 1 - bounce
        }

        mutating func go(_ to: Double, _ duration: Double, _ bounce: Double = 0, speed: Double? = nil) {
            target = to
            tune(duration, bounce)
            if let speed { v = speed }
        }

        mutating func set(_ value: Double) {
            x = value
            target = value
            v = 0
        }

        mutating func step(_ dt: Double) {
            v += ((target - x) * w * w - 2 * z * w * v) * dt
            x += v * dt
        }
    }

    @ObservationIgnored private var enter = Spring(1)
    @ObservationIgnored private var tilt = Spring(9)
    @ObservationIgnored private var turn = Spring(0)
    @ObservationIgnored private var flap = Spring(0)
    @ObservationIgnored private var letter = Spring(0)
    @ObservationIgnored private var drop = Spring(0)
    @ObservationIgnored private var squash = Spring(0)
    @ObservationIgnored private var lean = Spring(0)
    @ObservationIgnored private var pullX = Spring(0)
    @ObservationIgnored private var pullY = Spring(0)
    @ObservationIgnored private var perch = Spring(0.5)
    @ObservationIgnored private var duck = Spring(1)
    @ObservationIgnored private var lid = Spring(0)
    @ObservationIgnored private var lookX = Spring(0, 0.4)
    @ObservationIgnored private var lookY = Spring(0.4, 0.4)
    @ObservationIgnored private var lightX = Spring(0, 0.45)
    @ObservationIgnored private var lightY = Spring(0, 0.45)
    @ObservationIgnored private var sweep = Spring(0)
    @ObservationIgnored private var veil = Spring(1)

    @ObservationIgnored private var clock = 0.0
    @ObservationIgnored private var gaze: CGPoint?
    @ObservationIgnored private var glance = CGPoint.zero
    @ObservationIgnored private var nextGlance = 0.0
    @ObservationIgnored private var blinkStart = -9.0
    @ObservationIgnored private var nextBlink = 0.0
    @ObservationIgnored private var ticker: Ticker?
    @ObservationIgnored private var story: Task<Void, Never>?
    @ObservationIgnored private let motion = CMMotionManager()
    /// How the phone is usually held, which drifts along with it
    @ObservationIgnored private var rest: SIMD2<Double>?

    /// Launch with -SincedLetterSlow to watch it at a fifth of the speed
    private let slow: Double = {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-SincedLetterSlow") { return 5 }
        #endif
        return 1
    }()

    // MARK: Starting and stopping

    func start() {
        guard ticker == nil else { return }
        ticker = Ticker(rate: 120) { [weak self] dt in self?.tick(dt) }
        if !reduceMotion, motion.isDeviceMotionAvailable {
            motion.deviceMotionUpdateInterval = 1 / 60
            motion.startDeviceMotionUpdates()
        }
    }

    func stop() {
        ticker?.stop()
        ticker = nil
        story?.cancel()
        motion.stopDeviceMotionUpdates()
        rest = nil
    }

    // MARK: The story

    /// Lands, waits long enough for the name to be read, turns over and wakes up
    func arrive() {
        guard phase == .waiting else { return }
        phase = .arriving
        if reduceMotion {
            enter.set(0); tilt.set(0); turn.set(1); lid.set(1)
            phase = .closed
            return
        }
        // The light crosses the paper once, to show there's something in it
        sweep.set(-1.5)
        tell { me in
            me.enter.go(0, 0.62, 0.22)
            me.tilt.go(-3, 0.7, 0.3)
            try await me.wait(0.25)
            me.sweep.go(0, 1.7)
            try await me.wait(1.35)
            me.turn.go(1, 0.62, 0.08)
            me.tilt.go(0, 0.62, 0.2)
            try await me.until { me.turn.x > 0.97 }
            me.phase = .closed
            Haptics.letterLands()
            me.squash.go(0, 0.35, 0.5, speed: 3.2)
            // Opens one eye at the noise, so to speak
            try await me.wait(0.26)
            me.lid.go(0.45, 0.16)
            try await me.wait(0.24)
            me.lid.go(0.1, 0.12)
            try await me.wait(0.12)
            me.lid.go(1, 0.2)
            me.gaze = CGPoint(x: 0, y: -0.1)
            try await me.wait(0.42)
            me.gaze = nil
            // A small tug now and then
            while true {
                try await me.wait(2.8)
                guard !me.isHeld else { continue }
                me.gaze = CGPoint(x: 0, y: -1)
                me.flap.go(0.07, 0.22)
                try await me.wait(0.17)
                guard !me.isHeld else { continue }
                me.flap.go(0, 0.4, 0.35)
                me.squash.go(0, 0.35, 0.5, speed: 1.4)
                me.gaze = nil
            }
        }
    }

    /// Already read: the letter lies there, and the monster comes up to look
    func lieOpen() {
        guard phase == .waiting else { return }
        phase = .open
        isRoomy = true
        isPeeking = true
        enter.set(0); tilt.set(0); turn.set(1); flap.set(1); letter.set(1); drop.set(1); perch.set(0.8); lid.set(1)
        if reduceMotion { duck.set(0); return }
        sweep.set(-1.3)
        tell { me in
            try await me.wait(0.35)
            me.sweep.go(0, 1.7)
            me.duck.go(0, 0.42, 0.35)
        }
    }

    /// `speed` is the flap's own, when it was flicked
    func open(speed: Double = 0) {
        guard phase == .closed else { return }
        phase = .opening
        isRoomy = true
        onOpen()
        if reduceMotion {
            tell { me in
                me.veil.go(0, 0.2)
                try await me.wait(0.2)
                me.flap.set(1); me.letter.set(1); me.drop.set(1); me.perch.set(0.8); me.duck.set(0)
                me.isPeeking = true
                me.phase = .open
                me.veil.go(1, 0.3)
            }
            return
        }
        tell { me in
            me.gaze = CGPoint(x: 0, y: -1)
            me.lid.go(1, 0.12)
            me.lean.go(0, 0.4, 0.3)
            // Crouches first, unless a finger is already doing the work
            if me.flap.x < 0.15, speed == 0 {
                me.squash.go(0.2, 0.14)
                try await me.wait(0.11)
            }
            Haptics.sealOpens()
            me.squash.go(0, 0.4, 0.5, speed: -3)
            me.flap.go(1, 0.56, 0.16, speed: max(speed, me.flap.v))
            try await me.until { me.flap.x > 0.86 }
            me.letter.go(1, 0.66, 0.12)
            try await me.until { me.letter.x > 0.3 }
            me.perch.set(0.5)
            me.duck.set(0)
            me.isPeeking = true
            me.perch.go(0.8, 0.6, 0.2)
            me.gaze = CGPoint(x: -0.4, y: 1)
            me.drop.go(1, 0.68)
            // The buttons come once the envelope is out of their way
            try await me.until { me.letter.x > 0.93 && me.drop.x > 0.9 }
            me.phase = .open
            try await me.wait(0.8)
            me.gaze = nil
        }
    }

    /// Ducks behind the letter and comes up somewhere else
    func poke() {
        guard phase == .open, duck.target == 0 else { return }
        Haptics.poke()
        if reduceMotion { return }
        tell { me in
            me.duck.go(1, 0.26)
            me.lid.go(0.1, 0.1)
            try await me.wait(0.4)
            me.perch.set(me.perch.x > 0.5 ? .random(in: 0.18...0.34) : .random(in: 0.66...0.82))
            me.duck.go(0, 0.4, 0.4)
            me.lid.go(1, 0.14)
            me.gaze = CGPoint(x: 0, y: -0.1)
            try await me.wait(0.7)
            me.gaze = nil
        }
    }

    // MARK: Fingers

    func press() {
        guard phase == .closed, !isHeld else { return }
        isHeld = true
        guard !reduceMotion else { return }
        lid.go(0.7, 0.12)
        squash.go(0.12, 0.16)
    }

    /// `lift` is where the flap has to be to stay under the finger, 0 when it's being pushed down
    func drag(_ by: CGSize, lift: Double) {
        guard isHeld, phase == .closed, !reduceMotion else { return }
        gaze = CGPoint(x: min(max(by.width / 60, -1), 1), y: -1)
        lean.set(Self.rubber(by.width, 60))
        if by.height < 0 {
            isRoomy = true
            flap.set(lift)
            squash.go(-0.06 * sin(lift * .pi), 0.2)
            lid.go(1, 0.12)
        } else {
            flap.set(0)
            squash.set(min(Self.rubber(by.height, 40) / 130, 0.3))
        }
    }

    /// `speed` is the finger's, in points a second
    func release(isTap: Bool, speed: Double) {
        guard isHeld else { return }
        isHeld = false
        gaze = nil
        if isTap {
            open()
        } else if !reduceMotion, flap.x > 0.36 || speed < -450 {
            open(speed: min(max(-speed / 270, 0.01), 7))
        } else {
            isRoomy = false
            flap.go(0, 0.42, 0.3)
            lean.go(0, 0.45, 0.45)
            squash.go(0, 0.35, 0.5)
            lid.go(1, 0.12)
        }
    }

    func tug(_ by: CGSize) {
        guard phase == .open, !reduceMotion else { return }
        pullX.set(Self.rubber(by.width, 50))
        pullY.set(Self.rubber(by.height, 70))
    }

    func letGo() {
        pullX.go(0, 0.45, 0.3)
        pullY.go(0, 0.45, 0.3)
    }

    /// Follows less and less the further it's pulled
    private static func rubber(_ distance: Double, _ most: Double) -> Double {
        (distance < 0 ? -1 : 1) * most * (1 - 1 / (abs(distance) / most * 0.55 + 1))
    }

    // MARK: Time

    private func tell(_ steps: @escaping @MainActor (LetterMotion) async throws -> Void) {
        story?.cancel()
        story = Task { [weak self] in
            guard let self else { return }
            try? await steps(self)
        }
    }

    private func wait(_ seconds: Double) async throws {
        try await Task.sleep(for: .seconds(seconds * slow))
    }

    private func until(_ ready: @MainActor () -> Bool) async throws {
        while !ready() { try await Task.sleep(for: .milliseconds(8)) }
    }

    private func tick(_ elapsed: Double) {
        let dt = min(elapsed, 0.034) / slow
        clock += dt
        lookAround()
        followPhone(dt)
        for _ in 0..<4 {
            let h = dt / 4
            enter.step(h); tilt.step(h); turn.step(h); flap.step(h); letter.step(h); drop.step(h)
            squash.step(h); lean.step(h); pullX.step(h); pullY.step(h)
            perch.step(h); duck.step(h); lid.step(h); lookX.step(h); lookY.step(h)
            lightX.step(h); lightY.step(h); sweep.step(h); veil.step(h)
        }
        let blinking = (clock - blinkStart) / 0.18
        let blink = reduceMotion || blinking > 1 ? 0 : sin(max(blinking, 0) * .pi)
        let new = Frame(
            enter: enter.x, tilt: tilt.x, turn: turn.x, flap: flap.x, letter: letter.x, drop: drop.x,
            squash: squash.x, lean: lean.x, pull: CGSize(width: pullX.x, height: pullY.x),
            perch: perch.x, duck: duck.x, sway: min(max(perch.v * 5, -14), 14),
            look: CGPoint(x: lookX.x, y: lookY.x), blink: max(blink, 1 - min(max(lid.x, 0), 1)), veil: min(max(veil.x, 0), 1),
            light: SIMD2(lightX.x + sweep.x, lightY.x)
        )
        if new != frame { frame = new }
    }

    private func lookAround() {
        if clock > nextGlance, !reduceMotion {
            nextGlance = clock + .random(in: 0.9...2.8)
            // Mostly reads along once the letter is out
            glance = isPeeking && Bool.random() ? CGPoint(x: -0.55, y: 0.85) : CGPoint(x: .random(in: -0.8...0.8), y: .random(in: -0.7...0.5))
        }
        if clock > nextBlink {
            if nextBlink > 0 { blinkStart = clock }
            nextBlink = clock + .random(in: 2.4...5.4)
        }
        let to = gaze ?? glance
        lookX.target = to.x
        lookY.target = to.y
    }

    /// The light stays put in the room while the phone turns under it
    private func followPhone(_ dt: Double) {
        guard !reduceMotion else { return }
        guard motion.isDeviceMotionAvailable else {
            // Nothing to follow in the simulator, so it wanders
            lightX.target = sin(clock * 0.9) * 0.45
            lightY.target = cos(clock * 0.65) * 0.35
            return
        }
        guard let gravity = motion.deviceMotion?.gravity else { return }
        let now = SIMD2(-gravity.x, gravity.y)
        guard let rest else {
            self.rest = now
            return
        }
        // However the phone is held becomes the middle after a few seconds
        self.rest = rest + (now - rest) * min(dt / 5, 1)
        let off = (now - rest) / 0.32
        lightX.target = min(max(off.x, -1.2), 1.2)
        lightY.target = min(max(off.y, -1.2), 1.2)
    }
}
