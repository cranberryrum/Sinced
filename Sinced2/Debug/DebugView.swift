//
//  DebugView.swift
//  Sinced2
//
//  Five taps on the version number in Settings. Debug builds only (see DebugStates).
//

#if DEBUG
import SwiftUI
import UserNotifications

struct DebugView: View {
    @EnvironmentObject private var viewModel: EventViewModel
    @ObservedObject private var states = DebugStates.shared
    @ObservedObject private var jar = TipJar.shared
    @ObservedObject private var cloud = CloudSync.shared
    @ObservedObject private var updates = UpdateCheck.shared

    private var headerLine: Text {
        guard let at = states.changedAt else { return Text("Everything is ") + SettingsPageHeader.bold("real") + Text(".") }
        return Text("Pretending since ") + SettingsPageHeader.bold(at.formatted(date: .omitted, time: .shortened)) + Text(".")
    }

    var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            VStack(alignment: .leading, spacing: 16) {
                SettingsPageHeader(label: "Debug", line: headerLine)
                    .padding(.bottom, 10)

                SettingsCard("Back to normal") {
                    row("arrow.uturn.backward", "Put everything back") {
                        states.putBack(viewModel: viewModel)
                        ToastManager.shared.show("Back to normal", icon: "checkmark", kind: .success)
                    }
                    .disabled(states.changedAt == nil)
                    .opacity(states.changedAt == nil ? 0.4 : 1)
                }

                SettingsCard("Tips") {
                    pick("heart", "Tipped", TipJar.DebugTip.allCases, now: jar.debugTip, name: \.rawValue, set: states.setTip)
                    SettingsDivider()
                    pick("creditcard", "Payment", TipJar.DebugStore.allCases, now: jar.debugStore, name: \.rawValue, set: states.setStore)
                    SettingsDivider()
                    pick("hand.raised", "Don’t ask again", [false, true], now: SupportPrompter.shared.hasOptedOut,
                         name: { $0 ? "Tapped" : "Not tapped" }, set: states.setOptedOut)
                }

                SettingsCard("Pretend") {
                    pick("square.grid.2x2", "Counters", DebugStates.Counters.allCases, now: states.counters, name: \.rawValue) {
                        states.setCounters($0, viewModel: viewModel)
                    }
                    SettingsDivider()
                    pick("widget.small", "Widget", DebugStates.Widget.allCases, now: states.widget, name: \.rawValue, set: states.setWidget)
                    SettingsDivider()
                    pick("bell", "Notifications", [nil, .notDetermined, .denied, .authorized], now: states.permission,
                         name: { Self.name($0) }, set: states.setPermission)
                    SettingsDivider()
                    pick("icloud", "iCloud", [nil, .off, .noAccount, .syncing, .upToDate, .storageFull, .failed], now: cloud.debugStatus,
                         name: { Self.name($0) }, set: states.setCloud)
                    SettingsDivider()
                    pick("arrow.down.circle", "Update", UpdateCheck.Pretend.allCases, now: updates.pretend, name: \.rawValue, set: states.setUpdate)
                }

                SettingsCard("Start over") {
                    row("sparkles", "As a new person") { states.startAsNew(viewModel: viewModel) }
                    SettingsDivider()
                    row("clock.arrow.circlepath", "Make asks due next open") {
                        states.makeAsksDue()
                        ToastManager.shared.show("Asks are due", subtitle: "Leave Sinced and come back.", icon: "checkmark", kind: .success)
                    }
                    SettingsDivider()
                    row("lightbulb", "Clear votes and sent ideas") {
                        states.clearIdeas()
                        ToastManager.shared.show("Votes and ideas cleared", icon: "checkmark", kind: .success)
                    }
                }

                SettingsCard("Show now") {
                    row("sparkles.rectangle.stack", "What’s new", action: states.showWhatsNew)
                    SettingsDivider()
                    row("envelope", "Tip letter, sealed", action: states.showLetter)
                    SettingsDivider()
                    Menu {
                        Button("After a milestone") { states.showTipAsk(.milestone, viewModel: viewModel) }
                        Button("After a goal") { states.showTipAsk(.goal, viewModel: viewModel) }
                        Button("After sharing a card") { states.showTipAsk(.share, viewModel: viewModel) }
                        Button("A week with a widget") { states.showTipAsk(.widget, viewModel: viewModel) }
                        Button("After a new icon") { states.showTipAsk(.icon, viewModel: viewModel) }
                    } label: {
                        SettingsRow(icon: "cup.and.saucer", title: "Tip sheet")
                    }
                    SettingsDivider()
                    Group {
                        row("flag", "Milestone") { states.celebrate(goal: false, viewModel: viewModel) }
                        SettingsDivider()
                        row("target", "Goal reached") { states.celebrate(goal: true, viewModel: viewModel) }
                        SettingsDivider()
                        row("bell.badge", "Reminder offer") { states.showReminderOffer(viewModel: viewModel) }
                        SettingsDivider()
                        row("rectangle.on.rectangle", "Widget card", action: states.showWidgetCard)
                    }
                    // These need a counter to be about
                    .disabled(viewModel.events.isEmpty)
                    .opacity(viewModel.events.isEmpty ? 0.4 : 1)
                    SettingsDivider()
                    row("questionmark.circle", "Widget guide", action: states.showWidgetGuide)
                    SettingsDivider()
                    row("star", "App Store rating", action: states.showReview)
                }

                Text("Pretend counters are kept apart from yours, your widgets and iCloud. Quitting Sinced brings yours back. Tips and asks stay as set until you put everything back. Usage data is off until you quit.")
                    .font(.text(.note))
                    .foregroundStyle(Color.label)
                    .padding(.horizontal, 6)
            }
            .buttonStyle(SettingsRowButtonStyle())
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 130)
        }
        .background(GrainBackground().ignoresSafeArea())
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { Analytics.isMuted = true }
    }

    // MARK: Rows

    private func row(_ icon: String, _ title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) { SettingsRow(icon: icon, title: title) }
    }

    private func pick<T: Hashable>(_ icon: String, _ title: String, _ options: [T], now: T,
                                   name: @escaping (T) -> String, set: @escaping (T) -> Void) -> some View {
        Menu {
            Picker(title, selection: Binding(get: { now }, set: { set($0) })) {
                ForEach(options, id: \.self) { Text(name($0)).tag($0) }
            }
        } label: {
            SettingsRow(icon: icon, title: title, value: name(now))
        }
    }

    private static func name(_ status: UNAuthorizationStatus?) -> String {
        switch status {
        case nil: return "Real"
        case .notDetermined: return "Never asked"
        case .denied: return "Refused"
        default: return "Allowed"
        }
    }

    private static func name(_ status: CloudSync.Status?) -> String {
        switch status {
        case nil: return "Real"
        case .off: return "Off"
        case .noAccount: return "Not signed in"
        case .syncing: return "Syncing"
        case .upToDate: return "Up to date"
        case .storageFull: return "Full"
        case .failed: return "Can’t reach it"
        }
    }
}
#endif
