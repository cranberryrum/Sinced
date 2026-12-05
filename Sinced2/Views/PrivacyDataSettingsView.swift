//
//  PrivacyDataSettingsView.swift
//  Sinced2
//
//  Settings → Privacy & data: anonymous usage data (on unless turned off)
//  and sharing event names (off unless turned on).
//

import SwiftUI

struct PrivacyDataSettingsView: View {
    @Environment(\.openURL) private var openURL
    @State private var usageOn = Analytics.isEnabled
    @State private var namesOn = Analytics.sharesEventNames

    private var headerLine: Text {
        usageOn
            ? Text("Anonymous usage data is ") + SettingsPageHeader.bold("on") + Text(".")
            : Text("Nothing is sent. Usage data is ") + SettingsPageHeader.bold("off") + Text(".")
    }

    var body: some View {
        ScrollView(.vertical, showsIndicators: false) {
            VStack(alignment: .leading, spacing: 12) {
                SettingsPageHeader(label: "Privacy & data", line: headerLine)
                    .padding(.bottom, 10)

                SettingsCard {
                    Toggle(isOn: $usageOn) {
                        label("Share anonymous usage data",
                              "Which features get used, what kind of counters people keep (like “quitting a habit”), and the country you’re in. No names, no account.")
                    }
                    .tint(.primaryGreen)
                    .padding(.vertical, 14)

                    DashedRule()

                    Toggle(isOn: $namesOn) {
                        label("Also share counter names",
                              "Helps me see what Sinced is really used for. Names are sent without anything that identifies you, and never shown to anyone else.")
                    }
                    .tint(.primaryGreen)
                    .padding(.vertical, 14)
                    .disabled(!usageOn)
                    .opacity(usageOn ? 1 : 0.45)
                }

                Text("Your counters, notes and photos stay on your iPhone and your own iCloud. Turning usage data off stops anything from being sent.")
                    .font(.allo(14))
                    .foregroundStyle(CardText.label)
                    .padding(.horizontal, 6)
                    .padding(.top, 4)

                Button {
                    openURL(URL(string: "https://adityakolte.com/sinced/privacy")!)
                } label: {
                    Text("Read the privacy policy")
                        .font(.allo(14, weight: .medium))
                        .foregroundStyle(CardText.word)
                        .underline()
                }
                .buttonStyle(.plain)
                .padding(.horizontal, 6)
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 130)
        }
        .background(GrainBackground().ignoresSafeArea())
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: usageOn) { _, on in
            if on {
                Analytics.isEnabled = true
                Analytics.track("usage_data_turned_on")
            } else {
                // The last thing sent: that it was turned off. Then nothing.
                Analytics.track("usage_data_turned_off")
                Analytics.flush { Analytics.isEnabled = false }
                namesOn = false
            }
        }
        .onChange(of: namesOn) { _, on in
            Analytics.sharesEventNames = on
            Analytics.track(on ? "event_names_sharing_on" : "event_names_sharing_off")
        }
    }

    private func label(_ title: String, _ detail: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.allo(16, weight: .medium)).foregroundStyle(CardText.word)
            Text(detail).font(.allo(13)).foregroundStyle(CardText.label)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}
