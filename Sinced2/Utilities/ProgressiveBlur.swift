//
//  ProgressiveBlur.swift
//  Sinced2
//
//  A blur that is strongest at one edge and fades to nothing at the other,
//  with no white tint, like the blur under iOS's own navigation bars. Uses
//  Core Animation's variable blur filter on a backdrop; if that isn't there,
//  it falls back to a material faded with a gradient.
//

import SwiftUI
import UIKit
import CoreImage.CIFilterBuiltins

struct ProgressiveBlur: View {
    /// Blur radius at the strong edge
    var radius: CGFloat = 14
    /// The strong edge. The opposite one is clear.
    var edge: Edge = .top

    var body: some View {
        if VariableBlurView.isSupported {
            VariableBlurRepresentable(radius: radius, edge: edge)
                .allowsHitTesting(false)
        } else {
            Rectangle().fill(.ultraThinMaterial)
                .mask(LinearGradient(colors: [.black, .clear], startPoint: edge.point, endPoint: edge.opposite.point))
                .allowsHitTesting(false)
        }
    }
}

private struct VariableBlurRepresentable: UIViewRepresentable {
    let radius: CGFloat
    let edge: Edge
    func makeUIView(context: Context) -> VariableBlurView { VariableBlurView(radius: radius, edge: edge) }
    func updateUIView(_ view: VariableBlurView, context: Context) {}
}

final class VariableBlurView: UIVisualEffectView {
    private static let filterClass: NSObject.Type? = NSClassFromString(String("retliFAC".reversed())) as? NSObject.Type
    static var isSupported: Bool { filterClass != nil }

    init(radius: CGFloat, edge: Edge) {
        super.init(effect: UIBlurEffect(style: .regular))
        guard let filterClass = Self.filterClass,
              let filter = filterClass.perform(NSSelectorFromString("filterWithType:"), with: "variableBlur")?.takeUnretainedValue() as? NSObject,
              let mask = Self.gradientMask(edge: edge) else { return }
        filter.setValue(radius, forKey: "inputRadius")
        filter.setValue(mask, forKey: "inputMaskImage")
        filter.setValue(true, forKey: "inputNormalizeEdges")
        subviews.first?.layer.setValue([filter], forKey: "filters")
        // Drop the material's tint and grain, keeping only the blur
        for view in subviews.dropFirst() { view.alpha = 0 }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        guard let window, let backdrop = subviews.first?.layer else { return }
        backdrop.setValue(window.screen.scale, forKey: "scale")
    }

    override func traitCollectionDidChange(_ previous: UITraitCollection?) {
        // Changing traits would otherwise restore the material's tint
    }

    private static func gradientMask(edge: Edge) -> CGImage? {
        let gradient = CIFilter.linearGradient()
        gradient.color0 = CIColor.black
        gradient.color1 = CIColor.clear
        // Core Image counts up from the bottom
        let from = edge.point, to = edge.opposite.point
        gradient.point0 = CGPoint(x: from.x * 100, y: (1 - from.y) * 100)
        gradient.point1 = CGPoint(x: to.x * 100, y: (1 - to.y) * 100)
        guard let image = gradient.outputImage?.cropped(to: CGRect(x: 0, y: 0, width: 100, height: 100)) else { return nil }
        return CIContext().createCGImage(image, from: image.extent)
    }
}

private extension Edge {
    var point: UnitPoint {
        switch self {
        case .top: .top
        case .bottom: .bottom
        case .leading: .leading
        case .trailing: .trailing
        }
    }
    var opposite: Edge {
        switch self {
        case .top: .bottom
        case .bottom: .top
        case .leading: .trailing
        case .trailing: .leading
        }
    }
}

// MARK: - Glass

extension View {
    /// Liquid Glass on iOS 26, a light material before it
    @ViewBuilder
    func glassCapsule(tint: Color? = nil) -> some View {
        if #available(iOS 26.0, *) {
            glassEffect(tint.map { Glass.regular.tint($0).interactive() } ?? Glass.regular.interactive(), in: Capsule())
        } else {
            background(Capsule().fill(.ultraThinMaterial))
        }
    }

    /// Sheets follow the screen's own corners
    func deviceCornerSheet() -> some View {
        presentationCornerRadius(DisplayCorners.radius > 0 ? DisplayCorners.radius : nil)
    }
}
