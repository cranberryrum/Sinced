//
//  PressView.swift
//  Sinced2
//
//  A piece of pressed paper in SwiftUI. See LetterPress.
//

import SwiftUI
import UIKit

struct PressView: UIViewRepresentable {
    /// Nil until it's been made, or if this phone can't: then it's plain paper
    let art: PressArt?
    let stock: PressStock
    let light: SIMD2<Float>
    /// Off while it's out of sight, to save the work
    var isShown = true

    func makeUIView(context: Context) -> Surface { Surface() }

    func updateUIView(_ view: Surface, context: Context) {
        view.show(art, stock, light, isShown: isShown)
    }

    final class Surface: UIView {
        override class var layerClass: AnyClass { CAMetalLayer.self }
        private var metal: CAMetalLayer { layer as! CAMetalLayer }
        private var drawn: (art: ObjectIdentifier, light: SIMD2<Float>)?

        override init(frame: CGRect) {
            super.init(frame: frame)
            isUserInteractionEnabled = false
            metal.device = LetterPress.shared?.device
            metal.pixelFormat = LetterPress.format
            metal.colorspace = CGColorSpace(name: CGColorSpace.sRGB)
            metal.framebufferOnly = true
            metal.presentsWithTransaction = true
            // Never hold up the screen waiting for a free buffer
            metal.allowsNextDrawableTimeout = true
        }

        required init?(coder: NSCoder) { fatalError("Not used from a storyboard") }

        func show(_ art: PressArt?, _ stock: PressStock, _ light: SIMD2<Float>, isShown: Bool) {
            backgroundColor = UIColor(red: CGFloat(stock.base.x), green: CGFloat(stock.base.y), blue: CGFloat(stock.base.z), alpha: 1)
            guard isShown, let art, let press = LetterPress.shared else { return }
            // A change too small to see isn't worth a redraw
            if let drawn, drawn.art == ObjectIdentifier(art), abs(drawn.light.x - light.x) + abs(drawn.light.y - light.y) < 0.002 { return }
            metal.drawableSize = CGSize(width: art.flat.width, height: art.flat.height)
            guard let drawable = metal.nextDrawable() else { return }
            press.drawInStep(art, stock, light: light, to: drawable)
            drawn = (ObjectIdentifier(art), light)
        }
    }
}

/// Everything in the envelope, pressed ahead of time off the main thread
nonisolated struct LetterPieces {
    var front, pocket, flap, lining, letter, seal: PressArt?

    /// The envelope and seal, then the letter, whose height depends on its words
    static func envelope(_ size: CGSize, flap: CGFloat, name: String, scale: CGFloat) async -> LetterPieces {
        await Task.detached(priority: .userInitiated) {
            guard let press = LetterPress.shared else { return LetterPieces() }
            let top = CGSize(width: size.width, height: flap)
            return LetterPieces(
                front: press.art(size: size, scale: scale) { LetterArt.front($0, size: size, name: name) },
                pocket: press.art(size: size, scale: scale) { LetterArt.pocketFold($0, size: size, flap: flap) },
                flap: press.art(size: top, scale: scale) { LetterArt.sheet($0, LetterArt.flap(in: top), size: top) },
                lining: press.art(size: size, scale: scale) { LetterArt.pattern($0, size: size, step: 30) },
                seal: press.art(size: CGSize(width: 84, height: 84), scale: scale) { LetterArt.seal($0, size: CGSize(width: 84, height: 84)) }
            )
        }.value
    }

    static func letter(_ size: CGSize, scale: CGFloat) async -> PressArt? {
        await Task.detached(priority: .userInitiated) {
            LetterPress.shared?.art(size: size, scale: scale) { LetterArt.letter($0, size: size) }
        }.value
    }
}
