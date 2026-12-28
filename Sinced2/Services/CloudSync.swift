//
//  CloudSync.swift
//  Sinced2
//
//  Keeps counters in the person's private iCloud (CloudKit, CKSyncEngine),
//  so they survive a lost phone and show up on every iPhone signed in to
//  the same Apple Account. Only that person can see the data; it never
//  reaches the developer.
//
//  One record per counter, its photo as an asset. Local changes are found
//  by comparing events.json against what was last synced, so resets made
//  from a widget, Control Center or Siri sync too, the next time the app
//  is opened. When both sides changed a counter, EventMerge keeps both
//  sides' resets.
//

import CloudKit
import Combine
import CryptoKit
import UIKit

@MainActor
final class CloudSync: ObservableObject {
    static let shared = CloudSync()

    static let containerID = "iCloud.com.kolteaditya.Sinced2"
    private static let recordType = "Counter"
    private let zoneID = CKRecordZone.ID(zoneName: "Sinced", ownerName: CKCurrentUserDefaultName)

    enum Status: Equatable {
        case off
        case noAccount
        case syncing
        case upToDate
        case storageFull
        case failed
    }

    @Published private(set) var status: Status = .off
    /// What Settings says about iCloud
    var shownStatus: Status {
        #if DEBUG
        if let debugStatus { return debugStatus }
        #endif
        return status
    }
    #if DEBUG
    /// Shown instead of the real status, from the debug page. Sync carries on as usual.
    @Published var debugStatus: Status?
    #endif
    @Published private(set) var lastSynced: Date? = UserDefaults.standard.object(forKey: "cloudSync.lastSynced") as? Date

    /// On unless the person turns it off
    var isEnabled: Bool {
        get { UserDefaults.standard.object(forKey: "cloudSync.enabled") as? Bool ?? true }
        set {
            UserDefaults.standard.set(newValue, forKey: "cloudSync.enabled")
            newValue ? start() : stop()
        }
    }

    private var engine: CKSyncEngine?
    private var registeredForPushes = false
    private var meta = Meta()

    /// What was last synced, kept next to the engine's own state
    private struct Meta: Codable {
        /// Record name → fingerprint of the counter as last sent or received
        var fingerprints: [String: String] = [:]
        /// Record name → the server record's system fields (change tag etc.)
        var systemFields: [String: Data] = [:]
    }

    private init() {}

    // MARK: Starting and stopping

    func start() {
        guard isEnabled, engine == nil, !Analytics.isSuppressed else {
            if !isEnabled { status = .off }
            return
        }
        meta = loadMeta()
        let state = loadState()
        let container = CKContainer(identifier: Self.containerID)
        let config = CKSyncEngine.Configuration(
            database: container.privateCloudDatabase,
            stateSerialization: state,
            delegate: self
        )
        let engine = CKSyncEngine(config)
        self.engine = engine
        if state == nil {
            // First run, or after turning sync back on: make the zone, then
            // send everything here (fetching brings down everything there)
            meta = Meta()
            engine.state.add(pendingDatabaseChanges: [.saveZone(CKRecordZone(zoneID: zoneID))])
        }
        noteLocalChanges()
        Task { await refreshAccountStatus() }
    }

    /// Turned off: forget sync state here. Nothing is deleted, here or in iCloud.
    private func stop() {
        engine = nil
        meta = Meta()
        try? FileManager.default.removeItem(at: Self.folder)
        status = .off
    }

    /// The app came to the front: send what changed (widget resets too), then fetch
    func appBecameActive() {
        // Lets iCloud tell this phone about changes made on another one
        if isEnabled, !registeredForPushes {
            registeredForPushes = true
            UIApplication.shared.registerForRemoteNotifications()
        }
        guard let engine else { return start() }
        noteLocalChanges()
        Task {
            await refreshAccountStatus()
            try? await engine.fetchChanges()
        }
    }

    private func refreshAccountStatus() async {
        guard engine != nil else { return }
        let account = try? await CKContainer(identifier: Self.containerID).accountStatus()
        if account != .available {
            status = .noAccount
        } else if status == .noAccount || status == .off {
            status = .upToDate
        }
    }

    // MARK: Local changes

    /// Compare events.json with what was last synced and queue the difference
    func noteLocalChanges() {
        guard let engine else { return }
        // A missing or unreadable file is not "no counters": never turn that into deletions
        guard let events = StorageManager.own.loadEventsIfReadable() else { return }

        var current: [String: String] = [:]
        for (position, event) in events.enumerated() {
            current[event.id.uuidString] = Self.fingerprint(event, position: position)
        }
        var changes: [CKSyncEngine.PendingRecordZoneChange] = []
        for (name, print) in current where meta.fingerprints[name] != print {
            changes.append(.saveRecord(recordID(name)))
        }
        for name in meta.fingerprints.keys where current[name] == nil {
            changes.append(.deleteRecord(recordID(name)))
        }
        guard !changes.isEmpty else { return }
        meta.fingerprints = current
        saveMeta()
        engine.state.add(pendingRecordZoneChanges: changes)
    }

    // MARK: Records

    private func recordID(_ name: String) -> CKRecord.ID {
        CKRecord.ID(recordName: name, zoneID: zoneID)
    }

    /// The record to send for a counter, built on the last known server
    /// version so CloudKit can tell whether someone else changed it since
    private func record(for event: SinceEvent, position: Int) -> CKRecord {
        let name = event.id.uuidString
        let record: CKRecord
        if let fields = meta.systemFields[name], let restored = Self.record(fromSystemFields: fields) {
            record = restored
        } else {
            record = CKRecord(recordType: Self.recordType, recordID: recordID(name))
        }
        record["payload"] = Self.payload(of: event)
        record["position"] = position as NSNumber
        record["schema"] = 1 as NSNumber
        if let image = event.imageData {
            let url = Self.assetFolder.appendingPathComponent("\(name).jpg")
            try? FileManager.default.createDirectory(at: Self.assetFolder, withIntermediateDirectories: true)
            try? image.write(to: url, options: .atomic)
            record["image"] = CKAsset(fileURL: url)
        } else {
            record["image"] = nil
        }
        return record
    }

    /// A counter from a fetched record, and its place on the home screen
    private static func event(from record: CKRecord) -> (event: SinceEvent, position: Int)? {
        guard record.recordType == recordType,
              let payload = record["payload"] as? Data,
              var event = try? decoder.decode(SinceEvent.self, from: payload),
              event.id.uuidString == record.recordID.recordName else { return nil }
        if let asset = record["image"] as? CKAsset, let url = asset.fileURL {
            event.imageData = try? Data(contentsOf: url)
        }
        let position = (record["position"] as? NSNumber)?.intValue ?? Int.max
        return (event, position)
    }

    // MARK: Applying what iCloud sent

    private var pendingSaveNames: Set<String> {
        guard let engine else { return [] }
        return Set(engine.state.pendingRecordZoneChanges.compactMap {
            if case .saveRecord(let id) = $0 { return id.recordName }
            return nil
        })
    }

    private func applyFetched(modifications: [CKRecord], deletions: [CKRecord.ID]) {
        // Queue anything changed here first, so it counts as "changed on
        // both sides" below instead of being overwritten
        noteLocalChanges()
        // No file yet (a new phone) is fine; a damaged one falls back to its last good copy
        var events = StorageManager.own.loadEventsIfReadable() ?? StorageManager.own.loadEvents()
        let pending = pendingSaveNames
        var placed: [(id: UUID, position: Int)] = []
        var changed = false

        for record in modifications {
            meta.systemFields[record.recordID.recordName] = Self.systemFields(of: record)
            guard let (remote, position) = Self.event(from: record) else { continue }
            if let index = events.firstIndex(where: { $0.id == remote.id }) {
                let merged = pending.contains(remote.id.uuidString)
                    ? EventMerge.merge(local: events[index], remote: remote)
                    : remote
                if merged != events[index] { events[index] = merged; changed = true }
            } else {
                events.append(remote)
                changed = true
            }
            if !pending.contains(remote.id.uuidString) { placed.append((remote.id, position)) }
        }

        for id in deletions {
            meta.systemFields[id.recordName] = nil
            // Changed here since: keep it, and it goes back up
            guard !pending.contains(id.recordName),
                  let index = events.firstIndex(where: { $0.id.uuidString == id.recordName }) else { continue }
            events.remove(at: index)
            changed = true
        }

        // Home screen order, as the other phone has it
        for (id, position) in placed.sorted(by: { $0.position < $1.position }) where position != Int.max {
            guard let from = events.firstIndex(where: { $0.id == id }) else { continue }
            let to = min(position, events.count - 1)
            if from != to {
                events.insert(events.remove(at: from), at: to)
                changed = true
            }
        }

        if changed {
            // Couldn't be saved (the file is locked or unreadable): leave
            // the fingerprints alone so nothing here is taken as synced
            guard StorageManager.own.saveEvents(events, fromCloud: true) else { saveMeta(); return }
            NotificationCenter.default.post(name: .eventsChangedExternally, object: nil)
        }
        // Now in step, except what's still waiting to go up
        for (position, event) in events.enumerated() where !pending.contains(event.id.uuidString) {
            meta.fingerprints[event.id.uuidString] = Self.fingerprint(event, position: position)
        }
        for id in deletions where !pending.contains(id.recordName) {
            meta.fingerprints[id.recordName] = nil
        }
        saveMeta()
    }

    /// Someone else changed a counter while this phone was sending its own change
    private func resolveConflict(server: CKRecord) {
        let name = server.recordID.recordName
        meta.systemFields[name] = Self.systemFields(of: server)
        saveMeta()
        guard let (remote, _) = Self.event(from: server) else { return }
        var events = StorageManager.own.loadEvents()
        guard let index = events.firstIndex(where: { $0.id == remote.id }) else { return }
        let merged = EventMerge.merge(local: events[index], remote: remote)
        if merged != events[index] {
            events[index] = merged
            if StorageManager.own.saveEvents(events, fromCloud: true) {
                NotificationCenter.default.post(name: .eventsChangedExternally, object: nil)
            }
        }
        // Send the merged version, now based on the server's
        meta.fingerprints[name] = nil
        noteLocalChanges()
    }

    /// Everything here goes up again, e.g. after the iCloud data was removed
    private func resendEverything() {
        meta = Meta()
        saveMeta()
        engine?.state.add(pendingDatabaseChanges: [.saveZone(CKRecordZone(zoneID: zoneID))])
        noteLocalChanges()
    }

    // MARK: Events from the engine

    fileprivate func handle(_ event: CKSyncEngine.Event) {
        switch event {
        case .stateUpdate(let update):
            saveState(update.stateSerialization)

        case .accountChange(let change):
            switch change.changeType {
            case .signIn:
                resendEverything()
                status = .upToDate
            case .signOut, .switchAccounts:
                // Counters stay on this phone; sync starts over with the next account
                engine = nil
                try? FileManager.default.removeItem(at: Self.folder)
                meta = Meta()
                status = .noAccount
                start()
            @unknown default:
                break
            }

        case .fetchedDatabaseChanges(let changes):
            // The person removed Sinced's iCloud data: keep everything here and back it up again
            if changes.deletions.contains(where: { $0.zoneID == zoneID }) {
                resendEverything()
            }

        case .fetchedRecordZoneChanges(let changes):
            applyFetched(
                modifications: changes.modifications.map(\.record),
                deletions: changes.deletions.map(\.recordID)
            )

        case .sentRecordZoneChanges(let sent):
            for record in sent.savedRecords {
                meta.systemFields[record.recordID.recordName] = Self.systemFields(of: record)
            }
            for id in sent.deletedRecordIDs {
                meta.systemFields[id.recordName] = nil
            }
            saveMeta()
            let hitQuota = sent.failedRecordSaves.contains { $0.error.code == .quotaExceeded }
            // Room again (the person freed up iCloud): say so straight away
            if status == .storageFull, !hitQuota, !sent.savedRecords.isEmpty {
                status = .upToDate
                lastSynced = Date()
                UserDefaults.standard.set(lastSynced, forKey: "cloudSync.lastSynced")
            }
            for failure in sent.failedRecordSaves {
                let name = failure.record.recordID.recordName
                switch failure.error.code {
                case .serverRecordChanged:
                    if let server = failure.error.serverRecord { resolveConflict(server: server) }
                case .zoneNotFound:
                    engine?.state.add(pendingDatabaseChanges: [.saveZone(CKRecordZone(zoneID: zoneID))])
                    meta.systemFields[name] = nil
                    meta.fingerprints[name] = nil
                    noteLocalChanges()
                case .unknownItem:
                    meta.systemFields[name] = nil
                    meta.fingerprints[name] = nil
                    noteLocalChanges()
                case .quotaExceeded:
                    // The engine drops this save and won't retry it. Mark it as not
                    // sent (kept in the list, so deleting it here still deletes it
                    // there), and the next time the app opens it's queued again.
                    // Until then the change is only on this iPhone.
                    meta.fingerprints[name] = "unsent"
                    saveMeta()
                    if status != .storageFull {
                        status = .storageFull
                        // Once per spell of "full", not once per counter
                        Analytics.track("cloud_sync_error", ["code": "quota_exceeded"])
                    }
                default:
                    // Network trouble and the like: the engine tries again by itself
                    break
                }
            }

        case .willFetchChanges, .willSendChanges:
            if status != .noAccount && status != .storageFull { status = .syncing }

        case .didFetchChanges, .didSendChanges:
            if status == .syncing {
                status = .upToDate
                lastSynced = Date()
                UserDefaults.standard.set(lastSynced, forKey: "cloudSync.lastSynced")
            }

        default:
            break
        }
    }

    fileprivate func recordsToSend(for changes: [CKSyncEngine.PendingRecordZoneChange]) -> [CKRecord.ID: CKRecord] {
        let events = StorageManager.own.loadEvents()
        var records: [CKRecord.ID: CKRecord] = [:]
        for change in changes {
            guard case .saveRecord(let id) = change else { continue }
            if let position = events.firstIndex(where: { $0.id.uuidString == id.recordName }) {
                records[id] = record(for: events[position], position: position)
            } else {
                // Deleted here since it was queued
                engine?.state.remove(pendingRecordZoneChanges: [change])
            }
        }
        return records
    }

    // MARK: Encoding

    /// The counter without its photo (that goes as an asset)
    private static func payload(of event: SinceEvent) -> Data {
        var copy = event
        copy.imageData = nil
        return (try? encoder.encode(copy)) ?? Data()
    }

    static func fingerprint(_ event: SinceEvent, position: Int) -> String {
        var hasher = SHA256()
        hasher.update(data: payload(of: event))
        hasher.update(data: event.imageData ?? Data())
        hasher.update(data: Data(String(position).utf8))
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
    }

    private static func systemFields(of record: CKRecord) -> Data {
        let coder = NSKeyedArchiver(requiringSecureCoding: true)
        record.encodeSystemFields(with: coder)
        coder.finishEncoding()
        return coder.encodedData
    }

    private static func record(fromSystemFields data: Data) -> CKRecord? {
        guard let coder = try? NSKeyedUnarchiver(forReadingFrom: data) else { return nil }
        coder.requiresSecureCoding = true
        defer { coder.finishDecoding() }
        return CKRecord(coder: coder)
    }

    private static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        encoder.outputFormatting = .sortedKeys
        return encoder
    }()

    private static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return decoder
    }()

    // MARK: Files (app only, not the App Group)

    private static var folder: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("CloudSync", isDirectory: true)
    }
    private static var assetFolder: URL {
        FileManager.default.temporaryDirectory.appendingPathComponent("CloudSyncAssets", isDirectory: true)
    }
    private static var stateURL: URL { folder.appendingPathComponent("engine-state.json") }
    private static var metaURL: URL { folder.appendingPathComponent("meta.json") }

    private func loadState() -> CKSyncEngine.State.Serialization? {
        guard let data = try? Data(contentsOf: Self.stateURL) else { return nil }
        return try? JSONDecoder().decode(CKSyncEngine.State.Serialization.self, from: data)
    }

    private func saveState(_ state: CKSyncEngine.State.Serialization) {
        try? FileManager.default.createDirectory(at: Self.folder, withIntermediateDirectories: true)
        try? JSONEncoder().encode(state).write(to: Self.stateURL, options: .atomic)
    }

    private func loadMeta() -> Meta {
        guard let data = try? Data(contentsOf: Self.metaURL),
              let meta = try? JSONDecoder().decode(Meta.self, from: data) else { return Meta() }
        return meta
    }

    private func saveMeta() {
        try? FileManager.default.createDirectory(at: Self.folder, withIntermediateDirectories: true)
        try? JSONEncoder().encode(meta).write(to: Self.metaURL, options: .atomic)
    }
}

// MARK: - CKSyncEngineDelegate

extension CloudSync: CKSyncEngineDelegate {
    nonisolated func handleEvent(_ event: CKSyncEngine.Event, syncEngine: CKSyncEngine) async {
        await handle(event)
    }

    nonisolated func nextRecordZoneChangeBatch(
        _ context: CKSyncEngine.SendChangesContext,
        syncEngine: CKSyncEngine
    ) async -> CKSyncEngine.RecordZoneChangeBatch? {
        let scope = context.options.scope
        let changes = syncEngine.state.pendingRecordZoneChanges.filter { scope.contains($0) }
        guard !changes.isEmpty else { return nil }
        let records = await recordsToSend(for: changes)
        return await CKSyncEngine.RecordZoneChangeBatch(pendingChanges: changes) { records[$0] }
    }
}
