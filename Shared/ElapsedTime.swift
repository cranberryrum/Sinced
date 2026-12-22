//
//  ElapsedTime.swift
//  Shared
//
//  How many hours, days, months or years have passed. The single place this
//  math lives, for the app and the widgets.
//
//  Hours and days are fixed lengths, as the milestones count them. Months and
//  years follow the calendar: a counter started on 14 March shows 1 month on
//  14 April and 1 year on the next 14 March, whatever the month lengths and
//  leap days in between. A start on the 31st reaches a short month on its last
//  day (31 Jan → 28 Feb), the way Calendar adds months.
//

import Foundation

extension WidgetTimeUnit {
    /// Whole units from `start` to `end` (0 if `end` is before `start`)
    func count(from start: Date, to end: Date, calendar: Calendar = .current) -> Int {
        guard end > start else { return 0 }
        switch self {
        case .hours: return Int(end.timeIntervalSince(start) / 3600)
        case .days: return Int(end.timeIntervalSince(start) / 86400)
        case .months, .years:
            // Start from Calendar's answer, then settle on the largest n whose
            // date is reached, so the count ticks over exactly on `date(adding:to:)`
            let component: Calendar.Component = self == .months ? .month : .year
            var n = max(0, calendar.dateComponents([component], from: start, to: end).value(for: component) ?? 0)
            while date(adding: n + 1, to: start, calendar: calendar) <= end { n += 1 }
            while n > 0, date(adding: n, to: start, calendar: calendar) > end { n -= 1 }
            return n
        }
    }

    /// The moment `n` units after `start`, when the count reaches `n`
    func date(adding n: Int, to start: Date, calendar: Calendar = .current) -> Date {
        switch self {
        case .hours: return start.addingTimeInterval(Double(n) * 3600)
        case .days: return start.addingTimeInterval(Double(n) * 86400)
        case .months: return calendar.date(byAdding: .month, value: n, to: start) ?? start
        case .years: return calendar.date(byAdding: .year, value: n, to: start) ?? start
        }
    }

    /// Whole units in a length of time that has no start date, such as the
    /// time left to a goal. Months and years use their average lengths.
    func count(inDuration seconds: TimeInterval) -> Int {
        Int(max(0, seconds) / averageSeconds)
    }

    private var averageSeconds: TimeInterval {
        switch self {
        case .hours: return 3600
        case .days: return 86400
        case .months: return 86400 * 365.2425 / 12
        case .years: return 86400 * 365.2425
        }
    }

}

// MARK: - Shown value

extension WidgetTimeUnit {
    /// Months and years show a tenth ("1.4 years"), since a whole year is a
    /// long time to sit on one number. Hours and days stay whole.
    var showsTenths: Bool { self == .months || self == .years }

    /// The number to show: whole units, or for months and years the whole
    /// units plus how far into the next one, in tenths rounded down. 1.0
    /// lands exactly when the count reaches 1, as `count(from:to:)` does.
    func shownValue(from start: Date, to end: Date, calendar: Calendar = .current) -> Double {
        let whole = count(from: start, to: end, calendar: calendar)
        guard showsTenths, end > start else { return Double(whole) }
        return Double(whole) + Double(tenths(after: whole, from: start, to: end, calendar: calendar)) / 10
    }

    /// Tenths of the way from unit `whole` to unit `whole + 1` (0...9)
    private func tenths(after whole: Int, from start: Date, to end: Date, calendar: Calendar) -> Int {
        let a = date(adding: whole, to: start, calendar: calendar)
        let b = date(adding: whole + 1, to: start, calendar: calendar)
        let span = b.timeIntervalSince(a)
        guard span > 0 else { return 0 }
        return min(9, max(0, Int(end.timeIntervalSince(a) / span * 10)))
    }

    /// When the shown value next changes after `date`, `limit` times
    func shownValueChangeDates(from start: Date, after date: Date, limit: Int, calendar: Calendar = .current) -> [Date] {
        let whole = count(from: start, to: date, calendar: calendar)
        guard showsTenths else {
            return (1...max(1, limit)).map { self.date(adding: whole + $0, to: start, calendar: calendar) }
        }
        var dates: [Date] = []
        var unit = whole
        while dates.count < limit {
            let a = self.date(adding: unit, to: start, calendar: calendar)
            let b = self.date(adding: unit + 1, to: start, calendar: calendar)
            for k in 1...10 {
                // A second late, so rounding never shows the old tenth
                let d = a.addingTimeInterval(b.timeIntervalSince(a) * Double(k) / 10 + 1)
                if d > date, dates.count < limit { dates.append(d) }
            }
            unit += 1
        }
        return dates
    }

    /// "1.4", "23", "1240": no thousands separator, one decimal at most
    static func text(_ value: Double) -> String {
        value.formatted(.number.precision(.fractionLength(0...1)).grouping(.never))
    }

    /// For choosing "year" or "years": 1 only for exactly one
    static func pluralCount(_ value: Double) -> Int {
        Int(exactly: value) ?? 2
    }
}

extension SinceEvent {
    /// Whole units in the event's chosen unit (milestones, notifications, sharing)
    func count(at date: Date = Date()) -> Int {
        widgetTimeUnit.count(from: startedAt, to: date)
    }

    /// The number shown on cards, widgets and the event page: "1.4" in
    /// months and years, whole otherwise
    func shownValue(at date: Date = Date()) -> Double {
        widgetTimeUnit.shownValue(from: startedAt, to: date)
    }

    /// `shownValue` as text
    func shownText(at date: Date = Date()) -> String {
        WidgetTimeUnit.text(shownValue(at: date))
    }
}
