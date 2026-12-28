//
//  SupportAskSheet.swift
//  Sinced2
//
//  The ask for a tip, by itself now and then or from a tip line (see
//  SupportPrompter): opens on the moment that earned it, then
//  the three tiers, ready to pay with one tap.
//

import SwiftUI

struct SupportAskSheet: View {
    let ask: SupportPrompter.Ask
    let firstName: String
    /// A tip went through; the sheet closes itself, then its owner says thanks
    let onTipped: (TipJar.Thanks) -> Void

    @ObservedObject private var jar = TipJar.shared
    @Environment(\.dismiss) private var dismiss

    private static let bold = { (s: String) in
        Text(s).font(.text(.sentence, weight: .semibold)).foregroundColor(Color.ink)
    }

    private var headline: Text {
        let m = ask.moment
        let name = firstName.isEmpty ? Text(".") : Text(", ") + Self.bold(firstName) + Text(".")
        switch m.kind {
        case .milestone:
            return Self.bold("\(m.days) \(m.days == 1 ? "day" : "days")") + Text(" since ") + Self.bold(m.title) + name
        case .goal:
            return Text("You reached your ") + Self.bold("\(m.days)-day goal") + Text(" for ") + Self.bold(m.title) + Text(".")
        case .share:
            return Text("Thanks for sharing ") + Self.bold("Sinced") + name
        case .widget:
            return Text("Your ") + Self.bold("Sinced widget") + Text(" has been up for over a week") + name
        case .icon:
            return Text("Enjoy your ") + Self.bold("new icon") + name
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Image("DeveloperPhoto")
                .resizable()
                .scaledToFill()
                .frame(width: 44, height: 44)
                .clipShape(Circle())
                .padding(.bottom, 18)
                .accessibilityHidden(true)

            headline
                .font(.text(.sentence, weight: .medium))
                .foregroundStyle(Color.connector)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.bottom, 10)
                .accessibilityAddTraits(.isHeader)

            Text("If Sinced has been useful, a tip helps me keep working on it.")
                .font(.text(.body))
                .foregroundStyle(Color.label)
                .lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.bottom, 24)

            TipTiles { tier in
                Task { await jar.tip(tier, from: ask.source, moment: ask.moment.kind.rawValue) }
            }
            .padding(.bottom, 12)

            VStack(spacing: 0) {
                Button {
                    dismiss()
                } label: {
                    Text("Not now")
                        .font(.text(.body, weight: .semibold))
                        .foregroundStyle(Color.ink)
                        .frame(maxWidth: .infinity)
                        .frame(height: 48)
                        .contentShape(Rectangle())
                }
                .buttonStyle(TipAskButtonStyle())

                Button {
                    SupportPrompter.shared.optOut(from: ask)
                    dismiss()
                } label: {
                    Text("Don’t ask again")
                        .font(.text(.note, weight: .medium))
                        .foregroundStyle(Color.connector)
                        .frame(maxWidth: .infinity)
                        .frame(height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
            .disabled(jar.purchasing != nil)
        }
        .padding(.horizontal, 20)
        .padding(.top, 32)
        .padding(.bottom, 8)
        .sheetHeightPart()
        .frame(maxHeight: .infinity, alignment: .top)
        .fittedSheet(estimate: 540)
        .presentationDragIndicator(.visible)
        // Stay put while Apple's payment sheet is up
        .interactiveDismissDisabled(jar.purchasing != nil)
        .onAppear { SupportPrompter.shared.recordAsk(ask) }
        .onChange(of: jar.thanks?.id) { _, _ in
            // Tipped from here: close, and the thank-you rises once this is gone
            guard let thanks = jar.thanks, thanks.source == ask.source else { return }
            jar.thanks = nil
            onTipped(thanks)
            dismiss()
        }
    }
}

private struct TipAskButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .opacity(configuration.isPressed ? 0.7 : 1)
            .animation(.press, value: configuration.isPressed)
    }
}
