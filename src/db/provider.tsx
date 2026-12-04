import type { SQLiteDatabase } from 'expo-sqlite';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { getDatabase } from '@/db/client';

type DatabaseContextValue = {
  db: SQLiteDatabase | null;
  error: string | null;
  retry: () => void;
};

const DatabaseContext = createContext<DatabaseContextValue>({
  db: null,
  error: null,
  retry: () => undefined,
});

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<SQLiteDatabase | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setError(null);
    setDb(null);
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    let alive = true;

    getDatabase()
      .then((database) => {
        if (alive) setDb(database);
      })
      .catch((cause: unknown) => {
        if (alive) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      });

    return () => {
      alive = false;
    };
  }, [attempt]);

  const value = useMemo<DatabaseContextValue>(() => ({ db, error, retry }), [db, error, retry]);

  if (error) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-slate-50 px-8 dark:bg-slate-950">
        <Text className="text-center text-lg font-bold text-slate-900 dark:text-slate-50">
          Não foi possível abrir o banco local
        </Text>
        <Text className="text-center text-sm text-slate-500 dark:text-slate-400">{error}</Text>
        <Text
          className="mt-2 text-base font-semibold text-brand-600 dark:text-brand-400"
          onPress={retry}
        >
          Tentar de novo
        </Text>
      </View>
    );
  }

  if (!db) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950">
        <ActivityIndicator size="large" color="#208aef" />
        <Text className="text-sm text-slate-500 dark:text-slate-400">
          Preparando a fila do dia…
        </Text>
      </View>
    );
  }

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

export function useDatabase(): SQLiteDatabase {
  const { db } = useContext(DatabaseContext);
  if (!db) {
    throw new Error('Banco local ainda não está pronto.');
  }
  return db;
}
