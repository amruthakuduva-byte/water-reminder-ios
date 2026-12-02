import SwiftUI

/// Goal, look, reminders and the last 7 days, all on one sheet.
struct SettingsSheet: View {
    @EnvironmentObject private var store: WaterStore
    @Environment(\.dismiss) private var dismiss

    @AppStorage("remindersOn") private var remindersOn = false
    @AppStorage("reminderHours") private var reminderHours = 2

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    card("Daily goal") {
                        Stepper(value: $store.goalMl, in: 500...6000, step: 100) {
                            Text("\(litres(store.goalMl)) L a day")
                                .font(.body.weight(.semibold))
                        }
                        HStack(spacing: 8) {
                            ForEach(Glasses.suggestedGoals) { goal in
                                let selected = goal.ml == store.goalMl
                                Button {
                                    store.goalMl = goal.ml
                                } label: {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(amount(goal.ml))
                                            .font(.headline)
                                        Text(goal.label)
                                            .font(.caption)
                                            .foregroundStyle(selected ? Theme.accent : .secondary)
                                    }
                                    .foregroundStyle(selected ? Theme.accent : Theme.ink)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(12)
                                    .background(Color.white, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                                            .strokeBorder(selected ? Theme.accent : .clear, lineWidth: 1.5)
                                    )
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        Text("From drinks. Food adds about 20% more. Drink more when it's hot or you exercise. A guide, not medical advice.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }

                    card("Your glass") {
                        ForEach(Glasses.presets) { glass in
                            Button {
                                store.glassMl = glass.ml
                            } label: {
                                HStack {
                                    Text(glass.name)
                                        .foregroundStyle(Theme.ink)
                                    Spacer()
                                    Text("\(glass.ml) ml")
                                        .foregroundStyle(.secondary)
                                        .monospacedDigit()
                                    Image(systemName: "checkmark")
                                        .font(.body.weight(.bold))
                                        .foregroundStyle(Theme.accent)
                                        .opacity(glass.ml == store.glassMl ? 1 : 0)
                                }
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                        }
                        Stepper(value: $store.glassMl, in: 50...1500, step: 25) {
                            HStack {
                                Text("Custom")
                                Spacer()
                                Text("\(store.glassMl) ml")
                                    .foregroundStyle(.secondary)
                                    .monospacedDigit()
                            }
                        }
                        Text("\(litres(store.goalMl)) L is about \(Int((Double(store.goalMl) / Double(store.glassMl)).rounded(.up))) of your \(store.glassMl) ml glasses.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }

                    card("Look") {
                        Picker("Look", selection: $store.style) {
                            ForEach(FillerStyle.allCases) { style in
                                Text(style.title).tag(style)
                            }
                        }
                        .pickerStyle(.segmented)
                    }

                    card("Reminders") {
                        Toggle("Gentle nudges", isOn: $remindersOn)
                            .font(.body.weight(.semibold))
                            .tint(Theme.accent)
                        if remindersOn {
                            Picker("Every", selection: $reminderHours) {
                                Text("Every hour").tag(1)
                                Text("2 hours").tag(2)
                                Text("3 hours").tag(3)
                            }
                            .pickerStyle(.segmented)
                            Text("Between 9 AM and 9 PM.")
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                        }
                    }

                    card("Last 7 days") {
                        HistoryChart(days: store.recentDays(7), goalMl: store.goalMl)
                    }

                    Text("Everything stays on this iPhone.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .padding(.top, 4)
                }
                .padding(20)
            }
            .background(Theme.background)
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                        .fontWeight(.semibold)
                        .tint(Theme.ink)
                }
            }
        }
        .onChange(of: remindersOn) {
            if remindersOn {
                Task {
                    let allowed = await Reminders.enable(everyHours: reminderHours)
                    if !allowed { remindersOn = false }
                }
            } else {
                Reminders.disable()
            }
        }
        .onChange(of: reminderHours) {
            if remindersOn { Reminders.schedule(everyHours: reminderHours) }
        }
        .animation(.easeInOut, value: remindersOn)
    }

    private func card<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title.uppercased())
                .font(.caption.weight(.semibold))
                .foregroundStyle(.secondary)
            content()
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

/// Seven little bars. Full height means you hit your goal that day.
private struct HistoryChart: View {
    let days: [DayTotal]
    let goalMl: Int

    var body: some View {
        HStack(alignment: .bottom, spacing: 10) {
            ForEach(days) { day in
                let fraction = min(Double(day.ml) / Double(max(goalMl, 1)), 1)
                VStack(spacing: 6) {
                    Text(day.ml > 0 ? litres(day.ml) : "–")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                    ZStack(alignment: .bottom) {
                        Capsule().fill(Color.white)
                        Capsule()
                            .fill(fraction >= 1 ? Theme.accent : Theme.water)
                            .frame(height: day.ml == 0 ? 0 : CGFloat(max(8, 90 * fraction)))
                    }
                    .frame(height: 90)
                    Text(day.date, format: .dateTime.weekday(.narrow))
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Calendar.current.isDateInToday(day.date) ? Theme.ink : .secondary)
                }
                .frame(maxWidth: .infinity)
            }
        }
    }
}

#Preview {
    SettingsSheet()
        .environmentObject(WaterStore())
}
