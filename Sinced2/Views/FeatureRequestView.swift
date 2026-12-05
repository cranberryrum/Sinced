//
//  FeatureRequestView.swift
//  Sinced2
//
//  Settings → Request a feature: vote on the ideas on the list, or send
//  one of your own. Both go to PostHog anonymously (see IdeaBoard).
//

import SwiftUI

struct FeatureRequestView: View {
    @ObservedObject private var board = IdeaBoard.shared
    @State private var text = ""
    @State private var sentCount = 0
    @FocusState private var writing: Bool

    private let limit = 1000

    private var trimmed: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            VStack(alignment: .leading, spacing: 12) {
                SettingsPageHeader(
                    label: "Request a feature",
                    line: Text("What should Sinced do ") + SettingsPageHeader.bold("next") + Text("?")
                )
                .padding(.bottom, 10)

                if !board.ideas.isEmpty {
                    Text("Vote for the ones you’d use")
                        .font(.allo(14, weight: .medium))
                        .foregroundStyle(CardText.label)
                        .padding(.horizontal, 6)

                    SettingsCard {
                        ForEach(Array(board.ideas.enumerated()), id: \.element.id) { i, idea in
                            if i > 0 { DashedRule() }
                            IdeaRow(idea: idea, voted: board.voted.contains(idea.id)) {
                                withAnimation(.spring(duration: 0.3, bounce: 0.2)) { board.toggleVote(idea) }
                            }
                        }
                    }
                }

                Text("Something else?")
                    .font(.allo(14, weight: .medium))
                    .foregroundStyle(CardText.label)
                    .padding(.horizontal, 6)
                    .padding(.top, 12)

                SettingsCard {
                    TextField(
                        "Your idea",
                        text: $text,
                        prompt: Text("I’d love it if Sinced could…").foregroundColor(Color(hex: "8a888a")),
                        axis: .vertical
                    )
                    .lineLimit(4...10)
                    .font(.allo(16))
                    .foregroundStyle(CardText.word)
                    .focused($writing)
                    .padding(.vertical, 16)
                    .onChange(of: text) { _, new in
                        if new.count > limit { text = String(new.prefix(limit)) }
                    }
                }

                Button(action: send) {
                    Text("Send idea").font(.allo(17, weight: .semibold))
                }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(trimmed.isEmpty)
                .opacity(trimmed.isEmpty ? 0.45 : 1)
                .animation(.easeOut(duration: 0.15), value: trimmed.isEmpty)
                .sensoryFeedback(.success, trigger: sentCount)

                Text("Votes and ideas are sent anonymously with your country and app version, even if usage data is off. Don’t include anything personal. If you’d like a reply, email me from Settings.")
                    .font(.allo(13))
                    .foregroundStyle(CardText.label)
                    .padding(.horizontal, 6)
                    .padding(.top, 4)
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 130)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(GrainBackground().ignoresSafeArea())
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            Analytics.track("feature_requests_opened", ["idea_count": board.ideas.count])
            await board.refresh()
        }
    }

    private func send() {
        board.send(trimmed)
        text = ""
        writing = false
        sentCount += 1
        ToastManager.shared.show("Thanks, idea sent", subtitle: "I read every one.", icon: "checkmark")
    }
}

private struct IdeaRow: View {
    let idea: Idea
    let voted: Bool
    let toggle: () -> Void

    var body: some View {
        Button(action: toggle) {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 8) {
                        Text(idea.title)
                            .font(.allo(16, weight: .medium))
                            .foregroundStyle(CardText.word)
                        if let status = idea.status {
                            Text(status)
                                .font(.allo(11, weight: .semibold))
                                .foregroundStyle(Color.primaryGreen)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 3)
                                .background(Capsule().fill(Color.primaryGreen.opacity(0.12)))
                        }
                    }
                    if let detail = idea.detail {
                        Text(detail)
                            .font(.allo(13))
                            .foregroundStyle(CardText.label)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                Spacer(minLength: 8)
                VoteBadge(voted: voted, count: idea.votes)
            }
            .padding(.vertical, 14)
            .contentShape(Rectangle())
        }
        .buttonStyle(SettingsRowButtonStyle())
        .sensoryFeedback(.selection, trigger: voted)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(voted ? [.isButton, .isSelected] : .isButton)
        .accessibilityHint(voted ? "Removes your vote" : "Votes for this idea")
    }
}

/// An upvote button: a bold chevron over the count (or "Vote"), outlined
/// until voted, then filled green with the chevron nudging up
private struct VoteBadge: View {
    let voted: Bool
    let count: Int?

    var body: some View {
        VStack(spacing: 3) {
            Image(systemName: "chevron.up")
                .font(.system(size: 17, weight: .heavy))
                .offset(y: voted ? -1.5 : 0)
                .symbolEffect(.bounce.up, value: voted)
            Group {
                if let count {
                    // The count published in ideas.json (it isn't live)
                    Text("\(count)")
                        .contentTransition(.numericText(value: Double(count)))
                } else {
                    Text(voted ? "Voted" : "Vote")
                }
            }
            .font(.allo(12, weight: .semibold))
            .lineLimit(1)
            .fixedSize()
        }
        .foregroundStyle(voted ? Color.white : CardText.word)
        .frame(width: 56, height: 58)
        .background {
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .fill(voted ? Color.primaryGreen : Color.white)
        }
        .overlay {
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(voted ? Color.clear : CardText.word.opacity(0.14), lineWidth: 1.5)
        }
        .shadow(color: Color.primaryGreen.opacity(voted ? 0.28 : 0), radius: 8, y: 3)
        .animation(.spring(duration: 0.3, bounce: 0.35), value: voted)
    }
}
