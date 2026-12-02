import SwiftUI

/// Add a drink: drag the water line in the bottle to how much you had, pick the drink on the right, tap Add.
struct AddDrinkSheet: View {
    @EnvironmentObject private var store: WaterStore
    @Environment(\.dismiss) private var dismiss

    @State private var drink: Drink = .water
    @State private var amount: Int = 250

    /// The drinks shown on the right. Add or reorder them here.
    private let choices: [Drink] = [.water, .tea, .coffee, .juice, .milk]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Add a drink")
                        .font(.system(size: 24, weight: .heavy))
                    Text("Drag the water line to how much you had")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Button("Close") { dismiss() }
                    .font(.body.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
            .foregroundStyle(Theme.ink)
            .padding(.top, 28)

            HStack(alignment: .top, spacing: 12) {
                BottlePicker(amount: $amount, drink: drink, units: store.units)
                drinkList
            }
            .padding(.top, 20)

            Spacer(minLength: 16)

            Button(action: add) {
                Text("Add \(store.amount(amount)) \(drink.name.lowercased())")
                    .font(.headline)
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .frame(height: 60)
                    .background(Theme.ink, in: Capsule())
                    .contentTransition(.numericText())
            }
            .padding(.bottom, 12)
        }
        .padding(.horizontal, 20)
        .presentationDetents([.large])
        .presentationCornerRadius(32)
        .sensoryFeedback(.selection, trigger: drink)
        .sensoryFeedback(.selection, trigger: amount)
        .onAppear { amount = startAmount(for: drink) }
    }

    private var drinkList: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Drink")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(.secondary)
                .padding(.top, 8)

            ForEach(choices) { item in
                let on = item == drink
                Button {
                    withAnimation(.snappy) {
                        drink = item
                        amount = startAmount(for: item)
                    }
                } label: {
                    HStack(spacing: 10) {
                        Circle()
                            .fill(item.color)
                            .overlay(Circle().strokeBorder(.white.opacity(on ? 0.9 : 0), lineWidth: 2))
                            .frame(width: 16, height: 16)
                        Text(item.name)
                            .font(.system(size: 16, weight: .semibold))
                        Spacer(minLength: 0)
                    }
                    .foregroundStyle(on ? .white : Theme.ink)
                    .padding(.horizontal, 14)
                    .frame(height: 48)
                    .background(on ? Theme.ink : Theme.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                .accessibilityAddTraits(on ? .isSelected : [])
            }

            VStack(alignment: .leading, spacing: 2) {
                Text("After this")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                Text("\(store.units.big(store.todayMl + amount)) of \(store.units.amount(store.goalMl))")
                    .font(.system(size: 17, weight: .bold))
                    .foregroundStyle(Theme.ink)
                    .contentTransition(.numericText())
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .padding(.top, 8)
        }
        .frame(maxWidth: .infinity)
    }

    private func startAmount(for drink: Drink) -> Int {
        min(max(store.usual(drink), BottlePicker.step), BottlePicker.capacity)
    }

    private func add() {
        store.add(drink, ml: amount)
        dismiss()
    }
}

/// A bottle with ml marks. Drag anywhere on it to set the water line.
struct BottlePicker: View {
    @Binding var amount: Int
    let drink: Drink
    let units: Units

    static let capacity = 500   // ml at the top mark
    static let step = 25        // the water line snaps to this

    // The drawing is laid out in a 150 x 360 box; these are the empty and full lines inside it.
    private let emptyY: CGFloat = 336
    private let fullY: CGFloat = 130
    private let labelWidth: CGFloat = 60

    var body: some View {
        let level = emptyY - CGFloat(amount) / CGFloat(Self.capacity) * (emptyY - fullY)

        HStack(alignment: .top, spacing: 4) {
            // The ml labels on the left, with the current one highlighted.
            ZStack(alignment: .topLeading) {
                ForEach(1...5, id: \.self) { i in
                    let ml = i * 100
                    Text(units.amount(ml))
                        .font(.caption.weight(.medium))
                        .foregroundStyle(.secondary)
                        .position(x: labelWidth / 2, y: y(for: ml))
                        .opacity(abs(ml - amount) < 40 ? 0 : 1)
                }
                Text(units.amount(amount))
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 5)
                    .background(Theme.ink, in: Capsule())
                    .fixedSize()
                    .position(x: labelWidth / 2, y: level)
            }
            .frame(width: labelWidth, height: 360)

            ZStack(alignment: .topLeading) {
                // Cap
                RoundedRectangle(cornerRadius: 9, style: .continuous)
                    .fill(Theme.accent)
                    .frame(width: 50, height: 34)
                    .offset(x: 50)

                // Glass
                BottleShape().fill(Color(red: 0.93, green: 0.96, blue: 1.0))

                // Water, clipped to the bottle
                BottleShape()
                    .fill(LinearGradient(colors: [drink.soft, drink.color], startPoint: .top, endPoint: .bottom))
                    .mask(
                        VStack(spacing: 0) {
                            Spacer(minLength: 0)
                            Rectangle().frame(height: max(360 - level, 0))
                        }
                    )

                // Shine
                RoundedRectangle(cornerRadius: 3)
                    .fill(.white.opacity(0.45))
                    .frame(width: 6, height: 180)
                    .offset(x: 30, y: 140)

                // Dashed marks
                ForEach(1...5, id: \.self) { i in
                    let ml = i * 100
                    DashedLine()
                        .stroke(ml <= amount ? Color.white.opacity(0.7) : Color(red: 0.66, green: 0.71, blue: 0.78),
                                style: StrokeStyle(lineWidth: 1.5, dash: [3, 4]))
                        .frame(width: 70, height: 2)
                        .offset(x: 40, y: y(for: ml) - 1)
                }

                // Handle on the water line
                Circle()
                    .fill(.white)
                    .overlay(Circle().strokeBorder(Theme.accent, lineWidth: 3))
                    .overlay(
                        Image(systemName: "chevron.up.chevron.down")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundStyle(Theme.accent)
                    )
                    .frame(width: 26, height: 26)
                    .offset(x: 130 - 13, y: level - 13)
            }
            .frame(width: 150, height: 360, alignment: .topLeading)
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { value in
                        let ratio = (emptyY - value.location.y) / (emptyY - fullY)
                        let raw = Double(ratio) * Double(Self.capacity)
                        let snapped = Int((raw / Double(Self.step)).rounded()) * Self.step
                        amount = min(max(snapped, Self.step), Self.capacity)
                    }
            )
            .animation(.interactiveSpring(response: 0.25, dampingFraction: 0.8), value: amount)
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

    private func y(for ml: Int) -> CGFloat {
        emptyY - CGFloat(ml) / CGFloat(Self.capacity) * (emptyY - fullY)
    }
}

/// The bottle outline, drawn in a 150 x 360 box.
private struct BottleShape: Shape {
    func path(in rect: CGRect) -> Path {
        let sx = rect.width / 150, sy = rect.height / 360
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: rect.minX + x * sx, y: rect.minY + y * sy) }
        var path = Path()
        path.move(to: p(55, 34))
        path.addLine(to: p(95, 34))
        path.addLine(to: p(95, 60))
        path.addQuadCurve(to: p(130, 130), control: p(130, 80))
        path.addLine(to: p(130, 336))
        path.addQuadCurve(to: p(110, 356), control: p(130, 356))
        path.addLine(to: p(40, 356))
        path.addQuadCurve(to: p(20, 336), control: p(20, 356))
        path.addLine(to: p(20, 130))
        path.addQuadCurve(to: p(55, 60), control: p(20, 80))
        path.closeSubpath()
        return path
    }
}

private struct DashedLine: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.midY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
        return path
    }
}

#Preview {
    Color.white.sheet(isPresented: .constant(true)) {
        AddDrinkSheet()
            .environmentObject(WaterStore())
    }
}
