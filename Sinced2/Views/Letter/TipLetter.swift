//
//  TipLetter.swift
//  Sinced2
//
//  What a tip gets you: a letter from the developer. It comes in an envelope
//  with your name on it in foil, closed by a monster in red wax. Tap the
//  monster or pull it up to open it. The letter stays in Settings to read
//  again. The words are in `TipLetterText`, the movement in LetterMotion, and
//  the paper in LetterPress.
//

import SwiftUI

enum TipLetterText {
    static func greeting(_ firstName: String) -> String {
        firstName.isEmpty ? "Hi," : "Hi \(firstName),"
    }

    /// The first tip gets the whole letter, later ones a shorter one
    static func paragraphs(tipCount: Int) -> [String] {
        guard tipCount > 1 else {
            return [
                "Sinced is just built by me. There’s no team and no office, so when someone tips, I’m the one who sees it.",
                "You could have kept using it for free but you tipped.",
                "I hope whatever you’re counting is going well. If something in the app bugs you, or you wish it did more, write back. It comes straight to me.",
            ]
        }
        let formatter = NumberFormatter()
        formatter.numberStyle = .ordinal
        let ordinal = formatter.string(from: NSNumber(value: tipCount)) ?? "\(tipCount)"
        return [
            "You came back. This is your \(ordinal) tip, so you get another letter.",
            "Thank you for sticking with Sinced, and with me while I work on it.",
            "If there’s something you’d like to see next, write back. I read every note.",
        ]
    }
}

struct TipLetterSheet: View {
    let firstName: String
    /// Where it was opened, for analytics: after_tip or settings
    let place: String

    private let tipCount: Int
    private let date: Date?
    /// One that's been read lies open
    private let wasRead: Bool
    @State private var motion = LetterMotion()
    @State private var pieces = LetterPieces()
    @State private var letterHeight: CGFloat = 0
    @State private var width: CGFloat = 0

    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @Environment(\.displayScale) private var displayScale
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private static let replyURL = URL(string: "mailto:adityakoltedes@gmail.com?subject=Your%20Sinced%20letter")!

    @MainActor
    init(firstName: String, place: String) {
        self.firstName = firstName
        self.place = place
        tipCount = TipJar.shared.tipCount
        date = TipJar.shared.lastTipDate
        wasRead = !TipJar.shared.hasUnreadLetter
    }

    /// The sheet's height with the envelope closed. It grows as the flap lifts.
    private static let closedHeight: CGFloat = 420
    private static let letterTop: CGFloat = 92
    private static let buttonsHeight: CGFloat = 130
    private var openHeight: CGFloat { max(Self.closedHeight, Self.letterTop + letterHeight + Self.buttonsHeight) }
    private var isRoomy: Bool { motion.isRoomy || wasRead }

    var body: some View {
        Color.clear
            .frame(height: isRoomy ? openHeight : Self.closedHeight)
            .sheetHeightPart()
            .frame(maxHeight: .infinity, alignment: .top)
            // Laid out from the bottom, so nothing shifts as the sheet grows upward
            .overlay(alignment: .bottom) {
                GeometryReader { proxy in
                    // Shorter phones can't fit all of it: shrink it a little
                    let fit = isRoomy && openHeight > 0 ? min(1, (proxy.size.height + 2) / openHeight) : 1
                    stage
                        .frame(width: proxy.size.width, height: openHeight)
                        .scaleEffect(proxy.size.height > Self.closedHeight + 60 ? fit : 1, anchor: .bottom)
                        .frame(width: proxy.size.width, height: proxy.size.height, alignment: .bottom)
                }
            }
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
            .fittedSheet(estimate: wasRead ? 630 : Self.closedHeight)
            .task(id: width) { await begin() }
            .task(id: letterHeight) {
                guard width > 0, letterHeight > 0 else { return }
                pieces.letter = await LetterPieces.letter(CGSize(width: size.letter, height: letterHeight), scale: displayScale)
            }
            .onAppear {
                motion.reduceMotion = reduceMotion
                motion.onOpen = read
                motion.start()
                if wasRead { read() }
            }
            .onDisappear { motion.stop() }
            .onChange(of: reduceMotion) { motion.reduceMotion = reduceMotion }
    }

    private var size: LetterSize { LetterSize(width: width) }
    private var name: String { firstName.isEmpty ? "For you" : firstName }

    private func begin() async {
        guard width > 0 else { return }
        let made = await LetterPieces.envelope(size.envelope, flap: size.flap, name: name, scale: displayScale)
        guard !Task.isCancelled else { return }
        pieces = LetterPieces(front: made.front, pocket: made.pocket, flap: made.flap, lining: made.lining, letter: pieces.letter, seal: made.seal)
        if wasRead { motion.lieOpen() } else { motion.arrive() }
    }

    private func read() {
        TipJar.shared.letterRead()
        Analytics.track("tip_letter_read", ["place": place, "tips": tipCount])
    }

    private var stage: some View {
        LetterStage(
            motion: motion,
            pieces: pieces,
            size: size,
            name: firstName,
            envelopeTop: openHeight - Self.closedHeight + (Self.closedHeight - size.envelope.height) / 2 - 14,
            letterTop: Self.letterTop,
            letter: letter,
            buttons: buttons
        )
    }

    // MARK: The letter

    private var letter: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let date {
                Text(date, format: .dateTime.day().month(.wide).year())
                    .font(.text(.note))
                    .foregroundStyle(TipPaper.faintInk)
            }
            Text(TipLetterText.greeting(firstName))
                .font(.text(.sentence, weight: .semibold))
                .accessibilityAddTraits(.isHeader)
            ForEach(TipLetterText.paragraphs(tipCount: tipCount), id: \.self) { paragraph in
                Text(paragraph)
                    .font(.text(.body))
                    .lineSpacing(5)
                    .fixedSize(horizontal: false, vertical: true)
            }
            signature
                .padding(.top, 8)
        }
        .foregroundStyle(TipPaper.ink)
        // Printed by a press: the lower edge of every letter catches the light
        .shadow(color: .white.opacity(0.9), radius: 0, y: 0.7)
        .padding(24)
        .frame(width: max(0, size.letter), alignment: .leading)
        .fixedSize(horizontal: false, vertical: true)
        .onGeometryChange(for: CGSize.self) { $0.size } action: { measured in
            // Before the sheet has a width the words wrap into a thin, very tall column
            if measured.width > 200 { letterHeight = measured.height.rounded(.up) }
        }
    }

    private var signature: some View {
        HStack(spacing: 12) {
            Image("DeveloperPhoto")
                .resizable()
                .scaledToFill()
                .frame(width: 44, height: 44)
                .clipShape(Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text("Thank you,")
                    .font(.text(.note))
                    .foregroundStyle(TipPaper.faintInk)
                Text("Aditya")
                    .font(.text(.heading, weight: .semibold))
            }
        }
        .accessibilityElement()
        .accessibilityLabel("Thank you, Aditya")
    }

    private var buttons: some View {
        VStack(spacing: 0) {
            Button("Write back") {
                Analytics.track("tip_letter_reply", ["place": place])
                openURL(Self.replyURL)
            }
            .buttonStyle(PrimaryButtonStyle(color: Color.ink))

            Button { dismiss() } label: {
                Text("Done")
                    .font(.text(.body, weight: .medium))
                    .foregroundStyle(Color.label)
                    .frame(maxWidth: .infinity)
                    .frame(height: 48)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 8)
    }
}

private enum TipPaper {
    static let ink = Color(hex: "3E1500")
    static let faintInk = Color(hex: "3E1500").opacity(0.65)

    static let envelope = PressStock(base: [0.949, 0.42, 0.129])
    static let fold = PressStock(base: [0.965, 0.455, 0.165], relief: 0.8, pattern: 0.7, patternAtRest: 0.06)
    static let lining = PressStock(base: [1, 0.62, 0.769], pattern: 0.7, patternAtRest: 0.3, pearl: 0.45)
    static let letter = PressStock(base: [1, 0.953, 0.886], relief: 0.95, pattern: 0.42, patternAtRest: 0.04, pearl: 0.1)
    static let wax = PressStock(base: [0.851, 0.141, 0.169], relief: 1.1, grain: 0.15, gloss: 1)
    static let waxEdge = Color(hex: "9E1218")
    static let shade = Color(hex: "5A1E00")
}

/// Everything's size, from the sheet's width
private struct LetterSize {
    let envelope: CGSize
    let letter: CGFloat
    let flap: CGFloat
    /// From the fold to where the seal holds it
    var tip: CGFloat { flap * 0.9 }
    /// How far away the eye is
    static let distance = 900.0

    init(width: CGFloat) {
        let w = min(max(width - 24, 0), 380)
        envelope = CGSize(width: w, height: (w * 0.663).rounded())
        flap = (w * 0.42).rounded()
        letter = min(max(width - 48, 0), 356).rounded()
    }

    /// Where the flap's tip appears below the fold, and how much nearer it looks
    func tip(at flap: Double) -> (y: Double, scale: Double) {
        let angle = flap * .pi
        let scale = Self.distance / (Self.distance - tip * sin(angle))
        return (tip * cos(angle) * scale, scale)
    }

    /// How open the flap is with its tip at `y`
    func flap(tipAt y: Double) -> Double {
        var low = 0.0, high = 1.0
        for _ in 0..<18 {
            let middle = (low + high) / 2
            if tip(at: middle).y > y { low = middle } else { high = middle }
        }
        return low
    }
}

// MARK: - Stage

/// The envelope, the seal and the letter, wherever LetterMotion has them
private struct LetterStage<Letter: View, Buttons: View>: View {
    let motion: LetterMotion
    let pieces: LetterPieces
    let size: LetterSize
    let name: String
    let envelopeTop, letterTop: CGFloat
    let letter: Letter
    let buttons: Buttons

    private static var sealSize: CGFloat { 84 }

    var body: some View {
        let f = motion.frame
        let light = SIMD2<Float>(Float(f.light.x), Float(f.light.y))
        let showsBack = f.turn > 0.5
        GeometryReader { proxy in
            let middle = proxy.size.width / 2
            ZStack(alignment: .top) {
                front(light, isShown: !showsBack)
                    .modifier(Arriving(frame: f, turned: f.turn * 180))
                    .offset(y: envelopeTop)
                    .opacity(showsBack || motion.phase == .waiting ? 0 : 1)

                back(f, light, middle: middle, bottom: proxy.size.height)
                    .opacity(showsBack ? 1 : 0)

                Text("Tap it, or pull it open")
                    .font(.text(.note, weight: .medium))
                    .foregroundStyle(Color.label)
                    .frame(maxWidth: .infinity)
                    .offset(y: envelopeTop + size.envelope.height + 32)
                    .opacity(motion.phase == .closed && !motion.isHeld ? 1 : 0)
                    .animation(.enter, value: motion.phase == .closed && !motion.isHeld)
                    .accessibilityHidden(true)

                buttons
                    .frame(maxHeight: .infinity, alignment: .bottom)
                    .opacity(motion.phase == .open ? 1 : 0)
                    .offset(y: motion.phase == .open ? 0 : 12)
                    .animation(.enter, value: motion.phase)
                    .allowsHitTesting(motion.phase == .open)
                    .accessibilityHidden(motion.phase != .open)
            }
            .opacity(f.veil)
        }
    }

    // MARK: The front

    private func front(_ light: SIMD2<Float>, isShown: Bool) -> some View {
        let shape = RoundedRectangle(cornerRadius: Radius.small, style: .continuous)
        return PressView(art: pieces.front, stock: TipPaper.envelope, light: light, isShown: isShown)
            .frame(width: size.envelope.width, height: size.envelope.height)
            .clipShape(shape)
            .background { EnvelopeShadow(shape: shape) }
            .accessibilityHidden(true)
    }

    // MARK: The back

    private func back(_ f: LetterMotion.Frame, _ light: SIMD2<Float>, middle: CGFloat, bottom: CGFloat) -> some View {
        let isOver = f.flap > 0.5
        let dropped = f.drop * (bottom - envelopeTop + size.flap + 60)
        let letterY = letterPlace(f)
        let isGone = f.drop > 0.995
        let shape = RoundedRectangle(cornerRadius: Radius.small, style: .continuous)

        return ZStack(alignment: .top) {
            if !isGone {
                PressView(art: pieces.lining, stock: TipPaper.lining, light: light, isShown: f.flap > 0.02)
                    .overlay(alignment: .top) {
                        // It's darker further in
                        LinearGradient(colors: [Color(hex: "6B1036").opacity(0.4), .clear], startPoint: .top, endPoint: .center)
                    }
                    .frame(width: size.envelope.width, height: size.envelope.height)
                    .clipShape(shape)
                    .background { EnvelopeShadow(shape: shape) }
                    .offset(y: envelopeTop + dropped)
                    .zIndex(0)

                flap(f, light, isOver: isOver)
                    .offset(y: envelopeTop + dropped)
                    .zIndex(isOver ? 1 : 5)

                pocket(light)
                    .offset(y: envelopeTop + dropped)
                    .zIndex(4)
            }

            seal(f, light, middle: middle, letterY: letterY)
                .zIndex(!motion.isPeeking && !isOver ? 6 : 2)

            paper(f, light, y: letterY)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                .mask(alignment: .top) {
                    // Longer than the envelope: hide what would stick out underneath
                    let edge = envelopeTop + size.envelope.height - 8 + dropped
                    Rectangle()
                        .frame(height: edge + 1000)
                        .padding(.horizontal, -100)
                        .offset(y: -1000)
                }
                .zIndex(3)
                .accessibilityHidden(motion.phase != .open)
        }
        .modifier(Arriving(frame: f, turned: f.turn * 180 - 180, centre: envelopeTop + size.envelope.height / 2, height: bottom))
    }

    private func letterPlace(_ f: LetterMotion.Frame) -> CGFloat {
        let peek = min(max((f.flap - 0.5) * 2, 0), 1)
        let inside = envelopeTop + 18 - 14 * peek
        return inside + (letterTop - inside) * f.letter + f.pull.height
    }

    private func flap(_ f: LetterMotion.Frame, _ light: SIMD2<Float>, isOver: Bool) -> some View {
        let box = CGSize(width: size.envelope.width, height: size.flap)
        let lift = sin(min(max(f.flap, 0), 1) * .pi)
        return ZStack {
            FlapShape()
                .fill(TipPaper.shade.opacity(isOver ? 0 : 0.3))
                .blur(radius: 3 + 9 * lift)
                .offset(y: 2 + 9 * lift)
            PressView(art: pieces.flap, stock: TipPaper.fold, light: light, isShown: !isOver)
                .clipShape(FlapShape())
                .opacity(isOver ? 0 : 1)
            ZStack(alignment: .top) {
                FlapShape().fill(Color(hex: "F26B21"))
                PressView(art: pieces.lining, stock: TipPaper.lining, light: light, isShown: isOver)
                    .frame(height: size.envelope.height)
                    .frame(height: box.height, alignment: .top)
                    .clipShape(FlapShape(inset: 9))
            }
            .opacity(isOver ? 1 : 0)
            // Turned away from the light on its way up
            FlapShape().fill(TipPaper.shade.opacity(0.22 * lift))
        }
        .frame(width: box.width, height: box.height)
        .rotation3DEffect(.degrees(max(f.flap, -0.02) * 180), axis: (1, 0, 0), anchor: .top,
                          perspective: max(box.width, box.height) / LetterSize.distance)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private func pocket(_ light: SIMD2<Float>) -> some View {
        PressView(art: pieces.pocket, stock: TipPaper.fold, light: light)
            .frame(width: size.envelope.width, height: size.envelope.height)
            .clipShape(PocketShape(flap: size.flap))
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }

    // MARK: The seal

    private func seal(_ f: LetterMotion.Frame, _ light: SIMD2<Float>, middle: CGFloat, letterY: CGFloat) -> some View {
        let tip = size.tip(at: max(f.flap, -0.02))
        var x = middle + f.lean * 0.12, y = envelopeTop + tip.y, scale = tip.scale, turn = f.lean * 0.35
        if motion.isPeeking {
            // Up on the letter's top edge, or lifted by it on the way there
            let edge = (size.letter - Self.sealSize) * (f.perch - 0.5)
            x = middle + edge + f.pull.width
            y = min(envelopeTop - size.tip, letterY - 14) + f.duck * 66
            scale = 1
            turn = f.sway
        }
        return MonsterSeal(art: pieces.seal, light: light, look: f.look, blink: f.blink)
            .frame(width: Self.sealSize, height: Self.sealSize)
            .contentShape(Circle())
            .scaleEffect(x: scale * (1 + f.squash * 0.5), y: scale * (1 - f.squash))
            .rotationEffect(.degrees(turn))
            .position(x: x, y: y)
            .highPriorityGesture(touch)
            .accessibilityElement()
            .accessibilityLabel(name.isEmpty ? "A letter for you" : "A letter for \(name)")
            .accessibilityHint("Opens it")
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { motion.open() }
            .accessibilityHidden(motion.phase != .closed)
    }

    private var touch: some Gesture {
        DragGesture(minimumDistance: 0, coordinateSpace: .global)
            .onChanged { drag in
                motion.press()
                let by = drag.translation
                guard hypot(by.width, by.height) > 4 || motion.frame.flap > 0.02 else { return }
                motion.drag(by, lift: by.height < 0 ? size.flap(tipAt: size.tip + by.height) : 0)
            }
            .onEnded { drag in
                let isTap = hypot(drag.translation.width, drag.translation.height) <= 6
                if motion.phase == .open {
                    if isTap { motion.poke() }
                } else {
                    motion.release(isTap: isTap, speed: drag.velocity.height)
                }
            }
    }

    // MARK: The letter

    private func paper(_ f: LetterMotion.Frame, _ light: SIMD2<Float>, y: CGFloat) -> some View {
        letter
            .background {
                let shape = RoundedRectangle(cornerRadius: Radius.small, style: .continuous)
                PressView(art: pieces.letter, stock: TipPaper.letter, light: light, isShown: f.flap > 0.02)
                    .clipShape(shape)
                    .background { shape.fill(.white).elevation(.resting) }
                    .overlay { shape.strokeBorder(TipPaper.shade.opacity(0.06), lineWidth: 0.5) }
            }
            .scaleEffect(0.93 + 0.07 * min(max(f.letter, 0), 1), anchor: .top)
            .rotationEffect(.degrees(f.pull.width * 0.05))
            .offset(x: f.pull.width, y: y)
            .gesture(
                DragGesture(minimumDistance: 8)
                    .onChanged { motion.tug($0.translation) }
                    .onEnded { _ in motion.letGo() }
            )
    }
}

/// The envelope coming up and turning over, and leaning a little with the phone
private struct Arriving: ViewModifier {
    let frame: LetterMotion.Frame
    let turned: Double
    /// Of the envelope, in a view of this height. Nil when the view is the envelope.
    var centre: CGFloat?
    var height: CGFloat = 1

    func body(content: Content) -> some View {
        let hop = sin(min(max(frame.turn, 0), 1) * .pi)
        // Only while it's closed: text shouldn't sway
        let sway = 1 - min(max(frame.flap * 3, 0), 1)
        let anchor = UnitPoint(x: 0.5, y: centre.map { $0 / max(height, 1) } ?? 0.5)
        let perspective = centre == nil ? 0.4 : 0.4 * height / 380
        content
            .rotation3DEffect(.degrees(turned + frame.light.x * 5 * sway), axis: (0, 1, 0), anchor: anchor, perspective: perspective)
            .rotation3DEffect(.degrees(-frame.light.y * 5 * sway), axis: (1, 0, 0), anchor: anchor, perspective: perspective)
            .scaleEffect(1 + hop * 0.05, anchor: anchor)
            .rotationEffect(.degrees(frame.tilt + frame.lean * 0.12 * sway), anchor: anchor)
            .offset(y: frame.enter * 420 - hop * 26)
    }
}

// MARK: - Pieces

/// The monster in red wax that keeps the envelope shut
private struct MonsterSeal: View {
    let art: PressArt?
    let light: SIMD2<Float>
    let look: CGPoint
    let blink: Double

    var body: some View {
        ZStack {
            WaxShape().fill(TipPaper.shade.opacity(0.35)).blur(radius: 5).offset(y: 5)
            WaxShape().fill(TipPaper.waxEdge).offset(y: 2)
            PressView(art: art, stock: TipPaper.wax, light: light)
                .clipShape(WaxShape())
            Canvas { context, size in
                AppIconArt.eyes(context, x: size.width / 2, y: size.height / 2 - 1.5, width: 16.5, height: 25.5, gap: 3.6,
                                white: "FFFFFF", pupil: "4A0A10", look: look, blink: blink)
            }
            .shadow(color: Color(hex: "7A0A10").opacity(0.55), radius: 1.5, y: 1)
        }
    }
}

private struct EnvelopeShadow<S: Shape>: View {
    let shape: S

    var body: some View {
        shape.fill(Color(hex: "F26B21"))
            .shadow(color: TipPaper.shade.opacity(0.22), radius: 18, y: 14)
            .shadow(color: TipPaper.shade.opacity(0.16), radius: 2.5, y: 2)
    }
}

private struct WaxShape: Shape {
    func path(in rect: CGRect) -> Path { Path(LetterArt.wax(in: rect, inset: 0.06)) }
}

private struct PocketShape: Shape {
    let flap: CGFloat
    func path(in rect: CGRect) -> Path {
        Path(LetterArt.pocket(in: rect.size, flap: flap))
            .intersection(Path(roundedRect: rect, cornerRadius: Radius.small, style: .continuous))
    }
}

private struct FlapShape: Shape {
    var inset: CGFloat = 0
    func path(in rect: CGRect) -> Path {
        let inner = CGSize(width: rect.width - inset * 4, height: rect.height - inset * 2.2)
        guard inner.width > 0, inner.height > 0 else { return Path() }
        return Path(LetterArt.flap(in: inner)).offsetBy(dx: inset * 2, dy: inset * 0.6)
    }
}

/// The same envelope small enough for a row
struct TipEnvelopeIcon: View {
    var body: some View {
        ZStack(alignment: .top) {
            Color(hex: "F26B21")
            FlapShape()
                .fill(Color(hex: "F98B4A"))
                .frame(height: 27)
                .shadow(color: TipPaper.shade.opacity(0.35), radius: 1.5, y: 1)
            WaxShape()
                .fill(Color(hex: "D9242B"))
                .overlay {
                    HStack(spacing: 1) {
                        Capsule().frame(width: 3.5, height: 5.5)
                        Capsule().frame(width: 3.5, height: 5.5)
                    }
                    .foregroundStyle(.white)
                }
                .frame(width: 21, height: 21)
                .offset(y: 13)
        }
        .frame(width: 68, height: 45)
        .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
        .accessibilityHidden(true)
    }
}
