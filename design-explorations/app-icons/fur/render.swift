// swift render.swift <outDir> <size> <samples> [variant...]
// Writes <name>.png (the icon) and <name>-bare.png (no pupils: the app draws those,
// so they can look around). The app's files use size 1024 and 48 samples. Then
// add_icon.swift makes the assets, and the bare one becomes IconArt-<name> at 540.
import Metal
import Foundation
import CoreGraphics
import ImageIO

struct Params { var variant: Int32, size: Int32, sample: Int32, pupils: Int32, decals: Int32, a: Int32 = 0, b: Int32 = 0, c: Int32 = 0 }
struct Decal { var at: SIMD4<Float>, shape: SIMD4<Float> }

let args = CommandLine.arguments
let here = URL(fileURLWithPath: args[0]).deletingLastPathComponent()
let out = URL(fileURLWithPath: args[1]), size = Int(args[2])!, samples = Int(args[3])!
let names = ["Ember", "Cloud", "Daisy", "Stripes"]
let variants = args.count > 4 ? args[4...].map { Int($0)! } : Array(0..<4)

// x, y, radius, 0 flower / 1 dot | hue, turn
let flowers: [(Float, Float, Float, Float, Float, Float)] = [
    (-0.30, 0.42, 0.19, 0, 0, 0.3), (0.40, 0.40, 0.14, 0, 3, 0.9), (0.08, 0.52, 0.055, 1, 4, 0),
    (-0.52, 0.02, 0.13, 0, 4, 0.1), (0.62, 0.02, 0.12, 0, 2, 0.5), (0.05, -0.36, 0.13, 0, 1, 0.8),
    (-0.38, -0.30, 0.05, 1, 3, 0), (0.44, -0.30, 0.05, 1, 5, 0), (-0.50, 0.66, 0.07, 1, 1, 0), (0.55, 0.66, 0.09, 0, 5, 0.2),
    (-0.38, -0.62, 0.10, 0, 5, 0.4), (0.42, -0.62, 0.10, 0, 0, 0.0), (0.02, -0.80, 0.14, 0, 2, 0.6),
    (-0.66, -0.86, 0.09, 0, 1, 0.2), (0.70, -0.88, 0.10, 0, 4, 0.7)
]
// x, y, size | stretch
let clouds: [(Float, Float, Float, Float)] = [
    (0.36, 0.52, 0.19, 1), (-0.46, 0.33, 0.17, 1), (-0.02, 0.70, 0.13, 1), (0.66, 0.00, 0.20, 1), (-0.70, -0.16, 0.19, 1),
    (-0.42, -0.66, 0.26, 1), (0.48, -0.70, 0.25, 1), (-0.28, -0.32, 0.10, 1), (0.36, -0.28, 0.09, 1)
]
let decalSets: [[Decal]] = [
    [], clouds.map { Decal(at: .init($0.0, $0.1, $0.2, 0), shape: .init(0, $0.3, 0, 0)) },
    flowers.map { Decal(at: .init($0.0, $0.1, $0.2, $0.3), shape: .init($0.4, $0.5, 0, 0)) }, []
]

let device = MTLCreateSystemDefaultDevice()!, queue = device.makeCommandQueue()!
let library = try device.makeLibrary(source: String(contentsOf: here.appendingPathComponent("fur.metal"), encoding: .utf8), options: nil)
let probe = try device.makeComputePipelineState(function: library.makeFunction(name: "probe")!)
let render = try device.makeComputePipelineState(function: library.makeFunction(name: "render")!)

for v in variants {
    let decals = decalSets[v]
    let decalBuffer = device.makeBuffer(bytes: decals + [Decal(at: .zero, shape: .zero)], length: (decals.count + 1) * MemoryLayout<Decal>.stride)!
    for pupils in [1, 0] {
        let spots = device.makeBuffer(length: (decals.count + 2) * 32)!
        let acc = device.makeBuffer(length: size * size * 16, options: .storageModeShared)!
        var p = Params(variant: Int32(v), size: Int32(size), sample: 0, pupils: Int32(pupils), decals: Int32(decals.count))
        for s in -1..<samples {
            let cb = queue.makeCommandBuffer()!, e = cb.makeComputeCommandEncoder()!
            p.sample = Int32(max(s, 0))
            e.setBytes(&p, length: MemoryLayout<Params>.stride, index: 0)
            e.setBuffer(decalBuffer, offset: 0, index: 1); e.setBuffer(spots, offset: 0, index: 2); e.setBuffer(acc, offset: 0, index: 3)
            if s < 0 {
                e.setComputePipelineState(probe)
                e.dispatchThreads(MTLSize(width: decals.count + 2, height: 1, depth: 1), threadsPerThreadgroup: MTLSize(width: 1, height: 1, depth: 1))
            } else {
                e.setComputePipelineState(render)
                e.dispatchThreads(MTLSize(width: size, height: size, depth: 1), threadsPerThreadgroup: MTLSize(width: 16, height: 16, depth: 1))
            }
            e.endEncoding(); cb.commit(); cb.waitUntilCompleted()
            if let error = cb.error { fatalError("\(error)") }
        }
        let px = acc.contents().bindMemory(to: SIMD4<Float>.self, capacity: size * size)
        var bytes = [UInt8](repeating: 255, count: size * size * 4)
        for i in 0..<size * size {
            let c = px[i] / px[i].w
            for k in 0..<3 {
                // Straight up to 0.8, then a soft shoulder so whites keep their fluff
                let x = c[k], y = x < 0.7 ? x : 0.7 + 0.3 * (1 - exp(-(x - 0.7) / 0.3))
                bytes[i * 4 + k] = UInt8(max(0, min(255, pow(y, 1 / 2.2) * 255 + 0.5)))
            }
        }
        let context = CGContext(data: &bytes, width: size, height: size, bitsPerComponent: 8, bytesPerRow: size * 4,
                                space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        let url = out.appendingPathComponent(names[v] + (pupils == 1 ? "" : "-bare") + ".png")
        let dest = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil)!
        CGImageDestinationAddImage(dest, context.makeImage()!, nil); CGImageDestinationFinalize(dest)
        if pupils == 1 { print(names[v], spots.contents().load(as: SIMD4<Float>.self)) }
    }
}
