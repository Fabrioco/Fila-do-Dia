import type { ReactNode } from 'react';
import { useColorScheme, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

const DEFAULT_EDGES: Edge[] = ['top', 'left', 'right'];

export function Screen({
  children,
  className = '',
  edges = DEFAULT_EDGES,
}: {
  children: ReactNode;
  className?: string;
  edges?: Edge[];
}) {
  const dark = useColorScheme() === 'dark';

  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: dark ? '#020617' : '#f8fafc' }}>
      <View className={`flex-1 ${className}`}>{children}</View>
    </SafeAreaView>
  );
}
