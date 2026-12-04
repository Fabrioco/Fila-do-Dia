import { Text, View } from 'react-native';

import { STATUS_LABEL, STATUS_TONE, type LeadStatus, type Tone } from '@/types';

const tones: Record<Tone, { wrap: string; text: string }> = {
  neutral: {
    wrap: 'bg-slate-100 dark:bg-slate-800',
    text: 'text-slate-600 dark:text-slate-300',
  },
  brand: {
    wrap: 'bg-brand-50 dark:bg-brand-950',
    text: 'text-brand-700 dark:text-brand-300',
  },
  success: {
    wrap: 'bg-emerald-50 dark:bg-emerald-950',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  warning: {
    wrap: 'bg-amber-50 dark:bg-amber-950',
    text: 'text-amber-700 dark:text-amber-300',
  },
  danger: {
    wrap: 'bg-rose-50 dark:bg-rose-950',
    text: 'text-rose-700 dark:text-rose-300',
  },
};

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  return (
    <View className={`shrink-0 rounded-full px-2.5 py-1 ${tones[tone].wrap}`}>
      <Text className={`text-[11px] font-bold ${tones[tone].text}`}>{label}</Text>
    </View>
  );
}

export function StatusBadge({ status }: { status: LeadStatus }) {
  return <Badge label={STATUS_LABEL[status] ?? status} tone={STATUS_TONE[status] ?? 'neutral'} />;
}
