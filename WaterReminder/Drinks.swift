import SwiftUI

/// The drinks you can pick in the wheel. Every drink counts toward your goal.
/// Each one has its own colour, which shows up in the water on the home screen.
enum Drink: String, CaseIterable, Identifiable, Codable {
    case milk, coffee, tea, water, juice, sparkling, smoothie

    var id: String { rawValue }

    var name: String {
        switch self {
        case .milk: "Milk"
        case .coffee: "Coffee"
        case .tea: "Tea"
        case .water: "Water"
        case .juice: "Juice"
        case .sparkling: "Sparkling"
        case .smoothie: "Smoothie"
        }
    }

    /// A sensible first amount, before you've logged this drink yourself.
    var defaultMl: Int {
        switch self {
        case .coffee: 250
        case .tea, .smoothie: 300
        case .sparkling: 330
        case .milk: 200
        case .water, .juice: 250
        }
    }

    /// The strong colour, for dots and the middle of the swatch.
    var color: Color {
        switch self {
        case .milk: Color(red: 0.90, green: 0.87, blue: 0.82)
        case .coffee: Color(red: 0.66, green: 0.44, blue: 0.25)
        case .tea: Color(red: 0.85, green: 0.60, blue: 0.31)
        case .water: Color(red: 0.29, green: 0.56, blue: 0.96)
        case .juice: Color(red: 0.96, green: 0.60, blue: 0.18)
        case .sparkling: Color(red: 0.45, green: 0.78, blue: 0.88)
        case .smoothie: Color(red: 0.90, green: 0.55, blue: 0.66)
        }
    }

    /// The pale colour, for the soft gradient on the home screen and the swatch highlight.
    var soft: Color {
        switch self {
        case .milk: Color(red: 0.96, green: 0.94, blue: 0.90)
        case .coffee: Color(red: 0.86, green: 0.71, blue: 0.59)
        case .tea: Color(red: 0.94, green: 0.80, blue: 0.58)
        case .water: Color(red: 0.55, green: 0.74, blue: 0.97)
        case .juice: Color(red: 1.00, green: 0.79, blue: 0.55)
        case .sparkling: Color(red: 0.70, green: 0.89, blue: 0.94)
        case .smoothie: Color(red: 0.96, green: 0.70, blue: 0.79)
        }
    }
}

/// One drink you logged.
struct Sip: Codable, Identifiable, Equatable {
    var id = UUID()
    var date: Date
    var drink: Drink
    var ml: Int
}

/// The round colour swatch used in the wheel and the sips list.
struct DrinkSwatch: View {
    let drink: Drink
    var size: CGFloat = 72

    var body: some View {
        Circle()
            .fill(
                RadialGradient(
                    colors: [drink.soft.opacity(0.6), drink.soft, drink.color],
                    center: UnitPoint(x: 0.35, y: 0.35),
                    startRadius: 0,
                    endRadius: size * 0.6
                )
            )
            .overlay(Circle().strokeBorder(.white.opacity(0.55), lineWidth: size * 0.08))
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}
