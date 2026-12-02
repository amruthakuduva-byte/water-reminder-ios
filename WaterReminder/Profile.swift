import Foundation

/// How amounts are shown. Everything is stored in millilitres underneath.
enum Units: String, CaseIterable, Identifiable {
    case metric
    case imperial

    var id: String { rawValue }
    static let mlPerOz = 29.5735

    /// US phones start in ounces, everyone else in litres.
    static var localDefault: Units {
        Locale.current.measurementSystem == .us ? .imperial : .metric
    }

    var title: String {
        switch self {
        case .metric: "Litres and millilitres"
        case .imperial: "Ounces"
        }
    }

    var example: String {
        switch self {
        case .metric: "2.2 L a day, 250 ml a glass"
        case .imperial: "74 oz a day, 8 oz a glass"
        }
    }

    /// The big number on the home screen: "2.2" or "74"
    func big(_ ml: Int) -> String {
        switch self {
        case .metric: String(format: "%.1f", Double(ml) / 1000)
        case .imperial: "\(Int((Double(ml) / Units.mlPerOz).rounded()))"
        }
    }

    /// "L" or "oz"
    var bigUnit: String { self == .metric ? "L" : "oz" }

    /// "250 ml", "2.2 L" or "8 oz"
    func amount(_ ml: Int) -> String {
        switch self {
        case .metric: ml >= 1000 ? "\(big(ml)) L" : "\(ml) ml"
        case .imperial: "\(big(ml)) oz"
        }
    }
}

enum Climate: String, CaseIterable, Identifiable {
    case cool, mild, hot

    var id: String { rawValue }

    var title: String {
        switch self {
        case .cool: "Cool"
        case .mild: "Mild"
        case .hot: "Hot or humid"
        }
    }

    var note: String {
        switch self {
        case .cool: "Chilly most of the year"
        case .mild: "Not too hot, not too cold"
        case .hot: "Warm days, lots of sweating"
        }
    }

    var symbol: String {
        switch self {
        case .cool: "snowflake"
        case .mild: "cloud.sun"
        case .hot: "sun.max"
        }
    }
}

/// A simple starting point for the daily goal (from drinks). People can always change it.
enum GoalAdvisor {
    /// Rule of thumb: about 33 ml per kg of body weight, then adjusted for climate.
    /// Without a weight we start from 2.2 L, the typical drinks goal for adults.
    static let mlPerKg = 33.0
    static let hotBoost = 500.0
    static let coolReduction = 200.0

    static func suggest(weightKg: Double?, climate: Climate) -> Int {
        var ml = weightKg.map { $0 * mlPerKg } ?? 2200
        switch climate {
        case .cool: ml -= coolReduction
        case .mild: break
        case .hot: ml += hotBoost
        }
        let clamped = min(max(ml, 1500), 4500)
        return Int((clamped / 100).rounded()) * 100 // round to 0.1 L
    }
}

/// Wake and sleep times are stored as minutes after midnight (7 AM = 420).
enum DayWindow {
    static let defaultWake = 7 * 60
    static let defaultSleep = 23 * 60

    static func date(from minutes: Int) -> Date {
        Calendar.current.date(bySettingHour: minutes / 60, minute: minutes % 60, second: 0, of: .now) ?? .now
    }

    static func minutes(from date: Date) -> Int {
        let c = Calendar.current.dateComponents([.hour, .minute], from: date)
        return (c.hour ?? 0) * 60 + (c.minute ?? 0)
    }

    /// 420 -> "7 AM", 450 -> "7:30 AM"
    static func label(_ minutes: Int) -> String {
        date(from: minutes).formatted(date: .omitted, time: .shortened)
            .replacingOccurrences(of: ":00", with: "")
    }
}
