import AlarmKit
import AuthenticationServices
import Foundation
import Security
import SwiftUI
import UIKit
import WebKit

@available(iOS 26.1, *)
final class MedTrackAlarmBridge: NSObject, WKScriptMessageHandler, ASWebAuthenticationPresentationContextProviding {
    weak var webView: WKWebView?
    private var authenticationSession: ASWebAuthenticationSession?

    private static let allowedAppHost = "arazshirafkan.github.io"
    private static let allowedAppPath = "/wanger-medtrack"
    private static let allowedSupabaseHost = "qjuqhticwgpmpcibtxam.supabase.co"

    private static func isAllowedAppURL(_ url: URL) -> Bool {
        let path = url.path
        return url.scheme == "https"
            && url.host == allowedAppHost
            && (path == allowedAppPath || path.hasPrefix(allowedAppPath + "/"))
    }

    private static func isAllowedSupabaseURL(_ rawValue: String) -> Bool {
        guard let components = URLComponents(string: rawValue) else { return false }
        return components.scheme == "https"
            && components.host == allowedSupabaseHost
            && components.port == nil
            && components.user == nil
            && components.password == nil
            && (components.path.isEmpty || components.path == "/")
    }

    private static func parseISO8601Date(_ rawValue: String) -> Date? {
        let fractionalFormatter = ISO8601DateFormatter()
        fractionalFormatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let date = fractionalFormatter.date(from: rawValue) {
            return date
        }
        return ISO8601DateFormatter().date(from: rawValue)
    }

    private static func isAllowedOAuthURL(_ url: URL) -> Bool {
        url.scheme == "https"
            && url.host == allowedSupabaseHost
            && url.port == nil
            && url.path == "/auth/v1/authorize"
            && url.user == nil
            && url.password == nil
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              let pageURL = message.frameInfo.request.url,
              Self.isAllowedAppURL(pageURL),
              message.frameInfo.securityOrigin.protocol == "https",
              message.frameInfo.securityOrigin.host == Self.allowedAppHost,
              let payload = message.body as? [String: Any],
              let callId = payload["id"] as? String,
              let method = payload["method"] as? String,
              let args = payload["args"] as? [String: Any] else { return }

        Task { @MainActor in
            do {
                let result = try await handle(method: method, args: args)
                resolve(callId, result: result)
            } catch {
                reject(callId, message: error.localizedDescription)
            }
        }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        if let window = webView?.window { return window }
        if let scene = UIApplication.shared.connectedScenes
            .compactMap({ $0 as? UIWindowScene })
            .first {
            return scene.windows.first ?? UIWindow(windowScene: scene)
        }
        // Fail the sign-in attempt gracefully if the app has no active presentation scene.
        return UIWindow()
    }

    @MainActor
    private func handle(method: String, args: [String: Any]) async throws -> [String: Any] {
        switch method {
        case "getAuthorizationStatus":
            return ["status": Self.statusName(AlarmManager.shared.authorizationState)]
        case "requestAuthorization":
            let state = try await AlarmManager.shared.requestAuthorization()
            return ["status": Self.statusName(state)]
        case "schedule":
            guard let occurrenceId = args["occurrenceId"] as? String,
                  let id = UUID(uuidString: occurrenceId),
                  let fireAtString = args["fireAt"] as? String,
                  let fireAt = Self.parseISO8601Date(fireAtString) else {
                throw BridgeError.invalidArguments
            }
            guard AlarmManager.shared.authorizationState == .authorized else {
                throw BridgeError.notAuthorized
            }
            let secondsUntilFire = fireAt.timeIntervalSinceNow
            guard secondsUntilFire > 2, secondsUntilFire <= 31 * 24 * 60 * 60 else { throw BridgeError.invalidDate }

            let snoozeButton = AlarmButton(
                text: "۵ دقیقه دیگر",
                textColor: .white,
                systemImageName: "repeat"
            )
            let alert = AlarmPresentation.Alert(
                title: "وقت دارو",
                secondaryButton: snoozeButton,
                secondaryButtonBehavior: .countdown
            )
            let countdown = AlarmPresentation.Countdown(title: "تکرار یادآوری دارو")
            let attributes = AlarmAttributes<MedTrackAlarmMetadata>(
                presentation: AlarmPresentation(alert: alert, countdown: countdown),
                metadata: MedTrackAlarmMetadata(occurrenceId: occurrenceId),
                tintColor: Color.blue
            )
            let configuration = AlarmManager.AlarmConfiguration(
                countdownDuration: Alarm.CountdownDuration(preAlert: nil, postAlert: 5 * 60),
                schedule: .fixed(fireAt),
                attributes: attributes,
                stopIntent: MedTrackPromptIntent(occurrenceId: occurrenceId),
                secondaryIntent: MedTrackSnoozeIntent(occurrenceId: occurrenceId),
                sound: .default
            )
            if try AlarmManager.shared.alarms.contains(where: { $0.id == id }) {
                NativeAlarmScheduleStore.insert(occurrenceId)
                return ["scheduled": true, "alreadyScheduled": true, "occurrenceId": occurrenceId]
            }
            _ = try await AlarmManager.shared.schedule(id: id, configuration: configuration)
            NativeAlarmScheduleStore.insert(occurrenceId)
            return ["scheduled": true, "occurrenceId": occurrenceId]

        case "cancel":
            guard let value = args["occurrenceId"] as? String, let id = UUID(uuidString: value) else {
                throw BridgeError.invalidArguments
            }
            if try AlarmManager.shared.alarms.contains(where: { $0.id == id }) {
                try AlarmManager.shared.cancel(id: id)
            }
            NativeAlarmScheduleStore.remove(value)
            return ["cancelled": true]

        case "cancelAll":
            for alarm in try AlarmManager.shared.alarms {
                try AlarmManager.shared.cancel(id: alarm.id)
            }
            NativeAlarmScheduleStore.clear()
            return ["cancelled": true]

        case "listScheduled":
            let actualIds = try AlarmManager.shared.alarms.map { $0.id.uuidString.lowercased() }
            return ["occurrenceIds": actualIds]

        case "setSession":
            guard let userId = args["userId"] as? String,
                  UUID(uuidString: userId) != nil,
                  let accessToken = args["accessToken"] as? String, !accessToken.isEmpty,
                  let refreshToken = args["refreshToken"] as? String, !refreshToken.isEmpty,
                  let expiresAt = args["expiresAt"] as? Double, expiresAt > 0,
                  let supabaseURL = args["supabaseURL"] as? String,
                  Self.isAllowedSupabaseURL(supabaseURL),
                  let publishableKey = args["publishableKey"] as? String, !publishableKey.isEmpty else {
                throw BridgeError.invalidArguments
            }
            try NativeAlarmSessionStore.save(MedTrackSession(
                userId: userId,
                accessToken: accessToken,
                refreshToken: refreshToken,
                expiresAt: expiresAt,
                supabaseURL: supabaseURL,
                publishableKey: publishableKey
            ), allowAccountChange: true)
            return ["saved": true]

        case "clearSession":
            try NativeAlarmSessionStore.clear()
            NativeAlarmActionQueue.clear()
            return ["cleared": true]

        case "getSession":
            guard let session = try NativeAlarmSessionStore.load() else {
                return ["session": NSNull()]
            }
            return ["session": [
                "userId": session.userId,
                "accessToken": session.accessToken,
                "refreshToken": session.refreshToken,
                "expiresAt": session.expiresAt
            ]]

        case "queuePendingAction":
            guard let occurrenceId = args["occurrenceId"] as? String,
                  let action = args["action"] as? String,
                  ["taken", "snooze", "prompt"].contains(action),
                  UUID(uuidString: occurrenceId) != nil,
                  let idempotencyKey = args["idempotencyKey"] as? String,
                  UUID(uuidString: idempotencyKey) != nil else {
                throw BridgeError.invalidArguments
            }
            NativeAlarmActionQueue.append(PendingNativeAlarmAction(
                id: idempotencyKey,
                occurrenceId: occurrenceId,
                action: action,
                idempotencyKey: idempotencyKey
            ))
            return ["queued": true]

        case "getPendingActions":
            return ["actions": NativeAlarmActionQueue.load().map {
                [
                    "id": $0.id,
                    "occurrenceId": $0.occurrenceId,
                    "action": $0.action,
                    "idempotencyKey": $0.idempotencyKey
                ]
            }]

        case "acknowledgePendingAction":
            guard let id = args["id"] as? String else { throw BridgeError.invalidArguments }
            NativeAlarmActionQueue.acknowledge(id)
            return ["acknowledged": true]

        case "authenticate":
            guard let rawURL = args["url"] as? String,
                  let url = URL(string: rawURL),
                  Self.isAllowedOAuthURL(url) else {
                throw BridgeError.invalidArguments
            }
            return try await authenticate(url: url)

        default:
            throw BridgeError.unknownMethod(method)
        }
    }

    @MainActor
    private func authenticate(url: URL) async throws -> [String: Any] {
        try await withCheckedThrowingContinuation { continuation in
            let session = ASWebAuthenticationSession(
                url: url,
                callbackURLScheme: "wanger-medtrack"
            ) { callbackURL, error in
                Task { @MainActor in
                    self.authenticationSession = nil
                    if let error {
                        continuation.resume(throwing: error)
                    } else if let callbackURL {
                        continuation.resume(returning: ["url": callbackURL.absoluteString])
                    } else {
                        continuation.resume(throwing: BridgeError.authenticationCancelled)
                    }
                }
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = false
            self.authenticationSession = session
            if !session.start() {
                self.authenticationSession = nil
                continuation.resume(throwing: BridgeError.authenticationCouldNotStart)
            }
        }
    }

    @MainActor
    private func resolve(_ id: String, result: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: result),
              let json = String(data: data, encoding: .utf8) else {
            reject(id, message: "Could not serialize native result.")
            return
        }
        webView?.evaluateJavaScript("window.__medtrackAlarmResolve && window.__medtrackAlarmResolve(\(Self.jsString(id)), \(json));")
    }

    @MainActor
    private func reject(_ id: String, message: String) {
        webView?.evaluateJavaScript("window.__medtrackAlarmReject && window.__medtrackAlarmReject(\(Self.jsString(id)), \(Self.jsString(message)));")
    }

    private static func jsString(_ value: String) -> String {
        let data = try? JSONSerialization.data(withJSONObject: [value])
        let array = data.flatMap { String(data: $0, encoding: .utf8) } ?? "[\"\"]"
        return String(array.dropFirst().dropLast())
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

@available(iOS 26.1, *)
private enum BridgeError: LocalizedError {
    case invalidArguments
    case notAuthorized
    case invalidDate
    case unknownMethod(String)
    case authenticationCancelled
    case authenticationCouldNotStart
    case invalidConfiguration

    var errorDescription: String? {
        switch self {
        case .invalidArguments: return "Native bridge arguments are invalid."
        case .notAuthorized: return "AlarmKit permission has not been granted."
        case .invalidDate: return "The alarm time must be in the future."
        case .unknownMethod(let method): return "Unknown native bridge method: \(method)"
        case .authenticationCancelled: return "Google sign-in was cancelled."
        case .authenticationCouldNotStart: return "Secure sign-in session could not be started."
        case .invalidConfiguration: return "The native bridge received an unapproved service URL."
        }
    }
}
