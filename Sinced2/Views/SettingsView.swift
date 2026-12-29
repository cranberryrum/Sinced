//
//  SettingsView.swift
//  Sinced2
//
//  Created by AI on 2026-01-18.
//

import SwiftUI
import UserNotifications

struct SettingsView: View {
    @EnvironmentObject private var viewModel: EventViewModel
    @ObservedObject private var notifications = NotificationManager.shared
    @State private var activeSheet: SettingsSheet?
    @State private var appIcon = AppIconChoice.current
    @ObservedObject private var quickActions = QuickActions.shared
    #if DEBUG
    @State private var showsDebug = false
    #endif
    @Environment(\.openURL) private var openURL

    private static let privacyPolicyURL = URL(string: "https://adityakolte.com/sinced/privacy")!
    static let supportEmailURL = URL(string: "mailto:adityakoltedes@gmail.com?subject=Sinced")!
    static let supportPageURL = URL(string: "https://adityakolte.com/sinced/support")!

    @ObservedObject private var updates = UpdateCheck.shared
    @ObservedObject private var cloud = CloudSync.shared
    private var cloudValue: String {
        switch cloud.shownStatus {
        case .off: return "Off"
        case .noAccount: return "Not signed in"
        case .storageFull: return "iCloud full"
        default: return "On"
        }
    }

    var body: some View {
        NavigationStack {
            ScrollView(.vertical, showsIndicators: false) {
                VStack(alignment: .leading, spacing: 16) {
                    if let release = updates.available {
                        SettingsCard("Update available") {
                            Button {
                                updates.noteTapped(from: "settings")
                                openURL(AppStoreLinks.listing)
                            } label: {
                                SettingsRow(icon: "arrow.down.circle", title: "Get Sinced \(release.version)", leavesApp: true)
                            }
                        }
                    }

                    SettingsCard("Your Sinced") {
                        NavigationLink {
                            NotificationSettingsView().environmentObject(viewModel)
                        } label: {
                            SettingsRow(icon: "bell", title: "Notifications", value: notifications.notificationsEnabled ? "On" : "Off")
                        }
                        SettingsDivider()
                        NavigationLink {
                            CloudBackupSettingsView().environmentObject(viewModel)
                        } label: {
                            SettingsRow(icon: "icloud", title: "iCloud backup", value: cloudValue)
                        }
                        SettingsDivider()
                        NavigationLink {
                            ArchivedEventsView().environmentObject(viewModel)
                        } label: {
                            SettingsRow(icon: "archivebox", title: "Archived", value: viewModel.archivedEvents.isEmpty ? "None" : "\(viewModel.archivedEvents.count)")
                        }
                        SettingsDivider()
                        Button { activeSheet = .appIcon } label: {
                            SettingsRow(icon: "app", title: "App icon", value: appIcon.name, appIcon: appIcon)
                        }
                    }

                    TipJarCard()

                    SettingsCard("Help it grow") {
                        NavigationLink {
                            FeatureRequestView()
                        } label: {
                            SettingsRow(icon: "lightbulb", title: "Request a feature")
                        }
                        SettingsDivider()
                        Button {
                            Analytics.track("rate_tapped", ["entry": "settings"])
                            openURL(AppStoreLinks.writeReview)
                        } label: {
                            SettingsRow(icon: "star", title: "Rate on the App Store", leavesApp: true)
                        }
                        SettingsDivider()
                        ShareLink(
                            item: AppStoreLinks.link(for: .friend),
                            message: Text("I use Sinced to count the days since things. It’s free.")
                        ) {
                            SettingsRow(icon: "square.and.arrow.up", title: "Tell a friend", leavesApp: true)
                        }
                        .simultaneousGesture(TapGesture().onEnded { Analytics.track("tell_a_friend_tapped") })
                    }

                    footer
                        .padding(.top, 22)
                }
                .buttonStyle(SettingsRowButtonStyle())
                .padding(.horizontal, 16)
                .padding(.top, 16)
                .padding(.bottom, 130)
            }
            .background(GrainBackground().ignoresSafeArea())
            .toolbar(.hidden, for: .navigationBar)
            .onAppear {
                Analytics.track("settings_opened")
                appIcon = .current
            }
            // Request a feature, from the Home Screen long-press menu
            .navigationDestination(isPresented: $quickActions.featureRequestsRequested) {
                FeatureRequestView()
            }
            #if DEBUG
            .navigationDestination(isPresented: $showsDebug) {
                DebugView().environmentObject(viewModel)
            }
            #endif
            .sheet(item: $activeSheet) { sheet in
                switch sheet {
                case .aboutApp:
                    AboutSincedSheet()
                case .aboutDeveloper:
                    DeveloperSheet()
                case .appIcon:
                    AppIconSheet(current: $appIcon)
                        .environmentObject(viewModel)
                }
            }
        }
    }

    /// The small print, kept quiet at the very bottom
    private var footer: some View {
        VStack(spacing: 8) {
            HStack(spacing: 6) {
                Button("About") { activeSheet = .aboutApp }
                Text("·").accessibilityHidden(true)
                Button("Privacy") {
                    Analytics.track("privacy_policy_opened")
                    openURL(Self.privacyPolicyURL)
                }
                Text("·").accessibilityHidden(true)
                Button("Support") {
                    Analytics.track("support_contact_tapped")
                    // No mail app set up → open the support page instead
                    openURL(Self.supportEmailURL) { accepted in
                        if !accepted { openURL(Self.supportPageURL) }
                    }
                }
                Text("·").accessibilityHidden(true)
                NavigationLink("Data") { PrivacyDataSettingsView() }
            }
            .font(.text(.note, weight: .medium))
            .foregroundStyle(Color.label)
            .buttonStyle(.plain)

            HStack(spacing: 4) {
                Text(AppVersion.label)
                    #if DEBUG
                    // Small print, full-size target
                    .padding(.vertical, 14)
                    .contentShape(Rectangle())
                    .onTapGesture(count: 5) { showsDebug = true }
                    .padding(.vertical, -14)
                    #endif
                Text("·").accessibilityHidden(true)
                Button("Made by Aditya Kolte") { activeSheet = .aboutDeveloper }
                    .buttonStyle(.plain)
                    .underline()
            }
            .font(.text(.tiny))
            .foregroundStyle(Color.connector)
        }
        .frame(maxWidth: .infinity)
    }
}

private enum SettingsSheet: Identifiable {
    case aboutApp
    case aboutDeveloper
    case appIcon

    var id: Int {
        switch self {
        case .aboutApp: return 0
        case .aboutDeveloper: return 1
        case .appIcon: return 2
        }
    }
}

/// A white group sitting in a grey tray, with its name on the tray's rim.
/// Without a name the rim is even all round. Rows bring their own padding.
struct SettingsTray<Content: View>: View {
    private let label: String?
    private let content: Content

    init(_ label: String? = nil, @ViewBuilder content: () -> Content) {
        self.label = label
        self.content = content()
    }

    private static var rim: CGFloat { Radius.large - Radius.inTray }

    var body: some View {
        let group = RoundedRectangle(cornerRadius: Radius.inTray, style: .continuous)
        VStack(alignment: .leading, spacing: 0) {
            if let label {
                Text(label)
                    .textCase(.uppercase)
                    // Read as words, not as capitals
                    .accessibilityLabel(label)
                    .font(.system(size: TextSize.tiny.rawValue, weight: .medium, design: .monospaced))
                    .foregroundStyle(Color.trayLabel)
                    // In line with the rows' icons
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                    .padding(.bottom, 11)
                    .accessibilityAddTraits(.isHeader)
            }
            VStack(spacing: 0) { content }
                .frame(maxWidth: .infinity)
                .background(Color.white)
                .clipShape(group)
        }
        .padding(Self.rim)
        .background(RoundedRectangle(cornerRadius: Radius.large, style: .continuous).fill(Color.tray))
    }
}

/// A tray whose rows are set in from its sides
struct SettingsCard<Content: View>: View {
    private let label: String?
    private let content: Content

    init(_ label: String? = nil, @ViewBuilder content: () -> Content) {
        self.label = label
        self.content = content()
    }

    var body: some View {
        SettingsTray(label) {
            VStack(spacing: 0) { content }.padding(.horizontal, 16)
        }
    }
}

/// The line between two rows: starts under the title, runs off the right edge
struct SettingsDivider: View {
    /// Past an icon by default; 0 for rows that are only text
    var inset: CGFloat = 34
    var body: some View {
        Hairline().padding(.leading, inset).padding(.trailing, -16)
    }
}

/// Icon, title, a quiet value and a chevron, in Allo
struct SettingsRow: View {
    let icon: String
    let title: String
    var value: String? = nil
    /// Shown small beside the value
    var appIcon: AppIconChoice? = nil
    /// Opens something outside Sinced: an arrow out instead of a chevron
    var leavesApp = false

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .font(.icon(.medium, weight: .medium))
                .foregroundStyle(Color.ink)
                .frame(width: 22)
                .accessibilityHidden(true)
            Text(title)
                .font(.text(.body, weight: .medium))
                .foregroundStyle(Color.ink)
            Spacer(minLength: 12)
            if let value {
                Text(value)
                    .font(.text(.body))
                    .foregroundStyle(Color.label)
                    .lineLimit(1)
                    .contentTransition(.numericText())
            }
            if let appIcon {
                AppIconImage(icon: appIcon)
                    .frame(width: 28, height: 28)
                    .accessibilityHidden(true)
            }
            Image(systemName: leavesApp ? "arrow.up.right" : "chevron.right")
                .font(.icon(.small, weight: .semibold))
                .foregroundStyle(Color.connector)
                .accessibilityHidden(true)
        }
        .frame(height: 56)
        .contentShape(Rectangle())
    }
}

/// A settings page's title: a small label, then a line in the home's voice
struct SettingsPageHeader: View {
    let label: String
    let line: Text
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.text(.heading, weight: .medium)).foregroundStyle(Color.label)
            line.font(.text(.sentence, weight: .medium)).foregroundStyle(Color.connector)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 6)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    /// The bold part of a header line
    static func bold(_ s: String) -> Text { Text(s).font(.text(.sentence, weight: .semibold)).foregroundColor(Color.ink) }
}

/// Rows dim a touch and shrink slightly under the finger
struct SettingsRowButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(configuration.isPressed ? 0.55 : 1)
            .scaleEffect(configuration.isPressed ? 0.985 : 1)
            .animation(.press, value: configuration.isPressed)
    }
}

private struct EditNameSheet: View {
    @Environment(\.dismiss) private var dismiss
    @State private var nameInput: String
    @FocusState private var isFocused: Bool

    let onSave: (String) -> Void

    init(currentName: String, onSave: @escaping (String) -> Void) {
        _nameInput = State(initialValue: currentName)
        self.onSave = onSave
    }

    private var trimmedName: String {
        nameInput.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 6) {
                Text("Your name")
                    .font(.scaledText(.sentence, weight: .semibold))
                    .foregroundColor(.primary)
                Text("Some reminders use it.")
                    .font(.scaledText(.note))
                    .foregroundColor(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }

            TextField("Your name", text: $nameInput)
                .font(.scaledText(.body))
                .textInputAutocapitalization(.words)
                .disableAutocorrection(true)
                .padding(.horizontal, 14)
                .frame(height: 48)
                .background(
                    RoundedRectangle(cornerRadius: Radius.small)
                        .fill(Color.fieldFill)
                )
                .focused($isFocused)
                .submitLabel(.done)
                .onSubmit(save)

            Button("Save", action: save)
                .buttonStyle(PrimaryButtonStyle())
                .disabled(trimmedName.isEmpty)
                .opacity(trimmedName.isEmpty ? 0.5 : 1)
                .animation(.enter, value: trimmedName.isEmpty)
        }
        .padding(.horizontal, 20)
        .padding(.top, 28)
        .padding(.bottom, 20)
        .sheetHeightPart()
        .frame(maxHeight: .infinity, alignment: .top)
        .fittedSheet(estimate: 240)
        .onAppear {
            isFocused = true
        }
    }

    private func save() {
        guard !trimmedName.isEmpty else { return }
        Haptics.saved()
        onSave(trimmedName)
        dismiss()
    }
}

private struct NotificationSettingsView: View {
    @EnvironmentObject private var viewModel: EventViewModel
    @ObservedObject private var notificationManager = NotificationManager.shared
    @State private var showingPermissionAlert = false
    @State private var showingNameEditor = false
    /// Events listed on this screen. Captured on appear so a row doesn't
    /// vanish the moment its toggle is switched off.
    @State private var listedEventIds: [UUID] = []

    private var eventsWithNotifications: [SinceEvent] {
        viewModel.events.filter { listedEventIds.contains($0.id) }
    }

    private var headerLine: Text {
        let on = notificationManager.notificationsEnabled
        let count = viewModel.events.filter { $0.reminderSettings.isEnabled }.count
        guard on else { return Text("Reminders are ") + SettingsPageHeader.bold("off") + Text(".") }
        if count == 0 { return Text("No counter is reminding you yet.") }
        return SettingsPageHeader.bold("\(count) \(count == 1 ? "counter" : "counters")") + Text(count == 1 ? " reminds you." : " remind you.")
    }

    var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            VStack(alignment: .leading, spacing: 16) {
                SettingsPageHeader(label: "Notifications", line: headerLine)
                    .padding(.bottom, 10)

                SettingsCard("All reminders") {
                    Toggle(isOn: Binding(
                        get: { notificationManager.notificationsEnabled },
                        set: handleGlobalNotificationsToggle
                    )) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text("Allow notifications").font(.text(.body, weight: .medium)).foregroundStyle(Color.ink)
                            Text("Off pauses reminders and big-day notes.").font(.text(.note)).foregroundStyle(Color.label)
                        }
                    }
                    .tint(.primaryGreen)
                    .padding(.vertical, 14)

                    if notificationManager.authorizationStatus == .denied {
                        SettingsDivider()
                        Button { notificationManager.openSettings() } label: {
                            SettingsRow(icon: "gear", title: "Turn on in iOS Settings")
                        }
                        .buttonStyle(SettingsRowButtonStyle())
                    }
                }

                SettingsCard("Counters with reminders") {
                    if eventsWithNotifications.isEmpty {
                        Text("None yet. Open a counter and tap “Remind me” to set one up.")
                            .font(.text(.body))
                            .foregroundStyle(Color.label)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.vertical, 18)
                    } else {
                        ForEach(Array(eventsWithNotifications.enumerated()), id: \.element.id) { i, event in
                            if i > 0 { SettingsDivider(inset: 48) }
                            Toggle(isOn: Binding(
                                get: { isReminderEnabled(for: event) },
                                set: { updateReminder(for: event, isEnabled: $0) }
                            )) {
                                HStack(spacing: 12) {
                                    EventThumbnail(event: PrivacyLock.shared.display(event), size: 36)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(PrivacyLock.shared.display(event).title).font(.text(.body, weight: .medium)).foregroundStyle(Color.ink).lineLimit(1)
                                        Text(reminderDescription(for: event)).font(.text(.note)).foregroundStyle(Color.label).lineLimit(1)
                                    }
                                }
                            }
                            .tint(.primaryGreen)
                            .padding(.vertical, 12)
                        }
                    }
                }

                SettingsCard("Reminders call you") {
                    Button { showingNameEditor = true } label: {
                        SettingsRow(icon: "person", title: "Your name", value: viewModel.userName.isEmpty ? "Add" : viewModel.userName)
                    }
                    .buttonStyle(SettingsRowButtonStyle())
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 130)
        }
        .background(GrainBackground().ignoresSafeArea())
        .onAppear {
            listedEventIds = viewModel.events
                .filter { $0.reminderSettings.isEnabled }
                .map(\.id)
        }
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .alert("Notifications are off", isPresented: $showingPermissionAlert) {
            Button("Open Settings") {
                notificationManager.openSettings()
            }
            Button("Cancel", role: .cancel) { }
        } message: {
            Text("To get reminders, turn on notifications for Sinced in Settings.")
        }
        .sheet(isPresented: $showingNameEditor) {
            EditNameSheet(currentName: viewModel.userName) { newName in
                viewModel.updateUserName(newName)
            }
        }
    }

    private func handleGlobalNotificationsToggle(_ isEnabled: Bool) {

        guard isEnabled else {
            notificationManager.setNotificationsEnabled(false)
            return
        }

        switch notificationManager.authorizationStatus {
        case .notDetermined:
            notificationManager.requestAuthorization { granted in
                if granted {
                    notificationManager.setNotificationsEnabled(true)
                }
            }
        case .denied:
            showingPermissionAlert = true
        case .authorized, .provisional, .ephemeral:
            notificationManager.setNotificationsEnabled(true)
        @unknown default:
            notificationManager.setNotificationsEnabled(true)
        }
    }

    private func isReminderEnabled(for event: SinceEvent) -> Bool {
        viewModel.events.first(where: { $0.id == event.id })?.reminderSettings.isEnabled ?? false
    }

    private func updateReminder(for event: SinceEvent, isEnabled: Bool) {
        guard let currentEvent = viewModel.events.first(where: { $0.id == event.id }) else { return }

        var updatedEvent = currentEvent
        updatedEvent.reminderSettings.isEnabled = isEnabled
        viewModel.updateEvent(updatedEvent)
    }

    private func reminderDescription(for event: SinceEvent) -> String {
        switch event.reminderSettings.reminderType {
        case .daily:
            let formatter = DateFormatter()
            formatter.timeStyle = .short
            return "Every day at \(formatter.string(from: event.reminderSettings.dailyReminderTime).lowercased())"
        case .weekly:
            let days = event.reminderSettings.weeklyDays
                .sorted { $0.rawValue < $1.rawValue }
                .map(\.shortName)
                .joined(separator: ", ")
            return "On \(days)"
        }
    }
}

#Preview {
    SettingsView()
        .environmentObject(EventViewModel())
}

