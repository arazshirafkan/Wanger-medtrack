import AlarmKit
import AppIntents
import Foundation

@available(iOS 26.1, *)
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
            let snoozeButton = AlarmButton(
                text: "۵ دقیقه دیگر",
                textColor: .white,
                systemImageName: "repeat"
            )
            let alert: AlarmPresentation.Alert
            if #available(iOS 26.1, *) {
                alert = AlarmPresentation.Alert(
                    title: "وقت دارو",
                    secondaryButton: snoozeButton,
                    secondaryButtonBehavior: .countdown
                )
            } else {
                alert = AlarmPresentation.Alert(
                    title: "وقت دارو",
                    stopButton: .stopButton,
                    secondaryButton: snoozeButton,
                    secondaryButtonBehavior: .countdown
                )
            }
            let countdown = AlarmPresentation.Countdown(title: "تکرار یادآوری دارو")
            let attributes = AlarmAttributes<MedTrackAlarmMetadata>(
                presentation: AlarmPresentation(alert: alert, countdown: countdown),
                metadata: MedTrackAlarmMetadata(occurrenceId: occurrenceId),
                tintColor: .blue
            )
            let backup = AlarmManager.AlarmConfiguration(
                countdownDuration: Alarm.CountdownDuration(preAlert: nil, postAlert: 5 * 60),
                schedule: .fixed(Date().addingTimeInterval(5 * 60)),
                attributes: attributes,
                stopIntent: MedTrackPromptIntent(occurrenceId: occurrenceId),
                secondaryIntent: MedTrackSnoozeIntent(occurrenceId: occurrenceId),
                sound: .default
            )
            let backupTask = Task { @MainActor in
                try await AlarmManager.shared.schedule(id: alarmId, configuration: backup)
            }
            do {
                _ = try await backupTask.value
                NativeAlarmScheduleStore.insert(occurrenceId)
            } catch {
                // The in-app response remains available even if a backup alarm cannot be scheduled.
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
