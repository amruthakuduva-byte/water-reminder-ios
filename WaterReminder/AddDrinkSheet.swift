import SwiftUI

/// Add a drink: scroll the curved wheel to pick a drink, set the amount in the middle pill, tap Add.
struct AddDrinkSheet: View {
    @EnvironmentObject private var store: WaterStore
    @Environment(\.dismiss) private var dismiss

    @State private var selected: Drink? = .water
    @State private var amount: Int = 250

    private let rowHeight: CGFloat = 96
    private let wheelHeight: CGFloat = 430
    private let quickAmounts = [100, 200, 250, 500]

    private var drink: Drink { selected ?? .water }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Add a drink")
                        .font(.system(size: 24, weight: .heavy))
                    Text("Scroll to pick, then set the amount")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Button("Close") { dismiss() }
                    .font(.body.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, 20)
            .padding(.top, 28)

            ZStack {
                wheel
                selectedPill
                    .padding(.horizontal, 16)
            }
            .frame(height: wheelHeight)
            .padding(.top, 8)

            quickPicks
                .padding(.horizontal, 20)
                .padding(.top, 8)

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
            .padding(.horizontal, 20)
            .padding(.bottom, 12)
        }
        .presentationDetents([.large])
        .presentationCornerRadius(32)
        .presentationBackground(Color(red: 0.98, green: 0.98, blue: 0.985))
        .sensoryFeedback(.selection, trigger: selected)
        .sensoryFeedback(.selection, trigger: amount)
        .onAppear { amount = store.usual(drink) }
        .onChange(of: selected) {
            withAnimation(.snappy) { amount = store.usual(drink) }
        }
    }

    // MARK: - Wheel

    private var wheel: some View {
        ScrollViewReader { reader in
            ScrollView(.vertical, showsIndicators: false) {
                LazyVStack(spacing: 0) {
                    ForEach(Drink.allCases) { item in
                        row(item)
                            .frame(height: rowHeight)
                            .id(item)
                            .onTapGesture {
                                withAnimation(.snappy) { selected = item }
                            }
                    }
                }
                .scrollTargetLayout()
            }
            .scrollTargetBehavior(.viewAligned)
            .scrollPosition(id: $selected)
            .safeAreaPadding(.vertical, (wheelHeight - rowHeight) / 2)
            .coordinateSpace(.named("wheel"))
            .mask(
                LinearGradient(
                    stops: [
                        .init(color: .clear, location: 0),
                        .init(color: .black, location: 0.16),
                        .init(color: .black, location: 0.84),
                        .init(color: .clear, location: 1),
                    ],
                    startPoint: .top, endPoint: .bottom
                )
            )
            .onAppear { reader.scrollTo(Drink.water, anchor: .center) }
        }
    }

    /// One drink on the wheel. The further it is from the middle, the more it bends away, shrinks and fades.
    private func row(_ item: Drink) -> some View {
        let wheelHeight = wheelHeight
        let rowHeight = rowHeight
        return HStack(spacing: 16) {
            DrinkSwatch(drink: item)
            VStack(alignment: .leading, spacing: 2) {
                Text(item.name)
                    .font(.system(size: 18, weight: .bold))
                    .foregroundStyle(Color(red: 0.25, green: 0.25, blue: 0.28))
                Text("Usually \(store.amount(store.usual(item)))")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            Spacer()
        }
        .padding(.leading, 22)
        .visualEffect { content, proxy in
            let mid: CGFloat = proxy.frame(in: .named("wheel")).midY
            let distance: CGFloat = (mid - wheelHeight / 2) / rowHeight   // 0 in the middle, ±1 one row away
            let away: CGFloat = min(abs(distance), 3)
            let shift: CGFloat = away * away * 16
            let angle: Double = Double(distance) * 9
            let scale: CGFloat = 1 - away * 0.06
            let fade: Double = 1 - Double(away) * 0.25
            return content
                .offset(x: shift, y: 0)
                .rotationEffect(.degrees(angle), anchor: .leading)
                .scaleEffect(scale, anchor: .leading)
                .opacity(fade)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }

    // MARK: - The pill in the middle

    private var selectedPill: some View {
        HStack(spacing: 14) {
            DrinkSwatch(drink: drink)
            VStack(alignment: .leading, spacing: 2) {
                Text(drink.name)
                    .font(.system(size: 19, weight: .heavy))
                    .foregroundStyle(Theme.ink)
                Text("Usually \(store.amount(store.usual(drink)))")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
            Spacer(minLength: 4)
            HStack(spacing: 4) {
                stepButton("minus", label: "Less") { amount = max(50, amount - 50) }
                Text(store.amount(amount))
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(Theme.ink)
                    .frame(minWidth: 64)
                    .contentTransition(.numericText())
                stepButton("plus", label: "More") { amount = min(2000, amount + 50) }
            }
            .padding(4)
            .background(Theme.card, in: Capsule())
        }
        .padding(.leading, 6)
        .padding(.trailing, 10)
        .frame(height: 84)
        .background(.white, in: Capsule())
        .shadow(color: .black.opacity(0.08), radius: 12, y: 8)
        .animation(.snappy, value: drink)
    }

    private func stepButton(_ symbol: String, label: String, action: @escaping () -> Void) -> some View {
        Button {
            withAnimation(.snappy) { action() }
        } label: {
            Image(systemName: symbol)
                .font(.system(size: 13, weight: .heavy))
                .foregroundStyle(Theme.ink)
                .frame(width: 36, height: 36)
                .background(.white, in: Circle())
        }
        .accessibilityLabel(label)
    }

    // MARK: - Quick sizes

    private var quickPicks: some View {
        HStack(spacing: 8) {
            ForEach(quickAmounts, id: \.self) { ml in
                let on = ml == amount
                Button {
                    withAnimation(.snappy) { amount = ml }
                } label: {
                    Text(store.amount(ml))
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(on ? .white : Theme.ink)
                        .frame(maxWidth: .infinity)
                        .frame(height: 44)
                        .background(on ? Theme.ink : Color(red: 0.94, green: 0.94, blue: 0.95),
                                    in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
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
