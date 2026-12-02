import UserNotifications

/// Gentle local reminders while you're awake: from an hour after you wake up
/// until an hour before you sleep. Nothing leaves the phone.
enum Reminders {
    private static let messages = [
        "A little sip?",
        "Your glass is feeling a bit empty.",
        "Water break. Your plant says hi.",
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

        let defaults = UserDefaults.standard
        let wake = defaults.object(forKey: "wakeMinutes") as? Int ?? DayWindow.defaultWake
        var sleep = defaults.object(forKey: "sleepMinutes") as? Int ?? DayWindow.defaultSleep
        if sleep <= wake { sleep += 24 * 60 } // e.g. sleeping after midnight

        let times = Array(stride(from: wake + 60, through: sleep - 60, by: max(everyHours, 1) * 60))
        for (index, minutes) in times.enumerated() {
            let content = UNMutableNotificationContent()
            content.title = "Water"
            content.body = messages[index % messages.count]
            content.sound = .default

            var time = DateComponents()
            time.hour = (minutes / 60) % 24
            time.minute = minutes % 60
            let trigger = UNCalendarNotificationTrigger(dateMatching: time, repeats: true)
            center.add(UNNotificationRequest(identifier: "sip-\(minutes)", content: content, trigger: trigger))
        }
    }

    static func disable() {
        UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
    }
}
