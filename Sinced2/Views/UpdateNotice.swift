//
//  UpdateNotice.swift
//  Sinced2
//
//  The two ways Sinced brings up an update by itself: a counter among their
//  own for someone weeks behind, which opens a sheet of what's new, and a
//  sheet for an important fix.
//  When each may show is in UpdateCheck.
//

import SwiftUI

/// The update as a counter among their own: the days since it came out. Its
/// face keeps changing, between the card styles and the release's pictures.
struct MissedCounter: View {
    let release: UpdateState.Release
    let pictures: [UIImage]
    let onOpen: () -> Void
    let onDismiss: () -> Void

    @State private var face = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private static let pace: TimeInterval = 2.6

    private enum Face { case style(CardStyle, CardTheme), picture(UIImage) }

    /// A style, a picture, a style, a picture…
    private var faces: [Face] {
        let styles: [Face] = [.style(.puffy, .circles), .style(.halftone, .eyes), .style(.beads, .waves)]
        var all: [Face] = []
        for index in 0..<max(styles.count, pictures.count) {
            all.append(styles[index % styles.count])
            if index < pictures.count { all.append(.picture(pictures[index])) }
        }
        return all
    }

    var body: some View {
        let faces = faces
        let shown = face % faces.count
        Button(action: onOpen) {
            ZStack {
                ForEach(faces.indices, id: \.self) { index in
                    if index == shown {
                        view(faces[index])
                            .transition(reduceMotion ? .opacity : .asymmetric(
                                insertion: .opacity.combined(with: .offset(y: 22)).combined(with: .scale(scale: 0.96)),
                                removal: .opacity
                            ))
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .clipShape(RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableButtonStyle())
        .task {
            guard !reduceMotion else { return }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(Self.pace))
                guard !Task.isCancelled else { return }
                withAnimation(.enter) { face += 1 }
            }
        }
        .contextMenu {
            Button("See what’s new", systemImage: "sparkles", action: onOpen)
            Button("Not now", systemImage: "xmark", action: onDismiss)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Sinced \(release.version) is out")
        .accessibilityHint("Shows what’s new")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction(.default, onOpen)
        .accessibilityAction(named: "Not now", onDismiss)
    }

    @ViewBuilder
    private func view(_ face: Face) -> some View {
        switch face {
        case .style(let style, let theme):
            HomeEventCardView(event: release.counter.styled(style, theme: theme))
        case .picture(let image):
            Color.fieldFill
                .overlay { Image(uiImage: image).resizable().scaledToFill() }
                .clipped()
                .overlay(alignment: .bottom) {
                    Text("New in \(release.version)")
                        .font(.text(.tiny, weight: .semibold))
                        .foregroundStyle(Color.ink)
                        .padding(.horizontal, 10)
                        .frame(height: 26)
                        .background(Capsule().fill(.white))
                        .padding(.bottom, 12)
                }
        }
    }
}

/// What they'd get, a feature at a time, with the App Store one tap away
struct UpdateSheet: View {
    let release: UpdateState.Release
    @ObservedObject private var updates = UpdateCheck.shared
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    /// Without the release's pictures, the counter itself says it
    private var features: [Feature] {
        let told = updates.pictured.map {
            Feature(title: $0.feature.title, detail: $0.feature.detail, color: Color(hex: $0.feature.color), scene: .picture($0.image))
        }
        guard told.isEmpty else { return told }
        return [Feature(title: "Sinced \(release.version) is out", detail: "You have \(AppVersion.number).",
                        color: Color(hex: "BDB8F6"), scene: .counter(release.counter.styled(.puffy, theme: .circles)))]
    }

    var body: some View {
        FeatureSheet(
            features: features,
            primary: "Update Sinced",
            secondary: "Not now",
            onPrimary: {
                updates.noteTapped(from: "home_card")
                openURL(AppStoreLinks.listing)
                dismiss()
            },
            onSecondary: {
                dismiss()
                withAnimation(.layout) { updates.dismissCard(release) }
            }
        )
        .onAppear { Analytics.track("update_card_opened", ["to_version": release.version]) }
    }
}

extension UpdateState.Release {
    /// "16 days since Sinced 2.3"
    var counter: SinceEvent { SinceEvent(title: "Sinced \(version)", startedAt: releasedAt) }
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
