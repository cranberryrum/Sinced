//
//  ShareCardTests.swift
//  Sinced2Tests
//

import Foundation
import Testing
@testable import Sinced2

@MainActor
struct ShareCardTests {
    private let calendar = Calendar.current
    /// 28 December 2026, 14:30
    private var now: Date { calendar.date(from: DateComponents(year: 2026, month: 12, day: 28, hour: 14, minute: 30))! }

    @Test(arguments: [(0, 1, "day"), (1, 1, "day"), (56, 56, "day"), (57, 8, "week"), (398, 56, "week"), (399, 13, "month"), (1240, 40, "month"), (11500, 31, "year")])
    func marksStandForWhatTheCaptionSays(days: Int, count: Int, unit: String) {
        let marks = ShareMarks(days: days)
        #expect(marks.count == count)
        #expect(marks.unit == unit)
        #expect(marks.isFirst == (days == 0))
    }

    @Test(arguments: [1, 7, 8, 23, 28, 29, 45, 112, 1240, 11500])
    func receiptDaysAddUp(days: Int) {
        let receipt = ReceiptLine.lines(from: now.addingTimeInterval(-Double(days) * 86400 - 60), to: now, unit: "days")
        #expect(receipt.total == days)
        #expect(receipt.items.map(\.amount).reduce(0, +) == days)
        #expect(receipt.items.allSatisfy { $0.amount > 0 })
        #expect(receipt.items.count <= 4)
        #expect(Set(receipt.items.map(\.id)).count == receipt.items.count)
    }

    @Test(arguments: [1, 14, 15, 39, 90, 4800])
    func receiptHoursAddUp(hours: Int) {
        let receipt = ReceiptLine.lines(from: now.addingTimeInterval(-Double(hours) * 3600 - 60), to: now, unit: "hours")
        #expect(receipt.total == hours)
        #expect(receipt.items.map(\.amount).reduce(0, +) == hours)
        #expect(receipt.items.allSatisfy { $0.amount > 0 })
        #expect(Set(receipt.items.map(\.id)).count == receipt.items.count)
    }

    @Test func shortRunsUseASmallerUnit() {
        let event = SinceEvent(title: "Moved", startedAt: now.addingTimeInterval(-86400 * 12), widgetTimeUnit: .years)
        #expect(ShareMessage.streak(for: event, at: now) == "12 days")
        #expect(ShareMessage.streak(for: event, at: event.startedAt.addingTimeInterval(86400)) == "1 day")
    }

    @Test func aRetiredDesignFallsBack() {
        #expect(ShareDesign(rawValue: "stamp") == nil)
        #expect(ShareDesign.allCases.map(\.rawValue) == ["look", "horizon", "rings", "pile", "spiral", "receipt", "bloom"])
    }

    @Test(arguments: [1, 6, 23, 56])
    func thePileStaysOnTheCard(count: Int) {
        let faces = PileArt.settled(count)
        #expect(faces.count == count)
        // Below the words, inside the edges
        #expect(faces.allSatisfy { $0.x >= $0.r - 1 && $0.x <= 361 - $0.r && $0.y <= 361 - $0.r && $0.y - $0.r > 130 })
    }
}
