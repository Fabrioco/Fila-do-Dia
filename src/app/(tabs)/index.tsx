import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { LeadCard } from '@/components/lead-card';
import { MessageComposer } from '@/components/message-composer';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Stat } from '@/components/ui/stat';
import { listFollowUps, listQueue, registerTouch } from '@/db/leads';
import { useDatabase } from '@/db/provider';
import { getDashboard } from '@/db/settings';
import { formatDue, formatLongDate } from '@/lib/date';
import { errorMessage } from '@/lib/errors';
import { syncRoutineReminders } from '@/lib/notifications';
import type { Dashboard, Lead, TouchType } from '@/types';

export default function TodayScreen() {
  const db = useDatabase();
  const router = useRouter();
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [novos, setNovos] = useState<Lead[]>([]);
  const [followUps, setFollowUps] = useState<Lead[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [composing, setComposing] = useState<{ lead: Lead; type: TouchType } | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await getDashboard(db);
      const remaining = Math.max(data.dailyGoal - data.sentToday, 0);

      const [nextNovos, nextFollows] = await Promise.all([
        listQueue(db, remaining),
        listFollowUps(db),
      ]);

      setDashboard(data);
      setNovos(nextNovos);
      setFollowUps(nextFollows);
      setError(null);
      void syncRoutineReminders(db);
    } catch (cause) {
      setNovos([]);
      setFollowUps([]);
      setError(errorMessage(cause, 'Não foi possível carregar a fila de hoje. Tente novamente.'));
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const openLead = useCallback(
    (lead: Lead) => {
      router.push({ pathname: '/lead/[id]', params: { id: lead.id } });
    },
    [router],
  );

  const totalDue = novos.length + followUps.length;
  const sent = dashboard?.sentToday ?? 0;
  const goal = dashboard?.dailyGoal ?? 20;
  const percent = goal > 0 ? Math.min(100, Math.round((sent / goal) * 100)) : 0;
  const weeklySent = dashboard?.sentThisWeek ?? 0;
  const weeklyGoal = dashboard?.weeklyGoal ?? 100;
  const weeklyPercent =
    weeklyGoal > 0 ? Math.min(100, Math.round((weeklySent / weeklyGoal) * 100)) : 0;
  const streak = dashboard?.streak ?? 0;

  const fu1 = followUps.filter((l) => l.status === 'm1_enviada');
  const fu2 = followUps.filter((l) => l.status === 'fu1_enviada');

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#208aef" />
        }
      >
        <View className="gap-4">
          <View>
            <Text className="text-xs font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-400">
              Fila do Dia
            </Text>
            <Text className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-50">
              {formatLongDate()}
            </Text>
            <Text className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Envio manual pelo WhatsApp. O app só prepara o texto.
            </Text>
          </View>

          <Card>
            <View className="flex-row items-end justify-between">
              <View>
                <Text className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                  Meta de hoje
                </Text>
                <Text className="mt-1 text-3xl font-black text-slate-900 dark:text-slate-50">
                  {sent}{' '}
                  <Text className="text-base font-semibold text-slate-400 dark:text-slate-500">
                    / {goal}
                  </Text>
                </Text>
              </View>
              <Text className="text-sm font-bold text-brand-600 dark:text-brand-400">
                {percent}%
              </Text>
            </View>

            <View className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <View className="h-2 rounded-full bg-brand-600" style={{ width: `${percent}%` }} />
            </View>

            <Text className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {sent >= goal
                ? 'Meta batida. Pode parar por hoje.'
                : `Faltam ${goal - sent} contatos para bater a meta.`}
            </Text>
          </Card>

          <Card>
            <View className="flex-row items-end justify-between">
              <View>
                <Text className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                  Meta da semana
                </Text>
                <Text className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-50">
                  {weeklySent}{' '}
                  <Text className="text-base font-semibold text-slate-400 dark:text-slate-500">
                    / {weeklyGoal}
                  </Text>
                </Text>
              </View>
              <Text className="text-sm font-bold text-brand-600 dark:text-brand-400">
                {weeklyPercent}%
              </Text>
            </View>

            <View className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <View
                className="h-2 rounded-full bg-brand-600"
                style={{ width: `${weeklyPercent}%` }}
              />
            </View>

            <Text className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {streak > 0
                ? `Sequência de ${streak} dia${streak === 1 ? '' : 's'} batendo a meta diária.`
                : 'Bata a meta de hoje para começar uma sequência.'}
            </Text>
          </Card>

          <View className="flex-row gap-2">
            <Stat label="Novos" value={dashboard?.novos ?? 0} tone="brand" />
            <Stat label="Follow-ups" value={dashboard?.followUps ?? 0} tone="warning" />
            <Stat label="Respostas" value={dashboard?.respondeu ?? 0} tone="success" />
          </View>

          <View className="flex-row items-center justify-between">
            <Text className="text-base font-bold text-slate-900 dark:text-slate-50">
              Fila de hoje
            </Text>
            <Text className="text-xs text-slate-500 dark:text-slate-400">
              {totalDue} lead(s)
            </Text>
          </View>

          {error ? (
            <ErrorState
              title="Não foi possível carregar a fila"
              description={error}
              onRetry={() => void load()}
            />
          ) : totalDue === 0 ? (
            <EmptyState
              icon={sent >= goal ? 'trophy-outline' : 'checkmark-done-outline'}
              title={sent >= goal ? 'Meta batida!' : 'Nada na fila agora'}
              description={
                sent >= goal
                  ? 'Você já enviou a quantidade planejada para hoje. Volte amanhã.'
                  : 'Todos os leads novos já foram trabalhados e não há follow-ups para hoje.'
              }
            />
          ) : (
            <View className="gap-6">
              {novos.length > 0 && (
                <View className="gap-3">
                  <View className="flex-row items-center gap-2">
                    <View className="h-2 w-2 rounded-full bg-brand-600" />
                    <Text className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Mensagem 1 (Novos)
                    </Text>
                  </View>
                  {novos.map((lead) => (
                    <LeadCard
                      key={lead.id}
                      lead={lead}
                      actionLabel="Preparar M1"
                      actionHint="Abre a mensagem personalizada para revisar antes do WhatsApp."
                      onAction={() => setComposing({ lead, type: 'm1' })}
                      onOpen={() => openLead(lead)}
                    />
                  ))}
                </View>
              )}

              {fu1.length > 0 && (
                <View className="gap-3">
                  <View className="flex-row items-center gap-2">
                    <View className="h-2 w-2 rounded-full bg-amber-500" />
                    <Text className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Mensagem 2 (Follow-up 1)
                    </Text>
                  </View>
                  {fu1.map((lead) => (
                    <LeadCard
                      key={lead.id}
                      lead={lead}
                      actionLabel="Preparar FU1"
                      actionHint="Abre a mensagem personalizada para revisar antes do WhatsApp."
                      hint={formatDue(lead.proxima_acao_em)}
                      onAction={() => setComposing({ lead, type: 'fu1' })}
                      onOpen={() => openLead(lead)}
                    />
                  ))}
                </View>
              )}

              {fu2.length > 0 && (
                <View className="gap-3">
                  <View className="flex-row items-center gap-2">
                    <View className="h-2 w-2 rounded-full bg-rose-500" />
                    <Text className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Mensagem 3 (Follow-up 2)
                    </Text>
                  </View>
                  {fu2.map((lead) => (
                    <LeadCard
                      key={lead.id}
                      lead={lead}
                      actionLabel="Preparar FU2"
                      actionHint="Abre a mensagem personalizada para revisar antes do WhatsApp."
                      hint={formatDue(lead.proxima_acao_em)}
                      onAction={() => setComposing({ lead, type: 'fu2' })}
                      onOpen={() => openLead(lead)}
                    />
                  ))}
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {composing ? (
        <MessageComposer
          lead={composing.lead}
          type={composing.type}
          onClose={() => setComposing(null)}
          onSent={async (text, variant) => {
            await registerTouch(db, composing.lead, composing.type, text, variant);
            await load();
          }}
        />
      ) : null}
    </Screen>
  );
}

