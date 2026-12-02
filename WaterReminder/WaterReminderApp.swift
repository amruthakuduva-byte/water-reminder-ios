import SwiftUI

@main
struct WaterReminderApp: App {
    @StateObject private var store = WaterStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .preferredColorScheme(.light) // keep the clean white look
        }
    }
}

/// Shows onboarding the first time, then the home screen.
struct RootView: View {
    // (The default reads UserDefaults directly so the screenshot workflow can pass `-onboarded YES`.)
    @AppStorage("onboarded") private var onboarded = UserDefaults.standard.bool(forKey: "onboarded")

    var body: some View {
        ZStack {
            if onboarded {
                ContentView()
                    .transition(.opacity)
            } else {
                OnboardingView()
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.4), value: onboarded)
    }
}
