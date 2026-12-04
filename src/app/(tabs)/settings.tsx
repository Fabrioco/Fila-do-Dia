import Constants from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, useColorScheme, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { useDatabase } from '@/db/provider';
import { insertSeedLeads } from '@/db/seed';
import { getDailyGoal, getDashboard, setDailyGoal } from '@/db/settings';
import { formatDateTime } from '@/lib/date';
import { errorMessage } from '@/lib/errors';
import { getLastSyncAt, syncNow } from '@/lib/sync';
import { getSupabase, isSupabaseConfigured, signIn, signOut } from '@/lib/supabase';
import type { Dashboard } from '@/types';

export default function SettingsScreen() {
  const db = useDatabase();
  const router = useRouter();
  const dark = useColorScheme() === 'dark';

  const [goal, setGoal] = useState(20);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null,
  );

  const load = useCallback(async () => {
    try {
      const [currentGoal, data, last] = await Promise.all([
        getDailyGoal(db),
        getDashboard(db),
        getLastSyncAt(db),
      ]);
      setGoal(currentGoal);
      setDashboard(data);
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
    },
    [db, goal],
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
              label="Importar leads (CSV)"
              variant="secondary"
              className="mt-3"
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
              Fila do Dia {Constants.expoConfig?.version ?? '1.0.1'} — app interno de prospecção do
              Order Flow. O envio é sempre manual: o app apenas abre o WhatsApp com a mensagem
              pronta. A IA, quando existir, só poderá usar os fatos do kit: R$ 29,90/mês, 14 dias
              grátis sem cartão, sem fidelidade e sem taxa por pedido.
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
