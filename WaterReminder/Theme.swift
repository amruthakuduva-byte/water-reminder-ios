import SwiftUI

/// All the colours in one place. Change a value here and the whole app follows.
enum Theme {
    static let background = Color.white
    static let ink = Color(red: 0.08, green: 0.08, blue: 0.10)        // bold text + main button
    static let card = Color(red: 0.96, green: 0.96, blue: 0.97)        // light grey rounded cards
    static let line = Color(red: 0.86, green: 0.87, blue: 0.90)        // glass outline

    static let water = Color(red: 0.42, green: 0.68, blue: 1.00)
    static let waterDeep = Color(red: 0.22, green: 0.48, blue: 0.95)

    static let accent = Color(red: 0.52, green: 0.38, blue: 0.98)      // the little purple touches

    static let leaf = Color(red: 0.36, green: 0.74, blue: 0.47)
    static let stem = Color(red: 0.30, green: 0.62, blue: 0.40)
    static let pot = Color(red: 0.93, green: 0.62, blue: 0.48)
    static let potRim = Color(red: 0.87, green: 0.53, blue: 0.40)
}
