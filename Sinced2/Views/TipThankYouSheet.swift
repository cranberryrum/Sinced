//
//  TipThankYouSheet.swift
//  Sinced2
//
//  Rises after a tip goes through: the developer's photo, a thank-you in
//  their voice, and a way to say hi.
//

import SwiftUI

struct TipThankYouSheet: View {
    let thanks: TipJar.Thanks
    let firstName: String

    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    private static let noteURL = URL(string: "mailto:adityakoltedes@gmail.com?subject=I%20just%20tipped%20Sinced")!

    private var ordinal: String {
        let f = NumberFormatter()
        f.numberStyle = .ordinal
        return f.string(from: NSNumber(value: thanks.count)) ?? "\(thanks.count)"
    }

    var body: some View {
        VStack(spacing: 0) {
            Image("DeveloperPhoto")
                .resizable()
                .scaledToFill()
                .frame(width: 72, height: 72)
                .clipShape(Circle())
                .padding(.top, 36)
                .padding(.bottom, 20)
                .accessibilityHidden(true)

            (Text("Thank you") + Text(firstName.isEmpty ? "." : ", \(firstName).")
                .foregroundColor(Color.ink))
                .font(.text(.sentence, weight: .semibold))
                .foregroundStyle(Color.ink)
                .multilineTextAlignment(.center)
                .padding(.bottom, 10)

            Text(thanks.count > 1
                 ? "Your \(ordinal) tip. It means a lot, and I read every note."
                 : "It means a lot, and I read every note.")
                .font(.text(.body))
                .foregroundStyle(Color.label)
                .multilineTextAlignment(.center)
                .lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 8)
                .padding(.bottom, 20)

            VStack(spacing: 6) {
                Button("Done") {
                    dismiss()
                }
                .buttonStyle(PrimaryButtonStyle(color: Color.ink))

                Button {
                    openURL(Self.noteURL)
                } label: {
                    Text("Send Aditya a note")
                        .font(.text(.body, weight: .medium))
                        .foregroundStyle(Color.label)
                        .frame(maxWidth: .infinity)
                        .frame(height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 12)
        .sheetHeightPart()
        .frame(maxHeight: .infinity, alignment: .top)
        .fittedSheet(estimate: 520)
        .presentationDragIndicator(.visible)
    }
}
