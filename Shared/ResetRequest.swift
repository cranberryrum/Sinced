//
//  ResetRequest.swift
//  Shared by the app and the widget extension
//
//  A widget's reset button opens the app on the reset card instead of
//  resetting there and then: widgets can't ask, and most one-tap resets were
//  slips. The button's intent runs in the app and leaves the counter here.
//

import Foundation
import Combine

@MainActor
final class ResetRequest: ObservableObject {
    static let shared = ResetRequest()

    /// Waits until Home is up, so a tap that launches the app cold isn't lost
    @Published var eventID: UUID?

    private init() {}
}
