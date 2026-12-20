import AppKit
import ImageIO
import UniformTypeIdentifiers

// Draws the app icon: a white rugby ball, tilted, on the site's primary navy (#1f4e8c).
// Opaque, as the App Store requires. Run from this directory:
//   swiftc make-icon.swift -o /tmp/make-icon && /tmp/make-icon ClubRugby/Assets.xcassets/AppIcon.appiconset/AppIcon.png
let size = 1024.0
let navy = NSColor(srgbRed: 0x1F/255, green: 0x4E/255, blue: 0x8C/255, alpha: 1)
let ctx = CGContext(
  data: nil, width: Int(size), height: Int(size), bitsPerComponent: 8, bytesPerRow: 0,
  space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!

ctx.setFillColor(navy.cgColor)
ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))

ctx.translateBy(x: size / 2, y: size / 2)
ctx.rotate(by: .pi / 4)

// The ball: a long oval with pointed ends, made of two curves.
let w = 330.0, h = 205.0
func lens(_ w: Double, _ h: Double) -> CGPath {
  let p = CGMutablePath()
  p.move(to: CGPoint(x: -w, y: 0))
  p.addCurve(to: CGPoint(x: w, y: 0), control1: CGPoint(x: -w * 0.6, y: h * 1.33), control2: CGPoint(x: w * 0.6, y: h * 1.33))
  p.addCurve(to: CGPoint(x: -w, y: 0), control1: CGPoint(x: w * 0.6, y: -h * 1.33), control2: CGPoint(x: -w * 0.6, y: -h * 1.33))
  p.closeSubpath()
  return p
}
ctx.setFillColor(NSColor.white.cgColor)
ctx.addPath(lens(w, h))
ctx.fillPath()

// The panel seams, end to end, in navy.
ctx.setStrokeColor(navy.cgColor)
ctx.setLineCap(.round)
ctx.setLineWidth(14)
for sign in [1.0, -1.0] {
  let p = CGMutablePath()
  p.move(to: CGPoint(x: -w * 0.97, y: 0))
  p.addCurve(to: CGPoint(x: w * 0.97, y: 0), control1: CGPoint(x: -w * 0.5, y: sign * h * 0.75), control2: CGPoint(x: w * 0.5, y: sign * h * 0.75))
  ctx.addPath(p)
  ctx.strokePath()
}
let out = URL(fileURLWithPath: CommandLine.arguments[1])
let destination = CGImageDestinationCreateWithURL(out as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(destination, ctx.makeImage()!, nil)
CGImageDestinationFinalize(destination)
