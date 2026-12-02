import SwiftUI

/// A tiny desert scene used in onboarding: sky, two dunes, and optionally a wet patch and a sprout.
/// (The full desert-to-oasis home screen comes later.)
struct DesertScene: View {
    enum Sky { case dusk, fog, softSun, blazing, day }

    var sky: Sky = .day
    var wet = false
    var sprout = false

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            ZStack(alignment: .bottom) {
                LinearGradient(colors: skyColors, startPoint: .top, endPoint: .bottom)

                skyDetails(width: w, height: h)

                Dune(leftRise: 0.55, rightRise: 0.25, crest: 0.65)
                    .fill(backSand)
                    .frame(height: h * 0.42)
                Dune(leftRise: 0.2, rightRise: 0.5, crest: 0.3)
                    .fill(frontSand)
                    .frame(height: h * 0.28)

                // The damp patch where the first drop lands.
                Ellipse()
                    .fill(DesertColors.wetSand)
                    .frame(width: w * (wet ? 0.42 : 0.05), height: h * (wet ? 0.07 : 0.01))
                    .opacity(wet ? 1 : 0)
                    .offset(y: -h * 0.12)

                if sprout {
                    Sprout()
                        .frame(width: 44, height: 48)
                        .offset(y: -h * 0.15)
                        .transition(.scale(scale: 0.05, anchor: .bottom).combined(with: .opacity))
                }
            }
        }
        .animation(.easeInOut(duration: 0.8), value: sky)
        .animation(.easeOut(duration: 0.7), value: wet)
        .animation(.spring(response: 0.6, dampingFraction: 0.55).delay(0.35), value: sprout)
    }

    private var skyColors: [Color] {
        switch sky {
        case .dusk: [Color(red: 0.25, green: 0.19, blue: 0.48), Color(red: 0.93, green: 0.56, blue: 0.47)]
        case .fog: [Color(red: 0.74, green: 0.79, blue: 0.85), Color(red: 0.91, green: 0.93, blue: 0.95)]
        case .softSun: [Color(red: 0.58, green: 0.79, blue: 1.0), Color(red: 0.89, green: 0.95, blue: 1.0)]
        case .blazing: [Color(red: 1.0, green: 0.58, blue: 0.28), Color(red: 1.0, green: 0.87, blue: 0.56)]
        case .day: [Color(red: 0.68, green: 0.85, blue: 1.0), Color(red: 0.93, green: 0.97, blue: 1.0)]
        }
    }

    private var backSand: Color { sky == .dusk ? DesertColors.duskBackSand : DesertColors.backSand }
    private var frontSand: Color { sky == .dusk ? DesertColors.duskSand : DesertColors.sand }

    @ViewBuilder
    private func skyDetails(width w: CGFloat, height h: CGFloat) -> some View {
        switch sky {
        case .fog:
            VStack(spacing: h * 0.08) {
                Capsule().fill(.white.opacity(0.55)).frame(width: w * 0.7, height: h * 0.07)
                    .offset(x: -w * 0.1)
                Capsule().fill(.white.opacity(0.45)).frame(width: w * 0.55, height: h * 0.06)
                    .offset(x: w * 0.15)
            }
            .frame(maxHeight: .infinity, alignment: .top)
            .padding(.top, h * 0.14)
            .transition(.opacity)
        case .softSun:
            Circle()
                .fill(Color(red: 1.0, green: 0.93, blue: 0.62))
                .frame(width: h * 0.24, height: h * 0.24)
                .shadow(color: .yellow.opacity(0.35), radius: 12)
                .position(x: w * 0.76, y: h * 0.24)
                .transition(.opacity)
        case .blazing:
            Circle()
                .fill(Color(red: 1.0, green: 0.95, blue: 0.7))
                .frame(width: h * 0.34, height: h * 0.34)
                .shadow(color: Color(red: 1.0, green: 0.8, blue: 0.3), radius: 28)
                .position(x: w * 0.72, y: h * 0.26)
                .transition(.opacity)
        case .dusk:
            Circle()
                .fill(Color(red: 1.0, green: 0.78, blue: 0.58))
                .frame(width: h * 0.2, height: h * 0.2)
                .position(x: w * 0.25, y: h * 0.62)
                .transition(.opacity)
        case .day:
            EmptyView()
        }
    }
}

enum DesertColors {
    static let sand = Color(red: 0.96, green: 0.84, blue: 0.62)
    static let backSand = Color(red: 0.92, green: 0.76, blue: 0.53)
    static let wetSand = Color(red: 0.74, green: 0.57, blue: 0.4)
    static let duskSand = Color(red: 0.85, green: 0.6, blue: 0.47)
    static let duskBackSand = Color(red: 0.7, green: 0.47, blue: 0.43)
}

/// A soft dune. The rises are how high each side sits (0 = bottom, 1 = top), crest is where it peaks.
struct Dune: Shape {
    var leftRise: CGFloat
    var rightRise: CGFloat
    var crest: CGFloat

    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY - rect.height * leftRise))
        path.addQuadCurve(
            to: CGPoint(x: rect.maxX, y: rect.maxY - rect.height * rightRise),
            control: CGPoint(x: rect.minX + rect.width * crest, y: rect.minY - rect.height * 0.4)
        )
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        path.closeSubpath()
        return path
    }
}

/// A little two-leaf sprout.
struct Sprout: View {
    var body: some View {
        ZStack(alignment: .bottom) {
            Capsule()
                .fill(Theme.stem)
                .frame(width: 5, height: 34)
            LeafShape()
                .fill(Theme.leaf)
                .frame(width: 22, height: 12)
                .rotationEffect(.degrees(-32), anchor: .leading)
                .offset(x: 11, y: -26)
            LeafShape()
                .fill(Theme.leaf)
                .frame(width: 22, height: 12)
                .scaleEffect(x: -1, y: 1)
                .rotationEffect(.degrees(32), anchor: .trailing)
                .offset(x: -11, y: -22)
        }
    }
}

/// A single drop falling into the sand, over and over.
struct FallingDrop: View {
    @State private var falling = false

    var body: some View {
        Image(systemName: "drop.fill")
            .font(.system(size: 22))
            .foregroundStyle(Theme.water)
            .offset(y: falling ? 150 : -40)
            .opacity(falling ? 0 : 1)
            .onAppear {
                withAnimation(.easeIn(duration: 1.3).repeatForever(autoreverses: false)) {
                    falling = true
                }
            }
    }
}
