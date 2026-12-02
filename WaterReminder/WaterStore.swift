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
    }

    /// "2026-12-02" -> millilitres drunk that day
    @Published private(set) var history: [String: Int]
    @Published private(set) var todayKey: String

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

        #if DEBUG
        // Used by the screenshot workflow: launch with `-demoCount 5` to pretend 5 glasses today.
        let demo = Self.defaults.integer(forKey: "demoCount")
        if demo > 0 { history[todayKey] = demo * glassMl }
        #endif
    }

    var todayMl: Int { history[todayKey] ?? 0 }

    /// "250 ml" or "8 oz", in the units you picked.
    func amount(_ ml: Int) -> String { units.amount(ml) }
    var progress: Double { min(Double(todayMl) / Double(max(goalMl, 1)), 1) }
    var reachedGoal: Bool { todayMl >= goalMl }

    func addGlass() {
        refreshDay()
        history[todayKey] = todayMl + glassMl
        saveHistory()
    }

    func removeGlass() {
        refreshDay()
        guard todayMl > 0 else { return }
        history[todayKey] = max(0, todayMl - glassMl)
        saveHistory()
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

    private func saveHistory() {
        Self.defaults.set(history, forKey: Keys.history)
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
