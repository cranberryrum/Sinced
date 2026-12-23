//
//  TipJarCard.swift
//  Sinced2
//
//  The tip jar on Settings: three tiers shown upfront in the buyer's own
//  currency. One tap opens Apple's payment sheet.
//

import StoreKit
import SwiftUI

struct TipJarCard: View {
    @ObservedObject private var jar = TipJar.shared
    @EnvironmentObject private var viewModel: EventViewModel

    private var firstName: String {
        viewModel.userName.trimmingCharacters(in: .whitespacesAndNewlines)
            .split(separator: " ").first.map(String.init) ?? ""
    }

    var body: some View {
        // Nothing to offer (e.g. products not set up yet): leave Settings as it was
        if jar.loadState != .unavailable {
            VStack(alignment: .leading, spacing: 16) {
                header
                HStack(spacing: 8) {
                    ForEach(TipJar.tiers) { tier in
                        TipTile(tier: tier, product: jar.products[tier.id], purchasing: jar.purchasing) {
                            Task { await jar.tip(tier) }
                        }
                    }
                }
            }
            .padding(16)
            .background(RoundedRectangle(cornerRadius: Radius.large, style: .continuous).fill(Color.white))
            .task { await jar.loadProducts() }
            .sheet(item: Binding(
                get: { jar.thanks?.source == .settings ? jar.thanks : nil },
                set: { jar.thanks = $0 }
            )) { thanks in
                TipThankYouSheet(thanks: thanks, firstName: firstName)
            }
        }
    }

    private var header: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: jar.hasTipped ? "heart.fill" : "heart")
                .font(.icon(.medium, weight: .medium))
                .foregroundStyle(jar.hasTipped ? Color.danger : Color.ink)
                .contentTransition(.symbolEffect(.replace))
                .frame(width: 22)
                .padding(.top, 1)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                Text(jar.hasTipped ? "Thanks for supporting Sinced" : "Support Sinced")
                    .font(.text(.body, weight: .medium))
                    .foregroundStyle(Color.ink)
                    .contentTransition(.opacity)
                Text(jar.hasTipped
                     ? "Thank you. Tip again anytime."
                     : "Sinced is free, with no ads, made by one person. A tip helps keep it that way.")
                    .font(.text(.note))
                    .foregroundStyle(Color.label)
                    .fixedSize(horizontal: false, vertical: true)
                    .contentTransition(.opacity)
            }
        }
        .padding(.horizontal, 0)
        .padding(.top, 4)
        .animation(.enter, value: jar.hasTipped)
        .accessibilityElement(children: .combine)
    }
}

struct TipTile: View {
    let tier: TipJar.Tier
    let product: Product?
    let purchasing: String?
    let action: () -> Void

    private var isBusy: Bool { purchasing == tier.id }
    private var isDimmed: Bool { purchasing != nil && !isBusy }

    var body: some View {
        Button(action: action) {
            ZStack {
                Text(product?.displayPrice ?? TipJar.previewPrice(tier) ?? "00.00")
                    .font(.text(.body, weight: .semibold))
                    .foregroundStyle(Color.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .redacted(reason: product == nil && TipJar.previewPrice(tier) == nil ? .placeholder : [])
                    .opacity(isBusy ? 0 : 1)
                if isBusy { ProgressView() }
            }
            .frame(maxWidth: .infinity)
            .frame(height: 52)
            .background(
                RoundedRectangle(cornerRadius: Radius.medium, style: .continuous)
                    .fill(Color.fieldFill)
            )
            .contentShape(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
        }
        .buttonStyle(TipTileStyle())
        .disabled(product == nil || purchasing != nil)
        .opacity(isDimmed ? 0.45 : 1)
        .animation(.enter, value: purchasing)
        .accessibilityLabel(product.map { "Tip \($0.displayPrice)" } ?? "Tip")
    }
}

/// Presses in a little more than a settings row, since it's a single bold tap
private struct TipTileStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.95 : 1)
            .animation(.press, value: configuration.isPressed)
    }
}
