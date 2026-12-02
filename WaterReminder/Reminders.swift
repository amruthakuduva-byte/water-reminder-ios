import UserNotifications

/// Gentle local reminders between 9 AM and 9 PM. Nothing leaves the phone.
enum Reminders {
    static let firstHour = 9
    static let lastHour = 21

    private static let messages = [
        "A little sip? 💧",
        "Your glass is feeling a bit empty.",
        "Water break. Your plant says hi 🌱",
        "Quick glass of water?",
        "Hydration o'clock.",
    ]

    /// Asks permission (only the first time) and schedules reminders. Returns false if not allowed.
    static func enable(everyHours: Int) async -> Bool {
        let center = UNUserNotificationCenter.current()
        let granted = (try? await center.requestAuthorization(options: [.alert, .sound])) ?? false
        guard granted else { return false }
        schedule(everyHours: everyHours)
        return true
    }

    static func schedule(everyHours: Int) {
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()

        let hours = Array(stride(from: firstHour, through: lastHour, by: max(everyHours, 1)))
        for (index, hour) in hours.enumerated() {
            let content = UNMutableNotificationContent()
            content.title = "Water"
            content.body = messages[index % messages.count]
            content.sound = .default

            var time = DateComponents()
            time.hour = hour
            time.minute = 0
            let trigger = UNCalendarNotificationTrigger(dateMatching: time, repeats: true)
            center.add(UNNotificationRequest(identifier: "sip-\(hour)", content: content, trigger: trigger))
        }
    }

    static func disable() {
        UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
    }
}
