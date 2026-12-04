import { addDays, differenceInCalendarDays, format, isValid, parseISO, startOfDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export function todayKey(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function addDaysKey(days: number): string {
  return format(addDays(new Date(), days), 'yyyy-MM-dd');
}

export function isDue(dateKey: string | null): boolean {
  if (!dateKey) return false;
  const parsed = parseISO(dateKey);
  if (!isValid(parsed)) return false;
  return differenceInCalendarDays(startOfDay(parsed), startOfDay(new Date())) <= 0;
}

export function daysOverdue(dateKey: string | null): number {
  if (!dateKey) return 0;
  const parsed = parseISO(dateKey);
  if (!isValid(parsed)) return 0;
  const diff = differenceInCalendarDays(startOfDay(parsed), startOfDay(new Date()));
  return diff < 0 ? Math.abs(diff) : 0;
}

export function formatDue(dateKey: string | null): string {
  if (!dateKey) return 'Sem próxima ação';
  const parsed = parseISO(dateKey);
  if (!isValid(parsed)) return dateKey;
  const diff = differenceInCalendarDays(startOfDay(parsed), startOfDay(new Date()));
  if (diff < 0) return `Atrasado ${Math.abs(diff)}d`;
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Amanhã';
  return format(parsed, 'dd/MM', { locale: ptBR });
}

export function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (!isValid(parsed)) return iso;
  return format(parsed, "dd/MM 'às' HH:mm", { locale: ptBR });
}

export function formatLongDate(date: Date = new Date()): string {
  const text = format(date, "EEEE, d 'de' MMMM", { locale: ptBR });
  return text.charAt(0).toUpperCase() + text.slice(1);
}
