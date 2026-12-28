//
//  TipJarCard.swift
//  Sinced2
//
//  The tip jar on Settings: the three amounts upfront, in the buyer's own
//  currency (see TipMonsters).
//

import SwiftUI

struct TipJarCard: View {
    @ObservedObject private var jar = TipJar.shared
    @EnvironmentObject private var viewModel: EventViewModel
    @State private var showsLetter = false

    var body: some View {
        // Nothing to offer (e.g. products not set up yet): leave Settings as it was
        if jar.loadState != .unavailable {
            SettingsCard("Tip jar") {
                VStack(alignment: .leading, spacing: 16) {
                    header
                    TipTiles { tier in Task { await jar.tip(tier) } }
                }
                .padding(.vertical, 16)
            }
            .task { await jar.loadProducts() }
            .sheet(item: Binding(
                get: { jar.thanks?.source == .settings ? jar.thanks : nil },
                set: { jar.thanks = $0 }
            )) { _ in
                TipLetterSheet(firstName: viewModel.firstName, place: "after_tip")
            }
            // Its own view, since one view can't own two sheets reliably
            .background {
                Color.clear.sheet(isPresented: $showsLetter) {
                    TipLetterSheet(firstName: viewModel.firstName, place: "settings")
                }
            }
        }
    }

    @ViewBuilder private var header: some View {
        if jar.hasTipped {
            Button { showsLetter = true } label: {
                HStack(spacing: 12) {
                    words(jar.hasUnreadLetter ? "There’s a letter for you" : "Thank you for the tip",
                          jar.hasUnreadLetter ? "For your tip. Tap to open it." : "Read your letter again, or leave another tip.")
                    TipEnvelopeIcon()
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        } else {
            words("Leave a tip", "Sinced is free, with no ads, made by one person. A\u{00A0}tip helps keep it that way.")
        }
    }

    private func words(_ title: String, _ note: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(.text(.heading, weight: .semibold))
                .foregroundStyle(Color.ink)
            Text(note)
                .font(.text(.note))
                .foregroundStyle(Color.label)
                .multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentTransition(.opacity)
        .animation(.enter, value: title)
        .accessibilityElement(children: .combine)
    }
}
