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
        isPrivate ? "your private counter" : titleAfterSince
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

extension SinceEvent {
    /// The title as it reads after "Since": "Since started the gym", not
    /// "Since Started the gym". Only a first word that's clearly not a name
    /// (a verb, "my", "the", "no" …) loses its capital, so "Since Berlin"
    /// and "Since Mom's birthday" keep theirs.
    var titleAfterSince: String {
        let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let first = trimmed.split(separator: " ").first else { return trimmed }
        let word = first.lowercased()
        let second = first.dropFirst().first
        // "TV", "NYC": an acronym keeps its capitals
        if let second, second.isUppercase { return trimmed }
        let common: Set<String> = [
            "my", "our", "the", "a", "an", "no", "last", "first", "quit", "quitting",
            "stopped", "started", "starting", "began", "moved", "got", "went", "left",
            "met", "had", "did", "changed", "cleaned", "watered", "called", "saw",
            "bought", "sold", "lost", "joined", "finished", "broke", "took", "gave",
            "drank", "ate", "smoked", "vaped", "visited", "washed", "replaced", "cut",
            "since", "day", "being", "going", "not", "sober", "clean", "dry", "something",
        ]
        // The same in Russian, where a verb's ending can't tell it from a name ("Павел")
        let commonRussian: Set<String> = [
            "мой", "моя", "мое", "мои", "мы", "я", "он", "она", "меня", "не", "без", "нет", "день", "последний", "последняя",
            "последнее", "последние", "первый", "первая", "первое", "новый", "новая", "новое", "бросил", "бросила", "перестал",
            "перестала", "завязал", "завязала", "начал", "начала", "переехал", "переехала", "переехали", "купил", "купила",
            "расстались", "расстался", "рассталась", "развелся", "развелась", "развелись", "вышла", "женился", "поженились",
            "ушел", "ушла", "уволился", "уволилась", "родился", "родилась", "родила", "познакомились", "встретил", "встретила",
            "был", "была", "стал", "стала", "сделал", "сделала", "поменял", "поменяла", "убрал", "убрала", "помыл", "помыла",
            "полил", "полила", "подстригся", "подстриглась", "потерял", "потеряла", "закончил", "закончила", "окончил",
            "окончила", "пошел", "пошла", "курю", "пью", "каждый",
        ]
        let russian = word.precomposedStringWithCanonicalMapping.replacingOccurrences(of: "ё", with: "е")
        guard common.contains(word) || commonRussian.contains(russian) || (word.hasSuffix("ed") && word.count > 3 && word != "sinced") else { return trimmed }
        return trimmed.prefix(1).lowercased() + trimmed.dropFirst()
    }
}
