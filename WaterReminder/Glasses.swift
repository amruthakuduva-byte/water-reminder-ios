import Foundation

/// The glasses you can pick in Settings. Each tap adds the size of your glass.
/// Add your own here: a name and how many millilitres it holds.
struct GlassPreset: Identifiable {
    let name: String
    let ml: Int
    var id: String { name }
}

struct SuggestedGoal: Identifiable {
    let label: String
    let ml: Int
    var id: Int { ml }
}

enum Glasses {
    static let presets = [
        GlassPreset(name: "Small glass", ml: 200),
        GlassPreset(name: "Standard glass", ml: 250),
        GlassPreset(name: "Mug", ml: 300),
        GlassPreset(name: "IKEA POKAL", ml: 350),
        GlassPreset(name: "Water bottle", ml: 500),
    ]

    /// Suggested daily goals from drinks (about 80% of total water; the rest comes from food).
    /// Source: National Academies, 2.7 L (women) and 3.7 L (men) total water a day.
    static let suggestedGoals = [
        SuggestedGoal(label: "Typical for women", ml: 2200),
        SuggestedGoal(label: "Typical for men", ml: 3000),
    ]
}

/// 2200 -> "2.2"
func litres(_ ml: Int) -> String {
    String(format: "%.1f", Double(ml) / 1000)
}

/// 2200 -> "2.2 L", 250 -> "250 ml"
func amount(_ ml: Int) -> String {
    ml >= 1000 ? "\(litres(ml)) L" : "\(ml) ml"
}
