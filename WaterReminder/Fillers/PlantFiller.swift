import SwiftUI

/// The second filler: a little plant that grows a leaf at a time and flowers at your goal.
/// It is deliberately simple, so it's a good one to copy when making your own.
struct PlantFiller: Filler {
    var progress: Double

    /// Where along the stem each leaf sits (0 = bottom, 1 = top). Add more for a bushier plant.
    private let leafSpots: [Double] = [0.14, 0.30, 0.46, 0.62, 0.78, 0.90]

    init(progress: Double) {
        self.progress = progress
    }

    var body: some View {
        TimelineView(.animation) { timeline in
            let t = timeline.date.timeIntervalSinceReferenceDate
            let sway = sin(t * 1.3) * 2.0 // degrees of gentle wiggle

            GeometryReader { geo in
                let size = geo.size
                let base = CGPoint(x: size.width / 2, y: size.height * 0.72)
                let stemLength = size.height * 0.62

                ZStack {
                    // Stem, leaves and flower sway together around the base of the stem.
                    ZStack {
                        StemShape(growth: progress, base: base, length: stemLength)
                            .stroke(Theme.stem, style: StrokeStyle(lineWidth: 6, lineCap: .round))

                        ForEach(Array(leafSpots.enumerated()), id: \.offset) { index, spot in
                            leaf(at: spot, index: index, base: base, length: stemLength)
                        }

                        Flower()
                            .frame(width: 64, height: 64)
                            .scaleEffect(progress >= 1 ? 1 : 0.01)
                            .rotationEffect(.degrees(progress >= 1 ? 0 : -90))
                            .position(StemShape.point(at: 1, base: base, length: stemLength))
                    }
                    .rotationEffect(.degrees(sway), anchor: UnitPoint(x: 0.5, y: 0.72))

                    Pot()
                        .frame(width: size.width * 0.5, height: size.height * 0.28)
                        .position(x: size.width / 2, y: size.height * 0.86)
                }
            }
        }
        .aspectRatio(0.8, contentMode: .fit)
    }

    private func leaf(at spot: Double, index: Int, base: CGPoint, length: CGFloat) -> some View {
        let onRight = index.isMultiple(of: 2)
        // Each leaf pops in once the stem has grown past it.
        let grown = min(max((progress - spot) / 0.10, 0), 1)
        let point = StemShape.point(at: spot, base: base, length: length)
        let leafSize = CGSize(width: 44, height: 22)

        return LeafShape()
            .fill(Theme.leaf)
            .frame(width: leafSize.width, height: leafSize.height)
            .scaleEffect(grown, anchor: onRight ? .leading : .trailing)
            .rotationEffect(.degrees(onRight ? -28 : 28), anchor: onRight ? .leading : .trailing)
            .position(x: point.x + (onRight ? leafSize.width / 2 : -leafSize.width / 2), y: point.y)
    }
}

/// A slightly curvy stem that grows upward from `base`.
struct StemShape: Shape {
    var growth: Double
    var base: CGPoint
    var length: CGFloat

    var animatableData: Double {
        get { growth }
        set { growth = newValue }
    }

    /// Where the stem is at a given fraction of its full height.
    static func point(at fraction: Double, base: CGPoint, length: CGFloat) -> CGPoint {
        CGPoint(x: base.x + CGFloat(sin(fraction * .pi * 1.5) * 8),
                y: base.y - length * CGFloat(fraction))
    }

    func path(in rect: CGRect) -> Path {
        var path = Path()
        guard growth > 0 else { return path }
        path.move(to: base)
        for step in 1...40 {
            let fraction = growth * Double(step) / 40
            path.addLine(to: Self.point(at: fraction, base: base, length: length))
        }
        return path
    }
}

/// A leaf pointing right, from the middle of its left edge.
struct LeafShape: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.midY))
        path.addQuadCurve(to: CGPoint(x: rect.maxX, y: rect.midY),
                          control: CGPoint(x: rect.midX, y: rect.minY - rect.height * 0.3))
        path.addQuadCurve(to: CGPoint(x: rect.minX, y: rect.midY),
                          control: CGPoint(x: rect.midX, y: rect.maxY + rect.height * 0.3))
        return path
    }
}

struct Flower: View {
    var body: some View {
        ZStack {
            ForEach(0..<5) { i in
                Ellipse()
                    .fill(Theme.accent.opacity(0.85))
                    .frame(width: 22, height: 30)
                    .offset(y: -16)
                    .rotationEffect(.degrees(Double(i) * 72))
            }
            Circle()
                .fill(Color(red: 1.0, green: 0.82, blue: 0.35))
                .frame(width: 20, height: 20)
        }
    }
}

struct Pot: View {
    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            VStack(spacing: 0) {
                RoundedRectangle(cornerRadius: 8)
                    .fill(Theme.potRim)
                    .frame(width: w, height: h * 0.24)
                PotBody()
                    .fill(Theme.pot)
                    .frame(width: w * 0.86, height: h * 0.76)
            }
            .frame(width: w, height: h)
        }
    }
}

private struct PotBody: Shape {
    func path(in rect: CGRect) -> Path {
        let taper = rect.width * 0.12
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX - taper, y: rect.maxY))
        path.addLine(to: CGPoint(x: rect.minX + taper, y: rect.maxY))
        path.closeSubpath()
        return path
    }
}

#Preview {
    HStack {
        PlantFiller(progress: 0.5)
        PlantFiller(progress: 1)
    }
    .padding()
}
