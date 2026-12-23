import Foundation

func parseAlarmDate(_ rawValue: String) -> Date? {
    let fractionalFormatter = ISO8601DateFormatter()
    fractionalFormatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let date = fractionalFormatter.date(from: rawValue) {
        return date
    }
    return ISO8601DateFormatter().date(from: rawValue)
}

let inputs = [
    "2026-12-23T12:05:00.000Z",
    "2026-12-23T12:05:00Z"
]

for input in inputs {
    guard parseAlarmDate(input) != nil else {
        fatalError("AlarmKit date parser rejected \(input)")
    }
}

print("AlarmKit ISO-8601 parser accepted fractional and whole-second UTC timestamps.")
