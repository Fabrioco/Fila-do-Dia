import { addDays, format, parseISO, startOfWeek } from 'date-fns';

export function weekStartKey(now: Date = new Date()): string {
  return format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd');
}

/**
 * Dias consecutivos batendo a meta diária. O dia de hoje ainda não quebra a
 * sequência: se a meta de hoje não foi batida, contamos a partir de ontem.
 */
export function computeStreak(
  countsByDay: Map<string, number>,
  dailyGoal: number,
  now: Date = new Date(),
): number {
  if (dailyGoal <= 0) return 0;

  const today = format(now, 'yyyy-MM-dd');
  let cursor =
    (countsByDay.get(today) ?? 0) >= dailyGoal ? today : format(addDays(now, -1), 'yyyy-MM-dd');

  let streak = 0;
  for (let index = 0; index < 60; index += 1) {
    if ((countsByDay.get(cursor) ?? 0) < dailyGoal) break;
    streak += 1;
    cursor = format(addDays(parseISO(cursor), -1), 'yyyy-MM-dd');
  }

  return streak;
}
