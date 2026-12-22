//
//  SettingsSheets.swift
//  Sinced2
//
//  The sheets opened from Settings: About Sinced and About the developer,
//  plus the entrance motion their content shares.
//

import SwiftUI

// MARK: - Entrance

extension View {
    /// Rises into place as the sheet arrives, one beat after the item above.
    /// Sheets open occasionally, so the content gets a gentle settle: 10pt,
    /// a strong ease-out, items 50ms apart. Reduce Motion keeps only the fade.
    func sheetEntrance(_ order: Int) -> some View {
        modifier(SheetEntrance(order: order))
    }
}

private struct SheetEntrance: ViewModifier {
    let order: Int
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .opacity(shown ? 1 : 0)
            .offset(y: shown || reduceMotion ? 0 : 10)
            .onAppear {
                // Starts while the sheet is still sliding up, so the two read as one motion
                let delay = 0.1 + Double(order) * 0.05
                withAnimation(.timingCurve(0.23, 1, 0.32, 1, duration: reduceMotion ? 0.2 : 0.5).delay(delay)) {
                    shown = true
                }
            }
    }
}

// MARK: - About Sinced

struct AboutSincedSheet: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Image("AppLogo")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 68, height: 68)
                    .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .accessibilityHidden(true)
                    .padding(.bottom, 18)

                Text("Sinced")
                    .font(.allo(26, weight: .semibold))
                    .foregroundColor(.primary)
                    .padding(.bottom, 8)

                Text("Sinced counts the days since anything: a habit you quit, one you started, or a day you want to remember. Put a counter on your Home Screen or Lock Screen, set a goal if you like, and reset when you need to. Every run is kept. There’s no account and no ads, and your counters stay on your phone and in your own iCloud.")
                    .font(.allo(16))
                    .foregroundColor(.secondary)
                    .lineSpacing(3)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.bottom, 22)

                Text(AppVersion.label)
                    .font(.allo(13))
                    .foregroundColor(Color(UIColor.tertiaryLabel))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.top, 32)
            .padding(.bottom, 24)
            .sheetHeightPart()
        }
        .scrollBounceBehavior(.basedOnSize)
        .fittedSheet(estimate: 400)
    }
}

// MARK: - About the developer

struct DeveloperSheet: View {
    @Environment(\.openURL) private var openURL

    private struct LinkRow: Identifiable {
        let icon: String
        let title: String
        let value: String
        let url: URL
        var id: String { title }
    }

    private let links = [
        LinkRow(icon: "globe", title: "Website", value: "adityakolte.com", url: URL(string: "https://adityakolte.com/")!),
        LinkRow(icon: "at", title: "X (Twitter)", value: "@adityakvlte", url: URL(string: "https://x.com/adityakvlte")!)
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Image("DeveloperPhoto")
                    .resizable()
                    .scaledToFill()
                    .frame(width: 88, height: 88)
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .cardEdge(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .accessibilityLabel("Illustrated portrait of Aditya Kolte")
                    .padding(.bottom, 22)
                    .sheetEntrance(0)

                Text("Made by Aditya Kolte")
                    .font(.rounded(24, weight: .semibold))
                    .foregroundColor(.primary)
                    .padding(.bottom, 8)
                    .sheetEntrance(1)

                Text("I make Sinced on my own. If it helps you, say hi.")
                    .font(.roundedBody)
                    .foregroundColor(.secondary)
                    .lineSpacing(3)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.bottom, 24)
                    .sheetEntrance(2)

                VStack(spacing: 0) {
                    ForEach(Array(links.enumerated()), id: \.element.id) { index, link in
                        Button {
                            HapticManager.shared.light()
                            openURL(link.url)
                        } label: {
                            HStack(spacing: 14) {
                                Image(systemName: link.icon)
                                    .font(.system(size: 16, weight: .regular))
                                    .foregroundColor(.primary)
                                    .frame(width: 22)
                                Text(link.title)
                                    .font(.roundedBody)
                                    .foregroundColor(.primary)
                                Spacer(minLength: 8)
                                Text(link.value)
                                    .font(.roundedBody)
                                    .foregroundColor(.secondary)
                                    .lineLimit(1)
                                Image(systemName: "arrow.up.right")
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundColor(.secondary)
                            }
                            .padding(.horizontal, 16)
                            .frame(height: 54)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(RowPressStyle())
                        .accessibilityHint("Opens \(link.value)")

                        if index < links.count - 1 {
                            Divider().padding(.leading, 52)
                        }
                    }
                }
                .background(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .fill(AddFields.fieldFill)
                )
                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                .sheetEntrance(3)

                Text(AppVersion.label)
                    .font(.roundedCaption)
                    .foregroundColor(Color(UIColor.tertiaryLabel))
                    .padding(.top, 16)
                    .padding(.leading, 4)
                    .sheetEntrance(4)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.top, 32)
            .padding(.bottom, 24)
            .sheetHeightPart()
        }
        .scrollBounceBehavior(.basedOnSize)
        .fittedSheet(estimate: 440)
    }
}

/// A list row that dims a little while pressed, like the system's
private struct RowPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(Color.black.opacity(configuration.isPressed ? 0.05 : 0))
            .animation(.easeOut(duration: configuration.isPressed ? 0.08 : 0.2), value: configuration.isPressed)
    }
}

// MARK: - Version

enum AppVersion {
    /// "Sinced 1.1 (4)"
    static var label: String {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "1.0"
        let build = info?["CFBundleVersion"] as? String ?? ""
        return build.isEmpty ? "Sinced \(version)" : "Sinced \(version) (\(build))"
    }
}
