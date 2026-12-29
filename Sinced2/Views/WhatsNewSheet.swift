//
//  WhatsNewSheet.swift
//  Sinced2
//
//  The best of the new version, shown once after updating (see WhatsNew).
//  The new card styles are drawn with the person's own first counter.
//

import SwiftUI

struct WhatsNewSheet: View {
    /// Their first counter, with its name hidden if it's private
    let event: SinceEvent?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: 0) {
            ScrollView(.vertical, showsIndicators: false) {
                VStack(alignment: .leading, spacing: 0) {
                    (Text("What’s ") + Text("new").font(.scaledText(.sentence, weight: .semibold)).foregroundColor(Color.ink) + Text(" in Sinced"))
                        .font(.scaledText(.sentence, weight: .medium))
                        .foregroundStyle(Color.connector)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                        .padding(.bottom, 20)

                    stage
                        .padding(.bottom, 24)

                    VStack(alignment: .leading, spacing: 20) {
                        row("Three new styles", "Halftone, Beads and Puffy, for cards and widgets.") { symbol("paintpalette") }
                        row("Twelve app icons", "Sinced has a new one. Keep it, or pick your own.") {
                            AppIconImage(icon: .standard).frame(width: 40, height: 40)
                        }
                        row("Undo any reset", "Go to the counter’s page, however long ago it was.") { symbol("arrow.uturn.backward") }
                        row("Safer widget resets", "The button opens Sinced and asks you to hold, so a stray tap can’t end a run.") { symbol("hand.tap") }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 32)
                .padding(.bottom, 24)
                .sheetHeightPart()
            }
            .scrollBounceBehavior(.basedOnSize)

            VStack(spacing: 4) {
                Button("Got it") {
                    Analytics.track("whats_new_action", ["action": "got_it"])
                    dismiss()
                }
                .buttonStyle(PrimaryButtonStyle(color: .ink))

                Button { WhatsNew.shared.pickIcon() } label: {
                    Text("Pick an app icon")
                        .font(.scaledText(.body, weight: .semibold))
                        .foregroundStyle(Color.ink)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .contentShape(Rectangle())
                }
                .buttonStyle(PressableButtonStyle())
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 4)
            .sheetHeightPart()
        }
        .fittedSheet(estimate: 640)
        .onAppear { WhatsNew.shared.recordShown() }
    }

    // MARK: - Pieces

    private static let pieceSide: CGFloat = 98

    /// The three new styles side by side, or three icons before there's a counter
    private var stage: some View {
        HStack(spacing: 4) {
            ForEach(0..<3, id: \.self) { i in
                piece(i)
                    .frame(width: Self.pieceSide, height: Self.pieceSide)
                    .elevation(.resting)
                    .rotationEffect(.degrees(Double(i - 1) * 5))
                    .offset(y: i == 1 ? -4 : 4)
                    .zIndex(i == 1 ? 1 : 0)
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: 160)
        .background(RoundedRectangle(cornerRadius: Radius.large, style: .continuous).fill(Color.fieldFill))
        .accessibilityHidden(true)
    }

    @ViewBuilder
    private func piece(_ i: Int) -> some View {
        if let event {
            // Drawn at Home's size and scaled, so the type stays in proportion
            HomeEventCardView(event: event.styled([.halftone, .puffy, .beads][i]))
                .frame(width: 176, height: 176)
                .scaleEffect(Self.pieceSide / 176)
        } else {
            AppIconImage(icon: [.ember, .horizon, .daisy][i])
        }
    }

    private func symbol(_ name: String) -> some View {
        Image(systemName: name)
            .font(.icon(.medium, weight: .semibold))
            .foregroundStyle(Color.ink)
            .frame(width: 40, height: 40)
            .background(RoundedRectangle(cornerRadius: Radius.small, style: .continuous).fill(Color.fieldFill))
    }

    private func row(_ title: String, _ detail: String, @ViewBuilder leading: () -> some View) -> some View {
        HStack(alignment: .top, spacing: 14) {
            leading().accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.scaledText(.body, weight: .semibold))
                    .foregroundStyle(Color.ink)
                Text(detail)
                    .font(.scaledText(.note))
                    .foregroundStyle(Color.label)
                    .lineSpacing(2)
            }
            .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }
}

private extension SinceEvent {
    func styled(_ style: CardStyle) -> SinceEvent {
        var copy = self
        copy.cardStyle = style
        return copy
    }
}
