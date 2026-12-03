import SwiftUI

/// Add a drink: drag on the glass to pour how much you had, pick the drink below it, tap Add.
struct AddDrinkSheet: View {
    @EnvironmentObject private var store: WaterStore
    @Environment(\.dismiss) private var dismiss

    // (demoDrink lets the screenshot workflow open the sheet on another drink.)
    @State private var drink: Drink = Drink(rawValue: UserDefaults.standard.string(forKey: "demoDrink") ?? "") ?? .water
    @State private var amount: Int = 250

    /// The drinks shown at the bottom. Add or reorder them here.
    private let choices: [Drink] = [.water, .tea, .coffee, .juice, .milk]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Add a drink")
                        .font(.system(size: 24, weight: .heavy))
                    Text("Drag the glass to pour how much you had")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Button("Close") { dismiss() }
                    .buttonStyle(.variant(.ghost, size: .sm))
            }
            .foregroundStyle(Theme.ink)
            .padding(.top, 28)

            // The glass takes all the room it can; the drinks sit at the bottom.
            GlassPicker(amount: $amount, drink: drink, units: store.units)
                .padding(.top, 20)

            Text("After this: \(store.units.big(store.todayMl + amount)) of \(store.units.amount(store.goalMl))")
                .font(.subheadline.weight(.medium))
                .foregroundStyle(.secondary)
                .contentTransition(.numericText())
                .frame(maxWidth: .infinity)
                .padding(.top, 12)

            drinkRow
                .padding(.top, 16)

            Button(action: add) {
                Text("Add \(store.amount(amount)) \(drink.name.lowercased())")
                    .contentTransition(.numericText())
            }
            .buttonStyle(.variant(.default, size: .xl, block: true))
            .padding(.top, 12)
            .padding(.bottom, 12)
        }
        .padding(.horizontal, 20)
        .presentationDetents([.large])
        .presentationCornerRadius(32)
        .sensoryFeedback(.selection, trigger: drink)
        .sensoryFeedback(.selection, trigger: amount)
        .onAppear { amount = startAmount(for: drink) }
    }

    /// The drinks in one row at the bottom, above the Add button.
    private var drinkRow: some View {
        HStack(spacing: 8) {
            ForEach(choices) { item in
                let on = item == drink
                Button {
                    withAnimation(.snappy) {
                        drink = item
                        amount = startAmount(for: item)
                    }
                } label: {
                    VStack(spacing: 6) {
                        Circle()
                            .fill(item.color)
                            .overlay(Circle().strokeBorder(.white.opacity(on ? 0.9 : 0), lineWidth: 2))
                            .frame(width: 18, height: 18)
                        Text(item.name)
                            .font(.system(size: 13, weight: .semibold))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .foregroundStyle(on ? .white : Theme.ink)
                    .frame(maxWidth: .infinity)
                    .frame(height: 64)
                    .background(on ? Theme.ink : Theme.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
    }

    private func startAmount(for drink: Drink) -> Int {
        min(max(store.usual(drink), GlassPicker.step), GlassPicker.capacity)
    }

    private func add() {
        store.add(drink, ml: amount)
        dismiss()
    }
}

#Preview {
    Color.white.sheet(isPresented: .constant(true)) {
        AddDrinkSheet()
            .environmentObject(WaterStore())
    }
}
