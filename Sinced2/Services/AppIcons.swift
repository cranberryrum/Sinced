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
    /// In the carousel's order. It loops, so Classic sits right before Horizon.
    case horizon, ember, cloud, daisy, stripes, growthRings, pileUp, bloom, swirl, riso, hypno
    /// The green icon Sinced had up to 2.1
    case classic

    var id: String { rawValue }

    var name: String {
        switch self {
        case .horizon: "Horizon"
        case .ember: "Ember"
        case .cloud: "Cloud"
        case .daisy: "Daisy"
        case .stripes: "Stripes"
        case .growthRings: "Growth rings"
        case .pileUp: "Pile-up"
        case .bloom: "Bloom"
        case .swirl: "Swirl"
        case .riso: "Riso"
        case .hypno: "Hypno"
        case .classic: "Classic"
        }
    }

    /// What the icon's assets are called, after AppIcon- and IconPreview-
    private var asset: String {
        switch self {
        case .horizon: "Horizon"
        case .ember: "Ember"
        case .cloud: "Cloud"
        case .daisy: "Daisy"
        case .stripes: "Stripes"
        case .growthRings: "GrowthRings"
        case .pileUp: "PileUp"
        case .bloom: "Bloom"
        case .swirl: "Swirl"
        case .riso: "Riso"
        case .hypno: "Hypno"
        case .classic: "Classic"
        }
    }

    /// The icon Sinced installs with, kept in the plain AppIcon asset
    static let standard = AppIconChoice.horizon

    /// The asset iOS switches to. Nil is the icon the app came with.
    var alternateName: String? { self == .standard ? nil : "AppIcon-\(asset)" }

    var previewName: String { "IconPreview-\(asset)" }

    /// An icon that's no longer an alternate counts as the standard one, which is what iOS shows
    init(alternateName: String?) {
        self = Self.allCases.first { $0.alternateName == alternateName } ?? .standard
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
