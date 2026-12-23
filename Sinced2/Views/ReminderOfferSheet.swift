//
//  ReminderOfferSheet.swift
//  Sinced2
//
//  A one-time offer of a reminder for someone who has a counter but has
//  never been asked about notifications. Most people never open the
//  reminder controls on the event page, so iOS never asks them, and the
//  app can't remind them at all.
//
//  Shown once, ever, on a later visit rather than right after the first
//  counter is saved (that moment belongs to the widget nudge). iOS asks for
//  permission only after they pick "Every day" or "Once a week".
//
//  Rules, all of which must hold:
//  - Sinced first seen 20+ hours ago, and opened at least twice
//  - Notification permission never asked, and no counter has a reminder
//  - Never offered before
//  - Its turn, on a clear Home screen: one ask of any kind a week (see Asks)
//

import Combine
import SwiftUI
import UserNotifications

@MainActor
final class ReminderOffer: ObservableObject {
    static let shared = ReminderOffer()

    struct Offer: Identifiable {
        let id = UUID()
        let event: SinceEvent
    }

    @Published var offer: Offer?

    private static let minimumAge: TimeInterval = 20 * 3600
    private static let offeredKey = "reminderOffer.offered"
    private static let firstSeenKey = "supportPrompter.firstSeen"

    private var defaults: UserDefaults { .standard }

    private init() {}

    /// Shows the sheet if it's due and `mayAsk` still says yes
    func showIfDue(viewModel: EventViewModel, mayAsk: () -> Bool) async -> Bool {
        guard basicRulesHold(viewModel: viewModel) else { return false }
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        guard settings.authorizationStatus == .notDetermined, mayAsk(),
              let event = Self.counter(in: viewModel.events) else { return false }
        offer = Offer(event: event)
        return true
    }

    #if DEBUG
    func showDemo(viewModel: EventViewModel) {
        offer = Self.counter(in: viewModel.events).map(Offer.init)
    }
    #endif

    private func basicRulesHold(viewModel: EventViewModel) -> Bool {
        guard !defaults.bool(forKey: Self.offeredKey),
              ReviewPrompter.launchCount >= 2,
              let firstSeen = defaults.object(forKey: Self.firstSeenKey) as? Date,
              Date().timeIntervalSince(firstSeen) >= Self.minimumAge else { return false }
        let active = viewModel.events.filter { !$0.isArchived }
        return !active.isEmpty && !active.contains { $0.reminderSettings.isEnabled }
    }

    /// The counter to offer a reminder for: the first one on Home
    private static func counter(in events: [SinceEvent]) -> SinceEvent? {
        events.first { !$0.isArchived }
    }

    // MARK: - From the sheet

    enum Choice: String { case daily, weekly, notNow = "not_now" }

    /// The sheet appeared: it's offered once, ever
    func recordShown() {
        defaults.set(true, forKey: Self.offeredKey)
        AskBudget.shared.record(.reminderOffer)
        Analytics.track("reminder_offer_shown")
    }

    /// Turns the reminder on once iOS says yes. Calls back with whether it's on.
    func choose(_ choice: Choice, for event: SinceEvent, viewModel: EventViewModel, done: @escaping (Bool) -> Void) {
        Analytics.track("reminder_offer_answered", ["choice": choice.rawValue])
        guard choice != .notNow else { return done(false) }
        NotificationManager.shared.requestAuthorization { granted in
            guard granted else { return done(false) }
            // The latest version, in case it changed while the sheet was up
            var updated = viewModel.events.first { $0.id == event.id } ?? event
            updated.reminderSettings.isEnabled = true
            updated.reminderSettings.dailyHour = 9
            updated.reminderSettings.dailyMinute = 0
            if choice == .daily {
                updated.reminderSettings.reminderType = .daily
            } else {
                updated.reminderSettings.reminderType = .weekly
                let today = Calendar.current.component(.weekday, from: Date())
                updated.reminderSettings.weeklyDays = [Weekday(rawValue: today) ?? .monday]
            }
            viewModel.updateEvent(updated)
            Analytics.track("reminder_changed", event: updated, ["source": "reminder_offer"])
            done(true)
        }
    }
}

struct ReminderOfferSheet: View {
    let offer: ReminderOffer.Offer
    @EnvironmentObject private var viewModel: EventViewModel
    @Environment(\.dismiss) private var dismiss
    @State private var asking = false

    private var title: String { offer.event.publicTitle }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            (Text("Want a nudge for ")
                + Text(title).font(.text(.sentence, weight: .semibold)).foregroundColor(Color.ink)
                + Text("?"))
                .font(.text(.sentence, weight: .medium))
                .foregroundStyle(Color.connector)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.bottom, 10)
                .accessibilityAddTraits(.isHeader)

            Text("A short reminder now and then to check in on it. Change it or turn it off any time on the counter’s page.")
                .font(.text(.body))
                .foregroundStyle(Color.label)
                .lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.bottom, 24)

            HStack(spacing: 8) {
                choiceButton("Every day", detail: "at 9 am", choice: .daily)
                choiceButton("Once a week", detail: "on \(Date().formatted(.dateTime.weekday(.wide)))s", choice: .weekly)
            }
            .fixedSize(horizontal: false, vertical: true)
            .padding(.bottom, 16)

            Button {
                ReminderOffer.shared.choose(.notNow, for: offer.event, viewModel: viewModel) { _ in }
                dismiss()
            } label: {
                Text("Not now")
                    .font(.text(.body, weight: .semibold))
                    .foregroundStyle(Color.ink)
                    .frame(maxWidth: .infinity)
                    .frame(height: 52)
                    .background(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous).fill(Color.fieldFill))
            }
            .buttonStyle(PressableButtonStyle())
            .disabled(asking)
        }
        .padding(.horizontal, 20)
        .padding(.top, 32)
        .padding(.bottom, 8)
        .sheetHeightPart()
        .frame(maxHeight: .infinity, alignment: .top)
        .fittedSheet(estimate: 420)
        .presentationDragIndicator(.visible)
        .interactiveDismissDisabled(asking)
        .onAppear { ReminderOffer.shared.recordShown() }
    }

    private func choiceButton(_ label: String, detail: String, choice: ReminderOffer.Choice) -> some View {
        Button {
            asking = true
            ReminderOffer.shared.choose(choice, for: offer.event, viewModel: viewModel) { on in
                asking = false
                if on {
                    Haptics.saved()
                    ToastManager.shared.show("Reminder on", subtitle: "\(label) for \(title).",
                                             icon: "bell.fill", kind: .success)
                }
                dismiss()
            }
        } label: {
            VStack(alignment: .leading, spacing: 4) {
                Text(label)
                    .font(.text(.body, weight: .semibold))
                    .foregroundStyle(.white)
                Text(detail)
                    .font(.text(.note, weight: .medium))
                    .foregroundStyle(.white.opacity(0.75))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(16)
            .background(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous).fill(Color.primaryGreen))
        }
        .buttonStyle(PressableButtonStyle())
        .disabled(asking)
        .accessibilityLabel("\(label), \(detail)")
    }
}
