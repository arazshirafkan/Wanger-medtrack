import AlarmKit
import AppIntents
import Foundation

@available(iOS 26.1, *)
public struct MedTrackTakenIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Record medication as taken"
    public static var description = IntentDescription("Records the user's explicit confirmation that the medication dose was taken.")
    public static var supportedModes: IntentModes = .background

    @Parameter(title: "Occurrence ID")
    public var occurrenceId: String

    public init() { occurrenceId = "" }
    public init(occurrenceId: String) { self.occurrenceId = occurrenceId }

    public func perform() async throws -> some IntentResult {
        do {
            try await NativeAlarmActionClient.recordTaken(occurrenceId: occurrenceId)
        } catch {
            if NativeAlarmActionClient.isTerminalDoseActionError(error) {
                if let id = UUID(uuidString: occurrenceId) {
                    await MainActor.run {
                        try? AlarmManager.shared.cancel(id: id)
                        NativeAlarmScheduleStore.remove(occurrenceId)
                    }
                }
                return .result()
            }
            let key = NativeAlarmActionClient.stableIdempotencyKey(
                occurrenceId: occurrenceId,
                action: "taken"
            )
            NativeAlarmActionQueue.append(PendingNativeAlarmAction(
                id: key,
                occurrenceId: occurrenceId,
                action: "taken",
                idempotencyKey: key
            ))
        }

        if let id = UUID(uuidString: occurrenceId) {
            await MainActor.run {
                try? AlarmManager.shared.cancel(id: id)
                NativeAlarmScheduleStore.remove(occurrenceId)
            }
        }
        return .result()
    }
}

@available(iOS 26.1, *)
public struct MedTrackSnoozeIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Snooze medication reminder"
    public static var description = IntentDescription("Records a five-minute medication reminder snooze.")
    public static var supportedModes: IntentModes = .background

    @Parameter(title: "Occurrence ID")
    public var occurrenceId: String

    public init() { occurrenceId = "" }
    public init(occurrenceId: String) { self.occurrenceId = occurrenceId }

    public func perform() async throws -> some IntentResult {
        do {
            try await NativeAlarmActionClient.recordSnooze(occurrenceId: occurrenceId)
        } catch {
            if NativeAlarmActionClient.isTerminalDoseActionError(error) {
                if let id = UUID(uuidString: occurrenceId) {
                    await MainActor.run {
                        try? AlarmManager.shared.cancel(id: id)
                        NativeAlarmScheduleStore.remove(occurrenceId)
                    }
                }
                return .result()
            }
            let key = NativeAlarmActionClient.stableIdempotencyKey(occurrenceId: occurrenceId, action: "snoozed")
            NativeAlarmActionQueue.append(PendingNativeAlarmAction(
                id: key,
                occurrenceId: occurrenceId,
                action: "snooze",
                idempotencyKey: key
            ))
        }
        return .result()
    }
}
