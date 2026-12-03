import SwiftUI

/// Add a drink: drag on the 3D glass to pour how much you had, pick the drink on the right, tap Add.
struct AddDrinkSheet: View {
    @EnvironmentObject private var store: WaterStore
    @Environment(\.dismiss) private var dismiss

    // (demoDrink lets the screenshot workflow open the sheet on another drink.)
    @State private var drink: Drink = Drink(rawValue: UserDefaults.standard.string(forKey: "demoDrink") ?? "") ?? .water
    @State private var amount: Int = 250

    /// The drinks shown on the right. Add or reorder them here.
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

            HStack(alignment: .top, spacing: 12) {
                GlassPicker(amount: $amount, drink: drink, units: store.units)
                drinkList
            }
            .padding(.top, 20)

            Spacer(minLength: 16)

            Button(action: add) {
                Text("Add \(store.amount(amount)) \(drink.name.lowercased())")
                    .contentTransition(.numericText())
            }
            .buttonStyle(.variant(.default, size: .xl, block: true))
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
                        Spacer(minLength: 0)
                    }
                }
                .buttonStyle(.variant(on ? .default : .secondary, size: .lg, block: true))
                .accessibilityAddTraits(on ? .isSelected : [])
            }

            Card(.filled, size: .sm) {
                CardContent {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("After this")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                        Text("\(store.units.big(store.todayMl + amount)) of \(store.units.amount(store.goalMl))")
                            .font(.system(size: 17, weight: .bold))
                            .foregroundStyle(Theme.ink)
                            .contentTransition(.numericText())
                    }
                }
            }
            .padding(.top, 8)
        }
        .frame(maxWidth: .infinity)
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
