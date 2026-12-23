# iOS AlarmKit integration

This is the native iOS implementation source for the Capacitor bridge named `MedTrackAlarm`. The current production deployment is still a web app; adding these source files does not turn GitHub Pages into an iOS app.

## Platform requirements

- iOS 26.0 or later.
- A signed iOS application target with the AlarmKit framework linked.
- Capacitor installed and the plugin registered in the iOS app.
- Add `NSAlarmKitUsageDescription` to the app's `Info.plist`, with a clear explanation such as: `MedTrack schedules medication-time alarms that you explicitly enable.`
- Request AlarmKit permission from the user's explicit action in MedTrack settings. Never prompt during app launch.

## Add to the native project

1. Generate the Capacitor iOS app shell from the web project and open its Xcode workspace.
2. Add `MedTrackAlarmPlugin.swift` to the app target and register the Capacitor plugin.
3. Link the AlarmKit framework and set the deployment target to iOS 26.0 or newer.
4. Add the usage-description key above.
5. Build and run on a physical iPhone. The GitHub Pages web deployment cannot invoke AlarmKit.

## Current behavior and known limitation

- The bridge schedules a system-managed AlarmKit alarm for each upcoming dose occurrence, with a five-minute native repeat countdown.
- The lock-screen content is generic and does not reveal medication names or health information.
- AlarmKit's system stop action stops the alarm; the current bridge does not yet append a Supabase dose event from the lock screen. That action must be wired to a signed-in app/deep-link flow before claiming that stopping the alarm records a dose.
- Native snooze currently repeats the system alarm after five minutes, but does not yet call the server-side `snooze_reminder` RPC. The backend and native alarm queues must be reconciled in the next integration step to avoid duplicate reminders.
- The native project has not been generated, signed, built, or device-tested in this repository environment. Do not describe the native alarm as released or operational yet.

## Release checklist

- [ ] Generate and commit the Capacitor iOS project.
- [ ] Register the bridge and verify Swift compilation on Xcode.
- [ ] Add app URL routing for taken/snooze actions and reconcile them with Supabase.
- [ ] Implement cancellation/rescheduling after medication schedule edits, account sign-out, and reminder opt-out.
- [ ] Test permission denied/revoked, reboot, timezone change, DST, app termination, and 5-minute repeat on physical devices.
- [ ] Complete TestFlight acceptance before production use.
