// Draws the Ivory & Cobalt app icon, Android adaptive icon, splash image and
// favicon from the brand spec (docs/CLAUDE_CODE_PROMPT_IVORY_COBALT_2026-12-06.md,
// section 2), using the bundled Fraunces display cut.
//
// Run from mobile/, into a folder outside the app:
//   swift scripts/make-brand-assets.swift assets/fonts/Fraunces72pt-SemiBold.ttf <output folder>
//
// It writes icon.png, adaptive-icon.png, splash-image.png and favicon.png,
// plus three "-preview" pictures of how a phone shows them. It never writes
// into assets/images itself. The four files there were copied from its
// output by hand after the previews were approved (decision 15, 2026-12-07).
// To change one, run this again, look at the result, then copy it over.
//
// The icon: a cobalt square with "L." in Fraunces Semibold, ivory, font size
// 62 percent of the side, letter spacing -0.02em, centred the way the design
// centres it (a line box of height 1em in the middle of the square).
import AppKit
import CoreText
import ImageIO

let args = CommandLine.arguments
guard args.count == 3 else {
  print("usage: swift make-brand-assets.swift <Fraunces72pt-SemiBold.ttf> <output folder>")
  exit(1)
}
let fontPath = args[1]
let outDir = args[2]
try? FileManager.default.createDirectory(atPath: outDir, withIntermediateDirectories: true)

// Colours are built in sRGB on purpose. CGColor(red:green:blue:alpha:) uses
// Generic RGB, which shifts every value when drawn into an sRGB bitmap.
let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!

func rgb(_ hex: UInt32, _ alpha: CGFloat = 1) -> CGColor {
  CGColor(
    colorSpace: sRGB,
    components: [
      CGFloat((hex >> 16) & 0xFF) / 255,
      CGFloat((hex >> 8) & 0xFF) / 255,
      CGFloat(hex & 0xFF) / 255,
      alpha,
    ])!
}
let cobalt = rgb(0x1746D1)
let ivory = rgb(0xF7F5EF)
let ink = rgb(0x111827)

let descriptors =
  CTFontManagerCreateFontDescriptorsFromURL(URL(fileURLWithPath: fontPath) as CFURL) as? [CTFontDescriptor] ?? []
guard let baseDescriptor = descriptors.first else {
  print("could not read the font at \(fontPath)")
  exit(1)
}

/// Fraunces at `size`, with stylistic set 1 (the plain h, m, n forms the design uses).
func fraunces(_ size: CGFloat) -> CTFont {
  let feature: [CFString: Any] = [kCTFontOpenTypeFeatureTag: "ss01", kCTFontOpenTypeFeatureValue: 1]
  let descriptor = CTFontDescriptorCreateCopyWithAttributes(
    baseDescriptor, [kCTFontFeatureSettingsAttribute: [feature]] as CFDictionary)
  return CTFontCreateWithFontDescriptor(descriptor, size, nil)
}

struct Run {
  let text: String
  let color: CGColor
}

func line(_ runs: [Run], size: CGFloat, spacingEm: CGFloat) -> CTLine {
  let font = fraunces(size)
  let out = NSMutableAttributedString()
  for run in runs {
    out.append(
      NSAttributedString(
        string: run.text,
        attributes: [
          NSAttributedString.Key(kCTFontAttributeName as String): font,
          NSAttributedString.Key(kCTForegroundColorAttributeName as String): run.color,
          NSAttributedString.Key(kCTKernAttributeName as String): size * spacingEm,
        ]))
  }
  return CTLineCreateWithAttributedString(out)
}

/// Renders into a bitmap and returns the image. An opaque canvas has no alpha
/// channel at all, which the iOS icon requires.
func canvas(_ width: Int, _ height: Int, opaque: Bool, _ draw: (CGContext) -> Void) -> CGImage {
  let alpha: CGImageAlphaInfo = opaque ? .noneSkipLast : .premultipliedLast
  let cg = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
    space: sRGB, bitmapInfo: alpha.rawValue)!
  cg.setAllowsAntialiasing(true)
  cg.setShouldSmoothFonts(false)
  draw(cg)
  return cg.makeImage()!
}

func save(_ image: CGImage, _ name: String) {
  let url = URL(fileURLWithPath: outDir).appendingPathComponent(name)
  let dest = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, image, nil)
  guard CGImageDestinationFinalize(dest) else {
    print("could not write \(url.path)")
    exit(1)
  }
  print("wrote \(url.path) (\(image.width)x\(image.height))")
}

/// Draws `runs` centred in `rect` the way CSS does with line-height 1: the
/// line box is 1em tall and centred, and the text's advance width is centred.
func drawCentred(_ cg: CGContext, _ runs: [Run], size: CGFloat, spacingEm: CGFloat, in rect: CGRect) {
  let l = line(runs, size: size, spacingEm: spacingEm)
  var ascent: CGFloat = 0
  var descent: CGFloat = 0
  var leading: CGFloat = 0
  let width = CGFloat(CTLineGetTypographicBounds(l, &ascent, &descent, &leading))
  // Baseline, measured up from the bottom of the rect (Core Graphics is y up).
  let lineBoxBottom = rect.midY - size / 2
  let baseline = lineBoxBottom + (size - (ascent + descent)) / 2 + descent
  cg.textPosition = CGPoint(x: rect.midX - width / 2, y: baseline)
  CTLineDraw(l, cg)
}

let monogram = [Run(text: "L.", color: ivory)]

// 1. iOS icon: full bleed, no alpha. iOS applies its own corner mask.
let side = 1024
let full = CGRect(x: 0, y: 0, width: side, height: side)
save(
  canvas(side, side, opaque: true) { cg in
    cg.setFillColor(cobalt)
    cg.fill(full)
    drawCentred(cg, monogram, size: CGFloat(side) * 0.62, spacingEm: -0.02, in: full)
  }, "icon.png")

// 2. The icon as drawn in the design: corner radius 22.5 percent of the side.
save(
  canvas(side, side, opaque: false) { cg in
    let r = CGFloat(side) * 0.225
    cg.addPath(CGPath(roundedRect: full, cornerWidth: r, cornerHeight: r, transform: nil))
    cg.setFillColor(cobalt)
    cg.fillPath()
    drawCentred(cg, monogram, size: CGFloat(side) * 0.62, spacingEm: -0.02, in: full)
  }, "icon-rounded-preview.png")

// 3. Android adaptive icon foreground: transparent, monogram inside the safe
//    zone (the middle two thirds). The background colour #1746D1 comes from
//    app.json. 0.62 of the visible two thirds keeps the same proportions.
let adaptiveSize = CGFloat(side) * 0.62 * (2.0 / 3.0)
save(
  canvas(side, side, opaque: false) { cg in
    drawCentred(cg, monogram, size: adaptiveSize, spacingEm: -0.02, in: full)
  }, "adaptive-icon.png")

// 4. How the adaptive icon looks under a round launcher mask.
save(
  canvas(side, side, opaque: false) { cg in
    let visible = full.insetBy(dx: CGFloat(side) / 6, dy: CGFloat(side) / 6)
    cg.addEllipse(in: visible)
    cg.clip()
    cg.setFillColor(cobalt)
    cg.fill(full)
    drawCentred(cg, monogram, size: adaptiveSize, spacingEm: -0.02, in: full)
  }, "adaptive-icon-round-preview.png")

// 5. Splash image: the wordmark, ink with a cobalt full stop, on transparent.
//    app.json shows it 200 points wide, so 1200 pixels is 6x. The wordmark is
//    drawn at 38 points (228 pixels), the same size as the in-app splash.
let wordmark = [Run(text: "Lovli", color: ink), Run(text: ".", color: cobalt)]
let splashRect = CGRect(x: 0, y: 0, width: 1200, height: 480)
save(
  canvas(1200, 480, opaque: false) { cg in
    drawCentred(cg, wordmark, size: 228, spacingEm: -0.01, in: splashRect)
  }, "splash-image.png")

// 6. The whole splash screen as it will look on a phone (1179 x 2556, 3x).
let phone = CGRect(x: 0, y: 0, width: 1179, height: 2556)
save(
  canvas(1179, 2556, opaque: true) { cg in
    cg.setFillColor(ivory)
    cg.fill(phone)
    drawCentred(cg, wordmark, size: 38 * 3, spacingEm: -0.01, in: phone)
  }, "splash-screen-preview.png")

// 7. Favicon: the rounded icon at 196.
let fav = CGRect(x: 0, y: 0, width: 196, height: 196)
save(
  canvas(196, 196, opaque: false) { cg in
    let r = 196 * 0.225
    cg.addPath(CGPath(roundedRect: fav, cornerWidth: r, cornerHeight: r, transform: nil))
    cg.setFillColor(cobalt)
    cg.fillPath()
    drawCentred(cg, monogram, size: 196 * 0.62, spacingEm: -0.02, in: fav)
  }, "favicon.png")
