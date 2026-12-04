import { Text, View } from 'react-native';

type StatTone = 'neutral' | 'brand' | 'warning' | 'success';

const toneText: Record<StatTone, string> = {
  neutral: 'text-slate-900 dark:text-slate-50',
  brand: 'text-brand-700 dark:text-brand-300',
  warning: 'text-amber-600 dark:text-amber-400',
  success: 'text-emerald-600 dark:text-emerald-400',
};

export function Stat({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: number | string;
  tone?: StatTone;
}) {
  return (
    <View className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
      <Text className={`text-lg font-black ${toneText[tone]}`}>{value}</Text>
      <Text className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        {label}
      </Text>
    </View>
  );
}
