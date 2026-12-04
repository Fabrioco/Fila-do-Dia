import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Text, View } from 'react-native';

type IconName = ComponentProps<typeof Ionicons>['name'];

export function EmptyState({
  icon = 'sparkles-outline',
  title,
  description,
}: {
  icon?: IconName;
  title: string;
  description: string;
}) {
  return (
    <View className="items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 dark:border-slate-700 dark:bg-slate-900">
      <Ionicons name={icon} size={34} color="#208aef" />
      <Text className="mt-3 text-center text-base font-bold text-slate-900 dark:text-slate-50">
        {title}
      </Text>
      <Text className="mt-1 text-center text-sm leading-5 text-slate-500 dark:text-slate-400">
        {description}
      </Text>
    </View>
  );
}
