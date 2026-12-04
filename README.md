# Sip 💧

A tiny water reminder. Log a drink by pouring it into a real 3D glass, and watch the water on
the home screen rise in the colours of what you drank.

Built with React Native, Expo and three.js (drawing straight into an expo-gl view).
The SwiftUI version lives in this repository's history and on the `claude/project-thread-kyvbpr` branch.

- **Onboarding** (first launch): desert splash, units, weight, climate (the sky changes), wake and
  sleep, a suggested goal, rain-cloud reminders, and "plant your first drop".
- **Home**: a soft drink-coloured water level, To go and Streak, today's sips (swipe left to delete).
- **Add a drink**: a 3D glass for each drink. Drag up or down to pour, drag sideways to spin it
  (it springs back). Drinks sit in a row at the bottom.
- **Settings**: goal, your glass, units, reminders, the last 7 days.
- Everything is stored on the phone. No accounts, no internet.

## Run it in the iPhone simulator

You need a Mac with Xcode (for the simulator) and Node.js 22 or newer (`node -v` to check).

```bash
git clone https://github.com/amruthakuduva-byte/water-reminder-ios.git
cd water-reminder-ios
git checkout claude/project-thread-tixiob   # until the pull request is merged
npm install
npx expo start
```

When Expo is running, press **`i`** in Terminal. It opens the iPhone simulator, installs Expo Go
there and starts Sip. Leave `npx expo start` running: every time you save a file, the app updates.

- To see onboarding again: in the simulator, long-press Expo Go and remove it (or Device → Erase All
  Content and Settings), then press `i` again.
- On your own iPhone: install **Expo Go** from the App Store, then scan the QR code in Terminal with
  the Camera app (same Wi-Fi). If it won't connect, run `npx expo start --tunnel`.
- Press **`w`** to open it in your browser. The 3D glass works there too.

## Where to change things

| I want to… | Open | Change |
|---|---|---|
| Change colours | `src/theme.ts`, `src/drinks.ts` | Any colour. Drink colours also tint the water and the 3D drink. |
| Change how the glass spins and springs back | `src/three/physics.ts` | `Spin` numbers at the top (`stiffness`, `damping`, `maxYaw`) |
| Make the drink slosh more or less | `src/three/physics.ts` | `Slosh` (`k`, `c`, `kt`, `ct`) |
| Change a glass's shape | `src/three/glassShapes.ts` | `PROFILES`: the outline of each glass |
| Make the glass clearer or frostier | `src/three/GlassStage.ts` | the `glass` material (`opacity`, `roughness`, `color`) |
| Pour faster or slower | `src/add/GlassPicker.tsx` | `POUR_DISTANCE`, `CAPACITY`, `STEP` |
| Change the drinks in the row | `src/drinks.ts` | `DRINK_CHOICES` |
| Change onboarding questions | `src/onboarding/Onboarding.tsx` | each `case` is one screen |
| Change reminder messages | `src/reminders.ts` | `MESSAGES` |

## 3D models

The water glass is "French Water Glass" by deadlygeek
([Sketchfab](https://sketchfab.com/3d-models/french-water-glass-10fe3d13e1d24c358ee0a88fb29f8840),
CC BY 4.0, credited in Settings). It was converted from USDZ to glTF: `assets/models/glass-french.glb`.
The app reads a packed copy of it (`src/three/models/frenchGlass.ts`) so it loads instantly in Expo Go
without reading files. To swap in another model: `python3 scripts/pack-model.py my.glb src/three/models/frenchGlass.ts out.glb`
(needs `pip install trimesh numpy scipy networkx`).

The tea cup and saucer come from Amrutha's `Cup.blend`. It was exported from Blender (cup and saucer
only, simplified to about 27k triangles) to `assets/models/teacup.glb`, then packed into
`src/three/models/teacup.ts` the same way:
`python3 scripts/pack-model.py assets/models/teacup.glb src/three/models/teacup.ts out.glb teacup "credit" "source"`.
Its inside shape (for the tea) is the table in `TEACUP` in `src/three/glassShapes.ts`.

The other glasses are drawn in code.

## Putting it on the App Store later

Expo's EAS service builds the real app in the cloud: `npx eas-cli build -p ios`, then
`npx eas-cli submit`. You'll need an Apple Developer account ($99 a year).
