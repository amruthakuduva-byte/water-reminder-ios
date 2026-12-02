import Foundation

/// Keeps track of how much you drink each day, in millilitres. Everything is saved on this iPhone (UserDefaults).
/// Each day has its own entry, so "today" starts at zero automatically after midnight.
final class WaterStore: ObservableObject {
    private static let defaults = UserDefaults.standard
    private enum Keys {
        static let history = "historyMl"
        static let goal = "goalMl"
        static let glass = "glassMl"
        static let style = "fillerStyle"
        static let units = "units"
        static let sips = "sips"
        static let usual = "usualMl"
    }

    /// "2026-12-02" -> millilitres drunk that day
    @Published private(set) var history: [String: Int]
    @Published private(set) var todayKey: String
    /// Every drink you logged (the last 60 days), newest last.
    @Published private(set) var sips: [Sip]
    /// How much you usually have of each drink, so the wheel starts at the right amount.
    @Published private(set) var usualMl: [String: Int]

    /// Daily goal from drinks, in ml.
    @Published var goalMl: Int {
        didSet { Self.defaults.set(goalMl, forKey: Keys.goal) }
    }
    /// The size of your glass. Each tap adds this much.
    @Published var glassMl: Int {
        didSet { Self.defaults.set(glassMl, forKey: Keys.glass) }
    }
    @Published var style: FillerStyle {
        didSet { Self.defaults.set(style.rawValue, forKey: Keys.style) }
    }
    /// ml/L or oz. Only changes how amounts are shown.
    @Published var units: Units {
        didSet { Self.defaults.set(units.rawValue, forKey: Keys.units) }
    }

    init() {
        history = Self.defaults.dictionary(forKey: Keys.history) as? [String: Int] ?? [:]
        let savedGoal = Self.defaults.integer(forKey: Keys.goal)
        goalMl = savedGoal > 0 ? savedGoal : 2200
        let savedGlass = Self.defaults.integer(forKey: Keys.glass)
        glassMl = savedGlass > 0 ? savedGlass : 250
        style = FillerStyle(rawValue: Self.defaults.string(forKey: Keys.style) ?? "") ?? .glass
        units = Units(rawValue: Self.defaults.string(forKey: Keys.units) ?? "") ?? Units.localDefault
        todayKey = Self.key(for: .now)
        if let data = Self.defaults.data(forKey: Keys.sips),
           let saved = try? JSONDecoder().decode([Sip].self, from: data) {
            sips = saved
        } else {
            sips = []
        }
        usualMl = Self.defaults.dictionary(forKey: Keys.usual) as? [String: Int] ?? [:]

        #if DEBUG
        // Used by the screenshot workflow: launch with `-demoCount 5` to pretend 5 drinks today
        // (a mix of water, coffee and juice), plus a 3-day streak before today.
        let demo = Self.defaults.integer(forKey: "demoCount")
        if demo > 0 {
            let mix: [Drink] = [.water, .coffee, .water, .juice, .water, .tea, .water, .water, .juice, .water]
            sips = (0..<demo).map { i in
                Sip(date: Date.now.addingTimeInterval(Double(i - demo) * 3600), drink: mix[i % mix.count], ml: glassMl)
            }
            history[todayKey] = demo * glassMl
            for back in 1...3 {
                if let day = Calendar.current.date(byAdding: .day, value: -back, to: .now) {
                    history[Self.key(for: day)] = goalMl
                }
            }
        }
        #endif
    }

    var todayMl: Int { history[todayKey] ?? 0 }

    /// "250 ml" or "8 oz", in the units you picked.
    func amount(_ ml: Int) -> String { units.amount(ml) }
    var progress: Double { min(Double(todayMl) / Double(max(goalMl, 1)), 1) }
    var reachedGoal: Bool { todayMl >= goalMl }

    /// Adds one glass of water (your usual glass size).
    func addGlass() {
        add(.water, ml: glassMl)
    }

    /// Logs a drink and remembers the amount as your usual for that drink.
    func add(_ drink: Drink, ml: Int) {
        refreshDay()
        sips.append(Sip(date: .now, drink: drink, ml: ml))
        history[todayKey] = todayMl + ml
        usualMl[drink.rawValue] = ml
        save()
    }

    /// Takes a logged drink back out (swipe to delete).
    func remove(_ sip: Sip) {
        guard let index = sips.firstIndex(of: sip) else { return }
        sips.remove(at: index)
        let key = Self.key(for: sip.date)
        history[key] = max(0, (history[key] ?? 0) - sip.ml)
        save()
    }

    /// Undo: removes today's last drink, or a glass for days logged before drinks had types.
    func removeGlass() {
        refreshDay()
        if let last = todaySips.first {
            remove(last)
        } else if todayMl > 0 {
            history[todayKey] = max(0, todayMl - glassMl)
            save()
        }
    }

    /// Today's drinks, newest first.
    var todaySips: [Sip] {
        Array(sips.filter { Self.key(for: $0.date) == todayKey }.reversed())
    }

    /// How much you usually have of a drink. Water starts at your glass size.
    func usual(_ drink: Drink) -> Int {
        usualMl[drink.rawValue] ?? (drink == .water ? glassMl : drink.defaultMl)
    }

    /// Today's drinks by type with their share of the total, biggest first. Used to colour the water.
    var todayMix: [(drink: Drink, share: Double)] {
        var totals: [Drink: Int] = [:]
        for sip in todaySips { totals[sip.drink, default: 0] += sip.ml }
        let logged = totals.values.reduce(0, +)
        // Older days were logged before drinks had types, so count anything unexplained as water.
        if todayMl > logged { totals[.water, default: 0] += todayMl - logged }
        let total = Double(max(totals.values.reduce(0, +), 1))
        return totals
            .map { (drink: $0.key, share: Double($0.value) / total) }
            .sorted { $0.share > $1.share }
    }

    /// Days in a row you reached your goal. Today counts once you reach it,
    /// and a streak isn't broken just because today isn't done yet.
    var streak: Int {
        let calendar = Calendar.current
        var day = calendar.startOfDay(for: .now)
        if !reachedGoal, let yesterday = calendar.date(byAdding: .day, value: -1, to: day) { day = yesterday }
        var count = 0
        while (history[Self.key(for: day)] ?? 0) >= goalMl, count < 3650 {
            count += 1
            guard let previous = calendar.date(byAdding: .day, value: -1, to: day) else { break }
            day = previous
        }
        return count
    }

    /// Call when the app comes back to the screen, so a new day starts fresh.
    func refreshDay() {
        let key = Self.key(for: .now)
        if key != todayKey { todayKey = key }
    }

    /// The last `days` days, oldest first, for the little history chart.
    func recentDays(_ days: Int = 7) -> [DayTotal] {
        let calendar = Calendar.current
        let today = calendar.startOfDay(for: .now)
        return (0..<days).reversed().compactMap { offset in
            guard let date = calendar.date(byAdding: .day, value: -offset, to: today) else { return nil }
            return DayTotal(date: date, ml: history[Self.key(for: date)] ?? 0)
        }
    }

    private func save() {
        Self.defaults.set(history, forKey: Keys.history)
        Self.defaults.set(usualMl, forKey: Keys.usual)
        // Keep the drink list small: the daily totals in `history` are kept forever anyway.
        let cutoff = Date.now.addingTimeInterval(-60 * 24 * 3600)
        sips.removeAll { $0.date < cutoff }
        if let data = try? JSONEncoder().encode(sips) {
            Self.defaults.set(data, forKey: Keys.sips)
        }
    }

    static func key(for date: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}

struct DayTotal: Identifiable {
    let date: Date
    let ml: Int
    var id: Date { date }
}
