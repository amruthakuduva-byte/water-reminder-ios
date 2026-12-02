import SwiftUI

/// The home screen: a soft water level on top, then a white sheet with what's left and today's sips.
struct ContentView: View {
    @EnvironmentObject private var store: WaterStore
    @Environment(\.scenePhase) private var scenePhase
    // (These read UserDefaults directly so the screenshot workflow can open a sheet on launch.)
    @State private var showSettings = UserDefaults.standard.bool(forKey: "demoSettings")
    @State private var showAdd = UserDefaults.standard.bool(forKey: "demoAdd")

    var body: some View {
        GeometryReader { geo in
            let safeTop = geo.safeAreaInsets.top
            let fullHeight = geo.size.height + safeTop + geo.safeAreaInsets.bottom
            let sheetTop = max(fullHeight * 0.55, safeTop + 380)

            ZStack(alignment: .top) {
                WaterLevel(
                    progress: store.progress,
                    mix: store.todayMix,
                    goalMl: store.goalMl,
                    units: store.units,
                    goalY: safeTop + 140,
                    bottomY: sheetTop
                )
                .frame(height: sheetTop + 40)

                VStack(alignment: .leading, spacing: 0) {
                    header
                    Spacer().frame(height: 48)
                    bigNumber
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 24)
                .padding(.top, safeTop + 8)
                .frame(height: sheetTop, alignment: .top)
                .frame(maxWidth: .infinity, alignment: .leading)

                sheet(bottomInset: geo.safeAreaInsets.bottom)
                    .padding(.top, sheetTop)

                addButton
                    .padding(.top, sheetTop - 32)
            }
            .frame(width: geo.size.width, height: fullHeight, alignment: .top)
            .ignoresSafeArea()
        }
        .background(Theme.background)
        .sensoryFeedback(.impact(weight: .light), trigger: store.todayMl)
        .sensoryFeedback(.success, trigger: store.reachedGoal) { _, reached in reached }
        .sheet(isPresented: $showSettings) {
            SettingsSheet()
                .environmentObject(store)
        }
        .sheet(isPresented: $showAdd) {
            AddDrinkSheet()
                .environmentObject(store)
        }
        .onChange(of: scenePhase) {
            if scenePhase == .active { store.refreshDay() }
        }
    }

    // MARK: - Top

    private var header: some View {
        HStack(alignment: .center) {
            VStack(alignment: .leading, spacing: 4) {
                Text("Today")
                    .font(.system(size: 34, weight: .heavy))
                    .foregroundStyle(Theme.ink)
                Text(Date.now.formatted(.dateTime.weekday(.wide).month(.abbreviated).day()))
                    .font(.body)
                    .foregroundStyle(Color(red: 0.29, green: 0.29, blue: 0.33))
            }
            Spacer()
            Button {
                showSettings = true
            } label: {
                Image(systemName: "slider.horizontal.3")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Theme.ink)
                    .frame(width: 44, height: 44)
                    .background(.white.opacity(0.75), in: Circle())
            }
            .accessibilityLabel("Settings")
        }
    }

    private var bigNumber: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("\(Int((store.progress * 100).rounded()))%")
                .font(.system(size: 76, weight: .heavy))
                .kerning(-2)
                .foregroundStyle(Theme.ink)
                .contentTransition(.numericText())
                .animation(.snappy, value: store.todayMl)
            Text(store.reachedGoal
                 ? "Goal reached. Nicely done"
                 : "\(store.units.big(store.todayMl)) of \(store.units.amount(store.goalMl))")
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(Color(red: 0.2, green: 0.2, blue: 0.23))
        }
        .accessibilityElement(children: .combine)
    }

    private var addButton: some View {
        Button {
            showAdd = true
        } label: {
            Image(systemName: "plus")
                .font(.system(size: 24, weight: .bold))
                .foregroundStyle(.white)
                .frame(width: 64, height: 64)
                .background(Theme.ink, in: Circle())
                .overlay(Circle().strokeBorder(.white, lineWidth: 4))
                .shadow(color: .black.opacity(0.18), radius: 9, y: 6)
        }
        .accessibilityLabel("Add a drink")
    }

    // MARK: - Sheet

    private func sheet(bottomInset: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 8) {
                statCard("To go") {
                    if store.reachedGoal {
                        Text("Done")
                            .font(.system(size: 20, weight: .bold))
                    } else {
                        Text(store.units.amount(store.goalMl - store.todayMl))
                            .font(.system(size: 20, weight: .bold))
                    }
                    Text("of \(store.units.amount(store.goalMl))")
                        .font(.system(size: 14, weight: .medium))
                        .foregroundStyle(.secondary)
                }
                statCard("Streak") {
                    Text(store.streak == 1 ? "1 day" : "\(store.streak) days")
                        .font(.system(size: 20, weight: .bold))
                }
            }

            Text("Today's sips")
                .font(.system(size: 20, weight: .bold))
                .foregroundStyle(Theme.ink)
                .padding(.top, 4)

            if store.todaySips.isEmpty {
                Text(store.todayMl > 0
                     ? "\(store.units.amount(store.todayMl)) logged earlier today."
                     : "Nothing yet. Tap + to log your first drink.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .padding(.top, 2)
                Spacer(minLength: 0)
            } else {
                List {
                    ForEach(store.todaySips) { sip in
                        sipRow(sip)
                            .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
                            .listRowBackground(Color.white)
                            .swipeActions {
                                Button(role: .destructive) {
                                    withAnimation { store.remove(sip) }
                                } label: {
                                    Label("Delete", systemImage: "trash")
                                }
                            }
                    }
                }
                .listStyle(.plain)
                .scrollContentBackground(.hidden)
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 52)
        .padding(.bottom, bottomInset)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(
            UnevenRoundedRectangle(topLeadingRadius: 32, topTrailingRadius: 32, style: .continuous)
                .fill(Theme.background)
                .ignoresSafeArea()
        )
    }

    private func statCard<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title)
                .font(.system(size: 13))
                .foregroundStyle(.secondary)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                content()
            }
            .foregroundStyle(Theme.ink)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private func sipRow(_ sip: Sip) -> some View {
        HStack(spacing: 12) {
            DrinkSwatch(drink: sip.drink, size: 40)
            Text("\(store.units.amount(sip.ml)) \(sip.drink.name.lowercased())")
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(Theme.ink)
            Spacer()
            Text(sip.date.formatted(date: .omitted, time: .shortened))
                .font(.system(size: 15))
                .foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }
}

#Preview {
    ContentView()
        .environmentObject(WaterStore())
}
