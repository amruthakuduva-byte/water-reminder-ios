# Sip 💧

A tiny water reminder for iPhone. Tap to add a glass and watch it fill up.

- One screen. Tap the glass (or the button) to add a drink, `−` to undo. Every drink counts: water, tea, coffee, milk.
- Daily goal in litres (default 2.2 L), resets every day on its own.
- Settings sheet: goal (suggested 2.2 L or 3.0 L), your glass size, Glass or Plant look, gentle reminders (9 AM to 9 PM), last 7 days.
- (A React Native / Expo version of the same app lives on the `expo` branch.)
- Everything is stored on the phone. No accounts, no internet.

## Run it

1. Open `WaterReminder.xcodeproj` in Xcode 16 or newer.
2. Pick an iPhone simulator at the top and press ▶︎ (Cmd+R).
3. On your own iPhone: click the project in the sidebar → **Signing & Capabilities** → choose your
   Personal Team. If Xcode says the bundle identifier is taken, change it to something of your own
   (e.g. `com.yourname.sip`).

## Where to change the look

| I want to… | Open | Change |
|---|---|---|
| Change colours | `WaterReminder/Theme.swift` | Any colour value. The whole app follows. |
| Make the waves bigger, faster, more splashy | `Fillers/GlassFiller.swift` | `waveHeight`, `waveSpeed`, `sloshBoost`, `bubbleCount` at the top |
| Change the glass shape | `Fillers/GlassFiller.swift` | `GlassShape` (`taper` = how narrow the bottom is, `radius` = bottom corners) |
| More leaves, different flower | `Fillers/PlantFiller.swift` | `leafSpots`, and the `Flower` view |
| Make the fill bouncier or calmer | `ContentView.swift` | `.spring(response: 0.6, dampingFraction: 0.62)` (lower damping = more bounce) |
| Change the "+250 ml" that floats up | `ContentView.swift` | `PlusOne` at the bottom |
| Change reminder messages | `Reminders.swift` | `messages` |
| Add a glass to the list, or change the suggested goals | `Glasses.swift` | `presets`, `suggestedGoals` |

Every filler file has a **#Preview** at the bottom. Open the file and press Option+Cmd+Return
to see it live next to the code while you tweak.

## Make your own filler (a cat, a fish tank, a balloon…)

A filler is just a view that draws itself from `progress` (0 = nothing yet, 1 = goal reached).

1. Duplicate `Fillers/PlantFiller.swift` and rename it, e.g. `CatFiller.swift` and `struct CatFiller: Filler`.
2. Draw whatever you like using `progress`. Anything you base on it (size, position, opacity, colour)
   animates automatically.
3. In `Fillers/Filler.swift`, add `case cat`, a title, and `case .cat: CatFiller(progress: progress)`.

It then appears in Settings → Look.
