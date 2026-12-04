import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { getDashboard, getRoutineSettings } from '@/db/settings';
import { DEFAULT_FOLLOWUP_CLOCK, DEFAULT_REMINDER_CLOCK, parseClock } from '@/lib/clock';
import { errorMessage } from '@/lib/errors';

const CHANNEL_ID = 'fila-do-dia';
const DAILY_ID = 'fila-do-dia:daily';
const FOLLOWUP_ID = 'fila-do-dia:followup';

let channelReady = false;

export type ReminderSyncResult = {
  scheduled: number;
  error: string | null;
};

function leadsLabel(count: number): string {
  return `${count} ${count === 1 ? 'lead novo' : 'leads novos'}`;
}

function followUpsLabel(count: number): string {
  return `${count} ${count === 1 ? 'follow-up' : 'follow-ups'}`;
}

export function configureNotificationHandler(): void {
  if (Platform.OS === 'web') return;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function configureNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    channelReady = true;
    return;
  }

  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Rotina do dia',
      importance: AndroidImportance.DEFAULT,
      description: 'Lembretes da fila de hoje e dos follow-ups.',
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#208AEF',
      showBadge: false,
    });
    channelReady = true;
  } catch {
    // Alguns aparelhos/versões do Expo Go falham ao criar canais. O lembrete
    // continua sendo agendado no canal padrão do sistema.
    channelReady = false;
  }
}

export async function getNotificationPermission(): Promise<'granted' | 'denied' | 'undetermined'> {
  if (Platform.OS === 'web') return 'denied';
  const permissions = await Notifications.getPermissionsAsync();
  return permissions.status;
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  await configureNotificationChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return true;
  if (!current.canAskAgain) return false;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.status === 'granted';
}

async function cancelSafely(identifier: string): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  } catch {
    // Se o agendamento não existe, não há nada para cancelar.
  }
}

export async function cancelRoutineReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Promise.all([cancelSafely(DAILY_ID), cancelSafely(FOLLOWUP_ID)]);
}

function androidChannelId(): string | undefined {
  return Platform.OS === 'android' && channelReady ? CHANNEL_ID : undefined;
}

async function performSync(db: SQLiteDatabase): Promise<ReminderSyncResult> {
  if (Platform.OS === 'web') return { scheduled: 0, error: null };

  try {
    const settings = await getRoutineSettings(db);
    if (!settings.enabled) {
      await cancelRoutineReminders();
      return { scheduled: 0, error: null };
    }

    const permission = await getNotificationPermission();
    if (permission !== 'granted') {
      await cancelRoutineReminders();
      return {
        scheduled: 0,
        error:
          permission === 'denied'
            ? 'Permissão de notificação negada. Ative nas configurações do Android.'
            : null,
      };
    }

    await configureNotificationChannel();
    const dashboard = await getDashboard(db);
    await cancelRoutineReminders();

    const dailyClock = parseClock(settings.reminderTime, DEFAULT_REMINDER_CLOCK);
    const dailyParts: string[] = [];
    if (dashboard.novos > 0) dailyParts.push(`${leadsLabel(dashboard.novos)} na fila`);
    if (dashboard.followUps > 0)
      dailyParts.push(`${followUpsLabel(dashboard.followUps)} esperando`);

    await Notifications.scheduleNotificationAsync({
      identifier: DAILY_ID,
      content: {
        title:
          dashboard.novos > 0
            ? 'Sua fila está pronta'
            : dashboard.followUps > 0
              ? 'Follow-ups esperando'
              : 'Fila do Dia',
        body: dailyParts.length > 0 ? `${dailyParts.join(' e ')}.` : 'Tudo em dia. Bom trabalho!',
        data: { url: '/' },
        sound: 'default',
        color: '#208AEF',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: dailyClock.hour,
        minute: dailyClock.minute,
        channelId: androidChannelId(),
      },
    });

    let scheduled = 1;

    if (settings.followUpEnabled && dashboard.followUps > 0) {
      const followUpClock = parseClock(settings.followUpTime, DEFAULT_FOLLOWUP_CLOCK);
      await Notifications.scheduleNotificationAsync({
        identifier: FOLLOWUP_ID,
        content: {
          title: 'Follow-ups vencidos',
          body: `${followUpsLabel(dashboard.followUps)} para retomar hoje.`,
          data: { url: '/followups' },
          sound: 'default',
          color: '#208AEF',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: followUpClock.hour,
          minute: followUpClock.minute,
          channelId: androidChannelId(),
        },
      });
      scheduled += 1;
    }

    return { scheduled, error: null };
  } catch (cause) {
    return {
      scheduled: 0,
      error: errorMessage(cause, 'Não foi possível agendar os lembretes.'),
    };
  }
}

let syncQueue: Promise<unknown> = Promise.resolve();

/**
 * Serializa os reagendamentos para evitar que duas telas cancelem/agendem o
 * mesmo lembrete ao mesmo tempo (por exemplo, ao voltar do background).
 */
export function syncRoutineReminders(db: SQLiteDatabase): Promise<ReminderSyncResult> {
  const next = syncQueue.then(() => performSync(db));
  syncQueue = next.catch(() => undefined);
  return next;
}
