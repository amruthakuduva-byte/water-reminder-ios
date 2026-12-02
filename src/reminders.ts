import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Gentle local reminders between 9 AM and 9 PM. Nothing leaves the phone.
const FIRST_HOUR = 9;
const LAST_HOUR = 21;

const MESSAGES = [
  'A little sip? 💧',
  'Your glass is feeling a bit empty.',
  'Water break. Your plant says hi 🌱',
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

/** Asks permission (only the first time) and schedules reminders. Returns false if not allowed. */
export async function enableReminders(everyHours: number): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;
  await scheduleReminders(everyHours);
  return true;
}

export async function scheduleReminders(everyHours: number) {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  let index = 0;
  for (let hour = FIRST_HOUR; hour <= LAST_HOUR; hour += Math.max(everyHours, 1)) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Water', body: MESSAGES[index % MESSAGES.length], sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute: 0 },
    });
    index++;
  }
}

export async function disableReminders() {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
