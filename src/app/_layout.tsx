import '@/global.css';

import * as Notifications from 'expo-notifications';
import { Stack, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DatabaseProvider, useDatabase } from '@/db/provider';
import { configureNotificationHandler, syncRoutineReminders } from '@/lib/notifications';

function RoutineBridge() {
  const db = useDatabase();
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    configureNotificationHandler();
  }, []);

  useEffect(() => {
    void syncRoutineReminders(db);

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncRoutineReminders(db);
    });

    return () => subscription.remove();
  }, [db]);

  useEffect(() => {
    if (!response) return;

    const url = response.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) {
      router.push(url as Href);
    }

    Notifications.clearLastNotificationResponse();
  }, [response, router]);

  return null;
}

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';

  return (
    <SafeAreaProvider>
      <DatabaseProvider>
        <RoutineBridge />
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
          <Stack.Screen name="buscar" />
        </Stack>
      </DatabaseProvider>
    </SafeAreaProvider>
  );
}
