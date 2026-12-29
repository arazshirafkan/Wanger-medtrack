# Wanger MedTrack native iOS app

This directory contains a standalone SwiftUI + WKWebView iOS application host and WidgetKit Live Activity extension for the existing MedTrack web product. It deliberately avoids adding a JavaScript native-runtime dependency to the web build.

## Native capabilities

- AlarmKit system alarms (iOS 26.1+), including the requested medication response flow:
  - The system-owned **Stop** control opens MedTrack through a foreground App Intent and queues a response prompt. It does **not** silently mark the dose as taken.
  - MedTrack then displays exactly two in-app choices: **خوردم / الان می‌خورم** or **۵ دقیقه دیگر**.
  - The custom secondary **۵ دقیقه دیگر** AlarmKit control uses the system's native five-minute countdown repeat and records a server-side snooze audit through `record_native_alarm_snooze`.
  - Choosing **خوردم / الان می‌خورم** in the app calls `record_native_alarm_taken`, an atomic, idempotent RPC that refuses duplicate or inactive dose events.
  - Choosing **۵ دقیقه دیگر** in the app schedules a new local AlarmKit alarm five minutes later and records the snooze audit. If the network is unavailable, the audit action is queued locally.
- Supabase access/refresh tokens are stored in the iOS Keychain for background App Intent actions. The native action client refreshes expired access tokens and writes rotated tokens back to Keychain.
- If an alarm action cannot reach Supabase, it is persisted locally and retried by the web app when it resumes. Stable idempotency keys prevent duplicate dose events.
- The web app remains hosted at GitHub Pages; this iOS shell loads the production URL and injects a narrow native bridge.
- Google OAuth is performed in `ASWebAuthenticationSession`, not inside the embedded WKWebView.

## One-time Supabase redirect configuration

In Supabase Dashboard → Authentication → URL Configuration → Redirect URLs, add this exact URI:

`wanger-medtrack://auth-callback`

Do not change the Google OAuth provider's authorized redirect URI. It remains:

`https://qjuqhticwgpmpcibtxam.supabase.co/auth/v1/callback`

The custom URI is the app's post-login return address, not Google's provider callback.

## Build and run

Requirements:
- Xcode 26.3 or newer.
- iPhone or simulator running iOS 26.1 or newer.
- A signed-in Apple development team for installation on a physical iPhone.
- The Supabase redirect URI above added before testing Google sign-in.

Open `WangerMedTrack.xcodeproj`, select the `WangerMedTrack` scheme, choose an iOS 26.1+ simulator, and run. For a physical device, select the owner's Apple development team in Signing & Capabilities.

The GitHub Actions workflow builds both generic iPhone-device and iOS Simulator targets with code signing disabled, then verifies the app and embedded widget bundle identifiers. It uploads an artifact named `wanger-medtrack-ios-unsigned-device-build`. This is a compile/container check only, not a signed installable app, TestFlight release, simulator runtime test, or physical-device acceptance. The unsigned IPA container may be re-signed by a personal sideloading tool for development, but that is separate from this repository's CI.

## Native release preparation

The signing and TestFlight pipeline is intentionally deferred until the owner has an Apple Developer Program account and chooses a secure signing strategy. See [Native iOS delivery foundation](../../docs/IOS_NATIVE_DELIVERY.md) for prerequisites, future workflow requirements, and the physical-device acceptance matrix.

Never commit signing certificates, provisioning profiles, App Store Connect API keys, passwords, or generated keychains. Do not treat a successful unsigned build as proof that AlarmKit works on a real iPhone.

## Alarm lifecycle

1. After Google sign-in, the web app mirrors the current Supabase session into Keychain through the native bridge.
2. The user explicitly grants AlarmKit authorization in MedTrack settings.
3. The web app removes only this device's server-side Web Push subscription row after native alarms have been scheduled successfully, preventing duplicate delivery paths in the same app container. The local PushManager subscription is retained so Web Push can be restored without another permission prompt if native scheduling fails or is disabled. Safari's separately installed PWA has its own storage and subscription; disable its reminders separately if it is also installed on the same iPhone. Other devices remain subscribed.
4. The web app schedules future, incomplete dose occurrences as fixed-date AlarmKit alarms. It schedules a rolling 30-day window.
5. The system Stop action opens the app and queues the response prompt. The dose is not marked taken until the user chooses the explicit in-app **خوردم / الان می‌خورم** action.
6. The in-app **۵ دقیقه دیگر** action schedules a new local alarm five minutes later. The lock-screen secondary action uses AlarmKit's native five-minute countdown.
7. Native action RPCs validate ownership, active medication/schedule state, and duplicate status. Dose-event writes and native snoozes serialize on the occurrence row.
8. On network failure, actions are queued locally and retried when the app returns to the foreground.
9. Completed dose events cancel the corresponding native alarm during the next synchronization.
10. Signing out clears the Keychain session and cancels native alarms.

## Important limits

- AlarmKit requires iOS 26.1+. Older iOS versions use the existing Web Push/PWA route. Apple's current AlarmKit API owns the primary Stop control and does not let apps customize its label. MedTrack uses Stop to open the app; the app then presents the exact two requested Persian choices. The secondary lock-screen action is customizable as **۵ دقیقه دیگر**.
- The app must be installed and AlarmKit authorization must be granted. A web page cannot register AlarmKit alarms. AlarmKit alarms are managed by iOS but do not appear in Apple's Clock app alarm list.
- Do not hide MedTrack or enable iOS's Hide and Require Face ID protection for it. Apple's AlarmKit behavior does not support alarms from hidden or passcode/biometric-locked apps.
- The app uses generic lock-screen text and does not place medication names or health details in AlarmKit metadata.
- Xcode simulator CI is not a substitute for physical iPhone acceptance. Test the actual lock-screen alarm, Silent/Focus behavior, force-quit, reboot, token refresh, offline action queue, timezone changes, schedule edits, and duplicate prevention on a physical iPhone before using real medication schedules.
- A physical-device build/TestFlight release requires the user's Apple Developer signing team and provisioning. These credentials must never be committed to this repository.
- The native bridge accepts messages only from the MedTrack project path on GitHub Pages and only stores sessions for the configured Supabase project. External links open outside the app WebView. The app loads the shared web UI from GitHub Pages. Initial UI load and Google sign-in require network access; if the WebView's initial navigation fails offline, it retries when network connectivity returns. AlarmKit alarms themselves are system-managed and can fire while the app is not running. The five-minute safety re-alert remains scheduled if the user stops an alarm before the web UI is available.
