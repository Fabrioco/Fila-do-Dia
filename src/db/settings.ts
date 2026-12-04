import type { SQLiteDatabase } from 'expo-sqlite';

import { todayKey } from '@/lib/date';
import type { Dashboard } from '@/types';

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

export async function getDailyGoal(db: SQLiteDatabase): Promise<number> {
  const raw = await getSetting(db, 'daily_goal', '20');
  const goal = Number(raw);
  return Number.isFinite(goal) && goal > 0 ? goal : 20;
}

export async function setDailyGoal(db: SQLiteDatabase, goal: number): Promise<void> {
  await setSetting(db, 'daily_goal', String(goal));
}

export async function getDashboard(db: SQLiteDatabase): Promise<Dashboard> {
  const [sent, novos, followUps, respondeu, naoContatar, total, goal] = await Promise.all([
    db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM interactions
       WHERE tipo = 'm1'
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
    getDailyGoal(db),
  ]);

  return {
    sentToday: sent?.count ?? 0,
    dailyGoal: goal,
    novos: novos?.count ?? 0,
    followUps: followUps?.count ?? 0,
    respondeu: respondeu?.count ?? 0,
    naoContatar: naoContatar?.count ?? 0,
    total: total?.count ?? 0,
  };
}
