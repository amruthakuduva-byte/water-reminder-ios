import SwiftUI

/// First-launch questions, one per screen:
/// splash → units → weight → climate → wake and sleep → goal → reminders → first drop → home.
struct OnboardingView: View {
    @EnvironmentObject private var store: WaterStore

    @AppStorage("onboarded") private var onboarded = false
    @AppStorage("weightKg") private var weightKg = 0.0 // 0 = skipped
    @AppStorage("climate") private var climateRaw = Climate.mild.rawValue
    @AppStorage("wakeMinutes") private var wakeMinutes = DayWindow.defaultWake
    @AppStorage("sleepMinutes") private var sleepMinutes = DayWindow.defaultSleep
    @AppStorage("remindersOn") private var remindersOn = false
    @AppStorage("reminderHours") private var reminderHours = 2

    enum Step: Int, CaseIterable {
        case splash, units, weight, climate, schedule, goal, reminders, firstDrop
    }

    @State private var step: Step = OnboardingView.startStep
    @State private var goingBack = false
    @State private var weightKgChoice = 65
    @State private var weightLbChoice = 145
    @State private var goalMl = 2200
    @State private var loggedFirstDrop = false

    private var climate: Climate { Climate(rawValue: climateRaw) ?? .mild }

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            if step == .splash {
                SplashView()
                    .transition(.opacity)
                    .task {
                        guard !OnboardingView.stayOnSplash else { return }
                        try? await Task.sleep(for: .seconds(2.2))
                        go(to: .units)
                    }
            } else {
                VStack(alignment: .leading, spacing: 0) {
                    topBar
                    page
                        .id(step)
                        .transition(.asymmetric(
                            insertion: .move(edge: goingBack ? .leading : .trailing).combined(with: .opacity),
                            removal: .move(edge: goingBack ? .trailing : .leading).combined(with: .opacity)
                        ))
                }
                .padding(.horizontal, 24)
                .padding(.bottom, 12)
            }
        }
        .animation(.spring(response: 0.45, dampingFraction: 0.9), value: step)
    }

    // MARK: - Top bar: back button and progress

    private var topBar: some View {
        HStack(spacing: 12) {
            Button {
                if let previous = Step(rawValue: step.rawValue - 1), previous != .splash {
                    go(to: previous, back: true)
                }
            } label: {
                Image(systemName: "chevron.left")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Theme.ink)
                    .frame(width: 44, height: 44)
                    .background(Theme.card, in: Circle())
            }
            .opacity(step == .units ? 0 : 1)
            .disabled(step == .units)
            .accessibilityLabel("Back")

            // One little bar per question; filled ones are done.
            HStack(spacing: 6) {
                ForEach(1..<Step.allCases.count, id: \.self) { index in
                    Capsule()
                        .fill(index <= step.rawValue ? Theme.accent : Theme.card)
                        .frame(height: 6)
                }
            }
        }
        .padding(.top, 8)
    }

    // MARK: - Pages

    @ViewBuilder
    private var page: some View {
        switch step {
        case .splash:
            EmptyView()

        case .units:
            QuestionPage(
                title: "How do you measure drinks?",
                subtitle: "We'll use this everywhere in the app.",
                primary: ("Next", { go(to: .weight) })
            ) {
                ForEach(Units.allCases) { units in
                    OptionCard(
                        symbol: units == .metric ? "drop" : "drop.halffull",
                        title: units.title,
                        note: units.example,
                        selected: store.units == units
                    ) { store.units = units }
                }
            }

        case .weight:
            QuestionPage(
                title: "What do you weigh?",
                subtitle: "Bigger bodies need a bit more water. This stays on your phone.",
                primary: ("Next", { saveWeight(); go(to: .climate) }),
                secondary: ("Skip", { weightKg = 0; go(to: .climate) })
            ) {
                Group {
                    if store.units == .metric {
                        Picker("Weight", selection: $weightKgChoice) {
                            ForEach(30...200, id: \.self) { Text("\($0) kg").tag($0) }
                        }
                    } else {
                        Picker("Weight", selection: $weightLbChoice) {
                            ForEach(66...440, id: \.self) { Text("\($0) lb").tag($0) }
                        }
                    }
                }
                .pickerStyle(.wheel)
                .frame(maxWidth: .infinity)
                .background(Theme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            }

        case .climate:
            QuestionPage(
                title: "What's the weather like where you live?",
                subtitle: "Warm days mean more sweat, so more water.",
                primary: ("Next", { go(to: .schedule) })
            ) {
                DesertScene(sky: climateSky)
                    .frame(height: 140)
                    .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                ForEach(Climate.allCases) { option in
                    OptionCard(
                        symbol: option.symbol,
                        title: option.title,
                        note: option.note,
                        selected: climate == option
                    ) { climateRaw = option.rawValue }
                }
            }

        case .schedule:
            QuestionPage(
                title: "When does your day start and end?",
                subtitle: "Reminders only come while you're awake.",
                primary: ("Next", { goalMl = suggestedGoal; go(to: .goal) })
            ) {
                VStack(spacing: 0) {
                    timeRow(symbol: "sunrise", title: "Wake up", minutes: $wakeMinutes)
                    Divider().padding(.leading, 52)
                    timeRow(symbol: "moon", title: "Sleep", minutes: $sleepMinutes)
                }
                .background(Theme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            }

        case .goal:
            QuestionPage(
                title: "Your daily goal",
                subtitle: goalReason,
                primary: ("Sounds good", { go(to: .reminders) })
            ) {
                VStack(spacing: 20) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text(store.units.big(goalMl))
                            .font(.system(size: 72, weight: .bold, design: .rounded))
                            .contentTransition(.numericText())
                        Text(store.units.bigUnit)
                            .font(.system(size: 28, weight: .semibold, design: .rounded))
                            .foregroundStyle(.secondary)
                    }
                    .foregroundStyle(Theme.ink)
                    .animation(.snappy, value: goalMl)

                    HStack(spacing: 12) {
                        roundButton("minus") { goalMl = max(1000, goalMl - 100) }
                        roundButton("plus") { goalMl = min(6000, goalMl + 100) }
                    }

                    Text("Water, tea, coffee and milk all count. You can change this anytime.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 28)
                .background(Theme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            }

        case .reminders:
            QuestionPage(
                title: "Want a little rain cloud to nudge you?",
                subtitle: "It drifts by every 2 hours between \(DayWindow.label(wakeMinutes + 60)) and \(DayWindow.label(sleepMinutes - 60)). Never at night.",
                primary: ("Yes, send the cloud", { turnOnReminders() }),
                secondary: ("Not now", { go(to: .firstDrop) })
            ) {
                VStack(spacing: 18) {
                    Image(systemName: "cloud.rain.fill")
                        .font(.system(size: 52))
                        .foregroundStyle(Theme.water)
                    // A preview of what a reminder looks like.
                    HStack(spacing: 12) {
                        Image(systemName: "drop.fill")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(.white)
                            .frame(width: 36, height: 36)
                            .background(Theme.water, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Sip")
                                .font(.subheadline.weight(.semibold))
                            Text("A little rain cloud is passing by. Time for a sip?")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(12)
                    .background(Color.white, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                .frame(maxWidth: .infinity)
                .padding(20)
                .background(Theme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            }

        case .firstDrop:
            firstDropPage
        }
    }

    private var firstDropPage: some View {
        let primary: (String, () -> Void) = loggedFirstDrop
            ? ("Go to Sip", { finish() })
            : ("Log a drink · \(store.amount(store.glassMl))", { logFirstDrop() })
        let secondary: (String, () -> Void)? = loggedFirstDrop ? nil : ("Skip for now", { finish() })
        return QuestionPage(
            title: loggedFirstDrop ? "Look, something's growing" : "Plant your first drop",
            subtitle: loggedFirstDrop
                ? "Every drink brings your desert a little more to life."
                : "Had something to drink today? Log it and watch the desert wake up.",
            primary: primary,
            secondary: secondary
        ) {
            ZStack(alignment: .top) {
                DesertScene(sky: .day, wet: loggedFirstDrop, sprout: loggedFirstDrop)
                if !loggedFirstDrop {
                    FallingDrop()
                        .padding(.top, 60)
                }
            }
            .frame(height: 300)
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            .onTapGesture { if !loggedFirstDrop { logFirstDrop() } }
        }
    }

    // MARK: - Small pieces

    private func timeRow(symbol: String, title: String, minutes: Binding<Int>) -> some View {
        HStack(spacing: 16) {
            Image(systemName: symbol)
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(Theme.accent)
                .frame(width: 24)
            DatePicker(
                title,
                selection: Binding(
                    get: { DayWindow.date(from: minutes.wrappedValue) },
                    set: { minutes.wrappedValue = DayWindow.minutes(from: $0) }
                ),
                displayedComponents: .hourAndMinute
            )
            .font(.body.weight(.semibold))
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
    }

    private func roundButton(_ symbol: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 18, weight: .bold))
                .foregroundStyle(Theme.ink)
                .frame(width: 56, height: 56)
                .background(Color.white, in: Circle())
        }
    }

    // MARK: - Logic

    private var enteredWeightKg: Double? { weightKg > 0 ? weightKg : nil }

    private var suggestedGoal: Int {
        GoalAdvisor.suggest(weightKg: enteredWeightKg, climate: climate)
    }

    private var goalReason: String {
        let suggestion = "We suggest \(store.amount(suggestedGoal))"
        if let kg = enteredWeightKg {
            let weight = store.units == .metric ? "\(Int(kg)) kg" : "\(Int((kg / 0.4536).rounded())) lb"
            return "\(suggestion), based on \(weight) and a \(climate.title.lowercased()) climate."
        }
        return "\(suggestion) for a \(climate.title.lowercased()) climate."
    }

    private func saveWeight() {
        weightKg = store.units == .metric ? Double(weightKgChoice) : Double(weightLbChoice) * 0.4536
    }

    private func go(to next: Step, back: Bool = false) {
        goingBack = back
        step = next
    }

    private var climateSky: DesertScene.Sky {
        switch climate {
        case .cool: .fog
        case .mild: .softSun
        case .hot: .blazing
        }
    }

    private func turnOnReminders() {
        Task {
            remindersOn = await Reminders.enable(everyHours: reminderHours)
            go(to: .firstDrop)
        }
    }

    private func logFirstDrop() {
        store.goalMl = goalMl
        store.addGlass()
        loggedFirstDrop = true
    }

    private func finish() {
        store.goalMl = goalMl
        onboarded = true
    }

    // MARK: - Screenshot helpers (DEBUG launch arguments only)

    private static var startStep: Step {
        #if DEBUG
        let defaults = UserDefaults.standard
        if defaults.object(forKey: "onboardingStep") != nil,
           let step = Step(rawValue: defaults.integer(forKey: "onboardingStep")) {
            return step
        }
        #endif
        return .splash
    }

    private static var stayOnSplash: Bool {
        #if DEBUG
        return UserDefaults.standard.object(forKey: "onboardingStep") != nil
        #else
        return false
        #endif
    }
}

/// The small splash screen: a dry desert at dusk, with one drop falling.
private struct SplashView: View {
    @State private var appeared = false

    var body: some View {
        ZStack {
            DesertScene(sky: .dusk)
                .ignoresSafeArea()
            VStack(spacing: 10) {
                Text("Sip")
                    .font(.system(size: 48, weight: .bold))
                    .foregroundStyle(.white)
                Text("Drink a little, often.")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.white.opacity(0.85))
                FallingDrop()
                    .padding(.top, 24)
            }
            .offset(y: -80)
            .opacity(appeared ? 1 : 0)
            .scaleEffect(appeared ? 1 : 0.9)
        }
        .onAppear {
            withAnimation(.easeOut(duration: 0.8)) { appeared = true }
        }
    }
}

/// One question: bold title, grey subtitle, the answer area, and buttons at the bottom.
private struct QuestionPage<Content: View>: View {
    let title: String
    let subtitle: String
    let primary: (String, () -> Void)
    var secondary: (String, () -> Void)? = nil
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title)
                .font(.system(size: 30, weight: .bold))
                .foregroundStyle(Theme.ink)
                .padding(.top, 28)
            Text(subtitle)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .padding(.top, 8)

            VStack(spacing: 12) {
                content()
            }
            .padding(.top, 28)

            Spacer(minLength: 16)

            Button(action: primary.1) {
                Text(primary.0)
                    .font(.headline)
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .frame(height: 56)
                    .background(Theme.ink, in: Capsule())
            }
            if let secondary {
                Button(action: secondary.1) {
                    Text(secondary.0)
                        .font(.headline)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                        .frame(height: 44)
                }
                .padding(.top, 4)
            }
        }
    }
}

/// A tappable answer card with an icon, a title and a note.
private struct OptionCard: View {
    let symbol: String
    let title: String
    let note: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 14) {
                Image(systemName: symbol)
                    .font(.system(size: 20, weight: .semibold))
                    .foregroundStyle(selected ? Theme.accent : Theme.ink)
                    .frame(width: 28)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                        .font(.body.weight(.semibold))
                        .foregroundStyle(Theme.ink)
                    Text(note)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 22))
                    .foregroundStyle(selected ? Theme.accent : Color(.systemGray4))
            }
            .padding(16)
            .background(Theme.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 20, style: .continuous)
                    .strokeBorder(selected ? Theme.accent : .clear, lineWidth: 1.5)
            )
        }
        .buttonStyle(.plain)
    }
}
