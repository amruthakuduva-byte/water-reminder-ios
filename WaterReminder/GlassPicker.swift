import SwiftUI

/// The glass for the picked drink. Drag up or down on it to pour more or less,
/// drag sideways to turn it in your hand (it springs back when you let go).
struct GlassPicker: View {
    @Binding var amount: Int
    let drink: Drink
    let units: Units

    static let capacity = 500   // ml when the glass is full
    static let step = 25        // the amount snaps to this

    @State private var dragStart: Int?
    // Set while turning the glass sideways. (demoTurn lets the screenshot workflow show it turned.)
    @State private var turn: CGSize? = {
        let demo = UserDefaults.standard.double(forKey: "demoTurn")
        return demo == 0 ? nil : CGSize(width: demo, height: 30)
    }()
    @State private var turning: Bool?    // decided by the first bit of each drag

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 28, style: .continuous)
                .fill(LinearGradient(colors: [Color(red: 0.86, green: 0.88, blue: 0.92),
                                              Color(red: 0.92, green: 0.93, blue: 0.95)],
                                     startPoint: .top, endPoint: .bottom))
            Glass3DView(drink: drink, fill: Double(amount) / Double(Self.capacity), turn: turn)
                .id(drink)
                .transition(.opacity.combined(with: .scale(scale: 0.94)))
                .padding(.vertical, 12)

            // The amount and a hint, tucked into the bottom of the card.
            VStack(spacing: 6) {
                Spacer()
                Text(units.amount(amount))
                    .font(.system(size: 17, weight: .bold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 7)
                    .background(Theme.ink, in: Capsule())
                    .contentTransition(.numericText())
                    .animation(.snappy, value: amount)
                Text("Drag up to pour, sideways to spin")
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.secondary)
            }
            .padding(.bottom, 14)
        }
        .frame(maxWidth: .infinity, minHeight: 320, maxHeight: .infinity)
        .contentShape(Rectangle())
        .gesture(
            DragGesture(minimumDistance: 6)
                .onChanged { value in
                    // Mostly sideways at the start: turn the glass. Mostly up/down: pour.
                    let sideways = turning ?? (abs(value.translation.width) > abs(value.translation.height))
                    turning = sideways
                    if sideways {
                        turn = value.translation
                        return
                    }
                    let start = dragStart ?? amount
                    if dragStart == nil { dragStart = start }
                    // About 300 pt of drag covers the whole glass.
                    let raw = Double(start) - Double(value.translation.height) * Double(Self.capacity) / 300
                    let snapped = Int((raw / Double(Self.step)).rounded()) * Self.step
                    amount = min(max(snapped, Self.step), Self.capacity)
                }
                .onEnded { _ in
                    dragStart = nil
                    turning = nil
                    turn = nil
                }
        )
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
