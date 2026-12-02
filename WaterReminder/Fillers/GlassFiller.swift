import SwiftUI

/// The default filler: a tumbler with wobbly water, rising bubbles and a little
/// slosh every time a glass is added.
struct GlassFiller: Filler {
    var progress: Double

    // Things worth playing with 👇
    private let waveHeight = 7.0     // how wavy the surface is
    private let waveSpeed = 1.8      // how fast the waves move
    private let sloshBoost = 2.5     // extra waviness right after a tap
    private let bubbleCount = 9

    @State private var lastSlosh = Date.distantPast

    init(progress: Double) {
        self.progress = progress
    }

    var body: some View {
        TimelineView(.animation) { timeline in
            let t = timeline.date.timeIntervalSinceReferenceDate
            let sinceSlosh = timeline.date.timeIntervalSince(lastSlosh)
            let slosh = 1 + sloshBoost * exp(-max(sinceSlosh, 0) * 2.5)
            let level = progress * 0.9 // leave a little room at the top of the glass

            ZStack {
                // Water (two waves on top of each other for depth), clipped to the glass.
                ZStack {
                    WaveShape(level: level, phase: t * waveSpeed + 1.4, amplitude: waveHeight * 1.2 * slosh)
                        .fill(Theme.water.opacity(0.35))
                    WaveShape(level: level, phase: t * waveSpeed * 1.3, amplitude: waveHeight * slosh)
                        .fill(LinearGradient(colors: [Theme.water, Theme.waterDeep],
                                             startPoint: .top, endPoint: .bottom))
                    bubbles(time: t)
                        .mask(WaveShape(level: level, phase: t * waveSpeed * 1.3, amplitude: waveHeight * slosh))
                }
                .clipShape(GlassShape())

                // Shine on the left side of the glass.
                GlassShine()
                    .fill(Color.white.opacity(0.55))

                // Outline (open at the top).
                GlassShape(closed: false)
                    .stroke(Theme.line, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
            }
        }
        .aspectRatio(0.74, contentMode: .fit)
        .onChange(of: progress) { lastSlosh = .now }
    }

    private func bubbles(time t: Double) -> some View {
        Canvas { context, size in
            for i in 0..<bubbleCount {
                let seed = Double(i) * 0.6180339  // spreads bubbles out evenly
                let x = 0.22 + (seed.truncatingRemainder(dividingBy: 1)) * 0.56
                let speed = 0.10 + Double(i % 3) * 0.05
                let rise = (t * speed + seed).truncatingRemainder(dividingBy: 1)
                let wobble = sin(t * 2 + seed * 10) * 4
                let r = 3.0 + Double(i % 3) * 2
                let center = CGPoint(x: size.width * x + wobble, y: size.height * (1 - rise))
                let rect = CGRect(x: center.x - r, y: center.y - r, width: r * 2, height: r * 2)
                context.fill(Path(ellipseIn: rect), with: .color(.white.opacity(0.35)))
            }
        }
    }
}

/// A wavy water surface. Only `level` animates, so the waves keep moving smoothly
/// while the level springs up.
struct WaveShape: Shape {
    var level: Double      // 0...1, how high the water is
    var phase: Double      // moves the wave sideways over time
    var amplitude: Double  // wave height in points

    var animatableData: Double {
        get { level }
        set { level = newValue }
    }

    func path(in rect: CGRect) -> Path {
        var path = Path()
        guard level > 0 else { return path }

        let amp = amplitude * min(1, level * 6) // calm waves when almost empty
        let surface = rect.maxY - rect.height * CGFloat(level)

        path.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        for x in stride(from: rect.minX, through: rect.maxX + 2, by: 2) {
            let relative = Double((x - rect.minX) / rect.width)
            let y = surface + CGFloat(sin(relative * .pi * 2.4 + phase) * amp)
            path.addLine(to: CGPoint(x: x, y: y))
        }
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        path.closeSubpath()
        return path
    }
}

/// A tumbler: wide at the top, a bit narrower at the bottom, with rounded bottom corners.
struct GlassShape: Shape {
    var closed = true

    func path(in rect: CGRect) -> Path {
        let taper = rect.width * 0.13
        let radius = rect.width * 0.10
        let topLeft = CGPoint(x: rect.minX, y: rect.minY)
        let topRight = CGPoint(x: rect.maxX, y: rect.minY)
        let bottomLeft = CGPoint(x: rect.minX + taper, y: rect.maxY)
        let bottomRight = CGPoint(x: rect.maxX - taper, y: rect.maxY)

        var path = Path()
        path.move(to: topLeft)
        path.addArc(tangent1End: bottomLeft, tangent2End: bottomRight, radius: radius)
        path.addArc(tangent1End: bottomRight, tangent2End: topRight, radius: radius)
        path.addLine(to: topRight)
        if closed { path.closeSubpath() }
        return path
    }
}

/// A thin highlight that follows the left wall of the glass.
private struct GlassShine: Shape {
    func path(in rect: CGRect) -> Path {
        let taper = rect.width * 0.13
        let top = CGPoint(x: rect.minX + rect.width * 0.09, y: rect.minY + rect.height * 0.08)
        let bottom = CGPoint(x: rect.minX + taper + rect.width * 0.07, y: rect.maxY - rect.height * 0.22)
        let width = rect.width * 0.035

        var path = Path()
        path.move(to: top)
        path.addLine(to: bottom)
        return path.strokedPath(StrokeStyle(lineWidth: width, lineCap: .round))
    }
}

#Preview {
    VStack(spacing: 30) {
        GlassFiller(progress: 0.6).frame(height: 300)
        GlassFiller(progress: 1).frame(height: 150)
    }
    .padding()
}
