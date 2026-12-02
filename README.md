# Sip 💧

A tiny water reminder. Tap to add a glass and watch it fill up.
Built with React Native and Expo. (The first SwiftUI version lives on the `swiftui` branch.)

- One screen. Tap the glass (or the button) to add a drink, `−` to undo. Every drink counts: water, tea, coffee, milk.
- Daily goal in litres (default 2.2 L), resets every day on its own.
- Settings sheet: goal (suggested 2.2 L or 3.0 L), your glass size, Glass or Plant look, gentle reminders (9 AM to 9 PM), last 7 days.
- Everything is stored on the phone. No accounts, no internet.

## Run it on your iPhone (no Xcode needed)

1. Install **Expo Go** from the App Store on your iPhone.
2. On your Mac, install [Node.js](https://nodejs.org) version 22 or newer (the LTS button). Check with `node -v`.
3. In Terminal:
   ```bash
   git clone https://github.com/amruthakuduva-byte/water-reminder-ios.git
   cd water-reminder-ios
   npm install
   npx expo start
   ```
4. A QR code appears. Scan it with your iPhone's **Camera** app and tap the banner. Sip opens in Expo Go.
   Your Mac and iPhone need to be on the same Wi-Fi. If it won't connect, stop it (Ctrl+C) and run
   `npx expo start --tunnel` instead.

Leave `npx expo start` running while you play. **Every time you save a file, the app on your phone
updates in a second or two.** Shake the phone to open the developer menu.

You can also press `w` in Terminal to open it in your browser.

## Where to change the look

| I want to… | Open | Change |
|---|---|---|
| Change colours | `src/theme.ts` | Any colour. The whole app follows. |
| Make the waves bigger, faster, more splashy | `src/fillers/GlassFiller.tsx` | `WAVE_HEIGHT`, `WAVE_SPEED`, `SLOSH_BOOST`, `BUBBLE_COUNT` at the top |
| More leaves, bigger leaves, more sway | `src/fillers/PlantFiller.tsx` | `LEAF_SPOTS`, `LEAF_LENGTH`, `LEAF_WIDTH`, `SWAY_DEGREES` at the top |
| Make the fill bouncier or calmer | `App.tsx` | `withSpring(..., { stiffness: 120, damping: 11 })` (lower damping = more bounce) |
| Change the "+1" that floats up | `src/components/PlusOne.tsx` | its colour, distance and timing |
| Change the words on screen | `App.tsx` | `subtitle` |
| Change reminder messages | `src/reminders.ts` | `MESSAGES` |
| Add a glass to the list, or change the suggested goals | `src/glasses.ts` | `GLASSES`, `SUGGESTED_GOALS` |

## Make your own filler (a cat, a fish tank, a balloon…)

A filler is a component that draws itself from `progress`, an animated number from 0 (nothing yet)
to 1 (goal reached). It already springs smoothly, so anything you base on it animates for free.

1. Copy `src/fillers/PlantFiller.tsx` to e.g. `src/fillers/CatFiller.tsx` and rename the component.
2. Draw whatever you like with [react-native-svg](https://github.com/software-mansion/react-native-svg)
   shapes, using `progress.value` inside `useAnimatedProps`.
3. Add it to `FILLERS` in `src/fillers/index.ts`. It then shows up in Settings → Look.

## Putting it on the App Store later

Expo's EAS service builds the real app for you in the cloud: `npx eas-cli build -p ios`, then
`npx eas-cli submit`. You'll need an Apple Developer account ($99 a year). The privacy label is
"Data Not Collected".
