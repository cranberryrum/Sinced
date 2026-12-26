// Paints the app icon over the one in a Home Screen or share card screenshot, so a new icon doesn't need new screenshots.
// Run: swift swap-icon.swift <screenshot> <icon.png> <x> <y> <size>, in the screenshot's pixels from the top left.
import AppKit
import SwiftUI
import UniformTypeIdentifiers

let args = CommandLine.arguments
guard args.count == 6, let shot = NSImage(contentsOfFile: args[1])?.cgImage(forProposedRect: nil, context: nil, hints: nil),
      let icon = NSImage(contentsOfFile: args[2])?.cgImage(forProposedRect: nil, context: nil, hints: nil),
      let x = Double(args[3]), let y = Double(args[4]), let size = Double(args[5]) else { fatalError("usage: swap-icon.swift <screenshot> <icon> <x> <y> <size>") }
let space = shot.colorSpace ?? CGColorSpace(name: CGColorSpace.sRGB)!
let ctx = CGContext(data: nil, width: shot.width, height: shot.height, bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
ctx.interpolationQuality = .high
ctx.draw(shot, in: CGRect(x: 0, y: 0, width: shot.width, height: shot.height))
let box = CGRect(x: x, y: Double(shot.height) - y - size, width: size, height: size)
ctx.addPath(RoundedRectangle(cornerRadius: size * 0.25, style: .continuous).path(in: box).cgPath)
ctx.clip()
ctx.draw(icon, in: box)
let url = URL(fileURLWithPath: args[1])
let type: UTType = url.pathExtension == "png" ? .png : .jpeg
let out = CGImageDestinationCreateWithURL(url as CFURL, type.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(out, ctx.makeImage()!, [kCGImageDestinationLossyCompressionQuality: 0.92] as CFDictionary)
guard CGImageDestinationFinalize(out) else { fatalError("couldn't write \(args[1])") }
