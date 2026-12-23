import CryptoKit
import Foundation
import Security

struct MedTrackSession: Codable {
    var userId: String
    var accessToken: String
    var refreshToken: String
    var expiresAt: TimeInterval
    var supabaseURL: String
    var publishableKey: String
}

struct PendingNativeAlarmAction: Codable, Identifiable {
    let id: String
    let occurrenceId: String
    let action: String
    let idempotencyKey: String
}

enum NativeAlarmSessionStore {
    private static let service = "com.wanger.medtrack.native-session"
    private static let account = "supabase-session"
    private static let lock = NSLock()

    private static func loadUnlocked() throws -> MedTrackSession? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data else {
            throw NativeAlarmSessionError.keychain(status)
        }
        return try JSONDecoder().decode(MedTrackSession.self, from: data)
    }

    private static func writeUnlocked(_ session: MedTrackSession) throws {
        let data = try JSONEncoder().encode(session)
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        let update = SecItemUpdate(base as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if update == errSecItemNotFound {
            var insert = base
            insert[kSecValueData as String] = data
            insert[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            let status = SecItemAdd(insert as CFDictionary, nil)
            guard status == errSecSuccess else { throw NativeAlarmSessionError.keychain(status) }
        } else if update != errSecSuccess {
            throw NativeAlarmSessionError.keychain(update)
        }
    }

    static func save(_ session: MedTrackSession, allowAccountChange: Bool = false) throws {
        lock.lock()
        defer { lock.unlock() }

        if let current = try loadUnlocked() {
            if current.userId != session.userId && !allowAccountChange {
                throw NativeAlarmSessionError.noSession
            }
            if current.userId == session.userId && current.expiresAt > session.expiresAt + 5 {
                return
            }
        }
        try writeUnlocked(session)
    }

    static func saveRefreshed(
        _ session: MedTrackSession,
        expectedUserId: String,
        expectedRefreshToken: String
    ) throws {
        lock.lock()
        defer { lock.unlock() }

        guard let current = try loadUnlocked(),
              current.userId == expectedUserId,
              current.refreshToken == expectedRefreshToken else {
            throw NativeAlarmSessionError.noSession
        }
        if current.expiresAt > session.expiresAt + 5 { return }
        try writeUnlocked(session)
    }

    static func load() throws -> MedTrackSession? {
        lock.lock()
        defer { lock.unlock() }
        return try loadUnlocked()
    }

    static func clear() throws {
        lock.lock()
        defer { lock.unlock() }
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else {
            throw NativeAlarmSessionError.keychain(status)
        }
    }
}

enum NativeAlarmActionQueue {
    private static let key = "medtrack.nativeAlarm.pendingActions"
    private static let lock = NSLock()

    private static func loadUnlocked() -> [PendingNativeAlarmAction] {
        guard let data = UserDefaults.standard.data(forKey: key),
              let actions = try? JSONDecoder().decode([PendingNativeAlarmAction].self, from: data) else { return [] }
        return actions
    }

    static func append(_ action: PendingNativeAlarmAction) {
        lock.lock()
        defer { lock.unlock() }
        var current = loadUnlocked()
        guard !current.contains(where: { $0.idempotencyKey == action.idempotencyKey }) else { return }
        current.append(action)
        if let data = try? JSONEncoder().encode(current) {
            UserDefaults.standard.set(data, forKey: key)
        }
    }

    static func load() -> [PendingNativeAlarmAction] {
        lock.lock()
        defer { lock.unlock() }
        return loadUnlocked()
    }

    static func acknowledge(_ id: String) {
        lock.lock()
        defer { lock.unlock() }
        let remaining = loadUnlocked().filter { $0.id != id }
        if let data = try? JSONEncoder().encode(remaining) {
            UserDefaults.standard.set(data, forKey: key)
        }
    }

    static func clear() {
        lock.lock()
        defer { lock.unlock() }
        UserDefaults.standard.removeObject(forKey: key)
    }
}

enum NativeAlarmActionClient {
    static func stableIdempotencyKey(occurrenceId: String, action: String) -> String {
        let digest = SHA256.hash(data: Data("\(occurrenceId):\(action):wanger-medtrack".utf8))
        var bytes = Array(digest.prefix(16))
        bytes[6] = (bytes[6] & 0x0f) | 0x50
        bytes[8] = (bytes[8] & 0x3f) | 0x80
        let tuple: uuid_t = (
            bytes[0], bytes[1], bytes[2], bytes[3],
            bytes[4], bytes[5], bytes[6], bytes[7],
            bytes[8], bytes[9], bytes[10], bytes[11],
            bytes[12], bytes[13], bytes[14], bytes[15]
        )
        return UUID(uuid: tuple).uuidString.lowercased()
    }

    static func recordTaken(occurrenceId: String) async throws {
        let key = stableIdempotencyKey(occurrenceId: occurrenceId, action: "taken")
        _ = try await rpc(
            name: "record_native_alarm_taken",
            body: [
                "p_occurrence_id": occurrenceId,
                "p_idempotency_key": key
            ],
            response: String.self
        )
    }

    static func isTerminalDoseActionError(_ error: Error) -> Bool {
        guard let value = error as? NativeAlarmSessionError,
              case let .server(_, message) = value,
              let data = message.data(using: .utf8),
              let payload = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let code = payload["code"] as? String else { return false }
        return ["23514", "42501"].contains(code)
    }

    static func recordSnooze(occurrenceId: String, idempotencyKey: String) async throws {
        guard UUID(uuidString: idempotencyKey) != nil else {
            throw NativeAlarmSessionError.invalidConfiguration
        }
        _ = try await rpc(
            name: "record_native_alarm_snooze",
            body: [
                "p_occurrence_id": occurrenceId,
                "p_idempotency_key": idempotencyKey
            ],
            response: String.self
        )
    }

    private static func rpc<T: Decodable>(name: String, body: [String: Any], response: T.Type) async throws -> T {
        guard var current = try NativeAlarmSessionStore.load() else { throw NativeAlarmSessionError.noSession }

        if current.expiresAt <= Date().timeIntervalSince1970 + 60 {
            let expectedUserId = current.userId
            let expectedRefreshToken = current.refreshToken
            current = try await refresh(current)
            try NativeAlarmSessionStore.saveRefreshed(
                current,
                expectedUserId: expectedUserId,
                expectedRefreshToken: expectedRefreshToken
            )
        }

        guard let url = URL(string: current.supabaseURL + "/rest/v1/rpc/" + name) else {
            throw NativeAlarmSessionError.invalidConfiguration
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(current.publishableKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(current.accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, responseValue) = try await URLSession.shared.data(for: request)
        guard let http = responseValue as? HTTPURLResponse else { throw NativeAlarmSessionError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else {
            throw NativeAlarmSessionError.server(http.statusCode, String(data: data, encoding: .utf8) ?? "")
        }
        return try JSONDecoder().decode(T.self, from: data)
    }

    private static func refresh(_ session: MedTrackSession) async throws -> MedTrackSession {
        guard let url = URL(string: session.supabaseURL + "/auth/v1/token?grant_type=refresh_token") else {
            throw NativeAlarmSessionError.invalidConfiguration
        }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(session.publishableKey, forHTTPHeaderField: "apikey")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["refresh_token": session.refreshToken])
        let (data, responseValue) = try await URLSession.shared.data(for: request)
        guard let http = responseValue as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw NativeAlarmSessionError.refreshFailed
        }
        let payload = try JSONDecoder().decode(RefreshPayload.self, from: data)
        return MedTrackSession(
            userId: session.userId,
            accessToken: payload.accessToken,
            refreshToken: payload.refreshToken,
            expiresAt: Date().timeIntervalSince1970 + TimeInterval(payload.expiresIn),
            supabaseURL: session.supabaseURL,
            publishableKey: session.publishableKey
        )
    }
}

private struct RefreshPayload: Decodable {
    let accessToken: String
    let refreshToken: String
    let expiresIn: Int

    enum CodingKeys: String, CodingKey {
        case accessToken = "access_token"
        case refreshToken = "refresh_token"
        case expiresIn = "expires_in"
    }
}

enum NativeAlarmSessionError: LocalizedError {
    case keychain(OSStatus)
    case noSession
    case invalidConfiguration
    case invalidResponse
    case refreshFailed
    case server(Int, String)

    var errorDescription: String? {
        switch self {
        case .keychain(let status): return "Keychain error: \(status)"
        case .noSession: return "No signed-in MedTrack session is available for this alarm action."
        case .invalidConfiguration: return "The native alarm service configuration is invalid."
        case .invalidResponse: return "The alarm action returned an invalid response."
        case .refreshFailed: return "The signed-in session could not be refreshed."
        case .server(let status, let message): return "Alarm action failed (\(status)): \(message)"
        }
    }
}

enum NativeAlarmScheduleStore {
    private static let key = "medtrack.nativeAlarm.scheduledOccurrenceIds"
    private static let lock = NSLock()

    static func all() -> [String] {
        lock.lock()
        defer { lock.unlock() }
        return UserDefaults.standard.stringArray(forKey: key) ?? []
    }

    static func insert(_ occurrenceId: String) {
        lock.lock()
        defer { lock.unlock() }
        var ids = UserDefaults.standard.stringArray(forKey: key) ?? []
        if !ids.contains(occurrenceId) {
            ids.append(occurrenceId)
            UserDefaults.standard.set(ids, forKey: key)
        }
    }

    static func remove(_ occurrenceId: String) {
        lock.lock()
        defer { lock.unlock() }
        let ids = UserDefaults.standard.stringArray(forKey: key) ?? []
        UserDefaults.standard.set(ids.filter { $0 != occurrenceId }, forKey: key)
    }

    static func clear() {
        lock.lock()
        defer { lock.unlock() }
        UserDefaults.standard.removeObject(forKey: key)
    }
}
