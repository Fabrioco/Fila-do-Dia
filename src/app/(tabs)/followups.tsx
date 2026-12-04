import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';

import { LeadCard } from '@/components/lead-card';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { listFollowUps, registerTouch } from '@/db/leads';
import { useDatabase } from '@/db/provider';
import { formatDue } from '@/lib/date';
import { buildMessage } from '@/lib/messages';
import { openWhatsApp } from '@/lib/whatsapp';
import { TOUCH_LABEL, type Lead, type TouchType } from '@/types';

function nextTouch(lead: Lead): TouchType {
  return lead.status === 'm1_enviada' ? 'fu1' : 'fu2';
}

export default function FollowUpsScreen() {
  const db = useDatabase();
  const router = useRouter();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setLeads(await listFollowUps(db));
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

  const send = useCallback(
    async (lead: Lead) => {
      const type = nextTouch(lead);
      const text = buildMessage(lead, type);

      try {
        await openWhatsApp(lead.telefone, text);
      } catch {
        Alert.alert(
          'Não consegui abrir o WhatsApp',
          'Confira se o WhatsApp está instalado neste aparelho.',
        );
        return;
      }

      Alert.alert(`${TOUCH_LABEL[type]} aberta`, 'Você enviou a mensagem no WhatsApp?', [
        { text: 'Ainda não', style: 'cancel' },
        {
          text: 'Sim, enviei',
          onPress: () => {
            void registerTouch(db, lead, type, text)
              .then(load)
              .catch((error: unknown) =>
                Alert.alert(
                  'Erro ao salvar',
                  error instanceof Error ? error.message : String(error),
                ),
              );
          },
        },
      ]);
    },
    [db, load],
  );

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

          {leads.length === 0 ? (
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
                  actionLabel={type === 'fu1' ? 'Abrir FU1' : 'Abrir FU2'}
                  hint={overdue}
                  onAction={() => void send(lead)}
                  onOpen={() => openLead(lead)}
                />
              );
            })
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
