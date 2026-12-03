import SwiftUI

/// The glass for the picked drink. Drag up or down on it to pour more or less.
struct GlassPicker: View {
    @Binding var amount: Int
    let drink: Drink
    let units: Units

    static let capacity = 500   // ml when the glass is full
    static let step = 25        // the amount snaps to this

    @State private var dragStart: Int?

    var body: some View {
        VStack(spacing: 10) {
            ZStack {
                RoundedRectangle(cornerRadius: 28, style: .continuous)
                    .fill(LinearGradient(colors: [Color(red: 0.86, green: 0.88, blue: 0.92),
                                                  Color(red: 0.92, green: 0.93, blue: 0.95)],
                                         startPoint: .top, endPoint: .bottom))
                LiquidGlass(drink: drink, fill: Double(amount) / Double(Self.capacity))
                    .id(drink)
                    .transition(.opacity.combined(with: .scale(scale: 0.94)))
            }
            .frame(width: 170, height: 300)
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { value in
                        let start = dragStart ?? amount
                        if dragStart == nil { dragStart = start }
                        // About 260 pt of drag covers the whole glass.
                        let raw = Double(start) - Double(value.translation.height) * Double(Self.capacity) / 260
                        let snapped = Int((raw / Double(Self.step)).rounded()) * Self.step
                        amount = min(max(snapped, Self.step), Self.capacity)
                    }
                    .onEnded { _ in dragStart = nil }
            )

            Text(units.amount(amount))
                .font(.system(size: 17, weight: .bold))
                .foregroundStyle(.white)
                .padding(.horizontal, 14)
                .padding(.vertical, 7)
                .background(Theme.ink, in: Capsule())
                .contentTransition(.numericText())
                .animation(.snappy, value: amount)

            Label("Drag to pour", systemImage: "chevron.up.chevron.down")
                .font(.caption.weight(.medium))
                .foregroundStyle(.secondary)
        }
        .frame(width: 170)
        .accessibilityElement()
        .accessibilityLabel("Amount")
        .accessibilityValue(units.amount(amount))
        .accessibilityAdjustableAction { direction in
            switch direction {
            case .increment: amount = min(amount + Self.step, Self.capacity)
            case .decrement: amount = max(amount - Self.step, Self.step)
            @unknown default: break
            }
        }
    }
}

// MARK: - Glass shapes

/// A round glass seen slightly from above, described by its outline.
/// Everything is in a 170 x 300 design box and scaled to fit.
struct GlassProfile {
    var cx: CGFloat = 85
    let top: CGFloat            // y of the rim
    let bottom: CGFloat         // y of the very bottom
    let floor: CGFloat          // y where the drink sits (top of the thick base, or bottom of a bowl)
    let wall: CGFloat           // glass thickness
    let radius: (CGFloat) -> CGFloat   // outer radius at a given y
    var handle: ClosedRange<CGFloat>? = nil   // a mug handle on the right
    var bubbles = 0

    /// How much an ellipse is squashed, i.e. how far above the glass we look from.
    static let tilt: CGFloat = 0.17

    var fullY: CGFloat { top + 12 }   // the highest the drink goes
}

extension Drink {
    var profile: GlassProfile {
        switch self {
        case .water:
            GlassProfile(top: 34, bottom: 272, floor: 248, wall: 3,
                         radius: { y in 40 + 6 * (1 - (y - 34) / 238) }, bubbles: 6)
        case .sparkling:
            GlassProfile(top: 34, bottom: 272, floor: 248, wall: 3,
                         radius: { y in 40 + 6 * (1 - (y - 34) / 238) }, bubbles: 18)
        case .milk:
            GlassProfile(top: 24, bottom: 276, floor: 254, wall: 3,
                         radius: { y in 33 + 4 * (1 - (y - 24) / 252) })
        case .juice, .smoothie:
            // A stemmed glass, like a spritz glass.
            GlassProfile(top: 46, bottom: 280, floor: 184, wall: 2.5, radius: { y in
                if y <= 190 {
                    let t = (y - 46) / 144
                    return 6 + 52 * sqrt(max(0, 1 - pow(t, 4))) * (0.9 + 0.14 * t)
                } else if y <= 264 {
                    return 5
                } else {
                    return 5 + 38 * sqrt((y - 264) / 16)
                }
            }, bubbles: self == .juice ? 4 : 0)
        case .tea:
            GlassProfile(cx: 76, top: 150, bottom: 238, floor: 228, wall: 3,
                         radius: { y in
                             let t = (y - 150) / 88
                             return 46 + 18 * (1 - t * t)
                         }, handle: 166...208)
        case .coffee:
            GlassProfile(cx: 76, top: 116, bottom: 244, floor: 232, wall: 4.5,
                         radius: { y in 50 - 3 * (y - 116) / 128 }, handle: 138...214)
        }
    }
}

// MARK: - The animated glass

/// Draws the glass and the drink every frame. The drink level springs to the
/// amount, sloshes when it changes, and its surface always ripples a little.
struct LiquidGlass: View {
    let drink: Drink
    let fill: Double

    @State private var sim = Slosh()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(paused: false)) { timeline in
            Canvas { context, size in
                let now = timeline.date.timeIntervalSinceReferenceDate
                let state = sim.step(to: fill, at: now, calm: reduceMotion)
                draw(in: context, size: size, level: state.level, tilt: state.tilt,
                     ripple: state.ripple, time: reduceMotion ? 0 : now)
            }
        }
        .accessibilityHidden(true)
    }

    private func draw(in ctx: GraphicsContext, size: CGSize, level fillLevel: Double,
                      tilt: Double, ripple: Double, time: Double) {
        let p = drink.profile
        let s = min(size.width / 170, size.height / 300)
        var ctx = ctx
        ctx.translateBy(x: (size.width - 170 * s) / 2, y: (size.height - 300 * s) / 2)
        ctx.scaleBy(x: s, y: s)

        let e = GlassProfile.tilt
        let cx = p.cx

        func point(_ y: CGFloat, _ r: CGFloat, _ angle: CGFloat) -> CGPoint {
            CGPoint(x: cx + r * cos(angle), y: y + r * e * sin(angle))
        }

        // The outline of the whole glass: rim back, right side, bottom front, left side.
        let outline: Path = {
            var path = Path()
            let rTop = p.radius(p.top)
            path.move(to: point(p.top, rTop, .pi))
            for i in 1...24 { path.addLine(to: point(p.top, rTop, .pi + .pi * CGFloat(i) / 24)) }
            for i in 0...48 {
                let y = p.top + (p.bottom - p.top) * CGFloat(i) / 48
                path.addLine(to: CGPoint(x: cx + p.radius(y), y: y))
            }
            let rBottom = p.radius(p.bottom)
            for i in 0...24 { path.addLine(to: point(p.bottom, rBottom, .pi * CGFloat(i) / 24)) }
            for i in 0...48 {
                let y = p.bottom - (p.bottom - p.top) * CGFloat(i) / 48
                path.addLine(to: CGPoint(x: cx - p.radius(y), y: y))
            }
            path.closeSubpath()
            return path
        }()

        func inner(_ y: CGFloat) -> CGFloat { max(p.radius(y) - p.wall, 1) }

        // The drink's surface, with ripples and a tilt when it sloshes.
        let surfaceY = p.floor - CGFloat(fillLevel) * (p.floor - p.fullY)
        let rSurface = inner(surfaceY)
        func wave(_ angle: CGFloat) -> CGFloat {
            let t = CGFloat(time)
            return CGFloat(tilt) * rSurface * cos(angle)
                + CGFloat(ripple) * (0.6 * sin(3 * angle + t * 2.4) + 0.4 * sin(5 * angle - t * 3.1))
        }
        func surfacePoint(_ angle: CGFloat) -> CGPoint {
            CGPoint(x: cx + rSurface * cos(angle), y: surfaceY + rSurface * e * sin(angle) + wave(angle))
        }

        // The body of the drink: surface back edge, sides down to the floor, floor front edge.
        let liquid: Path = {
            var path = Path()
            path.move(to: surfacePoint(.pi))
            for i in 1...36 { path.addLine(to: surfacePoint(.pi + .pi * CGFloat(i) / 36)) }
            let steps = 30
            for i in 0...steps {
                let y = surfaceY + (p.floor - surfaceY) * CGFloat(i) / CGFloat(steps)
                path.addLine(to: CGPoint(x: cx + inner(y), y: y))
            }
            let rFloor = inner(p.floor)
            for i in 0...24 { path.addLine(to: point(p.floor, rFloor, .pi * CGFloat(i) / 24)) }
            for i in 0...steps {
                let y = p.floor - (p.floor - surfaceY) * CGFloat(i) / CGFloat(steps)
                path.addLine(to: CGPoint(x: cx - inner(y), y: y))
            }
            path.closeSubpath()
            return path
        }()

        let surface: Path = {
            var path = Path()
            path.move(to: surfacePoint(0))
            for i in 1...72 { path.addLine(to: surfacePoint(2 * .pi * CGFloat(i) / 72)) }
            path.closeSubpath()
            return path
        }()

        // 1. A soft shadow under the glass.
        let rBottom = p.radius(p.bottom)
        var shadow = ctx
        shadow.addFilter(.blur(radius: 6))
        shadow.fill(Path(ellipseIn: CGRect(x: cx - rBottom * 1.15, y: p.bottom - rBottom * e * 0.6,
                                           width: rBottom * 2.3, height: rBottom * e * 2.4)),
                    with: .color(.black.opacity(0.16)))

        // 2. The handle, behind the glass.
        if let handle = p.handle {
            let r = p.radius(handle.lowerBound)
            let rect = CGRect(x: cx + r - 10, y: handle.lowerBound, width: 34, height: handle.upperBound - handle.lowerBound)
            let ring = Path(roundedRect: rect, cornerRadius: 16)
            ctx.stroke(ring, with: .color(.white.opacity(0.55)), lineWidth: 8)
            ctx.stroke(ring.strokedPath(StrokeStyle(lineWidth: 8)), with: .color(.white.opacity(0.9)), lineWidth: 0.8)
            ctx.stroke(ring.strokedPath(StrokeStyle(lineWidth: 8)), with: .color(Color(red: 0.45, green: 0.5, blue: 0.6).opacity(0.2)), lineWidth: 0.5)
        }

        // 3. The glass itself: see-through, a bit brighter and darker at the edges like real glass.
        let rTop = p.radius(p.top)
        ctx.fill(outline, with: .linearGradient(
            Gradient(stops: [
                .init(color: .white.opacity(0.55), location: 0),
                .init(color: .white.opacity(0.14), location: 0.16),
                .init(color: .white.opacity(0.06), location: 0.5),
                .init(color: .white.opacity(0.14), location: 0.84),
                .init(color: .white.opacity(0.5), location: 1),
            ]),
            startPoint: CGPoint(x: cx - rTop - 4, y: 0), endPoint: CGPoint(x: cx + rTop + 4, y: 0)))

        // 4. The drink.
        let color = drink.color
        let soft = drink.soft
        ctx.fill(liquid, with: .linearGradient(
            Gradient(stops: [
                .init(color: color, location: 0),
                .init(color: soft, location: 0.38),
                .init(color: soft, location: 0.5),
                .init(color: color, location: 1),
            ]),
            startPoint: CGPoint(x: cx - rSurface, y: 0), endPoint: CGPoint(x: cx + rSurface, y: 0)))
        // Deeper colour toward the bottom.
        ctx.fill(liquid, with: .linearGradient(
            Gradient(colors: [.clear, color.opacity(0.55)]),
            startPoint: CGPoint(x: 0, y: surfaceY), endPoint: CGPoint(x: 0, y: p.floor)))

        // A soft glow inside the drink.
        var glow = ctx
        glow.clip(to: liquid)
        glow.addFilter(.blur(radius: 14))
        glow.fill(Path(ellipseIn: CGRect(x: cx - rSurface * 0.55, y: surfaceY + (p.floor - surfaceY) * 0.15,
                                         width: rSurface * 0.9, height: max((p.floor - surfaceY) * 0.6, 4))),
                  with: .color(.white.opacity(0.35)))

        // Bubbles rising.
        if p.bubbles > 0, p.floor - surfaceY > 12 {
            var fizz = ctx
            fizz.clip(to: liquid)
            for i in 0..<p.bubbles {
                let seed = Double(i) * 0.6180339
                let speed = 0.12 + (seed.truncatingRemainder(dividingBy: 0.27))
                let progress = (time * speed + seed).truncatingRemainder(dividingBy: 1)
                let x = cx + rSurface * CGFloat(((seed * 7.3).truncatingRemainder(dividingBy: 1.6)) - 0.8)
                    + 2 * CGFloat(sin(time * 2 + seed * 10))
                let y = p.floor - CGFloat(progress) * (p.floor - surfaceY)
                let r = 1.2 + CGFloat((seed * 3.1).truncatingRemainder(dividingBy: 1.6))
                fizz.stroke(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r)),
                            with: .color(.white.opacity(0.75)), lineWidth: 0.8)
            }
        }

        // The top of the drink, lighter, with a bright edge.
        ctx.fill(surface, with: .linearGradient(
            Gradient(colors: [soft.opacity(0.95), Color.white.opacity(0.55)]),
            startPoint: CGPoint(x: cx, y: surfaceY - rSurface * e), endPoint: CGPoint(x: cx, y: surfaceY + rSurface * e)))
        ctx.fill(surface, with: .color(soft.opacity(0.35)))
        ctx.stroke(surface, with: .color(.white.opacity(0.7)), lineWidth: 1)

        // 5. The thick glass base.
        do {
            let rFloor = p.radius(p.floor)
            let base = Path(ellipseIn: CGRect(x: cx - rFloor + 2, y: p.floor - rFloor * e,
                                              width: 2 * (rFloor - 2), height: 2 * rFloor * e))
            ctx.stroke(base, with: .color(.white.opacity(0.55)), lineWidth: 1.2)
        }

        // 6. Light streaks on the front of the glass.
        var shine = ctx
        shine.clip(to: outline)
        shine.addFilter(.blur(radius: 1.6))
        let streakBottom = min(p.floor, p.bottom) - 8
        shine.fill(Path(roundedRect: CGRect(x: cx - rTop * 0.62, y: p.top + 10,
                                            width: max(rTop * 0.13, 5), height: streakBottom - p.top - 14),
                        cornerRadius: 4),
                   with: .color(.white.opacity(0.7)))
        shine.fill(Path(roundedRect: CGRect(x: cx + rTop * 0.58, y: p.top + 14,
                                            width: max(rTop * 0.05, 2.5), height: (streakBottom - p.top) * 0.75),
                        cornerRadius: 2),
                   with: .color(.white.opacity(0.65)))

        // 7. Edges: the outline and the rim.
        ctx.stroke(outline, with: .color(.white.opacity(0.85)), lineWidth: 1.2)
        ctx.stroke(outline, with: .color(Color(red: 0.45, green: 0.5, blue: 0.6).opacity(0.18)), lineWidth: 0.6)
        let rim = Path(ellipseIn: CGRect(x: cx - rTop, y: p.top - rTop * e, width: 2 * rTop, height: 2 * rTop * e))
        ctx.stroke(rim, with: .color(.white.opacity(0.95)), lineWidth: 1.6)
        let rInnerTop = inner(p.top)
        let innerRim = Path(ellipseIn: CGRect(x: cx - rInnerTop, y: p.top - rInnerTop * e,
                                              width: 2 * rInnerTop, height: 2 * rInnerTop * e))
        ctx.stroke(innerRim, with: .color(.white.opacity(0.45)), lineWidth: 0.8)
    }
}

/// A tiny physics step: the level springs toward the target, and quick changes
/// make the surface tilt and wobble before it settles.
final class Slosh {
    private var level: Double = -1
    private var velocity: Double = 0
    private var tilt: Double = 0
    private var tiltVelocity: Double = 0
    private var last: Double = 0

    func step(to target: Double, at now: Double, calm: Bool) -> (level: Double, tilt: Double, ripple: Double) {
        if level < 0 || calm {
            level = target
            last = now
            return (target, 0, calm ? 0 : 0.8)
        }
        let dt = min(max(now - last, 0), 1.0 / 30)
        last = now

        // Level: a soft spring.
        let k = 70.0, c = 13.0
        let accel = k * (target - level) - c * velocity
        velocity += accel * dt
        level += velocity * dt

        // Tilt: pushed by the pour, then wobbles back to flat.
        let kt = 110.0, ct = 3.2
        let tiltAccel = -kt * tilt - ct * tiltVelocity - accel * 0.012
        tiltVelocity += tiltAccel * dt
        tilt = min(max(tilt + tiltVelocity * dt, -0.22), 0.22)

        let ripple = 0.8 + min(abs(tiltVelocity) * 1.6, 3.5)
        return (min(max(level, 0), 1.02), tilt, ripple)
    }
}

#Preview {
    HStack {
        ForEach([Drink.water, .juice, .coffee], id: \.self) { drink in
            LiquidGlass(drink: drink, fill: 0.6)
                .frame(width: 120, height: 220)
                .background(Color(red: 0.88, green: 0.9, blue: 0.93))
        }
    }
}
