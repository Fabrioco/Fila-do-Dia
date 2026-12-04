import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useColorScheme } from 'react-native';

export default function TabsLayout() {
  const dark = useColorScheme() === 'dark';

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#208aef',
        tabBarInactiveTintColor: dark ? '#64748b' : '#94a3b8',
        tabBarStyle: {
          backgroundColor: dark ? '#020617' : '#ffffff',
          borderTopColor: dark ? '#1e293b' : '#e2e8f0',
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Hoje',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="today-outline"
              color={typeof color === 'string' ? color : '#208aef'}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="followups"
        options={{
          title: 'Follow-ups',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="time-outline"
              color={typeof color === 'string' ? color : '#208aef'}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="leads"
        options={{
          title: 'Leads',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="people-outline"
              color={typeof color === 'string' ? color : '#208aef'}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Ajustes',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="settings-outline"
              color={typeof color === 'string' ? color : '#208aef'}
              size={size}
            />
          ),
        }}
      />
    </Tabs>
  );
}
