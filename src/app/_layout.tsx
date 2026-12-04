import '@/global.css';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DatabaseProvider } from '@/db/provider';

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';

  return (
    <SafeAreaProvider>
      <DatabaseProvider>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: dark ? '#020617' : '#f8fafc' },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="lead/[id]" />
          <Stack.Screen name="import" />
        </Stack>
      </DatabaseProvider>
    </SafeAreaProvider>
  );
}
