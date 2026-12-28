//
//  EventCategorizer.swift
//  Shared (app + widget)
//
//  Sorts an event's name into a broad category on the phone, so analytics
//  can say what Sinced is used for without the name itself leaving the device.
//

import Foundation
import NaturalLanguage

enum EventCategorizer {
    struct Result {
        /// e.g. "substances", "habit_quit", "fitness"
        let category: String
        /// "quit" (stopping something), "build" (keeping something up) or "moment" (time since a one-off)
        let intent: String
        /// The name's language, if it can tell ("en", "hi", ...)
        let language: String?
    }

    static func categorize(_ title: String) -> Result {
        let text = padded(title)
        let category = rules.first { rule in rule.words.contains { text.contains($0) } }?.category ?? "other"
        return Result(category: category, intent: intent(of: text, category: category), language: language(of: title))
    }

    // MARK: Hard subjects

    /// A loss, a breakup or something as heavy. Sinced never asks for money
    /// next to one of these. English only, like the categories; it would
    /// rather skip an ask than make a wrong one.
    static func isTender(_ title: String) -> Bool {
        if categorize(title).category == "grief" { return true }
        let text = padded(title)
        return tenderWords.contains { text.contains($0) }
    }

    private static let tenderWords = [
        " lost dad", " lost mom", " lost mum", " we lost ", " he left", " she left", " they left", " last saw",
        " breakup", " break up", " broke up", " ex ", " divorc", " separat", " heartbr", " no contact",
        " miscarr", " stillb", " cancer", " chemo", " self harm", " selfharm", " suicid", " overdos", " abus",
    ]

    /// Lowercase, punctuation as spaces, with a space at each end so whole words can be matched
    private static func padded(_ title: String) -> String {
        " " + title.lowercased()
            .replacingOccurrences(of: "[^\\p{L}\\p{N}' ]", with: " ", options: .regularExpression) + " "
    }

    // MARK: Categories, most specific first

    private static let rules: [(category: String, words: [String])] = [
        ("grief", [" passed away", " passed ", " died", " death", " funeral", " miss you", " rip ", " in memory", " lost my", " loss of"]),
        ("substances", [" smok", " cigar", " vap", " nicotine", " tobacco", " alcohol", " drink", " beer", " wine", " sober", " sobriety",
                        " weed", " cannabis", " marijuana", " porn", " gambl", " drug", " cocaine", " juul", " hookah", " booze"]),
        ("digital", [" social media", " instagram", " insta ", " tiktok", " twitter", " reddit", " youtube", " doomscroll", " scroll",
                     " phone", " screen time", " netflix", " gaming", " video game", " games", " facebook", " snapchat"]),
        ("food", [" sugar", " junk food", " fast food", " caffeine", " coffee", " soda", " coke ", " chocolate", " sweets", " meat",
                  " vegan", " vegetarian", " fasting", " diet", " takeout", " take out", " snack", " carbs"]),
        ("fitness", [" gym", " workout", " run", " ran ", " jog", " yoga", " swim", " cycl", " bike", " exercise", " pushup", " push up",
                     " pilates", " steps", " marathon", " lift", " sport", " football", " cricket", " tennis", " hike", " walk"]),
        ("mental_health", [" therapy", " therap", " meditat", " journal", " self harm", " selfharm", " cutting", " panic", " anxiety",
                           " depress", " mental", " mindful", " gratitude", " relapse"]),
        ("health", [" doctor", " dentist", " checkup", " check up", " medic", " surgery", " hospital", " blood", " vaccine", " period",
                    " pill", " sick", " injur", " teeth", " floss", " sleep", " skincare", " skin care", " eye test", " physio"]),
        ("relationships", [" breakup", " break up", " broke up", " ex ", " date", " dating", " anniversary", " married", " wedding",
                           " engaged", " girlfriend", " boyfriend", " wife", " husband", " partner", " kiss", " together", " met ",
                           " called mom", " called dad", " call mom", " call dad", " mom", " dad", " mum", " parents", " friend", " texted"]),
        ("pets_plants", [" pet", " dog", " cat ", " cats", " puppy", " kitten", " walked the dog", " vet", " plant", " garden",
                         " watered", " fish", " litter", " aquarium"]),
        ("home_chores", [" bedsheet", " sheets", " laundry", " clean", " vacuum", " dishes", " fridge", " trash", " filter", " mop",
                         " towels", " dust", " groceries", " bathroom", " toothbrush", " razor", " haircut", " hair cut", " nails", " shave"]),
        ("car_money", [" car ", " oil change", " service", " tyre", " tire", " petrol", " fuel", " insurance", " rent", " bill",
                       " paid", " salary", " saving", " debt", " loan", " spent", " shopping", " bought"]),
        ("work_study", [" job", " work", " office", " promotion", " quit my job", " fired", " interview", " project", " exam", " study",
                        " college", " school", " university", " class", " course", " learn", " practice", " coding", " guitar", " piano"]),
        ("life_moments", [" moved", " move", " born", " birthday", " graduat", " home", " city", " vacation", " holiday", " trip",
                          " travel", " flight", " baby", " house", " apartment", " started", " began", " first", " last time", " new "]),
        ("reading_learning", [" read", " book", " language", " duolingo"]),
    ]

    // MARK: Intent

    private static let quitWords = [" no ", " quit", " stop", " stopped", " without", " sober", " clean", " free", " off ",
                                    " haven't", " not ", " avoid", " give up", " gave up", " cut ", " abstain", " relapse", " since i "]
    private static let buildWords = [" daily", " every", " streak", " habit", " started", " start", " began", " keep", " practice",
                                     " routine", " morning", " workout", " gym", " meditat", " journal", " reading", " running"]

    private static func intent(of text: String, category: String) -> String {
        if quitWords.contains(where: text.contains) || category == "substances" { return "quit" }
        if buildWords.contains(where: text.contains) || category == "fitness" { return "build" }
        return "moment"
    }

    private static func language(of title: String) -> String? {
        let recognizer = NLLanguageRecognizer()
        recognizer.processString(title)
        guard let (language, confidence) = recognizer.languageHypotheses(withMaximum: 1).first, confidence > 0.5 else { return nil }
        return language.rawValue
    }
}
