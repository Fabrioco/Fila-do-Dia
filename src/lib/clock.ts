export type Clock = {
  hour: number;
  minute: number;
};

export const DEFAULT_REMINDER_CLOCK: Clock = { hour: 8, minute: 30 };
export const DEFAULT_FOLLOWUP_CLOCK: Clock = { hour: 17, minute: 0 };

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function parseClock(value: string | null | undefined, fallback: Clock): Clock {
  const match = value?.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return fallback;

  return { hour, minute };
}

export function formatClock(clock: Clock): string {
  return `${pad(clock.hour)}:${pad(clock.minute)}`;
}

export function stepClock(value: string, deltaMinutes: number): string {
  const clock = parseClock(value, DEFAULT_REMINDER_CLOCK);
  const total = (clock.hour * 60 + clock.minute + deltaMinutes + 24 * 60) % (24 * 60);
  return formatClock({ hour: Math.floor(total / 60), minute: total % 60 });
}
