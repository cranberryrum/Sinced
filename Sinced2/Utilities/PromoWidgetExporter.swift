//
//  PromoWidgetExporter.swift
//  Sinced2
//
//  DEBUG only. Launch with -SincedExportWidgets to draw a set of widgets,
//  the way the Home Screen widget looks (theme, layout, reset button), and
//  save each as a large PNG with transparent corners, for App Store art.
//  Files land in the app's Documents/PromoWidgets folder.
//

#if DEBUG
import SwiftUI

/// A small widget as drawn on the Home Screen, at 170 points square
private struct PromoWidget: View {
    let event: SinceEvent
    let style: CardStyle

    private let side: CGFloat = 170
    private var count: Int {
        let elapsed = max(0, Date().timeIntervalSince(event.startedAt))
        switch event.widgetTimeUnit {
        case .hours: return Int(elapsed / 3600)
        case .days: return Int(elapsed / 86400)
        case .months, .years: return event.count()
        }
    }
    private var unitUpper: String {
        switch event.widgetTimeUnit {
        case .hours: return count == 1 ? "HOUR" : "HOURS"
        case .days: return count == 1 ? "DAY" : "DAYS"
        case .months: return count == 1 ? "MONTH" : "MONTHS"
        case .years: return count == 1 ? "YEAR" : "YEARS"
        }
    }

    var body: some View {
        ZStack {
            style.flatBackground(theme: event.cardTheme)
            if style == .classic, let asset = event.cardTheme.svgAssetName {
                Image(asset).resizable().scaledToFill()
            }
            if style == .classic {
                VStack(spacing: 2) {
                    Text("\(count) \(unitUpper)")
                        .font(.allo(22, weight: .medium).monospacedDigit())
                        .tracking(-1.5)
                        .foregroundStyle(.white)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    Text("Since \(event.titleAfterSince)")
                        .font(.allo(13, weight: .medium))
                        .foregroundStyle(.white.opacity(0.6))
                        .lineLimit(1)
                }
                .padding(.horizontal, side * 0.09)
            } else if style.isPlayful {
                PlayfulCardFace(event: event, style: style, value: event.shownValue(), hasCornerButton: true)
            } else {
                StyledCardFace(event: event, style: style, count: event.shownValue())
            }
        }
        .frame(width: side, height: side)
        .overlay(alignment: .topTrailing) {
            Image(systemName: "arrow.counterclockwise")
                .font(.system(size: 11, weight: .bold))
                .foregroundStyle(style.isPlayful ? PlayfulPalette(event: event).dark : event.cardTheme.badgeTextColor)
                .frame(width: 26, height: 26)
                .background(style.isPlayful ? PlayfulPalette(event: event).main : event.cardTheme.badgeBackgroundColor, in: Circle())
                .padding(10)
        }
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
}

enum PromoWidgetExporter {
    static var requested: Bool { ProcessInfo.processInfo.arguments.contains("-SincedExportWidgets") }

    private static func event(_ title: String, _ amount: Double, _ theme: CardTheme, _ unit: WidgetTimeUnit = .days) -> SinceEvent {
        let seconds = unit == .hours ? amount * 3600 : amount * 86400
        return SinceEvent(title: title, startedAt: Date().addingTimeInterval(-seconds - 600), widgetTimeUnit: unit, cardTheme: theme)
    }

    private static var set: [(String, SinceEvent, CardStyle)] {
        [
            // Big number
            ("big-no-sugar-22", event("No sugar", 22, .clouds), .bigNumber),
            ("big-doomscrolling-1", event("Doomscrolling", 1, .steps), .bigNumber),
            ("big-no-caffeine-48", event("No caffeine", 48, .mosaic), .bigNumber),
            ("big-last-haircut-39", event("Last haircut", 39, .mosaic), .bigNumber),
            ("big-new-job-91", event("New job", 91, .steps), .bigNumber),
            ("big-therapy-32", event("Therapy", 32, .blooms), .bigNumber),
            ("big-quit-smoking-384", event("Quit smoking", 384, .eyes), .bigNumber),
            ("big-last-drink-204h", event("Last drink", 204, .waves, .hours), .bigNumber),
            ("big-learning-piano-65", event("Learning piano", 65, .puffs), .bigNumber),
            ("big-gym-113", event("Started the gym", 113, .circles), .bigNumber),
            // Classic
            ("classic-gym-113", event("Started the gym", 113, .circles), .classic),
            ("classic-sober-366", event("Sober", 366, .waves), .classic),
            ("classic-we-met-731", event("We met", 731, .blooms), .classic),
            ("classic-last-vacation-98", event("Last vacation", 98, .steps), .classic),
            ("classic-watered-plants-5", event("Watered plants", 5, .clouds), .classic),
            ("classic-haircut-39", event("Last haircut", 39, .mosaic), .classic),
            ("classic-therapy-32", event("Therapy", 32, .blooms), .classic),
            ("classic-quit-smoking-384", event("Quit smoking", 384, .eyes), .classic),
            ("classic-learning-piano-65", event("Learning piano", 65, .puffs), .classic),
            // Sentence
            ("sentence-ran-5k-7", event("I ran a 5k", 7, .circles), .sentence),
            ("sentence-quit-smoking-384", event("I quit smoking", 384, .eyes), .sentence),
            ("sentence-new-job-91", event("I started my new job", 91, .steps), .sentence),
            ("sentence-no-alcohol-144", event("My last drink", 144, .blooms), .sentence),
            ("sentence-piano-65", event("I started piano", 65, .puffs), .sentence),
            ("sentence-plants-5", event("I watered the plants", 5, .clouds), .sentence),
            ("sentence-sober-366", event("I got sober", 366, .waves), .sentence),
            // Milestone ring
            ("ring-gym-113", event("Started the gym", 113, .circles), .ring),
            ("ring-quit-smoking-384", event("Quit smoking", 384, .eyes), .ring),
            ("ring-therapy-32", event("Therapy", 32, .blooms), .ring),
            ("ring-no-takeout-13", event("No takeout", 13, .circles), .ring),
            ("ring-piano-65", event("Learning piano", 65, .puffs), .ring),
            ("ring-no-sugar-22", event("No sugar", 22, .clouds), .ring),
            ("ring-sober-366", event("Sober", 366, .waves), .ring),
            ("ring-new-job-91", event("New job", 91, .steps), .ring),
            // Halftone
            ("halftone-quit-caffeine-142", event("Quit caffeine", 142, .circles), .halftone),
            ("halftone-haircut-3", event("Last haircut", 3, .waves), .halftone),
            ("halftone-old-friend-1204", event("Called an old friend", 1204, .steps), .halftone),
            ("halftone-lisbon-years", event("Moved to Lisbon", 640, .puffs, .years), .halftone),
            // Beads
            ("beads-quit-caffeine-142", event("Quit caffeine", 142, .blooms), .beads),
            ("beads-started-0", event("No sugar", 0, .mosaic), .beads),
            ("beads-haircut-3", event("Last haircut", 3, .steps), .beads),
            ("beads-sober-340", event("Sober", 340, .clouds), .beads),
            ("beads-old-friend-1204", event("Called an old friend", 1204, .waves), .beads),
            ("beads-lisbon-years", event("Moved to Lisbon", 640, .puffs, .years), .beads),
            // Puffy
            ("puffy-quit-caffeine-142", event("Quit caffeine", 142, .eyes), .puffy),
            ("puffy-haircut-3", event("Last haircut", 3, .clouds), .puffy),
            ("puffy-gym-48", event("Started the gym", 48, .mosaic), .puffy),
            ("puffy-old-friend-1204", event("Called an old friend", 1204, .puffs), .puffy),
            ("puffy-lisbon-years", event("Moved to Lisbon", 640, .circles, .years), .puffy),
        ]
    }

    /// 170 points at 8x is 1360 pixels square
    @MainActor
    static func run() {
        let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("PromoWidgets", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        for (name, event, style) in set {
            let renderer = ImageRenderer(content: PromoWidget(event: event, style: style))
            renderer.scale = 8
            renderer.isOpaque = false
            if let data = renderer.uiImage?.pngData() {
                try? data.write(to: folder.appendingPathComponent("\(name).png"))
            }
        }
        NSLog("SincedExportWidgets: wrote %d widgets to %@", set.count, folder.path)
    }
}
#endif
