import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { LeadCard } from '@/components/lead-card';
import { MessageComposer } from '@/components/message-composer';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { listFollowUps, registerTouch } from '@/db/leads';
import { useDatabase } from '@/db/provider';
import { formatDue } from '@/lib/date';
import { errorMessage } from '@/lib/errors';
import { syncRoutineReminders } from '@/lib/notifications';
import type { Lead, TouchType } from '@/types';

function nextTouch(lead: Lead): TouchType {
  return lead.status === 'm1_enviada' ? 'fu1' : 'fu2';
}

export default function FollowUpsScreen() {
  const db = useDatabase();
  const router = useRouter();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [composing, setComposing] = useState<{ lead: Lead; type: TouchType } | null>(null);

  const load = useCallback(async () => {
    try {
      setLeads(await listFollowUps(db));
      setError(null);
      void syncRoutineReminders(db);
    } catch (cause) {
      setLeads([]);
      setError(errorMessage(cause, 'Não foi possível carregar os follow-ups. Tente novamente.'));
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

  const send = useCallback((lead: Lead) => {
    setComposing({ lead, type: nextTouch(lead) });
  }, []);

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
              Cadência
            </Text>
            <Text className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-50">
              Follow-ups de hoje
            </Text>
            <Text className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Quem recebeu a M1 há 3 dias ou o FU1 há 4 dias.
            </Text>
          </View>

          {error ? (
            <ErrorState
              title="Não foi possível carregar os follow-ups"
              description={error}
              onRetry={() => void load()}
            />
          ) : leads.length === 0 ? (
            <EmptyState
              icon="cafe-outline"
              title="Nenhum follow-up vencido"
              description="Quando a data de retorno chegar, o lead aparece aqui automaticamente."
            />
          ) : (
            leads.map((lead) => {
              const type = nextTouch(lead);
              const overdue = formatDue(lead.proxima_acao_em);
              return (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  actionLabel={type === 'fu1' ? 'Preparar FU1' : 'Preparar FU2'}
                  actionHint="Abre a mensagem personalizada para revisar antes do WhatsApp."
                  hint={overdue}
                  onAction={() => void send(lead)}
                  onOpen={() => openLead(lead)}
                />
              );
            })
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
