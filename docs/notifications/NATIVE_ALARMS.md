# Native medication alarms

## Decision

Keep Web Push as the browser/desktop delivery path and add a native alarm adapter for installed mobile applications. The web app must not pretend that browser permissions grant access to the operating system's Clock app.

### iOS

Use Apple's AlarmKit on iOS 26 and later. AlarmKit requires explicit per-app authorization and the `NSAlarmKitUsageDescription` Info.plist key. Its system alarm presentation can be delivered while the app is not running and can override Silent/Focus where the system permits. This is separate from the entitlement-controlled Critical Alerts API.

The native source is in `native/ios/MedTrackAlarmPlugin.swift`. The TypeScript boundary is `src/data/native-alarms.ts`.

### Android

Use Android's native alarm scheduling APIs in a dedicated Capacitor plugin. Exact-alarm access is subject to Android version and user/system policy. Do not claim exact delivery until the app checks the relevant capability and handles revocation. This repository change does not implement the Android plugin.

## Scheduling contract

- Only future, uncompleted occurrences are scheduled.
- The first implementation keeps a rolling 14-day window.
- Occurrence UUID is the stable native alarm identifier.
- The lock-screen title/body remain generic; medication names and health details are never copied into alarm metadata.
- Completed occurrences are cancelled from the native scheduler.
- A five-minute repeat is configured in AlarmKit.
- Web Push remains enabled as the cross-platform fallback, but native and server queues must be reconciled before both are enabled for the same mobile account to prevent duplicate alerts.

## Current implementation boundary

The web adapter safely no-ops outside a Capacitor native runtime. The iOS plugin source is a native integration scaffold, not a released iOS app. The current native stop/repeat controls do not yet synchronize dose events or the server snooze queue. The release gate is physical-device testing and action reconciliation, not merely a successful TypeScript build.
