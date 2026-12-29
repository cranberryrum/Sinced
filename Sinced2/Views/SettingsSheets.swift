//
//  SettingsSheets.swift
//  Sinced2
//
//  The sheets opened from Settings: About Sinced and About the developer.
//

import SwiftUI

// MARK: - About Sinced

struct AboutSincedSheet: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                AppIconImage(icon: .current)
                    .frame(width: 68, height: 68)
                    .accessibilityHidden(true)
                    .padding(.bottom, 18)

                Text("Sinced")
                    .font(.text(.sentence, weight: .semibold))
                    .foregroundColor(.primary)
                    .padding(.bottom, 8)

                Text("Sinced counts the days since anything: a habit you quit, one you started, or a day you want to remember. Put a counter on your Home Screen or Lock Screen, set a goal if you like, and reset when you need to. Every run is kept. There’s no account and no ads, and your counters stay on your phone and in your own iCloud.")
                    .font(.text(.body))
                    .foregroundColor(.secondary)
                    .lineSpacing(3)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.bottom, 22)

                Text(AppVersion.label)
                    .font(.text(.note))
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
                    .clipShape(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
                    .cardEdge(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
                    .accessibilityLabel("Illustrated portrait of Aditya Kolte")
                    .padding(.bottom, 22)

                Text("Made by Aditya Kolte")
                    .font(.scaledText(.sentence, weight: .semibold))
                    .foregroundColor(.primary)
                    .padding(.bottom, 8)

                Text("I make Sinced on my own. If it helps you, say hi.")
                    .font(.scaledText(.body))
                    .foregroundColor(.secondary)
                    .lineSpacing(3)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.bottom, 24)

                SettingsTray("Find me") {
                    ForEach(Array(links.enumerated()), id: \.element.id) { index, link in
                        Button {
                            openURL(link.url)
                        } label: {
                            HStack(spacing: 14) {
                                Image(systemName: link.icon)
                                    .font(.icon(.medium, weight: .regular))
                                    .foregroundColor(.primary)
                                    .frame(width: 22)
                                Text(link.title)
                                    .font(.scaledText(.body))
                                    .foregroundColor(.primary)
                                Spacer(minLength: 8)
                                Text(link.value)
                                    .font(.scaledText(.body))
                                    .foregroundColor(.secondary)
                                    .lineLimit(1)
                                Image(systemName: "arrow.up.right")
                                    .font(.icon(.small, weight: .semibold))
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

                Text(AppVersion.label)
                    .font(.scaledText(.tiny))
                    .foregroundColor(Color(UIColor.tertiaryLabel))
                    .padding(.top, 16)
                    .padding(.leading, 4)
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
            .animation(.press, value: configuration.isPressed)
    }
}

// MARK: - Version

enum AppVersion {
    /// "1.1"
    static var number: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0" }

    /// "Sinced 1.1 (4)"
    static var label: String {
        let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? ""
        return build.isEmpty ? "Sinced \(number)" : "Sinced \(number) (\(build))"
    }

    /// Part by part, so 2.10 is newer than 2.9, and 2.2.0 is the same as 2.2
    nonisolated static func isNewer(_ a: String, than b: String) -> Bool {
        let a = a.split(separator: ".").map { Int($0) ?? 0 }, b = b.split(separator: ".").map { Int($0) ?? 0 }
        for i in 0..<max(a.count, b.count) {
            let x = i < a.count ? a[i] : 0, y = i < b.count ? b[i] : 0
            if x != y { return x > y }
        }
        return false
    }
}
