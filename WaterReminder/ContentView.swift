import SwiftUI

/// The one and only screen.
struct ContentView: View {
    @EnvironmentObject private var store: WaterStore
    @Environment(\.scenePhase) private var scenePhase
    @State private var showSettings = UserDefaults.standard.bool(forKey: "demoSettings") // screenshot workflow only
    @State private var pops: [UUID] = []   // the floating "+1"s
    @State private var squish = false

    var body: some View {
        VStack(spacing: 0) {
            header

            Spacer(minLength: 16)

            // The filler. Tap it to add a glass.
            ZStack {
                store.style.view(progress: store.progress)
                    .animation(.spring(response: 0.6, dampingFraction: 0.62), value: store.progress)

                ForEach(pops, id: \.self) { _ in PlusOne() }
            }
            .frame(maxWidth: 280, maxHeight: 380)
            .scaleEffect(squish ? 0.95 : 1)
            .contentShape(Rectangle())
            .onTapGesture(perform: addGlass)
            .accessibilityAddTraits(.isButton)
            .accessibilityLabel("Add a glass")

            counter
                .padding(.top, 24)

            Spacer(minLength: 16)

            buttons
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.background)
        .sensoryFeedback(.impact(weight: .light), trigger: store.count)
        .sensoryFeedback(.success, trigger: store.reachedGoal) { _, reached in reached }
        .sheet(isPresented: $showSettings) {
            SettingsSheet()
                .environmentObject(store)
        }
        .onChange(of: scenePhase) {
            if scenePhase == .active { store.refreshDay() }
        }
    }

    // MARK: - Pieces

    private var header: some View {
        HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 4) {
                Text("Water")
                    .font(.system(size: 34, weight: .bold))
                    .foregroundStyle(Theme.ink)
                Text(subtitle)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .contentTransition(.opacity)
                    .animation(.easeInOut, value: subtitle)
            }
            Spacer()
            Button {
                showSettings = true
            } label: {
                Image(systemName: "slider.horizontal.3")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Theme.ink)
                    .frame(width: 44, height: 44)
                    .background(Theme.card, in: Circle())
            }
            .accessibilityLabel("Settings")
        }
        .padding(.top, 12)
    }

    private var subtitle: String {
        if store.count == 0 { return "Tap to log your first glass" }
        if store.reachedGoal { return "Goal reached. Nicely done ✨" }
        let left = store.goal - store.count
        return "\(left) more to go today"
    }

    private var counter: some View {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text("\(store.count)")
                .font(.system(size: 56, weight: .bold, design: .rounded))
                .foregroundStyle(Theme.ink)
                .contentTransition(.numericText())
                .animation(.snappy, value: store.count)
            Text("/ \(store.goal)")
                .font(.system(size: 22, weight: .semibold, design: .rounded))
                .foregroundStyle(.secondary)
        }
    }

    private var buttons: some View {
        HStack(spacing: 12) {
            Button {
                store.removeGlass()
            } label: {
                Image(systemName: "minus")
                    .font(.system(size: 18, weight: .bold))
                    .foregroundStyle(Theme.ink)
                    .frame(width: 56, height: 56)
                    .background(Theme.card, in: Circle())
            }
            .disabled(store.count == 0)
            .opacity(store.count == 0 ? 0.4 : 1)
            .accessibilityLabel("Remove a glass")

            Button(action: addGlass) {
                Label("Add a glass", systemImage: "drop.fill")
                    .font(.headline)
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .frame(height: 56)
                    .background(Theme.ink, in: Capsule())
            }
        }
    }

    // MARK: - Actions

    private func addGlass() {
        store.addGlass()

        // A quick squish of the filler.
        withAnimation(.spring(response: 0.18, dampingFraction: 0.5)) { squish = true }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) {
            withAnimation(.spring(response: 0.35, dampingFraction: 0.45)) { squish = false }
        }

        // A floating "+1" that cleans itself up.
        let id = UUID()
        pops.append(id)
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
            pops.removeAll { $0 == id }
        }
    }
}

/// The little "+1" that floats up and fades out after each tap.
private struct PlusOne: View {
    @State private var flying = false

    var body: some View {
        Text("+1")
            .font(.system(size: 26, weight: .heavy, design: .rounded))
            .foregroundStyle(Theme.accent)
            .offset(x: flying ? 18 : 0, y: flying ? -150 : -40)
            .opacity(flying ? 0 : 1)
            .scaleEffect(flying ? 1.2 : 0.7)
            .allowsHitTesting(false)
            .onAppear {
                withAnimation(.easeOut(duration: 0.9)) { flying = true }
            }
    }
}

#Preview {
    ContentView()
        .environmentObject(WaterStore())
}
