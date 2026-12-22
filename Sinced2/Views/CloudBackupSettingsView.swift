//
//  CloudBackupSettingsView.swift
//  Sinced2
//
//  Settings → iCloud backup: sync through the person's own iCloud, plus a
//  copy they can keep in Files and restore from.
//

import SwiftUI
import UniformTypeIdentifiers

struct CloudBackupSettingsView: View {
    @EnvironmentObject private var viewModel: EventViewModel
    @ObservedObject private var sync = CloudSync.shared
    @State private var syncOn = CloudSync.shared.isEnabled
    @State private var exporting = false
    @State private var importing = false
    @State private var backup: BackupDocument?

    private var headerLine: Text {
        switch sync.status {
        case .off:
            return Text("iCloud backup is ") + SettingsPageHeader.bold("off") + Text(".")
        case .noAccount:
            return Text("Sign in to iCloud to ") + SettingsPageHeader.bold("back up") + Text(".")
        case .storageFull:
            return Text("Your iCloud is ") + SettingsPageHeader.bold("full") + Text(".")
        default:
            return Text("Your counters are ") + SettingsPageHeader.bold("backed up") + Text(".")
        }
    }

    var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            VStack(alignment: .leading, spacing: 12) {
                SettingsPageHeader(label: "iCloud backup", line: headerLine)
                    .padding(.bottom, 10)

                SettingsCard {
                    Toggle(isOn: $syncOn) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text("Sync with iCloud").font(.allo(16, weight: .medium)).foregroundStyle(CardText.word)
                            Text("Keeps your counters, resets and photos in your private iCloud, and on every iPhone signed in to it. Only you can see them.")
                                .font(.allo(13)).foregroundStyle(CardText.label)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .tint(.primaryGreen)
                    .padding(.vertical, 14)

                    if let line = statusLine {
                        DashedRule()
                        Text(line)
                            .font(.allo(14))
                            .foregroundStyle(CardText.label)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.vertical, 14)
                            .contentTransition(.opacity)
                    }
                }

                Text("A copy of your own")
                    .font(.allo(14, weight: .medium))
                    .foregroundStyle(CardText.label)
                    .padding(.horizontal, 6)
                    .padding(.top, 12)

                SettingsCard {
                    Button(action: export) {
                        SettingsRow(icon: "square.and.arrow.up", title: "Save a copy to Files")
                    }
                    DashedRule()
                    Button { importing = true } label: {
                        SettingsRow(icon: "arrow.counterclockwise", title: "Restore from a copy")
                    }
                }
                .buttonStyle(SettingsRowButtonStyle())

                Text("A copy is one file you can keep anywhere. Restoring adds back anything that’s missing and never removes a counter.")
                    .font(.allo(14))
                    .foregroundStyle(CardText.label)
                    .padding(.horizontal, 6)
                    .padding(.top, 4)
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 130)
        }
        .background(GrainBackground().ignoresSafeArea())
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: syncOn) { _, on in
            CloudSync.shared.isEnabled = on
            Analytics.track(on ? "cloud_sync_turned_on" : "cloud_sync_turned_off")
        }
        .fileExporter(isPresented: $exporting, document: backup, contentType: .json,
                      defaultFilename: BackupDocument.defaultFilename) { result in
            if case .success = result {
                Analytics.track("backup_exported", ["event_count": viewModel.events.count + viewModel.archivedEvents.count])
                ToastManager.shared.show("Copy saved", icon: "checkmark")
            }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
            if case .success(let url) = result { restore(from: url) }
        }
    }

    private var statusLine: String? {
        switch sync.status {
        case .off:
            return nil
        case .noAccount:
            return "Sign in to iCloud in the Settings app, and Sinced will back up by itself."
        case .storageFull:
            return "There’s no room left in your iCloud, so new changes are only on this iPhone. Free up space in the Settings app, and Sinced will catch up the next time you open it."
        case .syncing:
            return "Syncing…"
        case .failed:
            return "Couldn’t reach iCloud. Sinced will try again."
        case .upToDate:
            guard let date = sync.lastSynced else { return "Up to date." }
            return "Up to date. Last synced \(date.formatted(.relative(presentation: .named)))."
        }
    }

    private func export() {
        let events = StorageManager.shared.loadEvents()
        guard let doc = BackupDocument(events: events) else {
            ToastManager.shared.show("Couldn’t make a copy", kind: .error)
            return
        }
        backup = doc
        exporting = true
    }

    private func restore(from url: URL) {
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: url),
              let (incoming, _) = try? EventsFile.decode(data), !incoming.isEmpty else {
            Analytics.track("backup_restore_failed")
            ToastManager.shared.show("That file isn’t a Sinced copy", kind: .error)
            return
        }
        let result = EventMerge.merge(local: StorageManager.shared.loadEvents(), incoming: incoming)
        Analytics.track("backup_restored", ["added": result.added, "updated": result.updated, "in_file": incoming.count])
        guard result.added + result.updated > 0 else {
            ToastManager.shared.show("Everything in that copy is already here", icon: "checkmark")
            return
        }
        guard StorageManager.shared.saveEvents(result.events) else { return }
        viewModel.loadEvents()
        viewModel.refreshAllNotifications()
        let added = result.added == 1 ? "1 counter" : "\(result.added) counters"
        ToastManager.shared.show(
            result.added > 0 ? "Restored \(added)" : "Restored missing resets",
            icon: "checkmark"
        )
    }
}

/// The same JSON as events.json, photos included, so it can be read back as is
struct BackupDocument: FileDocument {
    static let readableContentTypes: [UTType] = [.json]
    let data: Data

    static var defaultFilename: String {
        "Sinced copy \(Date().formatted(.iso8601.year().month().day()))"
    }

    init?(events: [SinceEvent]) {
        guard let data = try? EventsFile.encode(events, keepingUnreadableFrom: nil) else { return nil }
        self.data = data
    }

    init(configuration: ReadConfiguration) throws {
        data = configuration.file.regularFileContents ?? Data()
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}
