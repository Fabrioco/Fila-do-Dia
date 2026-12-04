import type { SQLiteDatabase } from 'expo-sqlite';

import {
  DEFAULT_FOLLOWUP_CLOCK,
  DEFAULT_REMINDER_CLOCK,
  formatClock,
  parseClock,
} from '@/lib/clock';
import { todayKey } from '@/lib/date';
import { computeStreak, weekStartKey } from '@/lib/progress';
import type { Dashboard } from '@/types';

export type RoutineSettings = {
  enabled: boolean;
  reminderTime: string;
  followUpEnabled: boolean;
  followUpTime: string;
};

export async function getSetting(
  db: SQLiteDatabase,
  key: string,
  fallback: string | null = null,
): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    [key],
  );
  return row?.value ?? fallback;
}

export async function setSetting(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

function asBoolean(value: string | null, fallback: boolean): boolean {
  if (value === null) return fallback;
  return value === '1' || value === 'true';
}

function resolveWeeklyGoal(dailyGoal: number, raw: string | null): number {
  const parsed = raw == null ? Number.NaN : Number(raw);
  if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed);
  return Math.max(10, Math.round((dailyGoal * 5) / 10) * 10);
}

export async function getDailyGoal(db: SQLiteDatabase): Promise<number> {
  const raw = await getSetting(db, 'daily_goal', '20');
  const goal = Number(raw);
  return Number.isFinite(goal) && goal > 0 ? goal : 20;
}

export async function setDailyGoal(db: SQLiteDatabase, goal: number): Promise<void> {
  await setSetting(db, 'daily_goal', String(goal));
}

export async function getWeeklyGoal(db: SQLiteDatabase, dailyGoal?: number): Promise<number> {
  const [raw, daily] = await Promise.all([
    getSetting(db, 'weekly_goal', null),
    dailyGoal == null ? getDailyGoal(db) : Promise.resolve(dailyGoal),
  ]);
  return resolveWeeklyGoal(daily, raw);
}

export async function setWeeklyGoal(db: SQLiteDatabase, goal: number): Promise<void> {
  await setSetting(db, 'weekly_goal', String(Math.round(goal)));
}

export async function getRoutineSettings(db: SQLiteDatabase): Promise<RoutineSettings> {
  const [enabled, reminderTime, followUpEnabled, followUpTime] = await Promise.all([
    getSetting(db, 'routine_enabled', '0'),
    getSetting(db, 'routine_time', null),
    getSetting(db, 'routine_followup_enabled', '1'),
    getSetting(db, 'routine_followup_time', null),
  ]);

  return {
    enabled: asBoolean(enabled, false),
    reminderTime: formatClock(parseClock(reminderTime, DEFAULT_REMINDER_CLOCK)),
    followUpEnabled: asBoolean(followUpEnabled, true),
    followUpTime: formatClock(parseClock(followUpTime, DEFAULT_FOLLOWUP_CLOCK)),
  };
}

export async function setRoutineEnabled(db: SQLiteDatabase, enabled: boolean): Promise<void> {
  await setSetting(db, 'routine_enabled', enabled ? '1' : '0');
}

export async function setRoutineTime(db: SQLiteDatabase, value: string): Promise<void> {
  await setSetting(db, 'routine_time', formatClock(parseClock(value, DEFAULT_REMINDER_CLOCK)));
}

export async function setRoutineFollowUpEnabled(
  db: SQLiteDatabase,
  enabled: boolean,
): Promise<void> {
  await setSetting(db, 'routine_followup_enabled', enabled ? '1' : '0');
}

export async function setRoutineFollowUpTime(db: SQLiteDatabase, value: string): Promise<void> {
  await setSetting(
    db,
    'routine_followup_time',
    formatClock(parseClock(value, DEFAULT_FOLLOWUP_CLOCK)),
  );
}

export async function getDashboard(db: SQLiteDatabase): Promise<Dashboard> {
  const [goal, weeklyRaw] = await Promise.all([
    getDailyGoal(db),
    getSetting(db, 'weekly_goal', null),
  ]);
  const weeklyGoal = resolveWeeklyGoal(goal, weeklyRaw);

  const [sent, novos, followUps, respondeu, naoContatar, total, sentThisWeek, streakRows] =
    await Promise.all([
      db.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) AS count FROM interactions
         WHERE tipo = 'm1' AND deleted = 0
           AND date(created_at, 'localtime') = date('now', 'localtime')`,
      ),
      db.getFirstAsync<{ count: number }>(
        "SELECT COUNT(*) AS count FROM leads WHERE deleted = 0 AND status = 'novo'",
      ),
      db.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) AS count FROM leads
         WHERE deleted = 0
           AND status IN ('m1_enviada', 'fu1_enviada')
           AND proxima_acao_em IS NOT NULL
           AND proxima_acao_em <= ?`,
        [todayKey()],
      ),
      db.getFirstAsync<{ count: number }>(
        "SELECT COUNT(*) AS count FROM leads WHERE deleted = 0 AND status = 'respondeu'",
      ),
      db.getFirstAsync<{ count: number }>(
        "SELECT COUNT(*) AS count FROM leads WHERE deleted = 0 AND status IN ('sem_interesse', 'nao_contatar')",
      ),
      db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM leads WHERE deleted = 0'),
      db.getFirstAsync<{ count: number }>(
        `SELECT COUNT(*) AS count FROM interactions
         WHERE tipo = 'm1' AND deleted = 0
           AND date(created_at, 'localtime') >= ?`,
        [weekStartKey()],
      ),
      db.getAllAsync<{ day: string; count: number }>(
        `SELECT date(created_at, 'localtime') AS day, COUNT(*) AS count
         FROM interactions
         WHERE tipo = 'm1' AND deleted = 0
           AND date(created_at, 'localtime') >= date('now', 'localtime', '-59 days')
         GROUP BY day`,
      ),
    ]);

  const countsByDay = new Map(streakRows.map((row) => [row.day, row.count]));

  return {
    sentToday: sent?.count ?? 0,
    sentThisWeek: sentThisWeek?.count ?? 0,
    dailyGoal: goal,
    weeklyGoal,
    streak: computeStreak(countsByDay, goal),
    novos: novos?.count ?? 0,
    followUps: followUps?.count ?? 0,
    respondeu: respondeu?.count ?? 0,
    naoContatar: naoContatar?.count ?? 0,
    total: total?.count ?? 0,
  };
}
