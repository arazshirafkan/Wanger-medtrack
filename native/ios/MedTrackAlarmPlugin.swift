import AlarmKit
import AppIntents
import Capacitor
import SwiftUI

@available(iOS 26.0, *)
struct MedTrackAlarmMetadata: AlarmMetadata {
    let occurrenceId: String
}

@objc(MedTrackAlarmPlugin)
@available(iOS 26.0, *)
public class MedTrackAlarmPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MedTrackAlarmPlugin"
    public let jsName = "MedTrackAlarm"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getAuthorizationStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "schedule", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelAll", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPendingActions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "acknowledgePendingAction", returnType: CAPPluginReturnPromise)
    ]

    @objc public func getAuthorizationStatus(_ call: CAPPluginCall) {
        call.resolve(["status": Self.statusName(AlarmManager.shared.authorizationState)])
    }

    @objc public func requestAuthorization(_ call: CAPPluginCall) {
        Task {
            do {
                let state = try await AlarmManager.shared.requestAuthorization()
                call.resolve(["status": Self.statusName(state)])
            } catch {
                call.reject("Alarm permission request failed: \(error.localizedDescription)")
            }
        }
    }

    @objc public func schedule(_ call: CAPPluginCall) {
        guard let occurrenceId = call.getString("occurrenceId"),
              let fireAtString = call.getString("fireAt"),
              let occurrenceUUID = UUID(uuidString: occurrenceId),
              let fireAt = ISO8601DateFormatter().date(from: fireAtString) else {
            call.reject("A valid occurrenceId and ISO-8601 fireAt are required.")
            return
        }

        Task {
            do {
                guard AlarmManager.shared.authorizationState == .authorized else {
                    throw NativeAlarmError.notAuthorized
                }
                guard fireAt.timeIntervalSinceNow > 2 else { throw NativeAlarmError.invalidDate }

                let stopButton = AlarmButton(
                    text: "خوردم / الان می‌خورم",
                    textColor: .white,
                    systemImageName: "checkmark.circle.fill"
                )
                let snoozeButton = AlarmButton(
                    text: "۵ دقیقه دیگر",
                    textColor: .white,
                    systemImageName: "repeat"
                )
                let alert = AlarmPresentation.Alert(
                    title: "وقت دارو",
                    stopButton: stopButton,
                    secondaryButton: snoozeButton,
                    secondaryButtonBehavior: .countdown
                )
                let attributes = AlarmAttributes<MedTrackAlarmMetadata>(
                    presentation: AlarmPresentation(alert: alert),
                    metadata: MedTrackAlarmMetadata(occurrenceId: occurrenceId),
                    tintColor: Color.blue
                )
                let configuration = AlarmManager.AlarmConfiguration(
                    countdownDuration: Alarm.CountdownDuration(preAlert: nil, postAlert: 5 * 60),
                    schedule: .fixed(fireAt),
                    attributes: attributes,
                    stopIntent: MedTrackTakenIntent(occurrenceId: occurrenceId),
                    secondaryIntent: MedTrackSnoozeIntent(occurrenceId: occurrenceId),
                    sound: .default
                )
                if AlarmManager.shared.alarms.contains(where: { $0.id == occurrenceUUID }) {
                    try AlarmManager.shared.cancel(id: occurrenceUUID)
                }
                try await AlarmManager.shared.schedule(id: occurrenceUUID, configuration: configuration)
                call.resolve(["scheduled": true, "occurrenceId": occurrenceId])
            } catch {
                call.reject("Could not schedule native medication alarm: \(error.localizedDescription)")
            }
        }
    }

    @objc public func cancel(_ call: CAPPluginCall) {
        guard let occurrenceId = call.getString("occurrenceId"),
              let id = UUID(uuidString: occurrenceId) else {
            call.reject("A valid occurrenceId is required.")
            return
        }
        do {
            try AlarmManager.shared.cancel(id: id)
            call.resolve(["cancelled": true])
        } catch {
            call.reject("Could not cancel native medication alarm: \(error.localizedDescription)")
        }
    }

    @objc public func cancelAll(_ call: CAPPluginCall) {
        do {
            for alarm in AlarmManager.shared.alarms {
                try AlarmManager.shared.cancel(id: alarm.id)
            }
            call.resolve(["cancelled": true])
        } catch {
            call.reject("Could not cancel native medication alarms: \(error.localizedDescription)")
        }
    }

    @objc public func setSession(_ call: CAPPluginCall) {
        guard let accessToken = call.getString("accessToken"),
              let refreshToken = call.getString("refreshToken"),
              let expiresAt = call.getDouble("expiresAt"),
              let supabaseURL = call.getString("supabaseURL"),
              let publishableKey = call.getString("publishableKey") else {
            call.reject("Incomplete Supabase session data.")
            return
        }
        do {
            try NativeAlarmSessionStore.save(MedTrackSession(
                accessToken: accessToken,
                refreshToken: refreshToken,
                expiresAt: expiresAt,
                supabaseURL: supabaseURL,
                publishableKey: publishableKey
            ))
            call.resolve(["saved": true])
        } catch {
            call.reject("Could not securely store the session: \(error.localizedDescription)")
        }
    }

    @objc public func clearSession(_ call: CAPPluginCall) {
        do {
            try NativeAlarmSessionStore.clear()
            call.resolve(["cleared": true])
        } catch {
            call.reject("Could not clear the native session: \(error.localizedDescription)")
        }
    }

    @objc public func getPendingActions(_ call: CAPPluginCall) {
        let actions = NativeAlarmActionQueue.load().map {
            [
                "id": $0.id,
                "occurrenceId": $0.occurrenceId,
                "action": $0.action,
                "idempotencyKey": $0.idempotencyKey
            ]
        }
        call.resolve(["actions": actions])
    }

    @objc public func acknowledgePendingAction(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else {
            call.reject("Pending action ID is required.")
            return
        }
        NativeAlarmActionQueue.acknowledge(id)
        call.resolve(["acknowledged": true])
    }

    private static func statusName(_ state: AlarmManager.AuthorizationState) -> String {
        switch state {
        case .authorized: return "authorized"
        case .denied: return "denied"
        case .notDetermined: return "notDetermined"
        @unknown default: return "unsupported"
        }
    }
}

@available(iOS 26.0, *)
private enum NativeAlarmError: LocalizedError {
    case notAuthorized
    case invalidDate

    var errorDescription: String? {
        switch self {
        case .notAuthorized: return "AlarmKit permission has not been granted."
        case .invalidDate: return "The alarm time must be in the future."
        }
    }
}
