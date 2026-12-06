import Constants from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { useDatabase } from '@/db/provider';
import { insertSeedLeads } from '@/db/seed';
import {
  getDailyGoal,
  getDashboard,
  getRoutineSettings,
  getWeeklyGoal,
  setDailyGoal,
  setRoutineEnabled,
  setRoutineFollowUpEnabled,
  setRoutineFollowUpTime,
  setRoutineTime,
  setWeeklyGoal as saveWeeklyGoal,
  type RoutineSettings,
} from '@/db/settings';
import { stepClock } from '@/lib/clock';
import { formatDateTime } from '@/lib/date';
import { errorMessage } from '@/lib/errors';
import { ensureNotificationPermission, syncRoutineReminders } from '@/lib/notifications';
import { getLastSyncAt, syncNow } from '@/lib/sync';
import { getSupabase, isSupabaseConfigured, signIn, signOut } from '@/lib/supabase';
import type { Dashboard } from '@/types';

type Feedback = { text: string; tone: 'success' | 'error' };

function TimeRow({
  label,
  value,
  disabled,
  onStep,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onStep: (delta: number) => void;
}) {
  return (
    <View className="flex-row items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950">
      <Text className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</Text>
      <View className="flex-row items-center gap-2">
        <Pressable
          onPress={() => onStep(-30)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`Diminuir ${label.toLowerCase()}`}
          accessibilityState={{ disabled }}
          hitSlop={6}
          className={`h-9 w-9 items-center justify-center rounded-full bg-white dark:bg-slate-800 ${
            disabled ? 'opacity-40' : ''
          }`}
        >
          <Text className="text-lg font-black text-slate-700 dark:text-slate-200">−</Text>
        </Pressable>
        <Text className="min-w-[54px] text-center text-sm font-bold text-slate-900 dark:text-slate-50">
          {value}
        </Text>
        <Pressable
          onPress={() => onStep(30)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`Aumentar ${label.toLowerCase()}`}
          accessibilityState={{ disabled }}
          hitSlop={6}
          className={`h-9 w-9 items-center justify-center rounded-full bg-white dark:bg-slate-800 ${
            disabled ? 'opacity-40' : ''
          }`}
        >
          <Text className="text-lg font-black text-slate-700 dark:text-slate-200">+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const db = useDatabase();
  const router = useRouter();
  const dark = useColorScheme() === 'dark';

  const [goal, setGoal] = useState(20);
  const [weeklyGoal, setWeeklyGoal] = useState(100);
  const [routine, setRoutine] = useState<RoutineSettings>({
    enabled: false,
    reminderTime: '08:30',
    followUpEnabled: true,
    followUpTime: '17:00',
  });
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [routineFeedback, setRoutineFeedback] = useState<Feedback | null>(null);

  const load = useCallback(async () => {
    try {
      const [currentGoal, data, last, routineSettings] = await Promise.all([
        getDailyGoal(db),
        getDashboard(db),
        getLastSyncAt(db),
        getRoutineSettings(db),
      ]);
      setGoal(currentGoal);
      setDashboard(data);
      setWeeklyGoal(data.weeklyGoal);
      setRoutine(routineSettings);
      setLastSync(last);

      const supabase = getSupabase();
      if (supabase) {
        const { data: sessionData } = await supabase.auth.getSession();
        setUserEmail(sessionData.session?.user.email ?? null);
      }
    } catch (cause) {
      setFeedback({
        text: errorMessage(cause, 'Não foi possível carregar os ajustes.'),
        tone: 'error',
      });
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const changeGoal = useCallback(
    async (delta: number) => {
      const next = Math.min(40, Math.max(5, goal + delta));
      setGoal(next);
      await setDailyGoal(db, next);
      const nextWeekly = await getWeeklyGoal(db);
      setWeeklyGoal(nextWeekly);
      setDashboard((previous) =>
        previous ? { ...previous, dailyGoal: next, weeklyGoal: nextWeekly } : previous,
      );
    },
    [db, goal],
  );

  const changeWeeklyGoal = useCallback(
    async (delta: number) => {
      const next = Math.min(500, Math.max(10, weeklyGoal + delta));
      setWeeklyGoal(next);
      setDashboard((previous) => (previous ? { ...previous, weeklyGoal: next } : previous));
      await saveWeeklyGoal(db, next);
    },
    [db, weeklyGoal],
  );

  const toggleRoutine = useCallback(
    async (enabled: boolean) => {
      setRoutineFeedback(null);

      if (enabled) {
        try {
          const granted = await ensureNotificationPermission();
          if (!granted) {
            setRoutineFeedback({
              text: 'Permissão de notificação negada. Ative nas configurações do Android.',
              tone: 'error',
            });
            return;
          }
        } catch (cause) {
          setRoutineFeedback({
            text: errorMessage(cause, 'Não foi possível pedir a permissão.'),
            tone: 'error',
          });
          return;
        }
      }

      setRoutine((previous) => ({ ...previous, enabled }));

      try {
        await setRoutineEnabled(db, enabled);
        if (enabled) {
          const result = await syncRoutineReminders(db);
          setRoutineFeedback(
            result.error
              ? { text: result.error, tone: 'error' }
              : { text: 'Lembrete diário ativado.', tone: 'success' },
          );
        } else {
          const result = await syncRoutineReminders(db);
          setRoutineFeedback(
            result.error
              ? { text: result.error, tone: 'error' }
              : { text: 'Lembretes desativados.', tone: 'success' },
          );
        }
      } catch (cause) {
        setRoutine((previous) => ({ ...previous, enabled: !enabled }));
        setRoutineFeedback({
          text: errorMessage(cause, 'Não foi possível salvar o lembrete.'),
          tone: 'error',
        });
      }
    },
    [db],
  );

  const changeRoutineTime = useCallback(
    async (delta: number) => {
      const next = stepClock(routine.reminderTime, delta);
      setRoutine((previous) => ({ ...previous, reminderTime: next }));
      try {
        await setRoutineTime(db, next);
        if (routine.enabled) {
          const result = await syncRoutineReminders(db);
          if (result.error) setRoutineFeedback({ text: result.error, tone: 'error' });
        }
      } catch (cause) {
        setRoutineFeedback({
          text: errorMessage(cause, 'Não foi possível salvar o horário.'),
          tone: 'error',
        });
      }
    },
    [db, routine.enabled, routine.reminderTime],
  );

  const toggleFollowUp = useCallback(
    async (enabled: boolean) => {
      setRoutine((previous) => ({ ...previous, followUpEnabled: enabled }));
      try {
        await setRoutineFollowUpEnabled(db, enabled);
        if (routine.enabled) {
          const result = await syncRoutineReminders(db);
          if (result.error) setRoutineFeedback({ text: result.error, tone: 'error' });
        }
      } catch (cause) {
        setRoutine((previous) => ({ ...previous, followUpEnabled: !enabled }));
        setRoutineFeedback({
          text: errorMessage(cause, 'Não foi possível salvar o aviso de follow-up.'),
          tone: 'error',
        });
      }
    },
    [db, routine.enabled],
  );

  const changeFollowUpTime = useCallback(
    async (delta: number) => {
      const next = stepClock(routine.followUpTime, delta);
      setRoutine((previous) => ({ ...previous, followUpTime: next }));
      try {
        await setRoutineFollowUpTime(db, next);
        if (routine.enabled) {
          const result = await syncRoutineReminders(db);
          if (result.error) setRoutineFeedback({ text: result.error, tone: 'error' });
        }
      } catch (cause) {
        setRoutineFeedback({
          text: errorMessage(cause, 'Não foi possível salvar o horário.'),
          tone: 'error',
        });
      }
    },
    [db, routine.enabled, routine.followUpTime],
  );

  const handleSignIn = useCallback(async () => {
    if (!email.trim() || !password) {
      setFeedback({ text: 'Informe e-mail e senha para entrar.', tone: 'error' });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      await signIn(email.trim(), password);
      const supabase = getSupabase();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        setUserEmail(data.session?.user.email ?? null);
      }
      setPassword('');
      setFeedback({ text: 'Conectado. Agora você pode sincronizar.', tone: 'success' });
    } catch (cause) {
      setFeedback({ text: errorMessage(cause, 'Não foi possível entrar.'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  }, [email, password]);

  const handleSignOut = useCallback(async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await signOut();
      setUserEmail(null);
      setFeedback({ text: 'Sessão encerrada.', tone: 'success' });
    } catch (cause) {
      setFeedback({ text: errorMessage(cause, 'Não foi possível sair.'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  }, []);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      const result = await syncNow(db);
      setLastSync(result.at);
      setFeedback({
        text: `Sincronizado: ${result.pushed} enviado(s), ${result.pulled} recebido(s).`,
        tone: 'success',
      });
      await load();
    } catch (cause) {
      setFeedback({ text: errorMessage(cause, 'Não foi possível sincronizar.'), tone: 'error' });
    } finally {
      setSyncing(false);
    }
  }, [db, load]);

  const handleReseed = useCallback(() => {
    Alert.alert(
      'Restaurar leads da Fase 0',
      'Isso adiciona de volta os 15 leads que estiverem faltando, sem apagar status ou observações.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar',
          onPress: () => {
            void (async () => {
              try {
                const inserted = await insertSeedLeads(db);
                await load();
                setFeedback({
                  text:
                    inserted > 0
                      ? `${inserted} lead(s) restaurados.`
                      : 'Todos os leads da Fase 0 já estão no app.',
                  tone: 'success',
                });
              } catch (cause) {
                setFeedback({
                  text: errorMessage(cause, 'Não foi possível restaurar os leads.'),
                  tone: 'error',
                });
              }
            })();
          },
        },
      ],
    );
  }, [db, load]);

  const muted = dark ? '#64748b' : '#94a3b8';
  const inputClass =
    'rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';
  const weeklySent = dashboard?.sentThisWeek ?? 0;
  const weeklyPercent =
    weeklyGoal > 0 ? Math.min(100, Math.round((weeklySent / weeklyGoal) * 100)) : 0;
  const streak = dashboard?.streak ?? 0;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View className="gap-4">
          <View>
            <Text className="text-xs font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-400">
              Configuração
            </Text>
            <Text className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-50">
              Ajustes
            </Text>
          </View>

          <Card>
            <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">Meta diária</Text>
            <Text className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Quantos contatos novos você quer trabalhar por dia.
            </Text>
            <View className="mt-3 flex-row items-center gap-3">
              <Pressable
                onPress={() => void changeGoal(-5)}
                disabled={goal <= 5}
                accessibilityRole="button"
                accessibilityLabel="Diminuir meta diária"
                accessibilityState={{ disabled: goal <= 5 }}
                hitSlop={6}
                className={`h-11 w-11 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 ${
                  goal <= 5 ? 'opacity-40' : ''
                }`}
              >
                <Text className="text-xl font-black text-slate-700 dark:text-slate-200">−</Text>
              </Pressable>
              <Text
                accessibilityLabel={`Meta de ${goal} contatos por dia`}
                className="min-w-[56px] text-center text-2xl font-black text-slate-900 dark:text-slate-50"
              >
                {goal}
              </Text>
              <Pressable
                onPress={() => void changeGoal(5)}
                disabled={goal >= 40}
                accessibilityRole="button"
                accessibilityLabel="Aumentar meta diária"
                accessibilityState={{ disabled: goal >= 40 }}
                hitSlop={6}
                className={`h-11 w-11 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 ${
                  goal >= 40 ? 'opacity-40' : ''
                }`}
              >
                <Text className="text-xl font-black text-slate-700 dark:text-slate-200">+</Text>
              </Pressable>
              <Text className="text-xs text-slate-500 dark:text-slate-400">por dia</Text>
            </View>
          </Card>

          <Card>
            <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">
              Meta semanal
            </Text>
            <Text className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Quantos contatos novos você quer trabalhar por semana, de segunda a domingo.
            </Text>
            <View className="mt-3 flex-row items-center gap-3">
              <Pressable
                onPress={() => void changeWeeklyGoal(-10)}
                disabled={weeklyGoal <= 10}
                accessibilityRole="button"
                accessibilityLabel="Diminuir meta semanal"
                accessibilityState={{ disabled: weeklyGoal <= 10 }}
                hitSlop={6}
                className={`h-11 w-11 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 ${
                  weeklyGoal <= 10 ? 'opacity-40' : ''
                }`}
              >
                <Text className="text-xl font-black text-slate-700 dark:text-slate-200">−</Text>
              </Pressable>
              <Text
                accessibilityLabel={`Meta de ${weeklyGoal} contatos por semana`}
                className="min-w-[64px] text-center text-2xl font-black text-slate-900 dark:text-slate-50"
              >
                {weeklyGoal}
              </Text>
              <Pressable
                onPress={() => void changeWeeklyGoal(10)}
                disabled={weeklyGoal >= 500}
                accessibilityRole="button"
                accessibilityLabel="Aumentar meta semanal"
                accessibilityState={{ disabled: weeklyGoal >= 500 }}
                hitSlop={6}
                className={`h-11 w-11 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 ${
                  weeklyGoal >= 500 ? 'opacity-40' : ''
                }`}
              >
                <Text className="text-xl font-black text-slate-700 dark:text-slate-200">+</Text>
              </Pressable>
              <Text className="text-xs text-slate-500 dark:text-slate-400">por semana</Text>
            </View>
            <View className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <View
                className="h-2 rounded-full bg-brand-600"
                style={{ width: `${weeklyPercent}%` }}
              />
            </View>
            <Text className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {weeklySent} de {weeklyGoal} nesta semana · {streak} dia
              {streak === 1 ? '' : 's'} seguido{streak === 1 ? '' : 's'} batendo a meta diária.
            </Text>
          </Card>

          <Card>
            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-3">
                <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  Lembrete diário
                </Text>
                <Text className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Um aviso no horário escolhido para abrir a fila do dia.
                </Text>
              </View>
              <Switch
                value={routine.enabled}
                onValueChange={(value) => void toggleRoutine(value)}
                trackColor={{ false: '#cbd5e1', true: '#208aef' }}
                thumbColor="#ffffff"
                accessibilityLabel="Ativar lembrete diário"
              />
            </View>

            <View className={`mt-3 gap-2 ${routine.enabled ? '' : 'opacity-50'}`}>
              <TimeRow
                label="Horário do lembrete"
                value={routine.reminderTime}
                disabled={!routine.enabled}
                onStep={(delta) => void changeRoutineTime(delta)}
              />

              <View className="flex-row items-center justify-between">
                <View className="flex-1 pr-3">
                  <Text className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Avisar follow-ups vencidos
                  </Text>
                  <Text className="mt-0.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                    Um segundo aviso no fim do dia, só quando houver follow-up pendente.
                  </Text>
                </View>
                <Switch
                  value={routine.followUpEnabled}
                  onValueChange={(value) => void toggleFollowUp(value)}
                  disabled={!routine.enabled}
                  trackColor={{ false: '#cbd5e1', true: '#208aef' }}
                  thumbColor="#ffffff"
                  accessibilityLabel="Avisar follow-ups vencidos"
                />
              </View>

              <TimeRow
                label="Horário do follow-up"
                value={routine.followUpTime}
                disabled={!routine.enabled || !routine.followUpEnabled}
                onStep={(delta) => void changeFollowUpTime(delta)}
              />
            </View>

            <Text className="mt-3 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
              Notificações locais, agendadas no aparelho. Nada é enviado automaticamente.
            </Text>

            {routineFeedback ? (
              <Text
                accessibilityRole="alert"
                className={`mt-3 text-xs font-medium ${
                  routineFeedback.tone === 'error'
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-brand-700 dark:text-brand-300'
                }`}
              >
                {routineFeedback.text}
              </Text>
            ) : null}
          </Card>

          <Card>
            <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">
              Sincronização
            </Text>

            {!isSupabaseConfigured ? (
              <View className="mt-2 rounded-xl bg-amber-50 p-3 dark:bg-amber-950">
                <Text className="text-xs leading-5 text-amber-800 dark:text-amber-200">
                  Supabase não configurado. Preencha EXPO_PUBLIC_SUPABASE_URL e
                  EXPO_PUBLIC_SUPABASE_ANON_KEY no .env (veja .env.example) e reinicie o app.
                  Enquanto isso, tudo funciona offline no SQLite.
                </Text>
              </View>
            ) : userEmail ? (
              <View className="mt-2 gap-3">
                <Text className="text-xs text-slate-500 dark:text-slate-400">
                  Conectado como <Text className="font-bold">{userEmail}</Text>
                </Text>
                <Text className="text-xs text-slate-500 dark:text-slate-400">
                  Última sincronização: {lastSync ? formatDateTime(lastSync) : 'nunca'}
                </Text>
                <Button
                  label="Sincronizar agora"
                  loading={syncing}
                  onPress={() => void handleSync()}
                />
                <Button
                  label="Sair"
                  variant="ghost"
                  loading={busy}
                  onPress={() => void handleSignOut()}
                />
              </View>
            ) : (
              <View className="mt-2 gap-2">
                <Text className="text-xs text-slate-500 dark:text-slate-400">
                  Entre com o usuário do Fila do Dia (criado no Supabase Auth) para puxar e enviar
                  os leads.
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="E-mail"
                  placeholderTextColor={muted}
                  accessibilityLabel="E-mail da conta Fila do Dia"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  inputMode="email"
                  autoComplete="email"
                  textContentType="emailAddress"
                  className={inputClass}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Senha"
                  placeholderTextColor={muted}
                  accessibilityLabel="Senha da conta Fila do Dia"
                  secureTextEntry
                  autoComplete="current-password"
                  textContentType="password"
                  className={inputClass}
                />
                <Button label="Entrar" loading={busy} onPress={() => void handleSignIn()} />
              </View>
            )}

            {feedback ? (
              <Text
                accessibilityRole="alert"
                className={`mt-3 text-xs font-medium ${
                  feedback.tone === 'error'
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-brand-700 dark:text-brand-300'
                }`}
              >
                {feedback.text}
              </Text>
            ) : null}
          </Card>

          <Card>
            <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">Dados</Text>
            <View className="mt-2 flex-row gap-4">
              <Text className="text-xs text-slate-500 dark:text-slate-400">
                {dashboard?.total ?? 0} leads
              </Text>
              <Text className="text-xs text-slate-500 dark:text-slate-400">
                {dashboard?.novos ?? 0} na fila
              </Text>
              <Text className="text-xs text-slate-500 dark:text-slate-400">
                {dashboard?.naoContatar ?? 0} bloqueados
              </Text>
            </View>
            <Button
              label="Buscar no Google Maps"
              className="mt-3"
              onPress={() => router.push('/buscar')}
            />
            <Button
              label="Importar leads (CSV)"
              variant="secondary"
              className="mt-2"
              onPress={() => router.push('/import')}
            />
            <Button
              label="Restaurar leads da Fase 0"
              variant="secondary"
              className="mt-2"
              onPress={handleReseed}
            />
          </Card>

          <Card>
            <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">Sobre</Text>
            <Text className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
              Fila do Dia {Constants.expoConfig?.version ?? '1.2.0'} — app interno de prospecção do
              Order Flow. O envio é sempre manual: o app apenas abre o WhatsApp com a mensagem
              pronta. A opção Meta AI monta o texto e refaz o link com o telefone validado; nada é
              enviado automaticamente. As notificações são locais, no próprio aparelho, e usam
              apenas os fatos do kit: R$ 29,90/mês, 14 dias grátis sem cartão, sem fidelidade e sem
              taxa por pedido.
            </Text>
            <Text className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
              Próximas versões estão planejadas em docs/PLANEJAMENTO.md.
            </Text>
          </Card>
        </View>
      </ScrollView>
    </Screen>
  );
}
