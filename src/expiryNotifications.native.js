import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { expirySchedule } from './model';

const prefix = 'whattocook-expiry:';
const channelId = 'food-expiry';
let queue = Promise.resolve();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

function hasPermission(settings) {
  return settings.granted || settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

function prepareChannel(t) {
  if (Platform.OS !== 'android') return Promise.resolve();
  return Notifications.setNotificationChannelAsync(channelId, {
    name: t('expiryReminderTitle'), importance: Notifications.AndroidImportance.DEFAULT,
  });
}

export function useExpiryNotifications(inventory, enabled, t, language) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [foreground, setForeground] = useState(0);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (status) => {
      if (status === 'active') setForeground((current) => current + 1);
    });
    return () => listener.remove();
  }, []);

  useEffect(() => {
    if (!inventory) return;
    let active = true;
    queue = queue.then(async () => {
      if (!active) return;
      try {
        const permitted = enabled && hasPermission(await Notifications.getPermissionsAsync());
        if (permitted) await prepareChannel(t);
        if (!active) return;
        const schedule = permitted ? expirySchedule(inventory, new Date()) : [];
        const desired = new Map(schedule.map(([time, count]) => [`${prefix}${time}:${count}:${language}`, { time, count }]));
        const existing = await Notifications.getAllScheduledNotificationsAsync();
        for (const { identifier } of existing) {
          if (!active) return;
          if (!identifier.startsWith(prefix)) continue;
          if (desired.has(identifier)) desired.delete(identifier);
          else await Notifications.cancelScheduledNotificationAsync(identifier);
        }
        for (const [identifier, { time, count }] of desired) {
          if (!active) return;
          if (time <= Date.now()) continue;
          await Notifications.scheduleNotificationAsync({
            identifier,
            content: { title: t('expiryReminderTitle'), body: t('expiryReminderMessage', count), sound: 'default' },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: new Date(time),
              ...(Platform.OS === 'android' ? { channelId } : {}),
            },
          });
        }
        if (active && enabled) setError(permitted ? '' : 'expiryPermissionError');
      } catch {
        if (active) setError('expiryScheduleError');
      }
    });
    return () => { active = false; };
  }, [inventory, enabled, t, language, foreground]);

  async function enable() {
    setBusy(true);
    setError('');
    try {
      await prepareChannel(t);
      const current = await Notifications.getPermissionsAsync();
      const granted = hasPermission(current)
        || (current.canAskAgain && hasPermission(await Notifications.requestPermissionsAsync()));
      if (!granted) setError('expiryPermissionError');
      return granted;
    } catch {
      setError('expiryScheduleError');
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { supported: true, busy, error, enable, clearError: () => setError('') };
}
