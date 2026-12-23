//
//  FeatureRequestView.swift
//  Sinced2
//
//  Settings → Request a feature. Three votes to spend on the ideas still
//  open, what's already out, and a box for ideas of your own, which stay
//  listed here once sent. Votes and ideas go to PostHog anonymously (see
//  IdeaBoard).
//

import SwiftUI

struct FeatureRequestView: View {
    @ObservedObject private var board = IdeaBoard.shared
    @State private var text = ""
    @State private var sentCount = 0
    /// Bumped when someone tries to vote with none left: the counter shakes
    @State private var outOfVotesNudge = 0
    @FocusState private var writing: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private let limit = 1000
    private var trimmed: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        ScrollViewReader { scroller in
            ScrollView(.vertical, showsIndicators: false) {
                VStack(alignment: .leading, spacing: 12) {
                    SettingsPageHeader(
                        label: "Request a feature",
                        line: Text("What should Sinced do ") + SettingsPageHeader.bold("next") + Text("?")
                    )
                    .padding(.bottom, 4)

                    if !board.openIdeas.isEmpty {
                        VotesLeft(left: board.votesLeft, nudge: outOfVotesNudge)
                            .padding(.horizontal, 6)
                            .padding(.bottom, 4)

                        SettingsCard {
                            ForEach(Array(board.openIdeas.enumerated()), id: \.element.id) { i, idea in
                                if i > 0 { Hairline() }
                                IdeaRow(
                                    idea: idea,
                                    voted: board.voted.contains(idea.id),
                                    available: board.canVote(for: idea)
                                ) { vote(idea) }
                            }
                        }
                    }

                    if !board.shippedIdeas.isEmpty {
                        SectionLabel("Out now")
                        SettingsCard {
                            ForEach(Array(board.shippedIdeas.enumerated()), id: \.element.id) { i, idea in
                                if i > 0 { Hairline() }
                                ShippedRow(idea: idea)
                            }
                        }
                    }

                    SectionLabel("Something else?")
                    // The box and its button, scrolled into view together above the keyboard
                    VStack(spacing: 12) {
                        composer
                        Button(action: send) {
                            Text("Send idea").font(.text(.body, weight: .semibold))
                        }
                        .buttonStyle(PrimaryButtonStyle())
                        .disabled(trimmed.isEmpty)
                        .opacity(trimmed.isEmpty ? 0.45 : 1)
                        .animation(.press, value: trimmed.isEmpty)
                    }
                    .id("composer")

                    Text("Sent anonymously, with your country and app version, even if usage data is off. Please leave out anything personal. For a reply, email me from Settings.")
                        .font(.text(.note))
                        .foregroundStyle(Color.label)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.horizontal, 6)
                        .padding(.top, 2)

                    if !board.sent.isEmpty {
                        SectionLabel("Your ideas")
                        SettingsCard {
                            ForEach(Array(board.sent.enumerated()), id: \.element.id) { i, idea in
                                if i > 0 { Hairline() }
                                SentRow(idea: idea)
                            }
                        }
                        .transition(.opacity.combined(with: .move(edge: .top)))
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 130)
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: writing) { _, isWriting in
                // Keep the box and its button clear of the keyboard, once it's up
                guard isWriting else { return }
                Task { @MainActor in
                    try? await Task.sleep(for: .milliseconds(350))
                    withAnimation(reduceMotion ? nil : .enter) {
                        scroller.scrollTo("composer", anchor: .bottom)
                    }
                }
            }
        }
        .background(GrainBackground().ignoresSafeArea())
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            Analytics.track("feature_requests_opened", [
                "idea_count": board.openIdeas.count,
                "votes_left": board.votesLeft,
            ])
            await board.refresh()
        }
    }

    private var composer: some View {
        SettingsCard {
            TextField(
                "Your idea",
                text: $text,
                prompt: Text("I’d love it if Sinced could…").foregroundColor(Color.label),
                axis: .vertical
            )
            .lineLimit(4...10)
            .font(.text(.body))
            .foregroundStyle(Color.ink)
            .focused($writing)
            .padding(.vertical, 16)
            .onChange(of: text) { _, new in
                if new.count > limit { text = String(new.prefix(limit)) }
            }

            // Only once it matters
            if text.count > limit - 200 {
                Text("\(limit - text.count) left")
                    .font(.text(.tiny, weight: .medium).monospacedDigit())
                    .foregroundStyle(text.count >= limit ? Color.danger : Color.label)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                    .padding(.bottom, 12)
                    .transition(.opacity)
            }
        }
        // A tap anywhere on the box starts writing, not only on its first line
        .contentShape(RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
        // Alongside the field's own tap, which only reaches its first line
        .simultaneousGesture(TapGesture().onEnded { writing = true })
        .animation(.press, value: text.count > limit - 200)
    }

    private func vote(_ idea: Idea) {
        let animation: Animation? = reduceMotion ? nil : .layout
        let done = withAnimation(animation) { board.toggleVote(idea) }
        if !done {
            outOfVotesNudge += 1
        }
    }

    private func send() {
        withAnimation(reduceMotion ? nil : .layout) {
            board.send(trimmed)
        }
        text = ""
        writing = false
        sentCount += 1
        ToastManager.shared.show("Thanks, idea sent", subtitle: "I read every one.", icon: "checkmark")
    }
}

// MARK: - Pieces

private struct SectionLabel: View {
    let text: String
    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .font(.text(.note, weight: .medium))
            .foregroundStyle(Color.label)
            .padding(.horizontal, 6)
            .padding(.top, 12)
            .accessibilityAddTraits(.isHeader)
    }
}

/// "You have 3 votes": three dots that empty as they're spent
private struct VotesLeft: View {
    let left: Int
    let nudge: Int
    @State private var shake: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var line: Text {
        let bold = { (s: String) in Text(s).font(.text(.body, weight: .semibold)).foregroundColor(Color.ink) }
        switch left {
        case IdeaBoard.voteLimit:
            return Text("You have ") + bold("\(left) votes") + Text(". Spend them on what you’d use most.")
        case 0:
            return bold("All votes used.") + Text(" Take one back to vote for another.")
        default:
            return bold("\(left) \(left == 1 ? "vote" : "votes") left") + Text(" to spend.")
        }
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            HStack(spacing: 5) {
                ForEach(0..<IdeaBoard.voteLimit, id: \.self) { i in
                    Circle()
                        .fill(i < left ? Color.primaryGreen : Color.line)
                        .frame(width: 9, height: 9)
                        .scaleEffect(i < left ? 1 : 0.8)
                }
            }
            .animation(reduceMotion ? nil : .layout, value: left)
            .modifier(Shake(amount: shake))
            // Level with the first line of text
            .padding(.top, 6)

            line
                .font(.text(.body))
                .foregroundStyle(Color.label)
                // Always two lines tall, so the list below never jumps as votes are spent
                .lineLimit(2, reservesSpace: true)
                .contentTransition(.opacity)
                .animation(.enter, value: left)
        }
        .onChange(of: nudge) { _, _ in
            guard !reduceMotion else { return }
            withAnimation(.linear(duration: 0.36)) { shake += 1 }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(left == 0
            ? "All \(IdeaBoard.voteLimit) votes used. Take one back to vote for something else."
            : "\(left) of \(IdeaBoard.voteLimit) votes left")
    }
}

/// A quick side-to-side shake, once per whole step of `amount`
private struct Shake: GeometryEffect {
    var amount: CGFloat
    var animatableData: CGFloat {
        get { amount }
        set { amount = newValue }
    }
    func effectValue(size: CGSize) -> ProjectionTransform {
        ProjectionTransform(CGAffineTransform(translationX: 5 * sin(amount * .pi * 6), y: 0))
    }
}

private struct IdeaRow: View {
    let idea: Idea
    let voted: Bool
    /// False when out of votes and this one isn't voted for
    let available: Bool
    let toggle: () -> Void

    var body: some View {
        Button(action: toggle) {
            HStack(alignment: .center, spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 8) {
                        Text(idea.title)
                            .font(.text(.body, weight: .medium))
                            .foregroundStyle(Color.ink)
                        if let status = idea.status {
                            StatusBadge(text: status)
                        }
                    }
                    if let detail = idea.detail {
                        Text(detail)
                            .font(.text(.note))
                            .foregroundStyle(Color.label)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                Spacer(minLength: 4)
                VoteButton(voted: voted, available: available, count: idea.votes)
            }
            .padding(.vertical, 14)
            .contentShape(Rectangle())
        }
        .buttonStyle(SettingsRowButtonStyle())
        .accessibilityElement(children: .combine)
        .accessibilityValue(voted ? "Voted" : "")
        .accessibilityAddTraits(voted ? [.isButton, .isSelected] : .isButton)
        .accessibilityHint(voted ? "Takes your vote back"
                           : available ? "Spends one of your votes"
                           : "No votes left. Take one back first.")
    }
}

/// A round upvote: outlined, then green once voted. Greys out when there
/// are no votes left to spend on it.
private struct VoteButton: View {
    let voted: Bool
    let available: Bool
    let count: Int?

    var body: some View {
        VStack(spacing: 4) {
            ZStack {
                Circle()
                    .fill(voted ? Color.primaryGreen : Color.white)
                Circle()
                    .strokeBorder(voted ? Color.clear : Color.outline, lineWidth: 1.5)
                Image(systemName: "chevron.up")
                    .font(.icon(.medium, weight: .heavy))
                    .foregroundStyle(voted ? Color.white : Color.ink)
                    .offset(y: voted ? -1.5 : -0.5)
            }
            .frame(width: 44, height: 44)
            .scaleEffect(voted ? 1.04 : 1)

            // The count published in ideas.json (it isn't live), when there is one
            if let count {
                Text("\(count + (voted ? 1 : 0))")
                    .font(.text(.tiny, weight: .semibold).monospacedDigit())
                    .foregroundStyle(voted ? Color.primaryGreen : Color.label)
                    .contentTransition(.numericText(value: Double(count + (voted ? 1 : 0))))
            }
        }
        .opacity(available ? 1 : 0.35)
        .animation(.layout, value: voted)
        .animation(.enter, value: available)
        .accessibilityHidden(true)
    }
}

private struct StatusBadge: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.text(.tiny, weight: .semibold))
            .foregroundStyle(Color.primaryGreen)
            .padding(.horizontal, 7)
            .padding(.vertical, 3)
            .background(Capsule().fill(Color.primaryGreen.opacity(0.12)))
    }
}

/// Already in the app: a tick instead of a vote
private struct ShippedRow: View {
    let idea: Idea

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "checkmark")
                .font(.icon(.small, weight: .heavy))
                .foregroundStyle(.white)
                .frame(width: 24, height: 24)
                .background(Circle().fill(Color.primaryGreen))
                .padding(.top, 1)
            VStack(alignment: .leading, spacing: 3) {
                Text(idea.title)
                    .font(.text(.body, weight: .medium))
                    .foregroundStyle(Color.ink)
                if let detail = idea.detail {
                    Text(detail)
                        .font(.text(.note))
                        .foregroundStyle(Color.label)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, 14)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(idea.title), out now. \(idea.detail ?? "")")
    }
}

/// One of your own ideas, as sent
private struct SentRow: View {
    let idea: SentIdea

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(idea.text)
                .font(.text(.body))
                .foregroundStyle(Color.ink)
                .lineLimit(4)
                .fixedSize(horizontal: false, vertical: true)
            Label("Sent \(idea.sentAt.formatted(.relative(presentation: .named)))", systemImage: "checkmark")
                .labelStyle(SentLabelStyle())
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 14)
        .accessibilityElement(children: .combine)
    }
}

private struct SentLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 4) {
            configuration.icon.font(.icon(.small, weight: .bold))
            configuration.title.font(.text(.tiny, weight: .medium))
        }
        .foregroundStyle(Color.primaryGreen)
    }
}
