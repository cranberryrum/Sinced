//
//  IdeaBoard.swift
//  Sinced2
//
//  The list of ideas people can vote on, and the ideas they send. The list
//  is ideas.json in the public GitHub repo, so it can change without an app
//  update; the app ships with a copy for when it's offline. Votes and ideas
//  go to PostHog, anonymously.
//
//  To change the list, edit ideas.json on GitHub (main branch). Each idea
//  needs a stable "id": votes are counted by it. Optional fields:
//  "status" (e.g. "Building now", shown as a badge), "votes" (a number
//  shown next to the idea; update it now and then from PostHog) and
//  "shipped": true, which moves it to "Out now" where it can't be voted on.
//
//  Everyone gets `voteLimit` votes, so a vote says what matters most to
//  them rather than everything they'd like.
//

import Combine
import Foundation

struct Idea: Codable, Identifiable, Equatable {
    let id: String
    let title: String
    let detail: String?
    let status: String?
    let votes: Int?
    let shipped: Bool?

    var isShipped: Bool { shipped == true }
}

/// An idea someone typed and sent, kept on this phone so it doesn't vanish
struct SentIdea: Codable, Identifiable, Equatable {
    var id: Date { sentAt }
    let text: String
    let sentAt: Date
}

@MainActor
final class IdeaBoard: ObservableObject {
    static let shared = IdeaBoard()

    static let remoteURL = URL(string: "https://raw.githubusercontent.com/cranberryrum/Sinced/main/ideas.json")!

    @Published private(set) var ideas: [Idea] = []
    @Published private(set) var voted: Set<String>
    @Published private(set) var sent: [SentIdea]

    static let voteLimit = 3
    private static let sentKey = "ideas.sent"

    private struct File: Codable {
        let version: Int
        let ideas: [Idea]
    }

    private let defaults = UserDefaults.standard
    private static var cacheURL: URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("ideas.json")
    }

    private init() {
        voted = Set(UserDefaults.standard.stringArray(forKey: "ideas.voted") ?? [])
        sent = UserDefaults.standard.data(forKey: Self.sentKey)
            .flatMap { try? JSONDecoder().decode([SentIdea].self, from: $0) } ?? []
        ideas = Self.read(Self.cacheURL) ?? Self.read(Bundle.main.url(forResource: "ideas", withExtension: "json")) ?? []
    }

    #if DEBUG
    /// After the debug page changed what's saved
    func debugReload() {
        voted = Set(defaults.stringArray(forKey: "ideas.voted") ?? [])
        sent = defaults.data(forKey: Self.sentKey)
            .flatMap { try? JSONDecoder().decode([SentIdea].self, from: $0) } ?? []
    }
    #endif

    /// Fetch the latest list; keeps what's shown if that fails
    func refresh() async {
        var request = URLRequest(url: Self.remoteURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        request.setValue("Sinced-iOS", forHTTPHeaderField: "User-Agent")
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let file = try? JSONDecoder().decode(File.self, from: data),
              !file.ideas.isEmpty else { return }
        try? data.write(to: Self.cacheURL, options: .atomic)
        if file.ideas != ideas { ideas = file.ideas }
    }

    /// Ideas still open to votes, and the ones already out
    var openIdeas: [Idea] { ideas.filter { !$0.isShipped } }
    var shippedIdeas: [Idea] { ideas.filter(\.isShipped) }

    /// Votes spent on ideas still open (a vote on something that shipped is given back)
    var votesUsed: Int { openIdeas.filter { voted.contains($0.id) }.count }
    var votesLeft: Int { max(0, Self.voteLimit - votesUsed) }

    func canVote(for idea: Idea) -> Bool {
        voted.contains(idea.id) || (votesLeft > 0 && !idea.isShipped)
    }

    /// Returns false when it couldn't: out of votes, or the idea is out already
    @discardableResult
    func toggleVote(_ idea: Idea) -> Bool {
        guard canVote(for: idea) else { return false }
        let on = !voted.contains(idea.id)
        if on { voted.insert(idea.id) } else { voted.remove(idea.id) }
        defaults.set(Array(voted), forKey: "ideas.voted")
        Analytics.track(on ? "idea_voted" : "idea_unvoted",
                        ["idea_id": idea.id, "idea": idea.title, "votes_left": votesLeft], evenIfOff: true)
        Analytics.flush()
        return true
    }

    /// Someone's own idea, in their words
    func send(_ text: String) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        Analytics.track("feature_requested", [
            "text": String(trimmed.prefix(1000)),
            "length": trimmed.count,
            "voted_ideas": Array(voted).sorted(),
        ], evenIfOff: true)
        Analytics.flush()
        sent.insert(SentIdea(text: String(trimmed.prefix(1000)), sentAt: Date()), at: 0)
        if sent.count > 20 { sent.removeLast(sent.count - 20) }
        if let data = try? JSONEncoder().encode(sent) { defaults.set(data, forKey: Self.sentKey) }
    }

    private static func read(_ url: URL?) -> [Idea]? {
        guard let url, let data = try? Data(contentsOf: url),
              let file = try? JSONDecoder().decode(File.self, from: data),
              !file.ideas.isEmpty else { return nil }
        return file.ideas
    }
}
