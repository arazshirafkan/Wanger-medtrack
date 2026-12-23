import ActivityKit
import AlarmKit
import SwiftUI
import WidgetKit

@available(iOSApplicationExtension 26.1, *)
struct MedTrackAlarmLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: AlarmAttributes<MedTrackAlarmMetadata>.self) { context in
            alarmContent(context.state.mode)
                .padding()
                .activityBackgroundTint(Color.blue.opacity(0.12))
                .activitySystemActionForegroundColor(.blue)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label("یادآوری دارو", systemImage: "pills")
                }
                DynamicIslandExpandedRegion(.trailing) {
                    alarmTimer(context.state.mode)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text("Wanger MedTrack")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
            } compactLeading: {
                Image(systemName: "pills")
            } compactTrailing: {
                alarmTimer(context.state.mode)
            } minimal: {
                Image(systemName: "pills")
            }
            .keylineTint(.blue)
        }
    }

    @ViewBuilder
    private func alarmContent(_ mode: AlarmPresentationState.Mode) -> some View {
        switch mode {
        case .alert(_):
            Label("وقت دارو", systemImage: "alarm.fill")
                .font(.headline)
        case .countdown(let countdown):
            VStack(alignment: .leading, spacing: 8) {
                Text("یادآوری دارو")
                    .font(.headline)
                Text(timerInterval: countdown.startDate...countdown.fireDate, countsDown: true)
                    .font(.system(.title2, design: .rounded).monospacedDigit())
            }
        case .paused(_):
            Label("یادآوری دارو متوقف شده", systemImage: "pause.circle")
                .font(.headline)
        @unknown default:
            Label("یادآوری دارو", systemImage: "pills")
                .font(.headline)
        }
    }

    @ViewBuilder
    private func alarmTimer(_ mode: AlarmPresentationState.Mode) -> some View {
        if case .countdown(let countdown) = mode {
            Text(timerInterval: countdown.startDate...countdown.fireDate, countsDown: true)
                .font(.system(.caption, design: .rounded).monospacedDigit())
        } else {
            Image(systemName: "alarm")
        }
    }
}

@available(iOSApplicationExtension 26.1, *)
@main
struct MedTrackWidgetBundle: WidgetBundle {
    var body: some Widget {
        MedTrackAlarmLiveActivity()
    }
}
