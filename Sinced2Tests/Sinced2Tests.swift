//
//  Sinced2Tests.swift
//  Sinced2Tests
//
//  Created by Aditya Kolte on 31/10/25.
//

import Foundation
import SwiftUI
import Testing
import UserNotifications
import Combine
@testable import Sinced2

struct EventsFileTests {

    /// One readable event plus one record with no title (can't be decoded)
    private let fileWithUnreadableRecord = Data("""
    [
      { "id": "6F1D1D5C-6C55-4D0A-9E43-8B8E1E2B0F01", "title": "Coffee", "startedAt": "2026-01-01T00:00:00Z" },
      { "id": "6F1D1D5C-6C55-4D0A-9E43-8B8E1E2B0F02", "startedAt": "2026-02-01T00:00:00Z", "fromTheFuture": true }
    ]
    """.utf8)

    @Test func skipsUnreadableRecordsWhenDecoding() throws {
        let (events, skipped) = try EventsFile.decode(fileWithUnreadableRecord)
        #expect(events.map(\.title) == ["Coffee"])
        #expect(skipped == 1)
    }

    @Test func savingKeepsUnreadableRecords() throws {
        var (events, _) = try EventsFile.decode(fileWithUnreadableRecord)
        events.append(SinceEvent(title: "Gym"))

        let saved = try EventsFile.encode(events, keepingUnreadableFrom: fileWithUnreadableRecord)

        let records = try #require(try JSONSerialization.jsonObject(with: saved) as? [[String: Any]])
        #expect(records.count == 3)
        #expect(records.contains { $0["fromTheFuture"] as? Bool == true })
        let (reloaded, skipped) = try EventsFile.decode(saved)
        #expect(reloaded.map(\.title) == ["Coffee", "Gym"])
        #expect(skipped == 1)
    }

    @Test func savingCleanFileIsUnchanged() throws {
        // Whole seconds: ISO 8601 dates drop fractions
        let events = [SinceEvent(title: "Gym", startedAt: Date(timeIntervalSince1970: 1_000_000))]
        let saved = try EventsFile.encode(events, keepingUnreadableFrom: nil)
        let (reloaded, skipped) = try EventsFile.decode(saved)
        #expect(reloaded == events)
        #expect(skipped == 0)
    }

    @Test func backUpWritesOneCopy() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        let fileURL = folder.appendingPathComponent("events.json")

        for _ in 0..<5 { EventsFile.backUp(fileWithUnreadableRecord, nextTo: fileURL) }

        let files = try FileManager.default.contentsOfDirectory(atPath: folder.path)
        #expect(files == ["events.unreadable.json"])
    }
}

struct DurationTextTests {

    @Test func roundsDownInsteadOfToNearest() {
        let day: TimeInterval = 86_400
        let now = Date(timeIntervalSince1970: 1_793_000_000)
        #expect(SincedDurationText.text(for: 47 * day, now: now) == "1 month")
        #expect(SincedDurationText.text(for: 20 * day, now: now) == "20 days")
        #expect(SincedDurationText.text(for: 20 * day + 23 * 3600, units: 2, now: now) == "20 days, 23 hours")
        #expect(SincedDurationText.text(for: 30, now: now) == "30 seconds")
    }
}

struct UndoResetTests {

    @Test func backdatedResetIsUndoableOnlyWithoutWindow() {
        let previousStart = Date(timeIntervalSince1970: 0)
        let resetAt = Date(timeIntervalSince1970: 1_000_000)
        var event = SinceEvent(title: "Coffee", startedAt: resetAt)
        event.history = [Reset(at: resetAt, previousStart: previousStart)]
        let now = resetAt.addingTimeInterval(3600)

        #expect(event.undoableReset(at: now) == nil)
        #expect(event.undoableReset(at: now, requiringWindow: false) != nil)
    }

    /// The widget and Control Center keep offering Undo long enough to come
    /// back to a mis-tap, then go back to Reset
    @Test func widgetOffersUndoForTenMinutes() {
        let resetAt = Date(timeIntervalSince1970: 1_000_000)
        var event = SinceEvent(title: "Coffee", startedAt: resetAt)
        event.history = [Reset(at: resetAt, previousStart: Date(timeIntervalSince1970: 0))]

        #expect(event.undoableReset(at: resetAt.addingTimeInterval(9 * 60)) != nil)
        #expect(event.undoableReset(at: resetAt.addingTimeInterval(11 * 60)) == nil)
    }

    /// A reset made since then can't be undone from an older offer
    @Test func onlyTheLatestResetCanBeUndone() {
        let first = Date(timeIntervalSince1970: 1_000_000)
        let second = first.addingTimeInterval(60)
        var event = SinceEvent(title: "Coffee", startedAt: second)
        event.history = [Reset(at: second, previousStart: first), Reset(at: first, previousStart: Date(timeIntervalSince1970: 0))]

        #expect(event.undoableReset(at: second, requiringWindow: false)?.at == second)
        #expect(OutsideResets.undoWithin == 24 * 3600)
    }

    private func day(_ n: Double) -> Date { Date(timeIntervalSince1970: n * 86400) }

    /// Started on day 0, reset on days 10, 30 and 60
    private var threeResets: SinceEvent {
        var event = SinceEvent(title: "Coffee", startedAt: day(60))
        event.history = [Reset(at: day(60), previousStart: day(30)), Reset(at: day(30), previousStart: day(10)), Reset(at: day(10), previousStart: day(0))]
        return event
    }

    /// From the event page the latest reset can be undone at any time
    @Test func undoingTheLatestPutsTheCountBack() {
        var event = threeResets
        let undone = event.undoReset(event.history[0].id)
        #expect(undone)
        #expect(event.startedAt == day(30))
        #expect(event.history.map(\.at) == [day(30), day(10)])
    }

    /// An older one joins the runs on either side and leaves the count alone
    @Test func undoingAnOlderResetJoinsItsRuns() {
        var event = threeResets
        let undone = event.undoReset(event.history[1].id)
        #expect(undone)
        #expect(event.startedAt == day(60))
        #expect(event.pastRuns.map(\.start) == [day(10), day(0)])
        #expect(event.pastRuns.map(\.end) == [day(60), day(10)])
    }

    @Test func undoingTheFirstKeepsTheOriginalStart() {
        var event = threeResets
        let undone = event.undoReset(event.history[2].id)
        #expect(undone)
        #expect(event.firstStartedAt == day(0))
        let missing = event.undoReset(UUID())
        #expect(!missing)
    }

    /// iCloud or a backup file may still have the reset; it stays undone
    @Test func anUndoneResetDoesNotComeBackInAMerge() {
        let old = threeResets
        for index in old.history.indices {
            var undone = old
            undone.undoReset(old.history[index].id)
            for merged in [EventMerge.merge(local: undone, remote: old), EventMerge.merge(local: old, remote: undone)] {
                #expect(merged.history == undone.history)
                #expect(merged.startedAt == undone.startedAt)
                #expect(merged.undoneResets == undone.undoneResets)
            }
        }
    }

    /// The other phone was reset again before it heard about the undo
    @Test func aNewerResetElsewhereSurvivesAnUndo() {
        let old = threeResets
        var undone = old
        undone.undoReset(old.history[0].id)
        var other = old
        other.history.insert(Reset(at: day(80), previousStart: day(60)), at: 0)
        other.startedAt = day(80)
        let merged = EventMerge.merge(local: undone, remote: other)
        #expect(merged.startedAt == day(80))
        #expect(merged.pastRuns.first?.start == day(30))
        #expect(merged.history.count == 3)
    }

    @Test func undoneResetsAreSavedOnlyOnceThereAreSome() throws {
        var event = threeResets
        #expect(!String(decoding: try JSONEncoder().encode(event), as: UTF8.self).contains("undoneResets"))
        event.undoReset(event.history[0].id)
        let read = try JSONDecoder().decode(SinceEvent.self, from: JSONEncoder().encode(event))
        #expect(read.undoneResets?.count == 1)
    }
}

/// The rules that keep people's history safe on disk
@Suite(.serialized)
struct EventsFileSafetyTests {
    private let folder: URL
    private var fileURL: URL { folder.appendingPathComponent("events.json") }

    init() throws {
        folder = FileManager.default.temporaryDirectory
            .appendingPathComponent("EventsFileSafetyTests-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    }

    @Test func oneUnreadableResetKeepsTheRestOfTheHistory() throws {
        let data = Data("""
        [{ "id": "6F1D1D5C-6C55-4D0A-9E43-8B8E1E2B0F01", "title": "Coffee", "startedAt": "2026-03-01T00:00:00Z",
           "history": [
             { "id": "6F1D1D5C-6C55-4D0A-9E43-8B8E1E2B0F11", "at": "2026-03-01T00:00:00Z", "previousStart": "2026-02-01T00:00:00Z" },
             { "id": "not a uuid", "at": "2026-02-01T00:00:00Z", "previousStart": "2026-01-01T00:00:00Z" },
             { "note": "no date, can't be used" }
           ] }]
        """.utf8)
        let (events, _) = try EventsFile.decode(data)
        let event = try #require(events.first)
        // The bad id gets a fresh one; only the entry with no date is dropped
        #expect(event.history.count == 2)
        #expect(event.pastRuns.count == 2)
    }

    @Test func savingKeepsTheLastGoodFile() throws {
        try EventsFile.save([SinceEvent(title: "First")], to: fileURL)
        try EventsFile.save([SinceEvent(title: "Second")], to: fileURL)

        let previous = try Data(contentsOf: EventsFile.lastGoodURL(for: fileURL))
        #expect(try EventsFile.decode(previous).events.map(\.title) == ["First"])
    }

    @Test func aDamagedFileIsKeptAndTheLastGoodOneIsUsed() throws {
        try EventsFile.save([SinceEvent(title: "Coffee")], to: fileURL)
        try EventsFile.save([SinceEvent(title: "Coffee"), SinceEvent(title: "Gym")], to: fileURL)
        let damaged = Data("[{ this is not json".utf8)
        try damaged.write(to: fileURL)

        #expect(EventsFile.load(from: fileURL).map(\.title) == ["Coffee"])

        let kept = try FileManager.default.contentsOfDirectory(atPath: folder.path)
            .filter { $0.hasPrefix("events.damaged-") }
        #expect(kept.count == 1)
        #expect(try Data(contentsOf: folder.appendingPathComponent(kept[0])) == damaged)
    }

    @Test func aFileThatCantBeReadIsNeverOverwritten() throws {
        try EventsFile.save([SinceEvent(title: "Coffee")], to: fileURL)
        let original = try Data(contentsOf: fileURL)
        try FileManager.default.setAttributes([.posixPermissions: 0o000], ofItemAtPath: fileURL.path)
        defer { try? FileManager.default.setAttributes([.posixPermissions: 0o644], ofItemAtPath: fileURL.path) }

        #expect(EventsFile.load(from: fileURL).isEmpty)
        #expect(throws: EventsFileError.self) {
            try EventsFile.save([SinceEvent(title: "New")], to: fileURL)
        }

        try FileManager.default.setAttributes([.posixPermissions: 0o644], ofItemAtPath: fileURL.path)
        #expect(try Data(contentsOf: fileURL) == original)
    }

    @Test func noFileYetStartsEmptyAndCanBeSaved() throws {
        #expect(EventsFile.load(from: fileURL).isEmpty)
        try EventsFile.save([SinceEvent(title: "Coffee")], to: fileURL)
        #expect(EventsFile.load(from: fileURL).map(\.title) == ["Coffee"])
    }
}

struct MilestoneTests {
    @Test func stopsThenHundredsAndYears() {
        #expect(Milestones.next(after: 0) == 1)
        #expect(Milestones.next(after: 63) == 90)
        #expect(Milestones.next(after: 100) == 180)
        #expect(Milestones.next(after: 730) == 800)
        #expect(Milestones.next(after: 1000) == 1095)
        #expect(Milestones.reached(at: 0) == 0)
        #expect(Milestones.reached(at: 63) == 60)
        #expect(Milestones.reached(at: 100) == 100)
        #expect(Milestones.previous(before: 90) == 60)
    }

    @Test func goalLineWording() {
        let start = Date(timeIntervalSince1970: 0)
        let now = start.addingTimeInterval(63 * 86400 + 60)
        var event = SinceEvent(title: "Gym", startedAt: start)
        #expect(event.goalLine(at: now).text == "90d milestone in 26d 23h")
        event.goalDays = 100
        #expect(event.goalLine(at: now).text == "37 days to your 100-day goal")
        event.goalDays = 64
        #expect(event.goalLine(at: now).text == "Your 64-day goal is tomorrow")
        event.goalDays = 60
        #expect(event.goalLine(at: now).text == "60-day goal reached. Set the next one.")
    }
}

@Suite(.serialized) @MainActor
struct CelebrationTimingTests {
    private let day: TimeInterval = 86400
    private let start = Date(timeIntervalSince1970: 1_780_000_000)

    private func check(_ event: SinceEvent, atDay days: Double) -> MilestoneCelebration? {
        MilestoneLedger.nextCelebration(in: [event], at: start + days * day)
    }

    @Test func theFirstWeekIsQuiet() {
        let event = SinceEvent(title: "Coffee", startedAt: start)
        MilestoneLedger.setBaseline(for: event, at: start + 3600)
        #expect(check(event, atDay: 1.1) == nil)
        #expect(check(event, atDay: 3) == nil)
        #expect(check(event, atDay: 7.1)?.days == 7)
        // Shown once
        #expect(check(event, atDay: 7.2) == nil)
    }

    @Test func anOldMilestonePassesQuietly() {
        let event = SinceEvent(title: "Coffee", startedAt: start)
        MilestoneLedger.setBaseline(for: event, at: start + 8 * day)
        // 30 days was reached ten days before this open
        #expect(check(event, atDay: 40) == nil)
        // Still counted as seen, and the next one celebrates on time
        #expect(check(event, atDay: 59) == nil)
        #expect(check(event, atDay: 61)?.days == 60)
    }

    @Test func aMilestoneFromYesterdayStillShows() {
        let event = SinceEvent(title: "Coffee", startedAt: start)
        MilestoneLedger.setBaseline(for: event, at: start + 20 * day)
        #expect(check(event, atDay: 32)?.days == 30)
    }

    @Test func aGoalCelebratesAsAGoal() {
        let event = SinceEvent(title: "Gym", startedAt: start, goalDays: 14)
        MilestoneLedger.setBaseline(for: event, at: start + 10 * day)
        let found = check(event, atDay: 14.5)
        #expect(found?.days == 14)
        #expect(found?.isGoal == true)
    }

    @Test func aComebackWaitsForTheFirstWeek() {
        let resetAt = start + 40 * day
        var event = SinceEvent(title: "Vaping", startedAt: start)
        MilestoneLedger.setBaseline(for: event, at: start + 39 * day)
        event = SinceEvent(id: event.id, title: "Vaping", startedAt: resetAt,
                           history: [Reset(at: resetAt, previousStart: start)])
        #expect(check(event, atDay: 41.5) == nil)
        let found = check(event, atDay: 47.5)
        #expect(found?.days == 7)
        #expect(found?.isComeback == true)
    }
}

@MainActor
struct ShareMessageTests {
    private let start = Date(timeIntervalSince1970: 0)

    @Test func streakInTheCardsUnit() {
        let now = start.addingTimeInterval(62 * 86400 + 100)
        var event = SinceEvent(title: " No sugar ", startedAt: start)
        #expect(ShareMessage.text(for: event, at: now) ==
                "62 days since “No sugar”.\nCounting mine with Sinced: \(AppStoreLinks.link(for: .share).absoluteString)")
        event.widgetTimeUnit = .hours
        #expect(ShareMessage.streak(for: event, at: now) == "1488 hours")
        event.widgetTimeUnit = .days
        #expect(ShareMessage.streak(for: event, at: start.addingTimeInterval(5 * 3600)) == "5 hours")
        #expect(ShareMessage.streak(for: event, at: start.addingTimeInterval(30)) == "1 minute")
    }

    @Test func milestoneAndGoalWording() {
        let event = SinceEvent(title: "Started the gym", startedAt: start)
        #expect(ShareMessage.text(for: event, moment: .milestone(days: 100)).hasPrefix("Just hit 100 days since “Started the gym”."))
        #expect(ShareMessage.text(for: event, moment: .goal(days: 365)).hasPrefix("Reached my 1-year goal: “Started the gym”."))
    }

    @Test func aBigDayIsCelebratedWhileItsFresh() {
        let event = SinceEvent(title: "Started the gym", startedAt: start)
        func day(_ days: Double) -> Date { start.addingTimeInterval(days * 86400) }
        #expect(ShareMessage.moment(days: 100, isGoal: false, for: event, at: day(100.5)) == .milestone(days: 100))
        #expect(ShareMessage.moment(days: 100, isGoal: true, for: event, at: day(102)) == .goal(days: 100))
        // A note answered a week later, or after a reset, gets the plain sentence
        #expect(ShareMessage.moment(days: 100, isGoal: false, for: event, at: day(107)) == nil)
        #expect(ShareMessage.moment(days: 100, isGoal: false, for: event, at: day(3)) == nil)
        // A note scheduled by an older version doesn't say which day it was
        #expect(ShareMessage.moment(days: 0, isGoal: false, for: event, at: day(1)) == nil)
    }

    @Test func neverOfferedForPrivateOrTenderCounters() {
        #expect(ShareMessage.mayOffer(SinceEvent(title: "No sugar", startedAt: start)))
        let now = start.addingTimeInterval(100.5 * 86400)
        for event in [SinceEvent(title: "No sugar", startedAt: start, isPrivate: true),
                      SinceEvent(title: "Dad passed away", startedAt: start),
                      SinceEvent(title: "Папа умер", startedAt: start)] {
            #expect(!ShareMessage.mayOffer(event))
            #expect(ShareMessage.moment(days: 100, isGoal: false, for: event, at: now) == nil)
        }
    }
}

@MainActor
struct AppStoreLinkTests {
    @Test func plainUntilThereIsAProviderToken() {
        for campaign in AppStoreLinks.Campaign.allCases {
            #expect(AppStoreLinks.link(for: campaign, providerToken: "").absoluteString == "https://apps.apple.com/app/id6799975298")
        }
    }

    @Test func campaignLinksCarryAllThreeParts() {
        #expect(AppStoreLinks.link(for: .share, providerToken: "123456").absoluteString ==
                "https://apps.apple.com/app/apple-store/id6799975298?pt=123456&ct=app-share&mt=8")
        #expect(AppStoreLinks.link(for: .friend, providerToken: "123456").absoluteString.contains("ct=app-tell"))
    }

    /// Apple's limit for a campaign token
    @Test func tokensFit() {
        #expect(AppStoreLinks.Campaign.allCases.allSatisfy { $0.rawValue.count <= 30 })
    }
}

struct CelebrationCountTests {
    @Test func climbsAtMostThirtyNumbers() {
        func make(_ days: Int) -> MilestoneCelebration {
            MilestoneCelebration(eventID: UUID(), title: "Gym", theme: .steps, days: days, isGoal: false, isComeback: false)
        }
        #expect(make(7).countFrom == 0)
        #expect(make(30).countFrom == 0)
        #expect(make(100).countFrom == 70)
        #expect(make(365).countFrom == 335)
    }
}

struct EventMergeTests {
    private let day: TimeInterval = 86400
    private let base = Date(timeIntervalSince1970: 1_780_000_000)

    @Test func keepsResetsFromBothSides() {
        let id = UUID()
        let shared = Reset(at: base, previousStart: base - 10 * day)
        let mine = Reset(at: base + 2 * day, previousStart: base)
        let theirs = Reset(at: base + 1 * day, previousStart: base)
        let local = SinceEvent(id: id, title: "Coffee", startedAt: mine.at, history: [mine, shared])
        let remote = SinceEvent(id: id, title: "Coffee", startedAt: theirs.at, history: [theirs, shared])

        let merged = EventMerge.merge(local: local, remote: remote)
        #expect(merged.history.map(\.id) == [mine.id, theirs.id, shared.id])
        // The newest reset is this phone's, so its run stays current
        #expect(merged.startedAt == mine.at)
    }

    @Test func newerResetElsewhereMovesTheStart() {
        let id = UUID()
        let theirs = Reset(at: base + 3 * day, previousStart: base)
        let local = SinceEvent(id: id, title: "Gym run", startedAt: base, goalDays: 30)
        let remote = SinceEvent(id: id, title: "Old name", startedAt: theirs.at, history: [theirs])

        let merged = EventMerge.merge(local: local, remote: remote)
        #expect(merged.startedAt == theirs.at)
        #expect(merged.history.map(\.id) == [theirs.id])
        // Everything else is this phone's
        #expect(merged.title == "Gym run")
        #expect(merged.goalDays == 30)
    }

    @Test func restoringAddsMissingAndNeverRemoves() {
        let kept = SinceEvent(title: "Kept")
        let restored = SinceEvent(title: "From the copy")
        let result = EventMerge.merge(local: [kept], incoming: [restored, kept])
        #expect(result.events.map(\.title) == ["Kept", "From the copy"])
        #expect(result.added == 1)
        #expect(result.updated == 0)
    }

    @MainActor @Test func fingerprintChangesWithContentAndPlace() {
        let event = SinceEvent(title: "Coffee", startedAt: base)
        var renamed = event
        renamed.title = "Tea"
        let print = CloudSync.fingerprint(event, position: 0)
        #expect(print == CloudSync.fingerprint(event, position: 0))
        #expect(print != CloudSync.fingerprint(renamed, position: 0))
        #expect(print != CloudSync.fingerprint(event, position: 1))
    }
}

@MainActor
struct PrivateCounterTests {
    private let secret = SinceEvent(title: "Quit vaping", startedAt: Date().addingTimeInterval(-40 * 86400),
                                    imageData: Data([1, 2, 3]), cardTheme: .custom, isPrivate: true)

    @Test func maskedHidesNameAndPhoto() {
        let masked = secret.masked
        #expect(masked.title == "Something private")
        #expect(masked.imageData == nil)
        #expect(masked.cardTheme != .custom)
        #expect(masked.id == secret.id)
        #expect(masked.startedAt == secret.startedAt)
        // Others are untouched
        var open = secret
        open.isPrivate = false
        #expect(open.masked == open)
    }

    @Test func olderFilesReadAsNotPrivate() throws {
        let json = #"[{"id":"8C6B1B5E-3F1A-4C55-9B8E-1D2A3B4C5D6E","title":"Gym","startedAt":"2026-01-01T00:00:00Z"}]"#
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        let events = try decoder.decode([SinceEvent].self, from: Data(json.utf8))
        #expect(events.first?.isPrivate == false)
    }

    @Test func privateSurvivesSaving() throws {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        let back = try decoder.decode(SinceEvent.self, from: encoder.encode(secret))
        #expect(back.isPrivate)
    }

    @Test func notificationsNeverNameIt() {
        for day in 0..<60 {
            let copy = NotificationCopy.make(for: secret, firingAt: Date().addingTimeInterval(Double(day) * 86400), userName: "Maya")
            let text = (copy.title + " " + copy.body).lowercased()
            #expect(!text.contains("vaping"))
        }
    }

    @Test func analyticsNeverSendsTheName() {
        let props = Analytics.describe(secret)
        #expect(props["title"] == nil)
        #expect(props["is_private"] as? Bool == true)
    }
}

struct ElapsedTimeTests {
    private var calendar: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "UTC")!
        return c
    }

    private func day(_ y: Int, _ m: Int, _ d: Int, _ h: Int = 9) -> Date {
        calendar.date(from: DateComponents(year: y, month: m, day: d, hour: h))!
    }

    @Test func monthTicksOverOnTheSameDate() {
        let start = day(2026, 3, 14)
        #expect(WidgetTimeUnit.months.count(from: start, to: day(2026, 4, 13), calendar: calendar) == 0)
        #expect(WidgetTimeUnit.months.count(from: start, to: day(2026, 4, 14), calendar: calendar) == 1)
        #expect(WidgetTimeUnit.months.count(from: start, to: day(2026, 12, 14), calendar: calendar) == 9)
    }

    @Test func februaryIsAFullMonth() {
        // 28 days, which the old 30-day math counted as 0 months
        #expect(WidgetTimeUnit.months.count(from: day(2026, 2, 1), to: day(2026, 3, 1), calendar: calendar) == 1)
    }

    @Test func startOnThe31stReachesShortMonthsOnTheirLastDay() {
        let start = day(2026, 1, 31)
        #expect(WidgetTimeUnit.months.count(from: start, to: day(2026, 2, 27), calendar: calendar) == 0)
        #expect(WidgetTimeUnit.months.count(from: start, to: day(2026, 2, 28), calendar: calendar) == 1)
        #expect(WidgetTimeUnit.months.count(from: start, to: day(2026, 3, 31), calendar: calendar) == 2)
    }

    @Test func yearTicksOverOnTheAnniversaryAcrossALeapDay() {
        let start = day(2027, 6, 1)
        // 2028 is a leap year: 365 days in isn't a year yet
        #expect(WidgetTimeUnit.years.count(from: start, to: day(2028, 5, 31), calendar: calendar) == 0)
        #expect(WidgetTimeUnit.years.count(from: start, to: day(2028, 6, 1), calendar: calendar) == 1)
    }

    @Test func leapDayStartCountsAYearOnThe28th() {
        let start = day(2028, 2, 29)
        #expect(WidgetTimeUnit.years.count(from: start, to: day(2029, 2, 28), calendar: calendar) == 1)
    }

    @Test func changeDatesMatchTheCount() {
        let start = day(2026, 1, 31)
        for n in 1...14 {
            let tick = WidgetTimeUnit.months.date(adding: n, to: start, calendar: calendar)
            #expect(WidgetTimeUnit.months.count(from: start, to: tick, calendar: calendar) == n)
            #expect(WidgetTimeUnit.months.count(from: start, to: tick.addingTimeInterval(-1), calendar: calendar) == n - 1)
        }
    }

    @Test func daysAndHoursStayFixedLength() {
        let start = day(2026, 1, 1, 0)
        #expect(WidgetTimeUnit.days.count(from: start, to: start.addingTimeInterval(86400 * 40 - 1), calendar: calendar) == 39)
        #expect(WidgetTimeUnit.hours.count(from: start, to: start.addingTimeInterval(3600 * 5), calendar: calendar) == 5)
    }

    @Test func endBeforeStartIsZero() {
        #expect(WidgetTimeUnit.months.count(from: day(2026, 5, 1), to: day(2026, 4, 1), calendar: calendar) == 0)
    }
}

struct NotificationActionTests {
    private func kind(_ title: String) -> NotificationActions.Kind {
        NotificationActions.reminderKind(for: SinceEvent(title: title, startedAt: Date()))
    }

    @Test func quitCountersCanBeResetAfterASlip() {
        #expect(kind("No caffeine") == .reminderQuit)
        #expect(kind("Last drink") == .reminderQuit)
        #expect(kind("Quit smoking") == .reminderQuit)
    }

    @Test func choresStartOverWhenDone() {
        #expect(kind("Changed the bedsheets") == .reminderChore)
        #expect(kind("Watered the plants") == .reminderChore)
        #expect(kind("Last haircut") == .reminderChore)
    }

    @Test(arguments: [
        ("Бросил курить", NotificationActions.Kind.reminderQuit), ("Не пью кофе", .reminderQuit), ("Без сахара", .reminderQuit),
        ("Последняя сигарета", .reminderQuit), ("Не режу себя", .reminderQuit), ("Не пишу бывшему", .reminderQuit),
        ("Последняя стрижка", .reminderChore), ("Полил цветы", .reminderChore), ("Поменяла постельное бельё", .reminderChore),
        ("Начал бегать", .reminderBuild), ("Медитация каждый день", .reminderBuild),
        ("Папа умер", .reminderMoment), ("Без мамы", .reminderMoment), ("Мамы не стало", .reminderMoment),
        ("Меня бросила девушка", .reminderMoment), ("Он ушёл", .reminderMoment), ("Рак", .reminderMoment),
        ("Потеряла собаку", .reminderMoment), ("Мы вместе", .reminderMoment), ("Переехал в Берлин", .reminderMoment),
        // The same mistakes were possible in English
        ("Cancer free", .reminderMoment), ("Since I lost my dog", .reminderMoment), ("Divorce", .reminderMoment),
        ("Quit seeing my ex", .reminderQuit),
    ])
    func buttonsFitTheCounter(title: String, expected: NotificationActions.Kind) {
        #expect(kind(title) == expected)
    }

    @Test(arguments: [
        ("Не курю", "substances"), ("Не пью", "substances"), ("Не пью кофе", "food"), ("Пью воду", "health"), ("Без порно", "substances"),
        ("Без тиктока", "digital"), ("Сахар", "food"), ("Йогурт", "other"), ("Йога", "fitness"), ("Спортзал", "fitness"),
        ("К психологу", "mental_health"), ("Стоматолог", "health"), ("Новая кровать", "life_moments"), ("Свадьба", "relationships"),
        ("Кормил кота", "pets_plants"), ("Генеральная уборка", "home_chores"), ("Замена масла", "car_money"), ("Уволился", "work_study"),
        ("Родилась дочь", "life_moments"), ("Прочитал книгу", "reading_learning"), ("Папа умер", "grief"),
    ])
    func russianNamesGetACategory(title: String, category: String) {
        #expect(EventCategorizer.categorize(title).category == category)
    }

    @Test(arguments: [("Бросил курить", "бросил курить"), ("Ушёл с работы", "ушёл с работы"), ("Мы вместе", "мы вместе"),
                      ("Павел", "Павел"), ("Берлин", "Берлин"), ("ЕГЭ", "ЕГЭ")])
    func russianReadsRightAfterSince(title: String, after: String) {
        #expect(SinceEvent(title: title, startedAt: Date()).titleAfterSince == after)
    }

    @Test func remindersArePlainSentences() {
        let event = SinceEvent(title: "Started the gym", startedAt: Date().addingTimeInterval(-40 * 86400))
        for day in 0..<60 {
            let copy = NotificationCopy.make(for: event, firingAt: Date().addingTimeInterval(Double(day) * 86400), userName: "maya")
            let text = copy.title + " " + copy.body
            #expect(!text.contains("!"))
            #expect(!text.unicodeScalars.contains { $0.properties.isEmojiPresentation })
            #expect(copy.title.first?.isUppercase == true || copy.title.first?.isNumber == true)
        }
    }

    @Test func titlesReadRightAfterSince() {
        func after(_ title: String) -> String { SinceEvent(title: title, startedAt: Date()).titleAfterSince }
        #expect(after("Started the gym") == "started the gym")
        #expect(after("Quit smoking") == "quit smoking")
        #expect(after("Something private") == "something private")
        #expect(after("Berlin") == "Berlin")
        #expect(after("Mom's birthday") == "Mom's birthday")
        #expect(after("TV detox") == "TV detox")
    }

    @Test func doingAChoreAgainIsNotRed() {
        let chore = NotificationActions.actions(for: .reminderChore)
        #expect(chore.first?.title == "Did it today")
        #expect(chore.first?.options.contains(.destructive) == false)
        #expect(chore.first?.options.contains(.authenticationRequired) == true)
        // A slip on a quit counter is still a loss, so it stays red
        let quit = NotificationActions.actions(for: .reminderQuit)
        #expect(quit.first { $0.identifier == "reset" }?.options.contains(.destructive) == true)
    }

    @Test func habitsAndMomentsGetTheirOwnButtons() {
        #expect(kind("Started the gym") == .reminderBuild)
        #expect(kind("Moved to Berlin") == .reminderMoment)
        #expect(kind("Our anniversary") == .reminderMoment)
    }

    @MainActor
    @Test func bigDaysOfferSharingOnlyWhereItFits() {
        func kind(_ title: String, isPrivate: Bool = false, goal: Bool) -> NotificationActions.Kind {
            NotificationActions.bigDayKind(for: SinceEvent(title: title, startedAt: Date(), isPrivate: isPrivate), isGoal: goal)
        }
        func buttons(_ kind: NotificationActions.Kind) -> [String] { NotificationActions.actions(for: kind).map(\.identifier) }
        #expect(buttons(kind("No sugar", goal: false)) == ["share"])
        #expect(buttons(kind("No sugar", goal: true)) == ["share", "next-goal"])
        #expect(buttons(kind("No sugar", isPrivate: true, goal: false)).isEmpty)
        #expect(buttons(kind("No sugar", isPrivate: true, goal: true)) == ["next-goal"])
        #expect(buttons(kind("Dad passed away", goal: false)).isEmpty)
        #expect(buttons(kind("Dad passed away", goal: true)).isEmpty)
    }

    @Test func fewerRemindersStepsDown() {
        let daily = ReminderSettings(isEnabled: true, reminderType: .daily)
        let once = NotificationActions.fewer(than: daily)
        #expect(once.reminderType == .weekly && once.weeklyDays.count == 1 && once.isEnabled)

        let several = ReminderSettings(isEnabled: true, reminderType: .weekly, weeklyDays: [.monday, .thursday])
        #expect(NotificationActions.fewer(than: several).weeklyDays.count == 1)

        #expect(NotificationActions.fewer(than: once).isEnabled == false)
    }

    @Test func snoozesSurviveUntilTheyFire() {
        let id = UUID()
        Snoozes.add(eventID: id, at: Date().addingTimeInterval(3600))
        #expect(Snoozes.upcoming().contains { $0.eventID == id })
        #expect(!Snoozes.upcoming(from: Date().addingTimeInterval(7200)).contains { $0.eventID == id })
    }
}

/// The app fetches ideas.json from the repo root on GitHub and ships
/// Sinced2/ideas.json for when it's offline. They must say the same thing.
struct IdeasFileTests {
    @Test func bundledIdeasMatchTheOnesOnGitHub() throws {
        let tests = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
        let root = tests.deletingLastPathComponent()
        let published = try Data(contentsOf: root.appendingPathComponent("ideas.json"))
        let bundled = try Data(contentsOf: root.appendingPathComponent("Sinced2/ideas.json"))
        #expect(published == bundled, "Copy ideas.json over Sinced2/ideas.json")
        let ideas = try JSONSerialization.jsonObject(with: published) as? [String: Any]
        #expect((ideas?["ideas"] as? [Any])?.isEmpty == false)
    }

    /// Out-now ideas carry "shipped", so they leave the vote list; open ones stay votable
    @Test func shippedIdeasAreMarked() throws {
        let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        struct File: Decodable { let ideas: [Idea] }
        let ideas = try JSONDecoder().decode(File.self, from: Data(contentsOf: root.appendingPathComponent("ideas.json"))).ideas
        #expect(ideas.first { $0.id == "face_id_lock" }?.isShipped == true)
        #expect(ideas.filter { !$0.isShipped }.count >= IdeaBoard.voteLimit)
        for idea in ideas where idea.status == "Out now" { #expect(idea.isShipped, "\(idea.id) says Out now but isn't shipped") }
    }
}

/// Months and years show a tenth: "1.4 years"
struct ShownValueTests {
    private var calendar: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "UTC")!
        return c
    }
    private func date(_ y: Int, _ m: Int, _ d: Int) -> Date {
        calendar.date(from: DateComponents(year: y, month: m, day: d))!
    }

    @Test func yearsShowATenthRoundedDown() {
        let start = date(2024, 1, 1)
        #expect(WidgetTimeUnit.years.shownValue(from: start, to: date(2025, 1, 1), calendar: calendar) == 1)
        let v = WidgetTimeUnit.years.shownValue(from: start, to: date(2025, 6, 30), calendar: calendar)
        #expect(WidgetTimeUnit.text(v) == "1.4")
        #expect(WidgetTimeUnit.text(WidgetTimeUnit.years.shownValue(from: start, to: date(2025, 12, 31), calendar: calendar)) == "1.9")
    }

    @Test func daysStayWhole() {
        let start = date(2024, 1, 1)
        #expect(WidgetTimeUnit.days.shownValue(from: start, to: date(2024, 1, 20).addingTimeInterval(3600 * 20), calendar: calendar) == 19)
    }

    @Test func wordsAreSingularOnlyForExactlyOne() {
        #expect(WidgetTimeUnit.pluralCount(1) == 1)
        #expect(WidgetTimeUnit.pluralCount(1.4) != 1)
        #expect(WidgetTimeUnit.text(1240) == "1240")
    }

    @Test func widgetsUpdateEachTenth() {
        let start = date(2024, 1, 1)
        let now = date(2025, 6, 30)
        let next = WidgetTimeUnit.years.shownValueChangeDates(from: start, after: now, limit: 2, calendar: calendar)
        #expect(next.count == 2)
        #expect(WidgetTimeUnit.text(WidgetTimeUnit.years.shownValue(from: start, to: next[0], calendar: calendar)) == "1.5")
    }
}

/// Halftone, Beads and Puffy
struct PlayfulStyleTests {
    @Test func beadsFillTowardsTheMilestone() {
        let tray = BeadTray(target: 180, days: 142.9)
        #expect(tray.total == 180)
        #expect(tray.filled == 142)
    }

    @Test func aNewCounterStartsOnAnEmptyWeek() {
        let tray = BeadTray(target: 1, days: 0.2)
        #expect(tray.total == 7)
        #expect(tray.filled == 0)
    }

    @Test func longRunsCountInWeeks() {
        let tray = BeadTray(target: 500, days: 420)
        #expect(tray.total == 72)
        #expect(tray.filled == 60)
    }

    /// Every milestone's tray fits, and no bead hides under the reset button
    @Test func everyTrayFits() {
        let button = CGSize(width: 28, height: 28)
        for days in [0, 1, 7, 14, 30, 60, 90, 100, 180, 364, 365, 500, 730, 1204, 5000] {
            let total = BeadTray(target: Milestones.next(after: days), days: Double(days)).total
            for (height, corner) in [(100.0, CGSize.zero), (100, button), (74, .zero)] {
                let size = CGSize(width: 146, height: height)
                let layout = BeadTray.layout(count: total, in: size, corner: corner)
                #expect(layout.centers.count == total)
                let r = layout.cell / 2
                for c in layout.centers {
                    #expect(c.y + r <= size.height + 0.01 && c.x + r <= size.width + 0.01)
                    #expect(!(c.x + r > size.width - corner.width + 0.02 && c.y - r < corner.height - 0.02))
                }
            }
        }
    }

    @Test func digitsFitTheirSpace() {
        for text in ["3", "142", "1.4", "1204", "10440"] {
            let glyphs = DigitGlyphs(text, weight: .heavy, width: 148, maxHeight: 82)
            #expect(glyphs.digits.count == text.count)
            #expect(glyphs.size.width <= 148.01 && glyphs.size.height <= 82.01)
            #expect(!glyphs.path.isEmpty)
        }
    }
}

/// One ask a week, whichever it is (see Asks)
struct AskBudgetTests {
    private let day: TimeInterval = 24 * 3600
    private let start = Date(timeIntervalSince1970: 1_790_000_000)

    private func makeBudget() throws -> AskBudget {
        AskBudget(defaults: try #require(UserDefaults(suiteName: "AskBudgetTests.\(UUID().uuidString)")))
    }

    @Test func oneAskClosesTheWeek() throws {
        let budget = try makeBudget()
        #expect(budget.isOpen(now: start))
        budget.record(.review, at: start)
        #expect(!budget.isOpen(now: start.addingTimeInterval(6.9 * day)))
        #expect(budget.isOpen(now: start.addingTimeInterval(7 * day)))
        #expect(budget.nextAllowed(now: start.addingTimeInterval(day)) == start.addingTimeInterval(7 * day))
    }

    @Test(arguments: ["reviewPrompter.lastPromptAt", "supportPrompter.lastAskAt"])
    func countsAsksFromBeforeTheUpdate(key: String) throws {
        let budget = try makeBudget()
        budget.defaults.set(start, forKey: key)
        #expect(!budget.isOpen(now: start.addingTimeInterval(day)))
    }

    @Test func aLateNotificationKeepsTheNewerDate() throws {
        let budget = try makeBudget()
        let newer = Date().addingTimeInterval(-day)
        budget.record(.tip, at: newer)
        budget.record(.widgetNotification, at: newer.addingTimeInterval(-3 * day))
        #expect(budget.lastAskAt == newer)
    }

    @Test func aClockMovedBackDoesNotBlockAsks() throws {
        let budget = try makeBudget()
        budget.record(.tip, at: start.addingTimeInterval(400 * day))
        #expect(budget.isOpen(now: start))
    }

    @Test func theWidgetCardGetsOneWeek() throws {
        let budget = try makeBudget()
        #expect(WidgetNudge.cardMayShow(now: start, budget: budget))
        WidgetNudge.recordCardShown(now: start, budget: budget)
        // Still there on later visits, and nothing else asks meanwhile
        #expect(WidgetNudge.cardMayShow(now: start.addingTimeInterval(3 * day), budget: budget))
        #expect(!budget.isOpen(now: start.addingTimeInterval(3 * day)))
        #expect(!WidgetNudge.cardMayShow(now: start.addingTimeInterval(8 * day), budget: budget))
        #expect(budget.isOpen(now: start.addingTimeInterval(8 * day)))
    }

    @Test func theWidgetCardWaitsForAnotherAsk() throws {
        let budget = try makeBudget()
        budget.record(.tip, at: start)
        #expect(!WidgetNudge.cardMayShow(now: start.addingTimeInterval(day), budget: budget))
        #expect(WidgetNudge.cardMayShow(now: start.addingTimeInterval(8 * day), budget: budget))
    }

    @Test func notificationsStayOutOfTheNight() throws {
        let calendar = Calendar.current
        let late = try #require(calendar.date(bySettingHour: 23, minute: 0, second: 0, of: start))
        let moved = WidgetNudge.outOfTheNight(late)
        #expect(moved > late)
        #expect(calendar.component(.hour, from: moved) == 10)
    }
}

/// When a tip may be mentioned (see SupportPrompter)
@MainActor
struct TipMomentTests {
    @Test(arguments: ["Dad passed away", "Grandma died", "Breakup with Sam", "We broke up", "Divorced", "Miscarriage",
                      "Lost my dog", "Self-harm", "Quit seeing my ex"])
    func neverNextToAHardSubject(title: String) {
        #expect(EventCategorizer.isTender(title))
        #expect(!SupportPrompter.deservesLine(days: 365, isGoal: true, title: title))
    }

    @Test(arguments: ["No sugar", "Started the gym", "Got married", "Quit smoking", "Exercise daily", "Moved to Berlin"])
    func everythingElseIsFine(title: String) {
        #expect(!EventCategorizer.isTender(title))
    }

    @Test(arguments: ["Папа умер", "Мама умерла", "Мамы не стало", "Смерть бабушки", "Дедушка ушёл из жизни", "Потеряла папу",
                      "Без тебя", "Мы расстались", "Расставание", "Развод", "Развелась с мужем", "Он ушёл", "Меня бросила девушка",
                      "Не пишу бывшему", "Не общаемся", "Выкидыш", "Рак", "Ремиссия", "Не режу себя", "СУИЦИД брата", "Усыпили кота"])
    func neverNextToAHardSubjectInRussian(title: String) {
        // Typed either way: a composed ё, or е with the dots added
        for title in [title, title.decomposedStringWithCanonicalMapping] {
            #expect(EventCategorizer.isTender(title))
            #expect(!SupportPrompter.deservesLine(days: 365, isGoal: true, title: title))
        }
    }

    @Test(arguments: ["Бросил курить", "Бросила пить", "Не курю", "Не пью", "Без сахара", "Без алкоголя", "Без сигарет",
                      "Бег по утрам", "Тренировка памяти", "Умеренное питание", "Изменила жизнь", "Мы вместе", "Вышла замуж",
                      "Переехал в Берлин", "Ушёл с работы", "Рано встаю", "Спортзал", "Родилась дочь"])
    func everythingElseIsFineInRussian(title: String) {
        #expect(!EventCategorizer.isTender(title))
    }

    @Test func onlyBigMilestonesAndGoalsGetTheLine() {
        #expect(!SupportPrompter.deservesLine(days: 14, isGoal: false, title: "No sugar"))
        #expect(SupportPrompter.deservesLine(days: 14, isGoal: true, title: "No sugar"))
        #expect(SupportPrompter.deservesLine(days: 30, isGoal: false, title: "No sugar"))
    }

    @Test func aWeekWithTheWidgetCountsOnce() {
        let start = Date(timeIntervalSince1970: 1_790_000_000)
        let day: TimeInterval = 24 * 3600
        #expect(!SupportPrompter.hasWidgetWeek(since: nil, asked: false, now: start))
        #expect(!SupportPrompter.hasWidgetWeek(since: start, asked: false, now: start + 6.9 * day))
        #expect(SupportPrompter.hasWidgetWeek(since: start, asked: false, now: start + 7 * day))
        #expect(!SupportPrompter.hasWidgetWeek(since: start, asked: true, now: start + 30 * day))
    }
}

@MainActor
struct AppIconTests {
    /// A choice with a missing asset fails to switch, or shows an empty tile
    @Test(arguments: AppIconChoice.allCases)
    func everyIconIsInTheApp(icon: AppIconChoice) throws {
        #expect(UIImage(named: icon.previewName) != nil)
        guard let alternate = icon.alternateName else { return }
        let icons = try #require(Bundle.main.object(forInfoDictionaryKey: "CFBundleIcons") as? [String: Any])
        let alternates = try #require(icons["CFBundleAlternateIcons"] as? [String: Any])
        #expect(alternates[alternate] != nil)
    }

    @Test func anUnknownIconCountsAsTheStandardOne() {
        #expect(AppIconChoice(alternateName: nil) == .horizon)
        #expect(AppIconChoice(alternateName: "AppIcon-Horizon") == .horizon)
        #expect(AppIconChoice(alternateName: "AppIcon-Retired") == .horizon)
        #expect(AppIconChoice(alternateName: "AppIcon-Classic") == .classic)
        #expect(AppIconChoice(alternateName: AppIconChoice.bloom.alternateName) == .bloom)
    }
}

@MainActor
struct IconCarouselTests {
    private func settle(_ carousel: IconCarousel) {
        for _ in 0..<240 { carousel.advance(1 / 120) }
    }

    @Test func followsTheFingerExactly() {
        let carousel = IconCarousel(count: 8, start: 2)
        carousel.beginDrag()
        carousel.drag(by: -95)
        carousel.advance(1 / 120)
        #expect(carousel.position == 2.5)
    }

    @Test func aShortQuickFlickStillMovesOn() {
        let carousel = IconCarousel(count: 8, start: 2)
        carousel.beginDrag()
        carousel.drag(by: -20)
        carousel.endDrag(speed: -400)
        settle(carousel)
        #expect(carousel.position == 3)
    }

    @Test func aSlowShortDragGoesBack() {
        let carousel = IconCarousel(count: 8, start: 2)
        carousel.beginDrag()
        carousel.drag(by: -60)
        carousel.endDrag(speed: 0)
        settle(carousel)
        #expect(carousel.position == 2)
    }

    @Test func goesRoundPastTheFirstIcon() {
        let carousel = IconCarousel(count: 8, start: 0)
        carousel.step(by: -1)
        settle(carousel)
        #expect(carousel.front == 7)
        #expect(carousel.distance(to: 0, from: carousel.position) == 1)
    }

    @Test func aFingerCatchesTheIconsMidway() {
        let carousel = IconCarousel(count: 8, start: 0)
        carousel.step(by: 1)
        for _ in 0..<12 { carousel.advance(1 / 120) }
        carousel.hold()
        let caught = carousel.position
        carousel.advance(1 / 120)
        #expect(caught > 0 && caught < 1)
        #expect(carousel.position == caught)
    }
}

struct TipLetterTests {
    @Test("Paper too big for the phone to draw stays plain instead of crashing")
    func oversizedPaper() {
        let press = LetterPress.shared
        #expect(press != nil)
        #expect(press?.art(size: CGSize(width: 48, height: 5425), scale: 3) { _ in } == nil)
        #expect(press?.art(size: .zero, scale: 3) { _ in } == nil)
        #expect(press?.art(size: CGSize(width: 84, height: 84), scale: 3) { LetterArt.seal($0, size: CGSize(width: 84, height: 84)) } != nil)
    }

    @Test func everyTipBringsALetter() {
        #expect(!TipJar.hasUnreadLetter(tipCount: 0, readAt: 0))
        #expect(TipJar.hasUnreadLetter(tipCount: 1, readAt: 0))
        #expect(!TipJar.hasUnreadLetter(tipCount: 1, readAt: 1))
        #expect(TipJar.hasUnreadLetter(tipCount: 2, readAt: 1))
    }

    @Test @MainActor func lettersReadRight() {
        #expect(TipLetterText.greeting("") == "Hi,")
        #expect(TipLetterText.greeting("Maya") == "Hi Maya,")
        #expect(TipLetterText.paragraphs(tipCount: 1) != TipLetterText.paragraphs(tipCount: 2))
    }
}

/// Big-day notes for people iOS never asked about notifications
struct QuietNotesTests {
    @Test func startOnlyForSomeoneNeverAsked() {
        #expect(NotificationManager.shouldStartQuietNotes(status: .notDetermined, enabled: true, hasCounters: true))
        for status in [UNAuthorizationStatus.denied, .authorized, .provisional] {
            #expect(!NotificationManager.shouldStartQuietNotes(status: status, enabled: true, hasCounters: true))
        }
    }

    @Test func waitForACounterAndRespectTheSwitch() {
        #expect(!NotificationManager.shouldStartQuietNotes(status: .notDetermined, enabled: true, hasCounters: false))
        #expect(!NotificationManager.shouldStartQuietNotes(status: .notDetermined, enabled: false, hasCounters: true))
    }

    @Test func remindersNeverGoOutQuietly() {
        #expect(!NotificationManager.sendsReminders(status: .provisional))
        #expect(NotificationManager.sendsReminders(status: .authorized))
    }

    @Test func bigDaysReadLikeTheRestOfTheApp() {
        #expect(SinceEvent(title: "No caffeine", startedAt: Date()).publicTitleInSentence == "no caffeine")
        #expect(SinceEvent(title: "Berlin", startedAt: Date()).publicTitleInSentence == "Berlin")
    }

    /// Otherwise turning on a reminder would never bring up the iOS prompt
    @Test func quietStillCountsAsNeverAsked() {
        #expect(UNAuthorizationStatus.provisional.isNeverAsked)
        #expect(UNAuthorizationStatus.notDetermined.isNeverAsked)
        #expect(!UNAuthorizationStatus.authorized.isNeverAsked)
        #expect(!UNAuthorizationStatus.denied.isNeverAsked)
    }
}

// MARK: - Debug page

#if DEBUG
struct DebugSnapshotTests {
    private func defaults() throws -> UserDefaults {
        try #require(UserDefaults(suiteName: "DebugSnapshotTests.\(UUID().uuidString)"))
    }

    @Test func `putting back restores what was there and removes what wasn't`() throws {
        let defaults = try defaults()
        let tipped = Date(timeIntervalSince1970: 1_000_000)
        defaults.set(2, forKey: "tipJar.tipCount")
        defaults.set(tipped, forKey: "tipJar.lastTipDate")
        let snapshot = DebugSnapshot(defaults: defaults)
        snapshot.takeIfNeeded()

        defaults.set(0, forKey: "tipJar.tipCount")
        defaults.removeObject(forKey: "tipJar.lastTipDate")
        defaults.set(true, forKey: "supportPrompter.optedOut")
        snapshot.restore()

        #expect(defaults.integer(forKey: "tipJar.tipCount") == 2)
        #expect(defaults.object(forKey: "tipJar.lastTipDate") as? Date == tipped)
        #expect(defaults.object(forKey: "supportPrompter.optedOut") == nil)
        #expect(snapshot.takenAt == nil)
    }

    @Test func `a second change keeps the first copy`() throws {
        let defaults = try defaults()
        let snapshot = DebugSnapshot(defaults: defaults)
        defaults.set("Maya", forKey: "userName")
        snapshot.takeIfNeeded()
        defaults.set("Someone else", forKey: "userName")
        snapshot.takeIfNeeded()
        snapshot.restore()
        #expect(defaults.string(forKey: "userName") == "Maya")
    }

    @Test func `other settings are left alone`() throws {
        let defaults = try defaults()
        let snapshot = DebugSnapshot(defaults: defaults)
        snapshot.takeIfNeeded()
        defaults.set(false, forKey: "cloudSync.enabled")
        snapshot.restore()
        #expect(defaults.object(forKey: "cloudSync.enabled") as? Bool == false)
    }
}

@MainActor
struct WidgetResetTests {
    @Test func `the widget's reset button resets nothing, only asks for the card`() async throws {
        let before = StorageManager.own.loadEvents()
        let event = SinceEvent(title: "No coffee", startedAt: Date(timeIntervalSinceNow: -90 * 86400))
        // The running app may answer the request at once, so look as it's made
        var asked: [UUID] = []
        let watching = ResetRequest.shared.$eventID.sink { if let id = $0 { asked.append(id) } }
        defer { watching.cancel(); ResetRequest.shared.eventID = nil }

        _ = try await WidgetResetEventIntent(event: EventEntity(event: event)).perform()

        #expect(asked == [event.id])
        #expect(StorageManager.own.loadEvents() == before)
        // Without this iOS runs it in the widget, where there's no card to open
        #expect(WidgetResetEventIntent.openAppWhenRun)
    }
}

@MainActor
struct StandInCountersTests {
    @Test func `stand-in counters never reach the real file`() {
        let before = StorageManager.own.loadEvents()
        StorageManager.usesStandIn = true
        defer { StorageManager.usesStandIn = false }
        StorageManager.standIn.saveEvents(EventViewModel.sampleEvents())
        StorageManager.shared.addEvent(SinceEvent(title: "Pretend", startedAt: Date()))
        #expect(StorageManager.shared.loadEvents().count == 7)
        #expect(StorageManager.own.loadEvents() == before)
    }
}
#endif

// MARK: - Updates

struct UpdateTests {
    private let day: TimeInterval = 86400
    private let start = Date(timeIntervalSince1970: 1_800_000_000)

    private func release(_ version: String, days: Double = 0, minimumOS: String = "18.0") -> UpdateState.Release {
        .init(version: version, releasedAt: start.addingTimeInterval(days * day), minimumOS: minimumOS)
    }

    @Test(arguments: [("2.10", "2.9", true), ("2.2", "2.2.0", false), ("2.2.1", "2.2", true), ("2.1", "2.2", false), ("3", "2.9.9", true)])
    func `versions compare part by part`(a: String, b: String, newer: Bool) {
        #expect(AppVersion.isNewer(a, than: b) == newer)
    }

    @Test func `only a newer version this phone can run counts`() {
        #expect(UpdateState(release: release("2.3")).available(installed: "2.2", os: "18.4.0") != nil)
        #expect(UpdateState(release: release("2.2")).available(installed: "2.2", os: "18.4.0") == nil)
        // The phone has a build Apple hasn't published yet
        #expect(UpdateState(release: release("2.1")).available(installed: "2.2", os: "18.4.0") == nil)
        #expect(UpdateState(release: release("2.3", minimumOS: "26.0")).available(installed: "2.2", os: "18.4.0") == nil)
    }

    @Test func `two weeks count from the first update missed`() {
        var state = UpdateState()
        state.noteRelease(release("2.3"), installed: "2.2")
        #expect(!state.isFarBehind(installed: "2.2", now: start.addingTimeInterval(13 * day)))
        // Another release doesn't restart the wait
        state.noteRelease(release("2.4", days: 10), installed: "2.2")
        #expect(state.isFarBehind(installed: "2.2", now: start.addingTimeInterval(14 * day)))
        // Updating does
        #expect(!state.isFarBehind(installed: "2.3", now: start.addingTimeInterval(14 * day)))
        state.noteRelease(release("2.4", days: 10), installed: "2.4")
        #expect(state.behindSince == nil)
    }

    @Test func `an important update waits until the fix is out`() {
        var state = UpdateState(release: release("2.3"), important: .init(below: "2.3.1", message: "Fix"))
        #expect(state.importantMessage(installed: "2.2", os: "18.4.0") == nil)
        state.release = release("2.3.1")
        #expect(state.importantMessage(installed: "2.2", os: "18.4.0") == "Fix")
        #expect(state.importantMessage(installed: "2.3.1", os: "18.4.0") == nil)
    }

    @Test func `reads Apple's listing and the notice`() throws {
        let listing = Data(#"{"resultCount":1,"results":[{"version":"2.1","currentVersionReleaseDate":"2026-12-07T15:24:54Z","minimumOsVersion":"18.0","price":0}]}"#.utf8)
        #expect(UpdateState.release(from: listing)?.version == "2.1")
        #expect(UpdateState.release(from: Data(#"{"resultCount":0,"results":[]}"#.utf8)) == nil)
        let on = Data(#"{"important":{"below":"2.3.1","message":"Fix"}}"#.utf8)
        #expect(UpdateState.notice(from: on)?.important?.below == "2.3.1")
        // A broken file changes nothing
        #expect(UpdateState.notice(from: Data("{".utf8)) == nil)
    }

    @Test func `features are only shown for the version on offer`() throws {
        let file = Data(#"{"important":null,"release":{"version":"2.3","features":[{"title":"T","detail":"D","color":"FFFFFF","image":"updates/a.jpg"}]}}"#.utf8)
        var state = UpdateState(release: release("2.3"), notes: try #require(UpdateState.notice(from: file)?.notes))
        #expect(state.features(installed: "2.2", os: "18.4.0").count == 1)
        #expect(state.features(installed: "2.3", os: "18.4.0").isEmpty)
        state.release = release("2.4")
        #expect(state.features(installed: "2.2", os: "18.4.0").isEmpty)
    }

    @Test func `a slip in the features doesn't stop an important update`() {
        let file = Data(#"{"important":{"below":"2.3.1","message":"Fix"},"release":{"version":"2.3","features":[{"title":"T"}]}}"#.utf8)
        let notice = UpdateState.notice(from: file)
        #expect(notice?.important?.message == "Fix")
        #expect(notice?.notes == nil)
    }

    /// Installed apps read this file live, so a typo in it matters
    @Test func `the published notice can be read`() throws {
        let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        let data = try Data(contentsOf: root.appendingPathComponent("app-update.json"))
        let notice = try #require(UpdateState.notice(from: data))
        let raw = try #require(JSONSerialization.jsonObject(with: data) as? [String: Any])
        #expect((notice.notes != nil) == (raw["release"] is [String: Any]))
        for feature in notice.notes?.features ?? [] {
            #expect(FileManager.default.fileExists(atPath: root.appendingPathComponent(feature.image).path))
        }
    }

    @Test func `what's new is for people who updated, once`() throws {
        let new = try #require(UserDefaults(suiteName: "UpdateTests.\(UUID().uuidString)"))
        WhatsNew.noteLaunch(defaults: new)
        #expect(!WhatsNew.isDue(defaults: new))
        // Finishing the welcome doesn't bring it back
        new.set(true, forKey: "hasCompletedOnboarding")
        WhatsNew.noteLaunch(defaults: new)
        #expect(!WhatsNew.isDue(defaults: new))

        let updated = try #require(UserDefaults(suiteName: "UpdateTests.\(UUID().uuidString)"))
        updated.set(true, forKey: "hasCompletedOnboarding")
        WhatsNew.noteLaunch(defaults: updated)
        #expect(WhatsNew.isDue(defaults: updated))
        updated.set("2.1", forKey: "whatsNew.seen")
        #expect(WhatsNew.isDue(defaults: updated))
        updated.set(WhatsNew.version, forKey: "whatsNew.seen")
        #expect(!WhatsNew.isDue(defaults: updated))
    }
}
