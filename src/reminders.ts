import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Gentle local reminders while you're awake: from an hour after you wake up
// until an hour before you sleep. Nothing leaves the phone.

const MESSAGES = [
  'A little rain cloud is passing by. Time for a sip?',
  'Your glass is feeling a bit empty.',
  'Water break. Your desert says hi.',
  'Quick glass of water?',
  "Hydration o'clock.",
];

// Show reminders as a banner even while the app is open.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

type Window = { everyHours: number; wakeMinutes: number; sleepMinutes: number };

/** Asks permission (only the first time) and schedules reminders. Returns false if not allowed. */
export async function enableReminders(window: Window): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const { granted } = await Notifications.requestPermissionsAsync();
    if (!granted) return false;
    await scheduleReminders(window);
    return true;
  } catch {
    return false;
  }
}

export async function scheduleReminders({ everyHours, wakeMinutes, sleepMinutes }: Window) {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const sleep = sleepMinutes <= wakeMinutes ? sleepMinutes + 24 * 60 : sleepMinutes; // e.g. sleeping after midnight
  let index = 0;
  for (let minutes = wakeMinutes + 60; minutes <= sleep - 60; minutes += Math.max(everyHours, 1) * 60) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Sip', body: MESSAGES[index % MESSAGES.length], sound: true },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: Math.floor(minutes / 60) % 24,
        minute: minutes % 60,
      },
    });
    index++;
  }
}

export async function disableReminders() {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
