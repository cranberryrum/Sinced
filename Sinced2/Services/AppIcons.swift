//
//  AppIcons.swift
//  Sinced2
//
//  The icons people can choose for the app. Adding one takes a case here, a
//  drawing in AppIconArt.swift, and two assets: AppIcon-<Name> (1024 px) and
//  IconPreview-<Name> (the thumbnail, since iOS doesn't let an app read its own
//  icon files). design-explorations/app-icons/add_icon.swift writes the assets.
//

import UIKit

enum AppIconChoice: String, CaseIterable, Identifiable {
    /// The icon Sinced installs with
    case classic
    case growthRings, pileUp, bloom, swirl, riso, horizon, hypno

    var id: String { rawValue }

    var name: String {
        switch self {
        case .classic: "Classic"
        case .growthRings: "Growth rings"
        case .pileUp: "Pile-up"
        case .bloom: "Bloom"
        case .swirl: "Swirl"
        case .riso: "Riso"
        case .horizon: "Horizon"
        case .hypno: "Hypno"
        }
    }

    /// The asset iOS switches to. Nil is the icon the app came with.
    var alternateName: String? {
        switch self {
        case .classic: nil
        case .growthRings: "AppIcon-GrowthRings"
        case .pileUp: "AppIcon-PileUp"
        case .bloom: "AppIcon-Bloom"
        case .swirl: "AppIcon-Swirl"
        case .riso: "AppIcon-Riso"
        case .horizon: "AppIcon-Horizon"
        case .hypno: "AppIcon-Hypno"
        }
    }

    var previewName: String {
        alternateName?.replacingOccurrences(of: "AppIcon-", with: "IconPreview-") ?? "AppLogo"
    }

    /// An icon dropped in a later version counts as Classic, which is what iOS shows
    init(alternateName: String?) {
        self = Self.allCases.first { $0.alternateName == alternateName } ?? .classic
    }

    static var current: AppIconChoice {
        AppIconChoice(alternateName: UIApplication.shared.alternateIconName)
    }

    /// Switches the Home Screen icon. iOS shows its own message when it's done.
    func apply() async throws {
        try await UIApplication.shared.setAlternateIconName(alternateName)
        Analytics.track("app_icon_changed", ["icon": rawValue])
    }
}
