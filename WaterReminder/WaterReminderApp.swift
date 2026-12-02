import SwiftUI

@main
struct WaterReminderApp: App {
    @StateObject private var store = WaterStore()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
                .preferredColorScheme(.light) // keep the clean white look
        }
    }
}
