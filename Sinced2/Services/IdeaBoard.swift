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
//  "status" (e.g. "Building now", shown as a badge) and "votes" (a number
//  shown next to the idea; update it now and then from PostHog).
//

import Combine
import Foundation

struct Idea: Codable, Identifiable, Equatable {
    let id: String
    let title: String
    let detail: String?
    let status: String?
    let votes: Int?
}

@MainActor
final class IdeaBoard: ObservableObject {
    static let shared = IdeaBoard()

    static let remoteURL = URL(string: "https://raw.githubusercontent.com/cranberryrum/Sinced/main/ideas.json")!

    @Published private(set) var ideas: [Idea] = []
    @Published private(set) var voted: Set<String>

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
        ideas = Self.read(Self.cacheURL) ?? Self.read(Bundle.main.url(forResource: "ideas", withExtension: "json")) ?? []
    }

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

    func toggleVote(_ idea: Idea) {
        let on = !voted.contains(idea.id)
        if on { voted.insert(idea.id) } else { voted.remove(idea.id) }
        defaults.set(Array(voted), forKey: "ideas.voted")
        Analytics.track(on ? "idea_voted" : "idea_unvoted", ["idea_id": idea.id, "idea": idea.title], evenIfOff: true)
        Analytics.flush()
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
    }

    private static func read(_ url: URL?) -> [Idea]? {
        guard let url, let data = try? Data(contentsOf: url),
              let file = try? JSONDecoder().decode(File.self, from: data),
              !file.ideas.isEmpty else { return nil }
        return file.ideas
    }
}
