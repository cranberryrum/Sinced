// Puts one icon into the app: from the repo root, swift design-explorations/app-icons/add_icon.swift <image.png|svg> <Name>
// Writes AppIcon-<Name> (1024, no transparency) and IconPreview-<Name> (the picker's thumbnail).
// Then add a case to AppIconChoice in Sinced2/Services/AppIcons.swift.
import AppKit
import UniformTypeIdentifiers

let args = CommandLine.arguments
guard args.count == 3, let image = NSImage(contentsOfFile: args[1]) else { fatalError("usage: add_icon.swift <image> <Name>") }
let assets = URL(fileURLWithPath: "Sinced2/Assets.xcassets")
guard FileManager.default.fileExists(atPath: assets.path) else { fatalError("run this from the repo root") }

func write(_ px: Int, _ type: UTType, _ folder: String, _ file: String, _ entry: String) throws {
    let space = CGColorSpace(name: CGColorSpace.sRGB)!
    let ctx = CGContext(data: nil, width: px, height: px, bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    ctx.interpolationQuality = .high
    NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
    image.draw(in: NSRect(x: 0, y: 0, width: px, height: px))
    let dir = assets.appending(path: folder)
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let dest = CGImageDestinationCreateWithURL(dir.appending(path: file) as CFURL, type.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(dest, ctx.makeImage()!, [kCGImageDestinationLossyCompressionQuality: 0.88] as CFDictionary)
    guard CGImageDestinationFinalize(dest) else { fatalError("couldn't write \(file)") }
    let json = "{\n  \"images\" : [\n    {\n      \"filename\" : \"\(file)\",\n      \(entry)\n    }\n  ],\n  \"info\" : {\n    \"author\" : \"xcode\",\n    \"version\" : 1\n  }\n}\n"
    try json.write(to: dir.appending(path: "Contents.json"), atomically: true, encoding: .utf8)
}
let name = args[2]
try write(1024, .png, "AppIcon-\(name).appiconset", "\(name).png", "\"idiom\" : \"universal\",\n      \"platform\" : \"ios\",\n      \"size\" : \"1024x1024\"")
try write(360, .jpeg, "IconPreview-\(name).imageset", "\(name).jpg", "\"idiom\" : \"universal\"")
