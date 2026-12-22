# Crime Watch — React Native (Android & iOS)

Cross-platform React Native (Expo SDK 58 + TypeScript) conversion of the original Android Kotlin / Jetpack Compose **Crime Watch** personal safety app. Works cleanly on **both Android and iOS (iPhone / iPad)**.

## Key Features (100% Ported)

- **Dual-Mode Auth & Database (Works Immediately Offline + Optional Cloud Sync)**
  - Runs out of the box with zero configuration using persistent on-device `AsyncStorage` and local evidence storage.
  - Automatically upgrades to real-time **Firebase Auth + Firestore** when you populate `EXPO_PUBLIC_FIREBASE_*` in `.env` (uses the exact same Firestore database ID and collections as the original Android app: `users`, `contacts`, `agencies`, `sessions`, `events`).
- **Shield Dashboard**
  - Animated radar shield arm/disarm toggle for live GPS tracking
  - Live connectivity & offline sync status banner (tap to manually flush queue)
  - Missing permissions `AT RISK` warning banner with one-tap **Grant Now** and **App Settings**
  - Hands-free Voice SOS Trigger toggle, custom phrase, and built-in **Test Trigger**
  - Live telemetry (coordinates, battery level via `expo-battery`, reverse-geocoded street address, trusted circle count, last sync timestamp)
  - 3-second countdown launcher for **Discreet Emergency SOS**
  - Quick action cards: Anti-Theft Guard, Dispatch Alert bundle, Trusted Circle, Call Emergency
- **Discreet Emergency SOS Console**
  - Full-screen live camera preview (`expo-camera` `CameraView`) with front/back camera switching
  - Automatic snapshot capture on open + manual photo snapshot button
  - Video evidence recording (`recordAsync` / `stopRecording`) and 60-second segmented AAC audio evidence recording (`expo-audio`)
  - Ultra-dim **low-profile stealth overlay** (tap anywhere to reveal controls)
  - Hardware back-button interception on Android + **Owner Verification Required** PIN / Face ID / Touch ID / Fingerprint exit dialog
  - **Dispatch Trusted Circle** modal with WhatsApp, Broadcast SMS, Broadcast Email (with media attachments), Share Bundle, and per-contact call/message/email buttons
- **Anti-Theft Guard**
  - Configurable movement checkpoint drift radius slider (20–250 m) using Haversine distance calculation
  - Visual 3-checkpoint progress tracker (`Point 1 / 2 / 3`) that auto-triggers `THEFT_SUSPECTED` + audio capture
  - Configurable **Immediate SOS on 1st Failed Auth** vs. 3-attempt threshold
  - Salted SHA-256 Safe PIN pad with haptic feedback + native Face ID / Touch ID / Android Fingerprint disarm
  - Manual **Flag Theft**, **Email Alert**, and **WhatsApp Alert + Evidence** actions
- **Trusted Circle (Loved Ones & Security Agencies)**
  - Full create/edit/delete CRUD for trusted contacts (priority 1–5, live GPS & media alert flags) and security agencies (Police, Private Security, Ambulance, Fire Dept, Campus Security)
  - One-tap Call, WhatsApp, SMS, and Email dispatch per contact/agency
- **Monitor & History**
  - **My Incidents** & **Shared** live monitoring tabs
  - Local Evidence Clips vault (`CW_PHOTO_*.jpg`, `CW_VIDEO_*.mp4`, `CW_AUDIO_*.m4a`) via `expo-file-system` with in-app photo preview, native preview/share, and delete
  - Interactive session timeline modal displaying GPS breadcrumbs, checkpoints, auth failures, SOS events, and one-tap **Open Map** (Apple Maps on iOS, Google Maps on Android)
- **Profile Setup & Security Settings**
  - Onboarding setup with name, phone, recovery email, safety note, 4–6 digit Safe PIN (salted SHA-256 via `expo-crypto`), biometric toggle, and GPS publish interval slider
  - Settings modal with PIN change, biometric toggle, Voice SOS phrase editor, failed-auth mode switch, GPS interval slider, and Sign Out
- **Responsive Layout**
  - Bottom tab bar on phones (iPhone & Android)
  - Side Navigation Rail on tablets (iPad & Android tablets, width >= 600px)

## Project Structure

```text
CrimeWatchApp/
├── App.tsx                             # Root font loader, splash screen, SafeAreaProvider
├── app.json                            # iOS Info.plist & Android permissions + Expo plugins
├── eas.json                            # EAS Build profiles (development / preview APK / production)
├── .env.example                        # Optional Firebase cloud sync config
├── assets/
│   ├── fonts/                          # Inter, SpaceGrotesk, JetBrainsMono (copied from original app)
│   └── images/                         # Shield hero banner & app icons
├── firebase/                           # Original firestore.rules & firebase-blueprint.json
└── src/
    ├── theme/index.ts                  # Tactical dark palette, typography, radii
    ├── types/models.ts                 # Shared domain models & enums
    ├── security/                       # Salted SHA-256 PIN & Face ID/Touch ID/Fingerprint helpers
    ├── media/evidenceStorage.ts        # expo-file-system v58 local evidence vault
    ├── voice/voiceTriggerManager.ts    # Voice SOS trigger manager
    ├── util/                           # Formatters, Haversine, AlertMessageBuilder, EmergencyIntents, Geocoder
    ├── data/                           # Firebase dual-mode config, Repository, OfflineSyncManager
    ├── services/protectionService.ts   # Live GPS, checkpoints, battery, audio segments, notifications
    ├── context/CrimeWatchContext.tsx   # Unified app state & actions
    ├── components/                     # RadarShieldButton, PinEntryPad, StatusBadge, ToastBanner, UiPrimitives
    ├── navigation/AppShell.tsx         # Phone bottom tabs + tablet side rail + fullscreen SOS host
    └── screens/                        # Auth, Setup, Shield, Circle, Anti-Theft, Monitor, Discreet SOS, Settings
```

## How to Run on Android & iOS

### 1. Install dependencies (if not already installed)
```bash
cd CrimeWatchApp
npm install
```

### 2. Start the Expo dev server
```bash
npx expo start
```
- **iPhone (iOS)**: Install **Expo Go** from the App Store and scan the QR code with the Camera app.
- **Android**: Install **Expo Go** from Google Play and scan the QR code inside Expo Go.
- **Android Emulator**: Press `a` in the terminal.
- **iOS Simulator** (macOS): Press `i` in the terminal.

### 3. Build Standalone Installable Apps (APK / IPA)
Using Expo EAS Build (no local Xcode or Android Studio required):
```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview   # Generates installable .apk
npx eas-cli@latest build --platform ios --profile preview       # Generates iOS build
```

### 4. Optional: Enable Cloud Sync with Firebase
1. Copy `.env.example` to `.env`
2. Fill in your Firebase Web App credentials (`EXPO_PUBLIC_FIREBASE_API_KEY`, etc.)
3. Deploy `firebase/firestore.rules` to your Firestore database
4. Restart `npx expo start -c`

> **Platform note on always-on background Voice SOS:** Continuous OS-level wake-word listening outside the foreground requires a custom development build with a native speech recognition package (e.g., `expo-speech-recognition`) and OS permissions. In standard Expo Go, Voice SOS arms cleanly with microphone checks and includes a **Test Trigger** shortcut so the entire SOS activation flow can be verified immediately on both iOS and Android.
