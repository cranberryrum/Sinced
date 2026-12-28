//
//  Analytics.swift
//  Shared (app + widget)
//
//  Anonymous product analytics, sent to PostHog. A random id per install,
//  no person profiles, no advertising id, nothing that names anyone.
//  Event names only go out if the person turns that on in Settings.
//
//  The app and the widget both queue events in the App Group. The app sends
//  them; the widget also sends, at most once a day while refreshing its
//  timeline (never on a tap), so people who only use the widget are counted.
//

import Foundation
#if canImport(UIKit)
import UIKit
#endif

enum Analytics {
    // The project's public key: safe in client code, it can only send events
    private static let apiKey = "phc_rGQuAGwdQHqAG6JkD59Q8Fv3YQuQMYCGKxWZqJvYQgrD"
    private static let endpoint = URL(string: "https://us.i.posthog.com/batch/")!

    private static let defaults = UserDefaults(suiteName: "group.com.kolteaditya.sinced2")
    private static let queueKey = "analytics.queue"
    private static let lock = NSLock()
    /// Enough for weeks of widget taps; older events go first if it fills
    private static let maxQueued = 1000

    // MARK: Settings

    /// Anonymous usage data. On unless the person turns it off.
    static var isEnabled: Bool {
        get { defaults?.object(forKey: "analytics.enabled") as? Bool ?? true }
        set {
            defaults?.set(newValue, forKey: "analytics.enabled")
            if !newValue { clearQueue() }
        }
    }

    /// Whether event names may be sent. Off unless the person turns it on.
    static var sharesEventNames: Bool {
        get { defaults?.bool(forKey: "analytics.sharesEventNames") ?? false }
        set { defaults?.set(newValue, forKey: "analytics.sharesEventNames") }
    }

    /// A random id for this install. Not tied to the person, the device or any account.
    static var installID: String {
        if let id = defaults?.string(forKey: "analytics.installID") { return id }
        let id = UUID().uuidString.lowercased()
        defaults?.set(id, forKey: "analytics.installID")
        return id
    }

    /// When this install first sent anything, for "days since install"
    static var installedAt: Date {
        if let at = defaults?.object(forKey: "analytics.installedAt") as? Date { return at }
        let now = Date()
        defaults?.set(now, forKey: "analytics.installedAt")
        return now
    }

    #if DEBUG
    /// Set by the debug page until the app is quit: pretend states aren't real use
    nonisolated(unsafe) static var isMuted = false
    #endif

    // MARK: Tracking

    /// Queue an event. Values should be String, Int, Double, Bool or arrays of them.
    /// `evenIfOff` is only for things the person sends on purpose (a feature
    /// request or a vote), which go even with usage data turned off.
    static func track(_ name: String, _ properties: [String: Any?] = [:], evenIfOff: Bool = false) {
        #if DEBUG
        if isMuted { return }
        #endif
        guard isEnabled || evenIfOff, !isSuppressed else { return }
        var props: [String: Any] = properties.compactMapValues { $0.flatMap(jsonSafe) }
        for (key, value) in baseProperties where props[key] == nil {
            props[key] = value
        }
        let item: [String: Any] = [
            "event": name,
            "uuid": UUID().uuidString.lowercased(),
            "timestamp": timestampFormatter.string(from: Date()),
            "properties": props,
        ]
        lock.lock()
        var queue = loadQueue()
        queue.append(item)
        if queue.count > maxQueued { queue.removeFirst(queue.count - maxQueued) }
        saveQueue(queue)
        lock.unlock()
    }

    // MARK: Sending

    private static var isFlushing = false

    /// Send what's queued. Safe to call often; does nothing while a send is out.
    /// In the widget, only `widgetHeartbeat` sends.
    static func flush(fromWidget: Bool = false, completion: (() -> Void)? = nil) {
        // With usage data off, the queue only ever holds things sent on purpose
        guard !isExtension || fromWidget else { completion?(); return }
        lock.lock()
        guard !isFlushing else { lock.unlock(); completion?(); return }
        let batch = Array(loadQueue().prefix(100))
        guard !batch.isEmpty else { lock.unlock(); completion?(); return }
        isFlushing = true
        lock.unlock()

        let body: [String: Any] = [
            "api_key": apiKey,
            "historical_migration": false,
            "sent_at": timestampFormatter.string(from: Date()),
            "batch": batch,
        ]
        var request = URLRequest(url: endpoint)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        // The widget has seconds, not minutes; what doesn't go now goes next time
        request.timeoutInterval = isExtension ? 6 : 20

        URLSession.shared.dataTask(with: request) { _, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            let sent = Set(batch.compactMap { $0["uuid"] as? String })
            lock.lock()
            // 2xx: delivered. 4xx (bar rate limits): it will never be accepted, so drop it.
            if (200..<300).contains(status) || ((400..<500).contains(status) && status != 429) {
                saveQueue(loadQueue().filter { !sent.contains($0["uuid"] as? String ?? "") })
            }
            isFlushing = false
            let more = (200..<300).contains(status) && !loadQueue().isEmpty
            lock.unlock()
            if more { flush(fromWidget: fromWidget, completion: completion) } else { completion?() }
        }.resume()
    }

    // MARK: Sessions (app only)

    private static var sessionID: String?
    private static var lastActive: Date = .distantPast

    /// Call when the app comes to the front. A new session starts after 30 minutes away.
    static func appDidBecomeActive() {
        let now = Date()
        // For the widget's heartbeat: how long since the app itself was opened
        defaults?.set(now, forKey: lastAppOpenKey)
        if sessionID == nil || now.timeIntervalSince(lastActive) > 30 * 60 {
            sessionID = uuidV7(now)
        }
        lastActive = now
    }

    static func appDidEnterBackground() {
        lastActive = Date()
    }

    // MARK: Widget heartbeat

    private static let lastAppOpenKey = "analytics.lastAppOpen"
    private static let heartbeatKey = "analytics.widgetHeartbeatAt"

    /// From a widget's timeline: at most once a day per install, note that a
    /// widget is alive and send what's queued. People who only look at their
    /// widget never open the app, so without this they'd look like they left.
    static func widgetHeartbeat(kind: String, activeEvents: @autoclosure () -> Int) async {
        guard isExtension, isEnabled, !isSuppressed else { return }
        let now = Date()
        lock.lock()
        if let last = defaults?.object(forKey: heartbeatKey) as? Date, now.timeIntervalSince(last) < 20 * 3600 {
            lock.unlock()
            return
        }
        defaults?.set(now, forKey: heartbeatKey)
        lock.unlock()

        let lastOpen = defaults?.object(forKey: lastAppOpenKey) as? Date
        track("widget_heartbeat", [
            "widget_kind": kind,
            "active_events": activeEvents(),
            // nil when the app hasn't been opened since this build started counting
            "days_since_app_opened": lastOpen.map { max(0, Calendar.current.dateComponents([.day], from: $0, to: now).day ?? 0) },
        ])
        await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
            flush(fromWidget: true) { done.resume() }
        }
    }

    // MARK: Properties sent with everything

    private static var baseProperties: [String: Any] {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? ""
        let build = info?["CFBundleVersion"] as? String ?? ""
        var props: [String: Any] = [
            "distinct_id": installID,
            // Anonymous events: no person profile is made or updated
            "$process_person_profile": false,
            "$lib": "sinced-ios",
            "$lib_version": version,
            "$app_version": version,
            "$app_build": build,
            "$os": "iOS",
            "$device_type": "Mobile",
            "$device_model": deviceModel,
            "$locale": Locale.current.identifier,
            "$timezone": TimeZone.current.identifier,
            "build_type": buildType,
            "process": isExtension ? "widget" : "app",
            "days_since_install": max(0, Calendar.current.dateComponents([.day], from: installedAt, to: Date()).day ?? 0),
        ]
        #if canImport(UIKit)
        props["$os_version"] = UIDevice.current.systemVersion
        #endif
        // The country the phone is set to; the country it's used in comes from PostHog's GeoIP
        if let region = Locale.current.region?.identifier { props["region"] = region }
        if let language = Locale.preferredLanguages.first { props["language"] = language }
        if !isExtension, let sessionID { props["$session_id"] = sessionID }
        return props
    }

    private static var buildType: String {
        #if DEBUG
        return "debug"
        #else
        return Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt" ? "testflight" : "appstore"
        #endif
    }

    private static let deviceModel: String = {
        var system = utsname()
        uname(&system)
        return withUnsafePointer(to: &system.machine) {
            $0.withMemoryRebound(to: CChar.self, capacity: 1) { String(cString: $0) }
        }
    }()

    private static var isExtension: Bool { Bundle.main.bundlePath.hasSuffix(".appex") }

    /// Screenshot and preview runs shouldn't count as real use
    static var isSuppressed: Bool {
        let args = ProcessInfo.processInfo.arguments
        let demo = ["-SincedScreenshots", "-SincedTipPreview", "-SincedPromoWidgets", "-SincedExportWidgets",
                    "-SincedDemoHistory", "-SincedDemoMilestone", "-SincedDemoSupportAsk", "-SincedDemoWidgetAsk",
                    "-SincedDemoLetter", "-SincedDemoLetters"]
        return demo.contains(where: args.contains) || ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil
    }

    // MARK: Queue storage

    private static func loadQueue() -> [[String: Any]] {
        guard let data = defaults?.data(forKey: queueKey),
              let items = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else { return [] }
        return items
    }

    private static func saveQueue(_ queue: [[String: Any]]) {
        guard let data = try? JSONSerialization.data(withJSONObject: queue) else { return }
        defaults?.set(data, forKey: queueKey)
    }

    private static func clearQueue() {
        lock.lock()
        defaults?.removeObject(forKey: queueKey)
        lock.unlock()
    }

    private static func jsonSafe(_ value: Any) -> Any? {
        switch value {
        case let v as String: return v
        case let v as Bool: return v
        case let v as Int: return v
        case let v as Double: return v.isFinite ? v : nil
        case let v as Date: return timestampFormatter.string(from: v)
        case let v as [Any]: return v.compactMap(jsonSafe)
        default: return nil
        }
    }

    private static let timestampFormatter: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter
    }()

    /// PostHog wants time-ordered (v7) ids for sessions
    private static func uuidV7(_ date: Date) -> String {
        var bytes = (0..<16).map { _ in UInt8.random(in: 0...255) }
        let ms = UInt64(date.timeIntervalSince1970 * 1000)
        for i in 0..<6 { bytes[i] = UInt8((ms >> (8 * (5 - UInt64(i)))) & 0xFF) }
        bytes[6] = (bytes[6] & 0x0F) | 0x70
        bytes[8] = (bytes[8] & 0x3F) | 0x80
        let hex = bytes.map { String(format: "%02x", $0) }.joined()
        let parts = [hex.prefix(8), hex.dropFirst(8).prefix(4), hex.dropFirst(12).prefix(4), hex.dropFirst(16).prefix(4), hex.dropFirst(20)]
        return parts.joined(separator: "-")
    }
}
