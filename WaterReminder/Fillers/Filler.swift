import SwiftUI

/// A "filler" is the thing in the middle of the screen that fills up as you drink.
///
/// The only rule: it takes a `progress` from 0 (nothing yet) to 1 (goal reached)
/// and draws itself. The main screen animates `progress` with a spring, so any
/// shape, offset, scale or opacity you base on it will animate for free.
///
/// To make your own:
///   1. Duplicate PlantFiller.swift (the simpler one) and rename it, e.g. CatFiller.
///   2. Draw anything you like from `progress`.
///   3. Add a case for it in `FillerStyle` below. It then shows up in Settings.
protocol Filler: View {
    init(progress: Double)
}

enum FillerStyle: String, CaseIterable, Identifiable {
    case glass
    case plant

    var id: String { rawValue }

    var title: String {
        switch self {
        case .glass: "Glass"
        case .plant: "Plant"
        }
    }

    @ViewBuilder
    func view(progress: Double) -> some View {
        switch self {
        case .glass: GlassFiller(progress: progress)
        case .plant: PlantFiller(progress: progress)
        }
    }
}
