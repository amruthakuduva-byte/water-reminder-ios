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
                        Stepper(value: $store.goal, in: 1...20) {
                            Text("\(store.goal) glasses")
                                .font(.body.weight(.semibold))
                        }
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
                        HistoryChart(days: store.recentDays(7), goal: store.goal)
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
    let goal: Int

    var body: some View {
        HStack(alignment: .bottom, spacing: 10) {
            ForEach(days) { day in
                let fraction = min(Double(day.count) / Double(max(goal, 1)), 1)
                VStack(spacing: 6) {
                    Text("\(day.count)")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                    ZStack(alignment: .bottom) {
                        Capsule().fill(Color.white)
                        Capsule()
                            .fill(fraction >= 1 ? Theme.accent : Theme.water)
                            .frame(height: day.count == 0 ? 0 : CGFloat(max(8, 90 * fraction)))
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
