# Wanger MedTrack native iOS app

This directory contains a standalone SwiftUI + WKWebView iOS application host and WidgetKit Live Activity extension for the existing MedTrack web product. It deliberately avoids adding a JavaScript native-runtime dependency to the web build.

## Native capabilities

- AlarmKit system alarms (iOS 26+), including the two behaviors:
  - The system-provided **Stop** control runs a background App Intent that records `record_dose_event` as user-reported taken.
  - **۵ دقیقه دیگر** is the custom secondary action; it uses AlarmKit's native five-minute countdown repeat and records a server-side snooze audit through `record_native_alarm_snooze`.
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
- Xcode 26 or newer.
- iPhone or simulator running iOS 26 or newer.
- A signed-in Apple development team for installation on a physical iPhone.
- The Supabase redirect URI above added before testing Google sign-in.

Open `WangerMedTrack.xcodeproj`, select the `WangerMedTrack` scheme, choose an iOS 26+ simulator, and run. For a physical device, select the user's Apple development team in Signing & Capabilities. The repository CI builds an unsigned simulator app; it cannot sign an app for a user's device or publish to TestFlight.

## Alarm lifecycle

1. After Google sign-in, the web app mirrors the current Supabase session into Keychain through the native bridge.
2. The user explicitly grants AlarmKit authorization in MedTrack settings.
3. The web app schedules future, incomplete dose occurrences as fixed-date AlarmKit alarms. It schedules a rolling 30-day window.
4. The primary AlarmKit action records the dose as user-reported taken. The secondary action repeats after five minutes and writes an idempotent snooze audit. Neither action claims to prove ingestion.
5. On network failure, the action is queued locally and retried once the app returns to the foreground.
6. Completed dose events cancel the corresponding native alarm during the next synchronization.
7. Signing out clears the Keychain session and cancels native alarms.

## Important limits

- AlarmKit requires iOS 26+. Older iOS versions use the existing Web Push/PWA route. Apple's current AlarmKit API owns the primary Stop control and does not let apps customize its label; the secondary action text is customizable. MedTrack maps Stop to the taken event and the secondary action to five-minute snooze. The web reminder panel and Web Push retain the exact two requested Persian labels.
- The app must be installed and AlarmKit authorization must be granted. A web page cannot register AlarmKit alarms.
- The app uses generic lock-screen text and does not place medication names or health details in AlarmKit metadata.
- Xcode simulator CI is not a substitute for physical iPhone acceptance. Test the actual lock-screen alarm, Silent/Focus behavior, force-quit, reboot, token refresh, offline action queue, timezone changes, and duplicate prevention on a physical iPhone before using real medication schedules.
- A physical-device build/TestFlight release requires the user's Apple Developer signing team and provisioning. These credentials must never be committed to this repository.
