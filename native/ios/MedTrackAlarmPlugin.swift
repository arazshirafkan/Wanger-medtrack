import AlarmKit
import AppIntents
import Capacitor
import SwiftUI

@available(iOS 26.0, *)
nonisolated struct MedTrackAlarmMetadata: AlarmMetadata {}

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
        CAPPluginMethod(name: "cancelAll", returnType: CAPPluginReturnPromise)
    ]

    @objc public func getAuthorizationStatus(_ call: CAPPluginCall) {
        let state = AlarmManager.shared.authorizationState
        call.resolve(["status": Self.statusName(state)])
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
                let seconds = fireAt.timeIntervalSinceNow
                guard seconds > 1 else {
                    throw NativeAlarmError.invalidDate
                }

                let alert = AlarmPresentation.Alert(
                    title: "وقت دارو",
                    stopButton: AlarmButton(
                        text: "خوردم / الان می‌خورم",
                        textColor: .white,
                        systemImageName: "checkmark"
                    ),
                    secondaryButton: AlarmButton(
                        text: "۵ دقیقه دیگر",
                        textColor: .white,
                        systemImageName: "repeat"
                    ),
                    secondaryButtonBehavior: .countdown
                )
                let attributes = AlarmAttributes<MedTrackAlarmMetadata>(
                    presentation: AlarmPresentation(alert: alert),
                    tintColor: Color.blue
                )
                let configuration = AlarmManager.AlarmConfiguration(
                    countdownDuration: Alarm.CountdownDuration(
                        preAlert: seconds,
                        postAlert: 5 * 60
                    ),
                    schedule: nil,
                    attributes: attributes,
                    sound: .default
                )
                try await AlarmManager.shared.schedule(
                    id: occurrenceUUID,
                    configuration: configuration
                )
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
