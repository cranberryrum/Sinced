//
//  WhatsNewSheet.swift
//  Sinced2
//
//  The best of the new version, shown once after updating (see WhatsNew).
//  Acted out with the person's own first counter where it can be.
//

import SwiftUI

struct WhatsNewSheet: View {
    /// Their first counter, with its name hidden if it's private
    let event: SinceEvent?
    @Environment(\.dismiss) private var dismiss
    @State private var furthest = 0

    private var features: [Feature] {
        let shown = event ?? SinceEvent(title: "moving in", startedAt: Date().addingTimeInterval(-128 * 86400), cardTheme: .mosaic)
        return [
            Feature(title: "Your days, puffed up",
                    detail: "Three new styles for cards and widgets: Puffy, Halftone and Beads.",
                    color: Color(hex: "FFC79A"), scene: .styles(shown)),
            Feature(title: "Twelve faces to pick from",
                    detail: "Sinced has a new icon. Keep it, or choose your own.",
                    color: Color(hex: "BDB8F6"), scene: .icons),
            Feature(title: "Take back any reset",
                    detail: "Reset by accident? Undo it from the counter’s page, however long ago it was.",
                    color: Color(hex: "A3DEC4"), scene: .undo(shown)),
            Feature(title: "No more stray resets",
                    detail: "The widget’s button now opens Sinced and asks you to hold.",
                    color: Color(hex: "FF9FAC"), scene: .hold)
        ]
    }

    var body: some View {
        FeatureSheet(
            features: features,
            primary: "Got it",
            secondary: "Pick an app icon",
            onPrimary: {
                Analytics.track("whats_new_action", ["action": "got_it", "features_seen": furthest + 1])
                dismiss()
            },
            onSecondary: { WhatsNew.shared.pickIcon() },
            onReach: { furthest = max(furthest, $0) }
        )
        .onAppear { WhatsNew.shared.recordShown() }
    }
}

/// The pager over two buttons, as a sheet
struct FeatureSheet: View {
    let features: [Feature]
    let primary: String
    let secondary: String
    let onPrimary: () -> Void
    let onSecondary: () -> Void
    var onReach: (Int) -> Void = { _ in }

    var body: some View {
        VStack(spacing: 0) {
            ScrollView(.vertical, showsIndicators: false) {
                FeaturePager(features: features, onReach: onReach)
                    .padding(.horizontal, 12)
                    .padding(.top, 24)
                    .padding(.bottom, 24)
                    .sheetHeightPart()
            }
            .scrollBounceBehavior(.basedOnSize)

            VStack(spacing: 4) {
                Button(primary, action: onPrimary)
                    .buttonStyle(PrimaryButtonStyle(color: .ink))

                Button(action: onSecondary) {
                    Text(secondary)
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
        .fittedSheet(estimate: 560)
    }
}
