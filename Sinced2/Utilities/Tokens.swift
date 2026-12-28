//
//  Tokens.swift
//  Sinced2
//
//  The app's sizes, corners, greys and shadows. Views pick from here instead
//  of writing numbers.
//
//  Not for artwork: event cards, widgets, share images and the little phones
//  in the widget guide scale with their own size and keep their own numbers.
//

import SwiftUI

// MARK: - Type

enum TextSize: CGFloat {
    /// Badges, chart and calendar labels
    case tiny = 12
    /// Secondary lines, notes and chips
    case note = 14
    /// Rows, paragraphs and buttons
    case body = 16
    /// Small headings
    case heading = 20
    /// The app's sentences, and every sheet's title
    case sentence = 26
    /// The count on the empty home screen
    case count = 72
    /// The count on an event's page
    case hero = 132
}

enum IconSize: CGFloat {
    case small = 12, medium = 16, large = 20, plus = 32
}

extension Font {
    static func text(_ size: TextSize, weight: Font.Weight = .regular) -> Font {
        .allo(size.rawValue, weight: weight)
    }

    /// The same sizes, growing with the reader's text size setting
    static func scaledText(_ size: TextSize, weight: Font.Weight = .regular) -> Font {
        let style: Font.TextStyle = switch size {
        case .tiny: .caption
        case .note: .subheadline
        case .body: .body
        case .heading: .title3
        case .sentence, .count, .hero: .title2
        }
        return .custom(Allo.name(for: weight), size: size.rawValue, relativeTo: style)
    }

    static func icon(_ size: IconSize, weight: Font.Weight = .medium) -> Font {
        .system(size: size.rawValue, weight: weight)
    }
}

// MARK: - Corners

/// Shapes nested inside another add or take away the gap between them, so
/// the corners stay concentric. Pills are `Capsule`.
enum Radius {
    /// Swatches, tiles and pressed states
    static let small: CGFloat = 12
    /// Buttons, fields and groups inside a card
    static let medium: CGFloat = 20
    /// Cards
    static let large: CGFloat = 28
    /// A white group inside a grey tray, 6 in from its edge
    static let inTray: CGFloat = 22
}

// MARK: - Colour

extension Color {
    /// Main text, and dark fills
    static let ink = Color(hex: "1a1a1a")
    /// Secondary text
    static let label = Color(hex: "8a888a")
    /// The connecting words in the app's sentences
    static let connector = Color(hex: "a3a1a3")
    /// Placeholders, disabled text and tick marks
    static let faint = Color(hex: "c4c2c4")
    /// Fields, chips and quiet buttons on white
    static let fieldFill = Color(hex: "F2F2F4")
    /// The page behind the cards
    static let page = Color(hex: "F3F2F0")
    /// The grey tray a group of settings sits in, on the page or on a sheet.
    /// Solid, so the page's grain doesn't show through.
    static let tray = Color(hex: "E6E6E6")
    /// Small text on that tray, dark enough to read there
    static let trayLabel = Color(hex: "676567")
    /// Dividers and outlines
    static let line = Color.black.opacity(0.08)
    /// Dashed and unselected outlines, where a line has to be seen
    static let outline = Color.black.opacity(0.2)
    /// Behind white text or icons on a card's artwork
    static let scrim = Color.black.opacity(0.3)
    /// Deleting, and running over a limit
    static let danger = Color(hex: "D8453B")
}

// MARK: - Shadow

enum Elevation {
    case flat
    /// Sits on the page
    case resting
    /// Held above it: open cards, a card being dragged, toasts
    case floating
}

extension View {
    func elevation(_ level: Elevation) -> some View {
        shadow(
            color: .black.opacity(level == .flat ? 0 : level == .resting ? 0.08 : 0.16),
            radius: level == .floating ? 30 : 10,
            y: level == .floating ? 16 : 4
        )
    }

    /// Keeps white text readable over a pattern or a photo
    func legibleOnArt() -> some View {
        shadow(color: .black.opacity(0.16), radius: 14, y: 2)
    }
}
