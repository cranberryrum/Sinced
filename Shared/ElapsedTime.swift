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

extension SinceEvent {
    /// The number shown on cards and widgets, in the event's chosen unit
    func count(at date: Date = Date()) -> Int {
        widgetTimeUnit.count(from: startedAt, to: date)
    }
}
