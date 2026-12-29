# Native iOS delivery foundation

## Current state

The repository contains a native SwiftUI + WKWebView host, a narrow JavaScript bridge, AlarmKit scheduling, App Intents, and a WidgetKit Live Activity extension. The web/PWA deployment is separate and cannot call AlarmKit.

The `iOS native build` workflow is a **compile and packaging check only**. It builds unsigned device and simulator products. Its device IPA is an unsigned container; it is not directly installable and is not a TestFlight build. A sideloading tool may re-sign it for personal development use, but that is not a release pipeline.

No signing certificate, provisioning profile, Apple account credential, or App Store Connect key belongs in Git. Do not paste these values into issues, pull requests, or chat.

## Release prerequisites (deferred)

Before enabling a signed distribution workflow, the project owner must provide/configure:

1. An active Apple Developer Program membership.
2. Confirmed App ID `com.wanger.medtrack` and extension App ID `com.wanger.medtrack.widget` in the same team.
3. AlarmKit capability and any required App Group / Live Activity capabilities configured in the Apple Developer portal and Xcode target entitlements. Verify the exact capabilities required by the final Xcode/SDK version rather than assuming a plist key grants a capability.
4. App Store Connect app record, bundle IDs, export compliance answers, privacy details, and TestFlight internal tester access.
5. A signing strategy selected by the owner: Xcode automatic signing with a supported App Store Connect API key, or managed distribution certificates and provisioning profiles.
6. Secure GitHub Environment (recommended: `ios-release`) with narrowly scoped access and required secrets. Store credentials only as GitHub Environment secrets. Never commit `.p12`, `.mobileprovision`, `.p8`, passwords, or generated keychains.

The exact secret names and signing implementation must be chosen only after the owner selects the signing strategy. Do not create a workflow that silently pretends to sign when secrets are absent.

## Deferred implementation sequence

- [ ] Confirm the Apple Developer team and legal account owner.
- [ ] Verify App ID, widget extension ID, capabilities, entitlements, and signing settings in both Xcode targets.
- [ ] Add a manually triggered, protected release workflow that fails closed when credentials or profiles are missing.
- [ ] Archive the Release configuration with signing; validate embedded provisioning profiles, entitlements, bundle IDs, and signature for both app and extension.
- [ ] Export an App Store Connect-compatible IPA and upload to TestFlight only after an explicit release action.
- [ ] Add version/build-number management and retain build metadata (commit SHA, Xcode version, SDK version, bundle IDs).
- [ ] Install the signed build on a physical iPhone and complete the acceptance matrix below.
- [ ] Promote only after the owner accepts the TestFlight build.

## Device acceptance matrix

A successful Xcode compile is not proof of working alarms. Record device model, iOS version, app build, AlarmKit authorization state, and result for each case.

- [ ] First launch, Google sign-in, callback into the app, and session persistence.
- [ ] AlarmKit permission granted, denied, and later changed in iOS Settings.
- [ ] One alarm scheduled for a near-future time; verify lock-screen presentation and audible behavior.
- [ ] App backgrounded, force-quit, and device locked at firing time.
- [ ] Silent mode, Focus mode, and volume behavior documented against Apple's current AlarmKit behavior.
- [ ] Stop action opens the app without marking the dose taken.
- [ ] Explicit taken action records exactly one event and cancels the alarm.
- [ ] Five-minute snooze works from both the app and lock-screen secondary action.
- [ ] Offline action queue survives app termination and syncs once connectivity returns.
- [ ] Token refresh, sign-out, account switching, and stale-session cleanup.
- [ ] Medication schedule edits, timezone/DST changes, completed doses, and duplicate prevention.
- [ ] Reboot and app update preserve or correctly reconcile pending alarms.
- [ ] Web Push fallback does not create duplicate reminders on the same device.

## Current limitations

- AlarmKit requires a compatible iOS version (the project currently targets iOS 26.1+).
- GitHub Pages remains the web/PWA deployment and continues to use Web Push.
- The current native build workflow does not sign, install, upload, or verify a physical-device alarm.
- Do not use the native alarm path for real medication reliance until physical-device acceptance is completed. Keep Web Push as the currently deployed fallback.
