import SwiftUI

/// The top of the home screen: a soft gradient "water" that rises toward your goal.
/// Its colours come from what you drank today: mostly water looks blue, juice adds peach, coffee adds tan.
struct WaterLevel: View {
    let progress: Double                       // 0...1
    let mix: [(drink: Drink, share: Double)]   // biggest first
    let goalMl: Int
    let units: Units
    let goalY: CGFloat                         // where the goal line sits
    let bottomY: CGFloat                       // where "empty" sits (just above the white sheet)

    var body: some View {
        GeometryReader { geo in
            let width = geo.size.width
            let height = geo.size.height
            let span = max(bottomY - goalY, 1)
            let surface = bottomY - CGFloat(progress) * span

            ZStack(alignment: .topLeading) {
                // The calm background above the water.
                LinearGradient(
                    colors: [Color(red: 0.89, green: 0.91, blue: 0.96), Color(red: 0.91, green: 0.89, blue: 0.96)],
                    startPoint: .top, endPoint: .bottom
                )

                // The water: a pale base with blurred colour blobs, fading in softly at the top.
                water(width: width)
                    .frame(width: width, height: max(height - surface + 60, 0))
                    .mask(
                        LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.28)],
                                       startPoint: .top, endPoint: .bottom)
                    )
                    .offset(y: surface - 60)
                    .opacity(progress > 0 ? 1 : 0)

                marks(width: width, span: span)
            }
            .frame(width: width, height: height)
            .clipped()
        }
        .animation(.spring(response: 0.9, dampingFraction: 0.85), value: progress)
        .animation(.easeInOut(duration: 0.8), value: mix.map { $0.drink })
        .accessibilityHidden(true)
    }

    private func water(width: CGFloat) -> some View {
        let main = mix.first?.drink ?? .water
        // Fixed spots for up to four colours, so the blend looks the same every time.
        let spots: [(x: CGFloat, y: CGFloat)] = [(0.2, 0.55), (0.85, 0.7), (0.5, 0.95), (0.1, 1.05)]
        return ZStack {
            LinearGradient(colors: [main.soft.opacity(0.55), main.soft.opacity(0.85)], startPoint: .top, endPoint: .bottom)
            GeometryReader { geo in
                ForEach(Array(mix.prefix(4).enumerated()), id: \.offset) { index, item in
                    let size = width * (0.55 + 0.6 * item.share)
                    Circle()
                        .fill(item.drink.soft)
                        .frame(width: size, height: size)
                        .position(x: spots[index].x * geo.size.width, y: spots[index].y * geo.size.height)
                        .blur(radius: 50)
                        .opacity(0.9)
                }
            }
        }
    }

    /// Thin marks on the right: 0.5 L, 1 L, ... and a dashed goal line.
    private func marks(width: CGFloat, span: CGFloat) -> some View {
        let step = units == .metric ? 500.0 : 16 * Units.mlPerOz
        let count = Int((Double(goalMl) - step * 0.4) / step)
        return ZStack(alignment: .topLeading) {
            ForEach(Array(stride(from: 1, through: max(count, 0), by: 1)), id: \.self) { i in
                let ml = Double(i) * step
                let y = bottomY - CGFloat(ml / Double(goalMl)) * span
                HStack(spacing: 6) {
                    Text(units.amount(Int(ml.rounded())))
                        .font(.caption.weight(.medium))
                        .foregroundStyle(Color(red: 0.25, green: 0.27, blue: 0.33))
                    Rectangle()
                        .fill(Color(red: 0.35, green: 0.39, blue: 0.47).opacity(0.5))
                        .frame(width: 18, height: 1.5)
                }
                .frame(width: width - 16, alignment: .trailing)
                .position(x: (width - 16) / 2, y: y)
            }

            HStack(spacing: 8) {
                Spacer()
                Text("Goal \(units.amount(goalMl))")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(Theme.accent)
                Line()
                    .stroke(Theme.accent.opacity(0.7), style: StrokeStyle(lineWidth: 2, dash: [4, 4]))
                    .frame(width: 60, height: 2)
            }
            .frame(width: width - 16)
            .position(x: (width - 16) / 2, y: goalY)
        }
    }
}

private struct Line: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.midY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
        return path
    }
}
