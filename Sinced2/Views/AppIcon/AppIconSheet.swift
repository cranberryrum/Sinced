//
//  AppIconSheet.swift
//  Sinced2
//
//  Settings → App icon: swipe through the icons, pick one, and the Home
//  Screen changes to it.
//

import SwiftUI

struct AppIconSheet: View {
    /// The icon on the Home Screen
    @Binding var current: AppIconChoice

    /// Shown as chosen at once; `current` follows when iOS has switched
    @State private var chosen: AppIconChoice
    @State private var carousel: IconCarousel
    @State private var isChanging = false
    @State private var failed = false
    /// The quiet tip line, once an icon has been picked
    @State private var showsTip = false
    @State private var tipAsk: SupportPrompter.Ask?
    /// A tip went through: the thank-you waits for the tip sheet to close
    @State private var queuedThanks: TipJar.Thanks?
    @State private var thanks: TipJar.Thanks?
    @EnvironmentObject private var viewModel: EventViewModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private let icons = AppIconChoice.allCases

    init(current: Binding<AppIconChoice>) {
        _current = current
        _chosen = State(initialValue: current.wrappedValue)
        let icons = AppIconChoice.allCases
        _carousel = State(initialValue: IconCarousel(count: icons.count, start: icons.firstIndex(of: current.wrappedValue) ?? 0))
    }

    var body: some View {
        VStack(spacing: 0) {
            Text("App icon")
                .font(.text(.body, weight: .medium))
                .foregroundStyle(Color.label)
                .padding(.top, 32)
                .accessibilityAddTraits(.isHeader)

            IconStage(carousel: carousel, icons: icons, chosen: chosen)
                .accessibilityHidden(true)
                .overlay {
                    // The tilted icons reach past the screen, so VoiceOver gets a plain area instead
                    Color.clear
                        .allowsHitTesting(false)
                        .accessibilityElement()
                        .accessibilityLabel("Icon")
                        .accessibilityValue(icons[carousel.front].name)
                        .accessibilityAdjustableAction { carousel.step(by: $0 == .increment ? 1 : -1) }
                }

            IconNames(carousel: carousel, icons: icons)
                .padding(.bottom, 16)
                .accessibilityHidden(true)

            ChooseButton(isChosen: icons[carousel.front] == chosen) { choose(icons[carousel.front]) }
                .padding(.horizontal, 24)
                .padding(.bottom, 12)

            if showsTip {
                Button { tipAsk = SupportPrompter.shared.iconAsk() } label: {
                    (Text("Every icon is free. ") + Text("Leave a tip?").foregroundColor(Color.ink).fontWeight(.semibold))
                        .font(.text(.note))
                        .foregroundStyle(Color.label)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .padding(.bottom, 4)
                .transition(.opacity)
            }
        }
        .frame(maxWidth: .infinity)
        .sheetHeightPart()
        .frame(maxHeight: .infinity, alignment: .top)
        .fittedSheet(estimate: 460)
        .onAppear {
            Analytics.track("app_icons_opened")
            carousel.onPass = { Haptics.tick() }
            carousel.reduceMotion = reduceMotion
            carousel.start()
        }
        .onDisappear { carousel.stop() }
        .onChange(of: reduceMotion) { carousel.reduceMotion = reduceMotion }
        .sheet(item: $tipAsk, onDismiss: tipSheetClosed) { ask in
            SupportAskSheet(ask: ask, firstName: viewModel.firstName) { queuedThanks = $0 }
        }
        .background {
            Color.clear.sheet(item: $thanks) { _ in
                TipLetterSheet(firstName: viewModel.firstName, place: "after_tip")
            }
        }
        .alert("The icon didn’t change", isPresented: $failed) {
            Button("OK", role: .cancel) { }
        } message: {
            Text("Your iPhone couldn’t switch it just now. Try again in a moment.")
        }
    }

    /// Tipped, or asked not to be asked again: the line has done its job
    private func tipSheetClosed() {
        if TipJar.shared.hasTipped || SupportPrompter.shared.hasOptedOut {
            withAnimation(.exit) { showsTip = false }
        }
        thanks = queuedThanks
        queuedThanks = nil
    }

    private func choose(_ icon: AppIconChoice) {
        guard icon != chosen, !isChanging else { return }
        isChanging = true
        chosen = icon
        carousel.celebrate()
        Haptics.saved()
        Task {
            // iOS covers the sheet with its own message, so let the bounce play first
            try? await Task.sleep(for: .seconds(reduceMotion ? 0.3 : 0.7))
            do {
                try await icon.apply()
                current = icon
                if !showsTip, SupportPrompter.shared.showsIconLine(events: viewModel.events) {
                    withAnimation(.enter) { showsTip = true }
                }
            } catch {
                chosen = current
                Haptics.saveFailed()
                failed = true
            }
            isChanging = false
        }
    }
}

// MARK: - The icons

private struct IconStage: View {
    typealias Tuning = IconCarousel.Tuning
    static let height: CGFloat = 250

    let carousel: IconCarousel
    let icons: [AppIconChoice]
    let chosen: AppIconChoice

    var body: some View {
        let frame = carousel.frame
        ZStack {
            ForEach(Array(icons.enumerated()), id: \.element) { i, icon in
                let distance = carousel.distance(to: i, from: frame.position)
                if abs(distance) < 2.3 {
                    let isFront = i == carousel.front
                    IconTile(icon: icon, frame: frame, distance: distance, pop: isFront ? frame.pop : 0, isChosen: icon == chosen)
                        .projectionEffect(place(distance, frame, isFront: isFront))
                        .zIndex(-abs(distance))
                }
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: Self.height)
        .overlay(alignment: .leading) { sideBlur(.leading) }
        .overlay(alignment: .trailing) { sideBlur(.trailing) }
        .overlay { CarouselTouches(carousel: carousel) }
    }

    /// Softer the closer to the screen's edge
    private func sideBlur(_ edge: Edge) -> some View {
        ProgressiveBlur(radius: Tuning.blurRadius, edge: edge)
            .frame(width: Tuning.blurWidth)
    }

    /// Where an icon stands: to the side, smaller and turned away, all seen from the middle of the stage
    private func place(_ distance: Double, _ frame: IconCarousel.Frame, isFront: Bool) -> ProjectionTransform {
        let side = distance < 0 ? -1.0 : 1.0
        let away = min(abs(distance), 1)
        let up = 1 - pow(1 - frame.shown, 2)
        let push = side * away * frame.pop * Tuning.pushNeighbours
        let x = side * (away + max(abs(distance) - 1, 0) * 0.59) * Tuning.spacing * (1 - Tuning.gather * (1 - up)) + push
        let scale = (1 - away * (1 - Tuning.sideScale)) * (0.82 + 0.18 * up)
        // Chosen or poked: squashed wide, then springs back
        let squash = isFront ? CGSize(width: 1 + frame.pop * 0.32, height: 1 - frame.pop * 0.26) : CGSize(width: 1, height: 1)

        let half = Tuning.iconSize / 2
        var perspective = CATransform3DIdentity
        perspective.m34 = -1 / 900
        var t = CATransform3DMakeTranslation(-half, -half, 0)
        t = CATransform3DConcat(t, CATransform3DMakeScale(scale * squash.width, scale * squash.height, 1))
        t = CATransform3DConcat(t, CATransform3DMakeRotation(-side * away * Tuning.turn * .pi / 180, 0, 1, 0))
        t = CATransform3DConcat(t, CATransform3DMakeTranslation(x, 0, 0))
        t = CATransform3DConcat(t, perspective)
        t = CATransform3DConcat(t, CATransform3DMakeTranslation(half, half, 0))
        return ProjectionTransform(t)
    }
}

private struct IconTile: View {
    let icon: AppIconChoice
    let frame: IconCarousel.Frame
    let distance: Double
    let pop: Double
    let isChosen: Bool

    var body: some View {
        let size = IconCarousel.Tuning.iconSize
        let shape = RoundedRectangle(cornerRadius: size * IconCarousel.Tuning.cornerRatio, style: .continuous)
        AppIconArt(icon: icon, frame: frame, near: max(1 - abs(distance), 0), pop: pop)
            .frame(width: size, height: size)
            .clipShape(shape)
            .overlay { shape.strokeBorder(Color.line, lineWidth: 0.5) }
            .overlay(alignment: .bottomTrailing) {
                Image(systemName: "checkmark")
                    .font(.icon(.medium, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(width: 38, height: 38)
                    .background(Circle().fill(Color.ink))
                    .padding(3)
                    .background(Circle().fill(.white))
                    .scaleEffect(isChosen ? 1 : 0.4)
                    .opacity(isChosen ? 1 : 0)
                    .animation(isChosen ? .enter : .exit, value: isChosen)
                    .offset(x: 12, y: 12)
            }
    }
}

// MARK: - Name, dots and button

private struct IconNames: View {
    let carousel: IconCarousel
    let icons: [AppIconChoice]

    var body: some View {
        let position = carousel.position
        VStack(spacing: 13) {
            ZStack {
                ForEach(Array(icons.enumerated()), id: \.element) { i, icon in
                    let distance = carousel.distance(to: i, from: position)
                    Text(icon.name)
                        .font(.text(.sentence, weight: .semibold))
                        .foregroundStyle(Color.ink)
                        .opacity(max(1 - abs(distance) * 2.2, 0))
                        .offset(x: distance * 90)
                }
            }
            HStack(spacing: 6) {
                ForEach(icons.indices, id: \.self) { i in
                    let near = max(1 - abs(carousel.distance(to: i, from: position)), 0)
                    Capsule()
                        .fill(Color.ink.opacity(0.2 + near * 0.8))
                        .frame(width: 6 + near * 14, height: 6)
                }
            }
        }
        .padding(.bottom, 14)
    }
}

/// "Use this icon", which rolls over to a tick once it's yours
private struct ChooseButton: View {
    let isChosen: Bool
    let action: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Button(action: action) {
            ZStack {
                line("Use this icon", isShown: !isChosen, from: -1)
                line("On your Home Screen", isShown: isChosen, from: 1)
            }
            .animation(.enter, value: isChosen)
        }
        .buttonStyle(ChooseButtonStyle(isChosen: isChosen))
        .accessibilityLabel(isChosen ? "On your Home Screen" : "Use this icon")
    }

    private func line(_ text: String, isShown: Bool, from side: CGFloat) -> some View {
        Text(text)
            .lineLimit(1)
            .minimumScaleFactor(0.5)
            .padding(.horizontal, 16)
            .foregroundStyle(isChosen ? Color.ink : .white)
            .opacity(isShown ? 1 : 0)
            .offset(y: isShown || reduceMotion ? 0 : side * 30)
    }
}

private struct ChooseButtonStyle: ButtonStyle {
    let isChosen: Bool

    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: Radius.medium, style: .continuous)
        configuration.label
            .font(.scaledText(.body, weight: .semibold))
            .frame(maxWidth: .infinity)
            .frame(height: 56)
            .background { shape.fill(isChosen ? Color.fieldFill : Color.ink).animation(.enter, value: isChosen) }
            .clipShape(shape)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.press, value: configuration.isPressed)
    }
}

// MARK: - Touch

/// Sideways drags move the icons; anything else is left to the sheet, so it can still be pulled down
private struct CarouselTouches: UIViewRepresentable {
    let carousel: IconCarousel

    func makeUIView(context: Context) -> TouchView { TouchView(carousel: carousel) }
    func updateUIView(_ view: TouchView, context: Context) {}

    final class TouchView: UIView, UIGestureRecognizerDelegate {
        private let carousel: IconCarousel

        init(carousel: IconCarousel) {
            self.carousel = carousel
            super.init(frame: .zero)
            let pan = UIPanGestureRecognizer(target: self, action: #selector(panned))
            pan.delegate = self
            pan.cancelsTouchesInView = false
            pan.maximumNumberOfTouches = 1
            addGestureRecognizer(pan)
            let tap = UITapGestureRecognizer(target: self, action: #selector(tapped))
            tap.cancelsTouchesInView = false
            addGestureRecognizer(tap)
            carousel.sheetShown = { [weak self] in self?.shown ?? 0 }
        }

        required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

        /// How much of the stage's resting height above the screen's bottom has been reached. Read from
        /// what's on screen, so it's right while the sheet slides up and while it's pulled down.
        private var shown: Double {
            guard let window, let layer = layer.presentation() else { return 0 }
            let onScreen = layer.convert(layer.bounds, to: window.layer.presentation() ?? window.layer)
            // From the top of the stage to the bottom of the sheet: the stage, the name and dots, the button
            let resting = bounds.height + 150 + window.safeAreaInsets.bottom
            return min(max((window.bounds.height - onScreen.minY) / resting, 0), 1)
        }

        private func watch(_ touches: Set<UITouch>) {
            guard let point = touches.first?.location(in: self) else { return }
            carousel.watch(CGPoint(x: point.x - bounds.midX, y: point.y - bounds.midY))
        }

        override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
            carousel.hold()
            watch(touches)
        }
        override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) { watch(touches) }
        override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { carousel.letGo() }
        override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { carousel.letGo() }

        override func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
            // iOS asks this about the sheet's own pull-down too, which must stay free to begin
            guard gesture.view === self, let pan = gesture as? UIPanGestureRecognizer else { return true }
            let speed = pan.velocity(in: self)
            return abs(speed.x) > abs(speed.y)
        }

        @objc private func panned(_ pan: UIPanGestureRecognizer) {
            switch pan.state {
            case .began:
                // Start from here, not from where the finger first landed, so nothing jumps
                pan.setTranslation(.zero, in: self)
                carousel.beginDrag()
            case .changed: carousel.drag(by: pan.translation(in: self).x)
            case .ended: carousel.endDrag(speed: pan.velocity(in: self).x)
            default: carousel.endDrag(speed: 0)
            }
        }

        @objc private func tapped(_ tap: UITapGestureRecognizer) {
            let x = tap.location(in: self).x - bounds.midX
            if abs(x) < IconCarousel.Tuning.iconSize / 2 { carousel.poke() } else { carousel.step(by: x < 0 ? -1 : 1) }
        }
    }
}

// MARK: - A still icon

/// An app icon in the Home Screen's shape, as wide as it's given
struct AppIconImage: View {
    let icon: AppIconChoice

    var body: some View {
        Color.clear
            .aspectRatio(1, contentMode: .fit)
            .overlay {
                GeometryReader { proxy in
                    Image(icon.previewName)
                        .resizable()
                        .scaledToFill()
                        .clipShape(RoundedRectangle(cornerRadius: proxy.size.width * 0.225, style: .continuous))
                }
            }
    }
}
