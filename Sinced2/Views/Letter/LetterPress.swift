//
//  LetterPress.swift
//  Sinced2
//
//  Paper with things pressed into it. Artwork is drawn flat, turned into
//  heights, and lit by a light that moves (see LetterLight): raised edges
//  catch it, foil reflects it, and the pattern only shows where it falls.
//
//  Artwork uses one colour channel per job:
//    red    raised out of the paper
//    green  covered in foil
//    blue   the pattern that shows as the light passes over it
//
//  The shader is compiled on the phone when a letter is first opened, so
//  building the app doesn't need Xcode's separate Metal download.
//

import CoreGraphics
import Metal
import QuartzCore
import simd

/// How a surface takes the light
nonisolated struct PressStock: Equatable {
    var base: SIMD3<Float>
    /// How far the raised parts, and the pattern, stand out
    var relief: Float = 1
    var pattern: Float = 0.8
    /// How much of the pattern shows away from the light
    var patternAtRest: Float = 0.12
    /// The pattern's own shine
    var pearl: Float = 0.2
    var grain: Float = 1
    /// Wet shine, for wax
    var gloss: Float = 0
}

/// Artwork ready to be lit
nonisolated final class PressArt: @unchecked Sendable {
    let flat, near, wide: MTLTexture
    let scale: Float
    init(flat: MTLTexture, near: MTLTexture, wide: MTLTexture, scale: Float) {
        self.flat = flat
        self.near = near
        self.wide = wide
        self.scale = scale
    }
}

nonisolated final class LetterPress: @unchecked Sendable {
    /// Nil if the phone can't draw it, and the paper stays plain
    static let shared = LetterPress()

    let device: MTLDevice
    private let queue: MTLCommandQueue
    private let light, blur: MTLRenderPipelineState
    static let format = MTLPixelFormat.bgra8Unorm

    private struct Uniforms {
        var base: SIMD4<Float>
        var size: SIMD2<Float>
        var light: SIMD2<Float>
        /// relief, pattern, pattern at rest, pearl
        var press: SIMD4<Float>
        /// grain, gloss, pixels per point
        var finish: SIMD4<Float>
    }

    private init?() {
        guard let device = MTLCreateSystemDefaultDevice(),
              let queue = device.makeCommandQueue(),
              let library = try? device.makeLibrary(source: Self.source, options: nil) else { return nil }
        func pipeline(_ fragment: String, _ format: MTLPixelFormat) -> MTLRenderPipelineState? {
            let d = MTLRenderPipelineDescriptor()
            d.vertexFunction = library.makeFunction(name: "corners")
            d.fragmentFunction = library.makeFunction(name: fragment)
            d.colorAttachments[0].pixelFormat = format
            return try? device.makeRenderPipelineState(descriptor: d)
        }
        guard let light = pipeline("lit", Self.format), let blur = pipeline("soften", .rgba16Float) else { return nil }
        self.device = device
        self.queue = queue
        self.light = light
        self.blur = blur
    }

    /// `draw` gets a context measured in points from the top left
    func art(size: CGSize, scale: CGFloat, draw: (CGContext) -> Void) -> PressArt? {
        // The largest picture every phone can hold. Past it, the paper stays plain.
        guard size.width > 0, size.height > 0, max(size.width, size.height) * scale <= 8192 else { return nil }
        let w = Int((size.width * scale).rounded()), h = Int((size.height * scale).rounded())
        guard w > 0, h > 0, let space = CGColorSpace(name: CGColorSpace.sRGB),
              let context = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: space,
                                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        context.setFillColor(CGColor(srgbRed: 0, green: 0, blue: 0, alpha: 1))
        context.fill(CGRect(x: 0, y: 0, width: w, height: h))
        context.translateBy(x: 0, y: CGFloat(h))
        context.scaleBy(x: scale, y: -scale)
        draw(context)

        func texture(_ format: MTLPixelFormat, _ usage: MTLTextureUsage) -> MTLTexture? {
            let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: format, width: w, height: h, mipmapped: false)
            d.usage = usage
            return device.makeTexture(descriptor: d)
        }
        guard let data = context.data, let commands = queue.makeCommandBuffer(),
              let flat = texture(.rgba8Unorm, .shaderRead),
              let half = texture(.rgba16Float, [.shaderRead, .renderTarget]), let near = texture(.rgba16Float, [.shaderRead, .renderTarget]),
              let half2 = texture(.rgba16Float, [.shaderRead, .renderTarget]), let wide = texture(.rgba16Float, [.shaderRead, .renderTarget])
        else { return nil }
        flat.replace(region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0, withBytes: data, bytesPerRow: w * 4)
        for (middle, end, points) in [(half, near, 0.55), (half2, wide, 2.2)] {
            let spread = Float(points * scale)
            pass(commands, blur, from: [flat], to: middle, SIMD4(1 / Float(w), 0, spread, 0))
            pass(commands, blur, from: [middle], to: end, SIMD4(0, 1 / Float(h), spread, 0))
        }
        commands.commit()
        return PressArt(flat: flat, near: near, wide: wide, scale: Float(scale))
    }

    /// `light` runs from -1 to 1 each way, 0 with the phone held as it was
    func draw(_ art: PressArt, _ stock: PressStock, light position: SIMD2<Float>, to target: MTLTexture) {
        guard let commands = queue.makeCommandBuffer() else { return }
        encode(commands, art, stock, position, target)
        commands.commit()
        commands.waitUntilCompleted()
    }

    /// Shown together with the SwiftUI around it, so the paper never trails its own edges
    func drawInStep(_ art: PressArt, _ stock: PressStock, light position: SIMD2<Float>, to drawable: CAMetalDrawable) {
        guard let commands = queue.makeCommandBuffer() else { return }
        encode(commands, art, stock, position, drawable.texture)
        commands.commit()
        commands.waitUntilScheduled()
        drawable.present()
    }

    private func encode(_ commands: MTLCommandBuffer, _ art: PressArt, _ stock: PressStock, _ position: SIMD2<Float>, _ target: MTLTexture) {
        pass(commands, light, from: [art.flat, art.near, art.wide], to: target, Uniforms(
            base: SIMD4(stock.base, 1),
            size: SIMD2(Float(art.flat.width), Float(art.flat.height)),
            light: position,
            press: SIMD4(stock.relief, stock.pattern, stock.patternAtRest, stock.pearl),
            finish: SIMD4(stock.grain, stock.gloss, art.scale, 0)
        ))
    }

    private func pass<Value>(_ commands: MTLCommandBuffer, _ pipeline: MTLRenderPipelineState, from: [MTLTexture], to: MTLTexture, _ value: Value) {
        let d = MTLRenderPassDescriptor()
        d.colorAttachments[0].texture = to
        d.colorAttachments[0].loadAction = .dontCare
        d.colorAttachments[0].storeAction = .store
        guard let encoder = commands.makeRenderCommandEncoder(descriptor: d) else { return }
        encoder.setRenderPipelineState(pipeline)
        for (i, texture) in from.enumerated() { encoder.setFragmentTexture(texture, index: i) }
        withUnsafeBytes(of: value) { encoder.setFragmentBytes($0.baseAddress!, length: MemoryLayout<Value>.stride, index: 0) }
        encoder.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
        encoder.endEncoding()
    }

    private static let source = """
    #include <metal_stdlib>
    using namespace metal;

    struct Corner { float4 position [[position]]; float2 uv; };
    vertex Corner corners(uint i [[vertex_id]]) {
        float2 p = float2(i & 1, i >> 1);
        return { float4(p.x * 2 - 1, 1 - p.y * 2, 0, 1), p };
    }
    constexpr sampler smooth(filter::linear, address::clamp_to_edge);

    fragment half4 soften(Corner in [[stage_in]], texture2d<half> image [[texture(0)]], constant float4 &u [[buffer(0)]]) {
        half4 sum = 0; half total = 0;
        int reach = int(ceil(u.z * 2.6));
        for (int i = -reach; i <= reach; i++) {
            half w = exp(-0.5 * i * i / (u.z * u.z));
            sum += image.sample(smooth, in.uv + u.xy * i) * w;
            total += w;
        }
        return sum / total;
    }

    struct Uniforms { float4 base; float2 size; float2 light; float4 press; float4 finish; };

    float speck(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
    float cloud(float2 p) {
        float2 i = floor(p), f = fract(p);
        f = f * f * (3 - 2 * f);
        return mix(mix(speck(i), speck(i + float2(1, 0)), f.x), mix(speck(i + float2(0, 1)), speck(i + float2(1, 1)), f.x), f.y);
    }
    // Cotton: short soft fibres, a little longer one way than the other
    float cotton(float2 p) { return cloud(p * float2(1.1, 1.9)) * 0.6 + cloud(p.yx * float2(2.3, 1.3) + 40) * 0.4; }

    fragment half4 lit(Corner in [[stage_in]], constant Uniforms &u [[buffer(0)]],
                       texture2d<float> flatArt [[texture(0)]], texture2d<float> nearArt [[texture(1)]], texture2d<float> wideArt [[texture(2)]]) {
        float2 uv = in.uv, px = 1 / u.size, point = uv * u.size / u.finish.z;
        float2 tilt = u.light;

        // Where the light falls: a soft band that crosses the paper as it tilts
        float across = dot(uv - 0.5, float2(0.8, -0.6));
        float where = tilt.x * 0.75 - tilt.y * 0.75;
        float band = exp(-pow((across - where) / 0.3, 2.0));
        float shown = u.press.z + (1 - u.press.z) * band;

        // The slope of the paper here
        #define HEIGHT(at) (nearArt.sample(smooth, at).rgb * 0.55 + wideArt.sample(smooth, at).rgb * 1.5)
        float s = u.finish.z * 0.34;
        float2 dx = float2(px.x * s, 0), dy = float2(0, px.y * s);
        float3 hx = HEIGHT(uv + dx) - HEIGHT(uv - dx), hy = HEIGHT(uv + dy) - HEIGHT(uv - dy);
        float2 slope = float2(hx.r, hy.r) * u.press.x * 2.6 + float2(hx.b, hy.b) * u.press.y * shown * 2.6;
        float2 fibre = float2(cotton((point + float2(0.3, 0)) * 1.6) - cotton((point - float2(0.3, 0)) * 1.6),
                              cotton((point + float2(0, 0.3)) * 1.6) - cotton((point - float2(0, 0.3)) * 1.6));
        float3 flatHere = flatArt.sample(smooth, uv).rgb;
        slope += fibre * 0.16 * u.finish.x * (1 - flatHere.g);

        float3 n = normalize(float3(-slope, 1));
        float3 l = normalize(float3(-0.42 + tilt.x * 1.1, -0.62 + tilt.y * 1.1, 1.0));
        float lift = dot(n, l) - l.z;

        float3 colour = u.base.rgb;
        // Shade keeps the paper's own colour, so it never goes grey
        float3 deep = colour * colour * 0.55 + colour * 0.1;
        colour = lift < 0 ? mix(colour, deep, min(-lift * 1.5, 0.85)) : mix(colour, float3(1.0, 0.985, 0.95), min(lift * 1.05, 0.75));
        // The shadow a raised part drops beside itself
        float drop = wideArt.sample(smooth, uv + l.xy * px * u.finish.z * 3.2).r * (1 - flatHere.r);
        colour = mix(colour, deep, drop * 0.3 * min(u.press.x, 1.0));
        // Light spreading over the sheet, and the pattern's shine inside it
        colour += (band - 0.35) * 0.035;
        colour = mix(colour, mix(colour, float3(1, 0.97, 0.92), 0.55), flatHere.b * band * u.press.w);

        // Foil: a dark-to-bright reflection that slides with the tilt
        float slide = dot(uv, float2(1.15, -0.75)) * 0.9 + tilt.x * 1.1 - tilt.y * 1.1 + (n.x - n.y) * 0.12;
        float wave = 0.5 + 0.5 * sin(slide * 6.2832);
        float glint = pow(0.5 + 0.5 * sin(slide * 6.2832 * 1.7 + 0.9), 6.0);
        float3 foil = mix(float3(0.66, 0.31, 0.08), float3(0.96, 0.74, 0.47), smoothstep(0.0, 0.62, wave));
        foil = mix(foil, float3(1.0, 0.90, 0.68), max(smoothstep(0.62, 1.0, wave) * 0.85, glint * 0.8));
        foil += clamp(lift, -0.3, 0.3) * 0.3;
        colour = mix(colour, foil, flatHere.g);

        // Wax: a tight wet shine and a wide soft one
        if (u.finish.y > 0) {
            float3 h = normalize(l + float3(0, 0, 1));
            float facing = max(dot(n, h), 0.0);
            // The flat face would flash white all at once, so it only gets a little
            float curve = smoothstep(0.01, 0.12, 1 - n.z);
            colour += (pow(facing, 90.0) * mix(0.10, 0.75, curve) + pow(facing, 14.0) * 0.07) * u.finish.y;
        }
        return half4(half3(saturate(colour)), 1);
    }
    """
}
