//
//  UpdateNotice.swift
//  Sinced2
//
//  The two ways Sinced brings up an update by itself: a card above the
//  counters for someone weeks behind, and a sheet for an important fix.
//  When each may show is in UpdateCheck.
//

import SwiftUI

struct UpdateCard: View {
    let release: UpdateState.Release
    let onDismiss: () -> Void
    @Environment(\.openURL) private var openURL

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 14) {
                AppIconImage(icon: .current)
                    .frame(width: 48, height: 48)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    (Text("Sinced ") + Text(release.version).foregroundColor(Color.ink).fontWeight(.semibold) + Text(" is out"))
                        .font(.text(.heading, weight: .medium))
                        .foregroundStyle(Color.connector)
                    Text("You have \(AppVersion.number).")
                        .font(.text(.body))
                        .foregroundStyle(Color.label)
                }
                .accessibilityElement(children: .combine)
            }
            .padding(.horizontal, 6)
            .padding(.top, 4)

            HStack(spacing: 8) {
                Button("Not now", action: onDismiss)
                    .buttonStyle(NudgeButtonStyle(primary: false))
                Button("Update") {
                    UpdateCheck.shared.noteTapped(from: "home_card")
                    openURL(AppStoreLinks.listing)
                }
                .buttonStyle(NudgeButtonStyle(primary: true))
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Radius.large, style: .continuous).fill(Color.white))
    }
}

struct ImportantUpdateSheet: View {
    let update: UpdateCheck.ImportantUpdate
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            (Text("Please ") + Text("update").font(.scaledText(.sentence, weight: .semibold)).foregroundColor(Color.ink) + Text(" Sinced"))
                .font(.scaledText(.sentence, weight: .medium))
                .foregroundStyle(Color.connector)
                .padding(.bottom, 10)
                .accessibilityAddTraits(.isHeader)

            Text(update.message)
                .font(.scaledText(.body))
                .foregroundStyle(Color.label)
                .lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.bottom, 24)

            Button("Update") {
                UpdateCheck.shared.noteTapped(from: "important")
                openURL(AppStoreLinks.listing)
                dismiss()
            }
            .buttonStyle(PrimaryButtonStyle(color: .ink))
            .padding(.bottom, 4)

            Button { dismiss() } label: {
                Text("Not now")
                    .font(.scaledText(.body, weight: .semibold))
                    .foregroundStyle(Color.ink)
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .contentShape(Rectangle())
            }
            .buttonStyle(PressableButtonStyle())
        }
        .padding(.horizontal, 20)
        .padding(.top, 32)
        .padding(.bottom, 4)
        .sheetHeightPart()
        .frame(maxHeight: .infinity, alignment: .top)
        .fittedSheet(estimate: 300)
        .onAppear { UpdateCheck.shared.recordImportantShown() }
    }
}
