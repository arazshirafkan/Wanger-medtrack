import AlarmKit
import AppIntents
import Foundation

@available(iOS 26.0, *)
public struct MedTrackPromptIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Open medication response"
    public static var description = IntentDescription("Opens MedTrack so the user can explicitly confirm the dose or snooze it.")

    public static var supportedModes: IntentModes = .foreground(.immediate)

    @Parameter(title: "Occurrence ID")
    public var occurrenceId: String

    public init() { occurrenceId = "" }
    public init(occurrenceId: String) { self.occurrenceId = occurrenceId }

    public func perform() async throws -> some IntentResult {
        if let alarmId = UUID(uuidString: occurrenceId) {
            await MainActor.run {
                try? AlarmManager.shared.cancel(id: alarmId)
                NativeAlarmScheduleStore.remove(occurrenceId)
            }
        }
        let key = NativeAlarmActionClient.stableIdempotencyKey(
            occurrenceId: occurrenceId,
            action: "prompt"
        )
        NativeAlarmActionQueue.append(PendingNativeAlarmAction(
            id: key,
            occurrenceId: occurrenceId,
            action: "prompt",
            idempotencyKey: key
        ))
        return .result()
    }
}

@available(iOS 26.0, *)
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
