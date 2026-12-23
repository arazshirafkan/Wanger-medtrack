# Native medication alarms

## Decision

Keep Web Push for browsers and desktops. On iOS 26.1+, use a native SwiftUI host and Apple's AlarmKit so alarms are scheduled by the operating system rather than relying on a web page or service worker.

The native app lives in `native/ios/WangerMedTrack.xcodeproj`. It loads the existing GitHub Pages app in WKWebView and injects a narrow native bridge. A WidgetKit extension renders the AlarmKit countdown and paused states; the web product remains the shared UI and data layer.

## iOS behavior

- AlarmKit authorization is requested only after the user presses the enable control in MedTrack settings.
- Upcoming active dose occurrences are scheduled as fixed-date alarms in a rolling 30-day window.
- AlarmKit's system-owned Stop control cannot be renamed. It opens MedTrack through a foreground App Intent and queues a prompt; it does not mark a dose taken.
- After Stop opens the app, the response panel presents exactly two Persian choices: **خوردم / الان می‌خورم** and **۵ دقیقه دیگر**.
- The in-app taken choice calls `record_native_alarm_taken`. This RPC validates the active medication/schedule, serializes with normal dose-event writes, and rejects duplicate dose events.
- The customizable secondary lock-screen control is **۵ دقیقه دیگر**. AlarmKit repeats the same alarm after five minutes and the App Intent records an idempotent audit through `record_native_alarm_snooze`.
- Choosing **۵ دقیقه دیگر** in the in-app prompt cancels any stale instance and schedules a new local AlarmKit alarm five minutes later. The server audit is recorded separately; if the network is unavailable, it is queued locally.
- Supabase access and refresh tokens are stored in the iOS Keychain. Background alarm actions refresh expired sessions before calling authenticated RPCs.
- If an App Intent cannot reach Supabase, it queues the action locally. The web app retries the queued action on foreground/resume using the same idempotency key. If the first WKWebView navigation fails offline, the native host reloads it when network connectivity returns.
- The current device's Web Push subscription is removed only after native permission is granted and native scheduling succeeds, preventing duplicate alarms on that device. Other registered devices continue to receive Web Push. Safari's standalone PWA has a separate storage context and must be opted out separately if it is also enabled.
- Alarm identifiers are reconciled against dose completion, medication status, and schedule-version validity. Snoozed alarms remain active even after their original scheduled time passes.

## Authentication setup

Add `wanger-medtrack://auth-callback` to Supabase Dashboard → Authentication → URL Configuration → Redirect URLs. Keep Google's authorized redirect URI unchanged at `https://qjuqhticwgpmpcibtxam.supabase.co/auth/v1/callback`.

## Android

Android native alarms are not implemented in this change. A future Android host should use exact-alarm APIs where authorized and provide an equivalent authenticated action bridge. Do not describe Android as supporting AlarmKit.

## Release gates

- Xcode 26+ simulator and unsigned iPhone-device builds must pass; CI packages an unsigned IPA for personal signing/sideloading.
- Google OAuth custom-scheme redirect must be allow-listed in Supabase.
- A signed build and physical iPhone test are required before production use.
- Test the locked-screen alert, Stop-to-app response flow, Silent/Focus behavior, force-quit, reboot, token refresh, offline action queue, schedule edits, timezone changes, and duplicate prevention.
- Test AlarmKit authorization denial and revocation. Permission revocation falls back to Web Push where supported; a partial native scheduling failure preserves alarms already accepted by iOS.
- A simulator build is not proof of physical-device alarm delivery. TestFlight/App Store distribution requires the user's Apple Developer signing team.


## Platform caveats

- The system-owned Stop control cannot be relabeled as “خوردم / الان می‌خورم”. It opens MedTrack, where the two requested Persian choices are presented. The system secondary action is labeled “۵ دقیقه دیگر”.
- AlarmKit alarms are managed by iOS, not entries written into the Clock app's personal alarm list. They require the user's explicit AlarmKit authorization and the app must not be hidden or locked in a way that prevents its alarm presentation.
- After a device restart, the user must unlock the iPhone once before app intents can access the Keychain session and synchronize actions.
- The native app schedules a rolling 30-day window and replenishes it when the app is opened or resumed. Schedule changes made on another device are picked up the next time this app resumes; remote cancellation while the app is fully closed is not guaranteed in this version.


## Windows test installation

The iOS build workflow produces an unsigned IPA artifact. On Windows, it can be signed and installed on a personal iPhone with Sideloadly and an Apple ID. Free Apple ID signatures expire after seven days and must be refreshed; use a paid Apple Developer membership for TestFlight/App Store distribution. See [the iOS build and sideloading guide](../../native/ios/README.md).
