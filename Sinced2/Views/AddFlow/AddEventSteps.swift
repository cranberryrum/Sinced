//
//  AddEventSteps.swift
//  Sinced2
//
//  What the add card shows: the sentence, and an editor for each of its
//  bold words. Each editor repeats its line of the sentence at the top
//  ("Since …", "started …"), and those words are matched across, so they
//  fly between the sentence and the editor instead of fading.
//

import SwiftUI

private enum Style {
    static var connectorFont: Font { .text(.sentence, weight: .medium) }
    /// Same weight as the connectors, as on the cards: colour alone sets
    /// the words apart, so the sentence reads like the app, not a form
    static var wordFont: Font { .text(.sentence, weight: .medium) }

    /// One copy per line, so the sentence and its editors always say the same thing
    static func connector(_ step: AddStep) -> String {
        switch step {
        case .name: return "Since"
        case .date: return "started"
        case .goal: return "goal"
        case .theme: return "on"
        case .sentence: return ""
        }
    }
}

private struct Connector: View {
    let step: AddStep
    let words: Namespace.ID
    var body: some View {
        Text(Style.connector(step))
            .font(Style.connectorFont)
            .foregroundStyle(Color.connector)
            .fixedSize()
            .matchedGeometryEffect(id: "connector-\(step)", in: words)
    }
}

private extension View {
    /// The word a line opens with flies between the sentence and its editor.
    /// Lined up by its leading edge, not its middle: the name's text field is
    /// wider than the name, and centred copies would show the word twice.
    func fliesAsWord(_ step: AddStep, in words: Namespace.ID) -> some View {
        matchedGeometryEffect(id: "word-\(step)", in: words, properties: .position, anchor: .leading)
    }
}

// MARK: - Word contents (shared by the sentence and the editor headers)

/// The name, with a pencil like the other lines have their icons, so it
/// reads as something to tap. Empty, it's a dashed "something".
private struct NameWord: View {
    let draft: EventDraft
    var body: some View {
        HStack(spacing: 6) {
            if draft.name.isEmpty {
                Text("something")
                    .font(Style.wordFont)
                    .foregroundStyle(Color.faint)
                    .overlay(alignment: .bottom) {
                        Line()
                            .stroke(Color.faint, style: StrokeStyle(lineWidth: 2, dash: [4, 4]))
                            .frame(height: 2)
                            // Below the descenders, so the g stays clear
                            .offset(y: 4)
                    }
                    .fixedSize()
            } else {
                MorphText(text: draft.trimmedName, font: Style.wordFont, color: Color.ink)
            }
        }
    }
}

private struct DateWord: View {
    let draft: EventDraft
    var body: some View {
        HStack(spacing: 6) {
            Image(systemName: "calendar")
                .font(.icon(.large, weight: .regular))
            MorphText(text: draft.dateWord, font: Style.wordFont, color: Color.ink)
        }
        .foregroundStyle(Color.ink)
    }
}

private struct GoalWord: View {
    let draft: EventDraft
    var body: some View {
        HStack(spacing: 6) {
            Image(systemName: "flag")
                .font(.icon(.large, weight: .regular))
            MorphText(text: draft.goalWord, font: Style.wordFont, color: Color.ink)
        }
        .foregroundStyle(Color.ink)
    }
}

private struct ThemeWord: View {
    let draft: EventDraft
    var body: some View {
        HStack(spacing: 7) {
            ThemeSwatch(draft: draft)
                .frame(width: 21, height: 21)
            MorphText(text: draft.themeWord, font: Style.wordFont, color: Color.ink)
        }
    }
}

private struct ThemeSwatch: View {
    let draft: EventDraft
    var body: some View {
        ZStack {
            if draft.resolvedTheme == .custom, let data = draft.imageData, let image = UIImage(data: data) {
                Image(uiImage: image).resizable().scaledToFill()
            } else {
                draft.resolvedTheme.backgroundColor
                if let asset = draft.resolvedTheme.svgAssetName {
                    Image(asset).resizable().scaledToFill()
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: Radius.small / 2, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Radius.small / 2, style: .continuous).strokeBorder(Color.line, lineWidth: 1))
        .id(draft.resolvedTheme.rawValue + (draft.imageData == nil ? "" : "-photo"))
        .transition(.opacity)
    }
}

/// A tappable word: dips and gets a soft fill under the finger
private struct WordButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .padding(.horizontal, 6)
            .background(
                RoundedRectangle(cornerRadius: Radius.small, style: .continuous)
                    .fill(Color.fieldFill)
                    .opacity(configuration.isPressed ? 1 : 0)
            )
            .padding(.horizontal, -6)
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.press, value: configuration.isPressed)
    }
}

// MARK: - Sentence

struct SentenceStep: View {
    let draft: EventDraft
    let words: Namespace.ID
    /// The editor just closed; its line flies back rather than fading in
    let anchor: AddStep?
    let nameShakes: Int
    let onOpen: (AddStep) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            line(.name, index: 0) { NameWord(draft: draft) }
            .modifier(ShakeEffect(shakes: CGFloat(nameShakes)))

            line(.date, index: 1) { DateWord(draft: draft) }
            line(.goal, index: 2) { GoalWord(draft: draft) }
            line(.theme, index: 3) { ThemeWord(draft: draft) }
        }
    }

    private func line<Word: View>(_ step: AddStep, index: Int, @ViewBuilder word: () -> Word) -> some View {
        let flies = anchor == step
        return WrapLayout(spacing: 7, lineSpacing: 2) {
            Connector(step: step, words: words)
                .fadesIn(!flies)
            Button { onOpen(step) } label: { word() }
                .buttonStyle(WordButtonStyle())
                .fliesAsWord(step, in: words)
                .fadesIn(!flies)
                .accessibilityLabel(accessibilityLabel(step))
                .accessibilityHint("Double tap to change")
        }
    }

    private func accessibilityLabel(_ step: AddStep) -> String {
        switch step {
        case .name: return "Name, \(draft.name.isEmpty ? "not set" : draft.trimmedName)"
        case .date: return "Started \(draft.dateWord)"
        case .goal: return "Goal, \(draft.goalWord)"
        case .theme: return "Card, \(draft.themeWord)"
        case .sentence: return ""
        }
    }
}

private struct Line: Shape {
    func path(in rect: CGRect) -> Path {
        Path { $0.move(to: CGPoint(x: rect.minX, y: rect.midY)); $0.addLine(to: CGPoint(x: rect.maxX, y: rect.midY)) }
    }
}

// MARK: - Name

struct NameStep: View {
    @Binding var draft: EventDraft
    let words: Namespace.ID
    let onDone: () -> Void

    @FocusState private var focused: Bool
    @State private var ideas: [String] = NameIdeas.pick(6, avoiding: [])

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 7) {
                Connector(step: .name, words: words)
                TextField("", text: $draft.name, prompt: Text("something").foregroundColor(Color.faint))
                    .font(Style.wordFont)
                    .foregroundStyle(Color.ink)
                    .tint(.primaryGreen)
                    .textInputAutocapitalization(.sentences)
                    .submitLabel(.done)
                    .focused($focused)
                    .onSubmit(onDone)
                    .onChange(of: draft.name) { _, value in
                        if value.count > AddFields.maxTitleLength {
                            draft.name = String(value.prefix(AddFields.maxTitleLength))
                        }
                    }
                    .fliesAsWord(AddStep.name, in: words)
                    .accessibilityLabel("Counter name")
            }

            Rectangle()
                .fill(Color.line)
                .frame(height: 1)
                .padding(.top, 8)
                .padding(.bottom, 14)
                .fadesIn()

            HStack {
                Text("Need an idea?")
                    .font(.text(.note))
                    .foregroundStyle(Color.label)
                Spacer()
                shuffleButton
            }
            .fadesIn()

            WrapLayout(spacing: 8, lineSpacing: 8) {
                ForEach(ideas.indices, id: \.self) { i in
                    ideaChip(ideas[i])
                        .fadesIn()
                }
            }
            .padding(.top, 10)
        }
        .onAppear {
            // Straight to typing, once the card has started to settle
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { focused = true }
        }
    }

    private var shuffleButton: some View {
        Button(action: shuffle) {
            Image(systemName: "shuffle")
                .font(.icon(.medium, weight: .bold))
                .foregroundStyle(Color.ink)
                .frame(width: 34, height: 34)
                .background(Circle().fill(Color.fieldFill))
                .contentShape(Circle())
        }
        .buttonStyle(PressableButtonStyle())
        .accessibilityLabel("Shuffle name ideas")
    }

    private func ideaChip(_ idea: String) -> some View {
        let selected = draft.trimmedName == idea
        return Button {
            draft.name = idea
            Analytics.track("name_idea_tapped", ["idea": idea])
            // A beat to see it land in the field, then back to the sentence
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.14, execute: onDone)
        } label: {
            MorphText(text: idea, font: .text(.note), color: selected ? .primaryGreen : Color.ink)
                .padding(.horizontal, 14)
                .frame(height: 34)
                .background(Capsule().fill(selected ? Color.primaryGreen.opacity(0.08) : Color.white))
                .overlay(
                    Capsule().strokeBorder(
                        selected ? Color.primaryGreen : Color.outline,
                        style: StrokeStyle(lineWidth: 1, dash: [4, 3])
                    )
                )
                .contentShape(Capsule())
        }
        .buttonStyle(PressableButtonStyle())
        .accessibilityLabel(idea)
    }

    /// New ideas, all at once, each morphing out of the one before it
    private func shuffle() {
        let next = NameIdeas.pick(ideas.count, avoiding: Set(ideas + [draft.trimmedName]))
        withAnimation(.layout) { ideas = next }
    }
}

enum NameIdeas {
    static func pick(_ count: Int, avoiding: Set<String>) -> [String] {
        let pool = AddFields.nameIdeas.filter { !avoiding.contains($0) }
        return Array((pool.count >= count ? pool : AddFields.nameIdeas).shuffled().prefix(count))
    }
}

// MARK: - Date

struct DateStep: View {
    @Binding var draft: EventDraft
    let words: Namespace.ID

    private let quick: [(String, Int)] = [("Today", 0), ("Yesterday", 1), ("A week ago", 7)]

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline, spacing: 7) {
                Connector(step: .date, words: words)
                DateWord(draft: draft)
                    .fliesAsWord(AddStep.date, in: words)
            }

            HStack(spacing: 8) {
                ForEach(quick, id: \.1) { label, days in
                    let on = daysAgo == days
                    Button {
                        let now = Date()
                        withAnimation(.layout) {
                            draft.start = Calendar.current.date(byAdding: .day, value: -days, to: now) ?? now
                        }
                    } label: {
                        Text(label)
                            .font(.text(.note, weight: .medium))
                            .foregroundStyle(on ? Color.white : Color.ink)
                            .padding(.horizontal, 13)
                            .frame(height: 34)
                            .background(Capsule().fill(on ? Color.ink : Color.fieldFill))
                            .animation(.press, value: on)
                    }
                    .buttonStyle(PressableButtonStyle())
                }
            }
            .fadesIn()

            DatePicker("Started", selection: $draft.start, in: ...Date(), displayedComponents: [.date, .hourAndMinute])
                .datePickerStyle(.graphical)
                .labelsHidden()
                .tint(.primaryGreen)
                .font(.text(.body))
                .fadesIn()
        }
    }

    private var daysAgo: Int {
        let calendar = Calendar.current
        return calendar.dateComponents([.day], from: calendar.startOfDay(for: draft.start), to: calendar.startOfDay(for: Date())).day ?? -1
    }
}

// MARK: - Goal

struct GoalStep: View {
    @Binding var draft: EventDraft
    let words: Namespace.ID
    /// Opened with no goal: roll the wheel to a suggestion, so it's clear the
    /// list moves and there's something to pick ("not set" stays one row up)
    let suggests: Bool
    let onSuggested: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .center, spacing: 10) {
                Connector(step: .goal, words: words)
                GoalWheel(goal: $draft.goal, suggestion: suggests ? draft.suggestedGoal : nil, onSuggested: onSuggested)
                    .fadesIn()
            }
            .frame(height: GoalWheel.height)

            MorphText(text: draft.goalNote, font: .text(.note), color: Color.label)
                .fadesIn()
        }
    }
}

/// A scroll wheel of goal stops, the chosen one centred and the rest fading
/// and softening with distance, ticking as each one passes the middle
private struct GoalWheel: View {
    @Binding var goal: Int
    let suggestion: Int?
    let onSuggested: () -> Void
    @State private var position: Int?

    static let row: CGFloat = 44
    static let height: CGFloat = 220

    init(goal: Binding<Int>, suggestion: Int?, onSuggested: @escaping () -> Void) {
        self._goal = goal
        self.suggestion = suggestion
        self.onSuggested = onSuggested
    }

    private var start: Int { Milestones.goalStops.contains(goal) ? goal : 0 }

    var body: some View {
        ScrollView(.vertical) {
            LazyVStack(alignment: .leading, spacing: 0) {
                ForEach(Milestones.goalStops, id: \.self) { stop in
                    Text(EventDraft.goalWord(stop))
                        .font(Style.wordFont)
                        .foregroundStyle(Color.ink)
                        .frame(height: Self.row)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                        .onTapGesture {
                            withAnimation(.layout) { position = stop }
                        }
                        .visualEffect { content, proxy in
                            // The wheel's middle, in this row's own coordinates
                            let middle = proxy.bounds(of: .scrollView)?.midY ?? proxy.size.height / 2
                            let distance = min(2.5, abs(middle - proxy.size.height / 2) / Self.row)
                            return content
                                .opacity(1 - distance * 0.3)
                                .scaleEffect(1 - min(distance, 2) * 0.06, anchor: .leading)
                                .blur(radius: max(0, distance - 0.6) * 0.9)
                        }
                        .accessibilityLabel(stop == 0 ? "No goal" : "\(stop) days")
                }
            }
            .scrollTargetLayout()
        }
        .scrollIndicators(.hidden)
        .scrollTargetBehavior(.viewAligned)
        .scrollPosition(id: $position, anchor: .center)
        .contentMargins(.vertical, (Self.height - Self.row) / 2, for: .scrollContent)
        .frame(height: Self.height)
        .mask(
            LinearGradient(
                stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.32),
                        .init(color: .black, location: 0.68), .init(color: .clear, location: 1)],
                startPoint: .top, endPoint: .bottom
            )
        )
        .onChange(of: position) { _, stop in
            if let stop { goal = stop }
        }
        .task {
            // Set once the wheel is laid out. As a starting value it's ignored,
            // and the wheel shows one goal while the note below names another.
            let start = start
            try? await Task.sleep(for: .milliseconds(20))
            position = start
            guard let suggestion else { return }
            // Once the editor has built up, so the roll reads as a hint
            try? await Task.sleep(for: .seconds(0.35))
            onSuggested()
            withAnimation(.layout) { position = suggestion }
        }
    }
}

// MARK: - Theme

/// The card in each style, side by side: swipe or tap to pick one. The
/// theme below changes them all at once.
private struct StyleCarousel: View {
    @Binding var draft: EventDraft
    @State private var position: CardStyle?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private let side: CGFloat = 136

    var body: some View {
        VStack(spacing: 12) {
            GeometryReader { proxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 14) {
                        ForEach(CardStyle.allCases) { style in
                            card(style)
                        }
                    }
                    .scrollTargetLayout()
                }
                .contentMargins(.horizontal, max(0, (proxy.size.width - side) / 2), for: .scrollContent)
                .scrollTargetBehavior(.viewAligned)
                .scrollPosition(id: $position)
                .scrollClipDisabled()
            }
            .frame(height: side)

            HStack(spacing: 8) {
                MorphText(text: draft.style.name, font: .text(.note, weight: .medium), color: Color.ink)
                HStack(spacing: 4) {
                    ForEach(CardStyle.allCases) { style in
                        Capsule()
                            .fill(style == draft.style ? Color.ink : Color.outline)
                            .frame(width: style == draft.style ? 12 : 5, height: 5)
                    }
                }
                .animation(.enter, value: draft.style)
            }
            .accessibilityHidden(true)
        }
        .onAppear { position = draft.style }
        .onChange(of: position) { _, new in
            guard let new, new != draft.style else { return }
            draft.style = new
        }
    }

    private func card(_ style: CardStyle) -> some View {
        var event = draft.preview
        event.cardStyle = style
        return HomeEventCardView(event: event)
            .frame(width: side, height: side)
            .id(style)
            .scrollTransition(.interactive, axis: .horizontal) { content, phase in
                content
                    .scaleEffect(phase.isIdentity || reduceMotion ? 1 : 0.84)
                    .opacity(phase.isIdentity ? 1 : 0.5)
            }
            .onTapGesture {
                guard style != draft.style else { return }
                withAnimation(.layout) { position = style }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(style.name) card")
            .accessibilityAddTraits(style == draft.style ? [.isButton, .isSelected] : .isButton)
    }
}

struct ThemeStep: View {
    @Binding var draft: EventDraft
    let words: Namespace.ID
    let onPickPhoto: () -> Void

    private let columns = Array(repeating: GridItem(.flexible(), spacing: 10), count: 5)

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .firstTextBaseline, spacing: 7) {
                Connector(step: .theme, words: words)
                ThemeWord(draft: draft)
                    .fliesAsWord(AddStep.theme, in: words)
            }

            StyleCarousel(draft: $draft)
                .fadesIn()

            LazyVGrid(columns: columns, spacing: 10) {
                photoTile.fadesIn()
                ForEach(Array(CardTheme.displayThemes.enumerated()), id: \.element) { i, theme in
                    tile(theme).fadesIn()
                }
            }
        }
    }

    private func tile(_ theme: CardTheme) -> some View {
        Button {
            guard draft.theme != theme else { return }
            withAnimation(.layout) { draft.theme = theme }
        } label: {
            ZStack {
                theme.backgroundColor
                if let asset = theme.svgAssetName {
                    Image(asset).resizable().scaledToFill()
                }
            }
            .aspectRatio(1, contentMode: .fit)
            .clipShape(RoundedRectangle(cornerRadius: Radius.small, style: .continuous))
            .overlay(selectionRing(draft.resolvedTheme == theme))
        }
        .buttonStyle(ThemeCardButtonStyle())
        .accessibilityLabel(theme.rawValue)
        .accessibilityAddTraits(draft.resolvedTheme == theme ? .isSelected : [])
    }

    private var photoTile: some View {
        Button {
            if draft.imageData != nil, draft.theme != .custom {
                withAnimation(.layout) { draft.theme = .custom }
            } else {
                onPickPhoto()
            }
        } label: {
            ZStack {
                if let data = draft.imageData, let image = UIImage(data: data) {
                    Image(uiImage: image).resizable().scaledToFill()
                } else {
                    Color.white
                    Image(systemName: "photo.badge.plus")
                        .font(.icon(.medium, weight: .medium))
                        .foregroundStyle(Color.ink)
                    RoundedRectangle(cornerRadius: Radius.small, style: .continuous)
                        .strokeBorder(Color.outline, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
                }
            }
            .aspectRatio(1, contentMode: .fit)
            .clipShape(RoundedRectangle(cornerRadius: Radius.small, style: .continuous))
            .overlay(selectionRing(draft.resolvedTheme == .custom))
        }
        .buttonStyle(ThemeCardButtonStyle())
        .accessibilityLabel(draft.imageData == nil ? "Choose a photo" : "Photo")
    }

    private func selectionRing(_ on: Bool) -> some View {
        RoundedRectangle(cornerRadius: Radius.small, style: .continuous)
            .strokeBorder(Color.ink, lineWidth: on ? 3 : 0)
            .overlay(
                RoundedRectangle(cornerRadius: Radius.small - 3, style: .continuous)
                    .strokeBorder(Color.white, lineWidth: on ? 2 : 0)
                    .padding(3)
            )
            .animation(.layout, value: on)
    }
}
