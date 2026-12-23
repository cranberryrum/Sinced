//
//  SupportAskSheet.swift
//  Sinced2
//
//  The occasional ask for a tip: opens on the moment that earned it, then
//  the three tiers, ready to pay with one tap.
//

import SwiftUI

struct SupportAskSheet: View {
    let ask: SupportPrompter.Ask
    let firstName: String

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

            HStack(spacing: 8) {
                ForEach(TipJar.tiers) { tier in
                    TipTile(tier: tier, product: jar.products[tier.id], purchasing: jar.purchasing) {
                        Task { await jar.tip(tier, from: .prompt) }
                    }
                }
            }
            // Full height, so the prices never shrink to fit the sheet
            .fixedSize(horizontal: false, vertical: true)
            .padding(.bottom, 16)

            VStack(spacing: 0) {
                Button {
                    dismiss()
                } label: {
                    Text("Not now")
                        .font(.text(.body, weight: .semibold))
                        .foregroundStyle(Color.ink)
                        .frame(maxWidth: .infinity)
                        .frame(height: 52)
                        .background(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous).fill(Color.fieldFill))
                }
                .buttonStyle(TipAskButtonStyle())

                Button {
                    SupportPrompter.shared.optOut()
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
        .fittedSheet(estimate: 470)
        .presentationDragIndicator(.visible)
        // Stay put while Apple's payment sheet is up
        .interactiveDismissDisabled(jar.purchasing != nil)
        .onAppear { SupportPrompter.shared.recordAsk() }
        .onChange(of: jar.thanks?.id) { _, _ in
            // Tipped from here: close, and the thank-you rises once this is gone
            guard let thanks = jar.thanks, thanks.source == .prompt else { return }
            jar.thanks = nil
            SupportPrompter.shared.queueThanks(thanks)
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
