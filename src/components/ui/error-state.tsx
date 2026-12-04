import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui/button';

export function ErrorState({
  title = 'Algo deu errado',
  description,
  onRetry,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <View
      accessibilityRole="alert"
      className="items-center rounded-2xl border border-rose-200 bg-rose-50 px-6 py-8 dark:border-rose-900 dark:bg-rose-950"
    >
      <Ionicons name="alert-circle-outline" size={34} color="#e11d48" />
      <Text className="mt-3 text-center text-base font-bold text-rose-700 dark:text-rose-200">
        {title}
      </Text>
      <Text className="mt-1 text-center text-sm leading-5 text-rose-600 dark:text-rose-300">
        {description}
      </Text>
      {onRetry ? (
        <Button label="Tentar novamente" variant="secondary" className="mt-4" onPress={onRetry} />
      ) : null}
    </View>
  );
}
