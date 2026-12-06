//
//  PrivateCounters.swift
//  Shared (app and widget)
//
//  Private counters keep their name and photo behind Face ID. Wherever
//  Sinced can't ask for Face ID first (widgets, notifications, Siri,
//  Control Center), and on home while locked, a private counter is shown
//  as "Private", without its photo. The count itself still shows.
//

import Foundation

extension SinceEvent {
    /// What a private counter is called where its name can’t show: reads
    /// naturally in "Since Something private" and "34 days since something private"
    static let privateTitle = "Something private"

    /// The name to show where Face ID can't be asked first
    var publicTitle: String { isPrivate ? Self.privateTitle : title }

    /// For the middle of a sentence where the name can't show, like
    /// notifications: "30 days since your private counter"
    var publicTitleInSentence: String {
        isPrivate ? "your private counter" : title.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// A copy safe to draw anywhere: a private counter loses its name and
    /// photo (a photo card falls back to a pattern). Others are unchanged.
    var masked: SinceEvent {
        guard isPrivate else { return self }
        var copy = self
        copy.title = Self.privateTitle
        copy.imageData = nil
        if copy.cardTheme == .custom { copy.cardTheme = .circles }
        return copy
    }
}
