import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';

import { LeadEditForm } from '@/components/lead-edit-form';
import { MessageComposer } from '@/components/message-composer';
import { QuickReplies } from '@/components/quick-replies';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import {
  getLead,
  listInteractions,
  registerReply,
  registerTouch,
  saveNotes,
  setLeadStatus,
} from '@/db/leads';
import { useDatabase } from '@/db/provider';
import { formatDateTime, formatDue } from '@/lib/date';
import { errorMessage } from '@/lib/errors';
import { messageVariantLabel } from '@/lib/messages';
import { syncRoutineReminders } from '@/lib/notifications';
import { formatPhone } from '@/lib/phone';
import { quickReplyLabel, type QuickReply } from '@/lib/quick-replies';
import { openWhatsAppChat } from '@/lib/whatsapp';
import { TOUCH_LABEL, type Interaction, type Lead, type LeadStatus, type TouchType } from '@/types';

type Action = {
  label: string;
  status: LeadStatus;
  tone: 'success' | 'danger' | 'ghost' | 'secondary';
  confirm?: string;
};

const ACTIONS: Action[] = [
  { label: 'Respondeu', status: 'respondeu', tone: 'success' },
  { label: 'Sem interesse', status: 'sem_interesse', tone: 'secondary' },
  {
    label: 'Não contatar',
    status: 'nao_contatar',
    tone: 'danger',
    confirm: 'Este lead fica bloqueado para sempre e sai de todas as filas. Confirmar?',
  },
  { label: 'Virou cliente', status: 'cliente', tone: 'success' },
  { label: 'Reabrir na fila', status: 'novo', tone: 'ghost' },
];

function nextTouch(lead: Lead): TouchType {
  if (lead.status === 'm1_enviada') return 'fu1';
  if (lead.status === 'fu1_enviada') return 'fu2';
  return 'm1';
}

export default function LeadDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDatabase();
  const router = useRouter();
  const dark = useColorScheme() === 'dark';

  const [lead, setLead] = useState<Lead | null>(null);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [editing, setEditing] = useState(false);
  const [composing, setComposing] = useState<TouchType | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) {
      setLoaded(true);
      return;
    }
    try {
      const found = await getLead(db, id);
      setLead(found);
      if (found) {
        setNotes(found.observacoes ?? '');
        setInteractions(await listInteractions(db, found.id));
      }
      setLoadError(null);
      void syncRoutineReminders(db);
    } catch (cause) {
      setLoadError(errorMessage(cause, 'Não foi possível carregar este lead.'));
    } finally {
      setLoaded(true);
    }
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const openLink = useCallback(async (url: string | null, label: string) => {
    if (!url) {
      Alert.alert(`${label} não informado`, 'Este lead não tem esse dado no kit.');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Não consegui abrir', 'O aplicativo para esse link não está instalado.');
    }
  }, []);

  const sendTouch = useCallback((type: TouchType) => {
    setComposing(type);
  }, []);

  const sendQuickReply = useCallback(
    async (reply: QuickReply, text: string) => {
      if (!lead) return;
      const status = reply.status ?? (lead.status === 'cliente' ? null : 'respondeu');
      await registerReply(db, lead, text, reply.id, status);
      await load();
    },
    [db, lead, load],
  );

  const changeStatus = useCallback(
    (action: Action) => {
      if (!lead) return;
      const apply = () => {
        void setLeadStatus(db, lead.id, action.status)
          .then(load)
          .catch((cause: unknown) => Alert.alert('Erro ao salvar', errorMessage(cause)));
      };

      if (action.confirm) {
        Alert.alert(action.label, action.confirm, [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Confirmar', style: 'destructive', onPress: apply },
        ]);
        return;
      }
      apply();
    },
    [db, lead, load],
  );

  const persistNotes = useCallback(async () => {
    if (!lead) return;
    setSavingNotes(true);
    try {
      await saveNotes(db, lead.id, notes);
      await load();
    } catch (cause) {
      Alert.alert('Erro ao salvar', errorMessage(cause));
    } finally {
      setSavingNotes(false);
    }
  }, [db, lead, load, notes]);

  const muted = dark ? '#64748b' : '#94a3b8';
  const icon = dark ? '#cbd5e1' : '#475569';

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  if (!lead) {
    if (!loaded) {
      return (
        <Screen>
          <View className="flex-1 items-center justify-center gap-3 px-8">
            <ActivityIndicator size="large" color="#208aef" />
            <Text className="text-sm text-slate-500 dark:text-slate-400">Carregando lead…</Text>
          </View>
        </Screen>
      );
    }

    return (
      <Screen>
        <View className="flex-1 items-center justify-center px-8">
          {loadError ? (
            <ErrorState
              title="Não foi possível abrir o lead"
              description={loadError}
              onRetry={() => void load()}
            />
          ) : (
            <>
              <Text className="text-center text-base font-bold text-slate-900 dark:text-slate-50">
                Lead não encontrado
              </Text>
              <Text className="mt-1 text-center text-sm text-slate-500 dark:text-slate-400">
                Ele pode ter sido removido na última sincronização.
              </Text>
              <Button label="Voltar" variant="secondary" className="mt-4" onPress={goBack} />
            </>
          )}
        </View>
      </Screen>
    );
  }

  const touch = nextTouch(lead);
  const blocked = lead.status === 'nao_contatar' || lead.status === 'sem_interesse';
  const chatOnly =
    lead.status === 'respondeu' || lead.status === 'cliente' || lead.status === 'fu2_enviada';

  const openChat = async () => {
    try {
      await openWhatsAppChat(lead.telefone);
    } catch {
      Alert.alert(
        'Não consegui abrir o WhatsApp',
        'Confira se o WhatsApp está instalado neste aparelho.',
      );
    }
  };

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 pb-2 pt-2">
        <Pressable
          onPress={goBack}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          className="h-10 w-10 items-center justify-center rounded-full bg-white dark:bg-slate-900"
        >
          <Ionicons name="arrow-back" size={20} color={icon} />
        </Pressable>
        <Text
          className="flex-1 text-lg font-bold text-slate-900 dark:text-slate-50"
          numberOfLines={1}
        >
          Detalhe do lead
        </Text>
        <Pressable
          onPress={() => setEditing(true)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Editar dados do lead"
          className="h-10 w-10 items-center justify-center rounded-full bg-white dark:bg-slate-900"
        >
          <Ionicons name="pencil" size={18} color={icon} />
        </Pressable>
        <StatusBadge status={lead.status} />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-4">
          <Card>
            <Text className="text-xl font-black leading-6 text-slate-900 dark:text-slate-50">
              {lead.nome}
            </Text>
            <Text className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {[lead.bairro, lead.cidade].filter(Boolean).join(' · ')}
            </Text>

            <View className="mt-3 gap-2">
              <View className="flex-row items-center gap-2">
                <Ionicons name="call-outline" size={16} color={icon} />
                <Text className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {formatPhone(lead.telefone)}
                </Text>
              </View>
              {lead.nota != null ? (
                <View className="flex-row items-center gap-2">
                  <Ionicons name="star-outline" size={16} color="#d97706" />
                  <Text className="text-sm text-slate-700 dark:text-slate-200">
                    {lead.nota.toFixed(1)} · {lead.avaliacoes} avaliações
                  </Text>
                </View>
              ) : null}
              <Text className="text-xs text-slate-500 dark:text-slate-400">
                Próxima ação: {formatDue(lead.proxima_acao_em)}
              </Text>
            </View>

            <View className="mt-3 flex-row flex-wrap gap-2">
              <Pressable
                onPress={() => void openLink(lead.maps_url, 'Google Maps')}
                accessibilityRole="button"
                accessibilityLabel={`Abrir Google Maps de ${lead.nome}`}
                className="flex-row items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 dark:border-slate-700"
              >
                <Ionicons name="map-outline" size={14} color={icon} />
                <Text className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Maps
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void openLink(lead.instagram, 'Instagram')}
                accessibilityRole="button"
                accessibilityLabel={`Abrir Instagram de ${lead.nome}`}
                className="flex-row items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 dark:border-slate-700"
              >
                <Ionicons name="logo-instagram" size={14} color={icon} />
                <Text className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Instagram
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void openLink(lead.site, 'Site')}
                accessibilityRole="button"
                accessibilityLabel={`Abrir site de ${lead.nome}`}
                className="flex-row items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 dark:border-slate-700"
              >
                <Ionicons name="globe-outline" size={14} color={icon} />
                <Text className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Site
                </Text>
              </Pressable>
            </View>
          </Card>

          {blocked ? (
            <View className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950">
              <Text className="text-sm font-bold text-rose-700 dark:text-rose-200">
                {lead.status === 'nao_contatar'
                  ? 'Lead na lista Não contatar'
                  : 'Lead sem interesse'}
              </Text>
              <Text className="mt-1 text-xs leading-5 text-rose-600 dark:text-rose-300">
                Nenhuma mensagem será sugerida pelo app. Se ele voltar a procurar, mude o status
                abaixo manualmente.
              </Text>
            </View>
          ) : (
            <Card>
              <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">WhatsApp</Text>
              <Text className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                O app abre o WhatsApp com a mensagem pronta. Você confirma o envio manualmente.
              </Text>

              <Button
                label={chatOnly ? 'Abrir conversa' : `Preparar ${TOUCH_LABEL[touch]}`}
                className="mt-3"
                onPress={() => void (chatOnly ? openChat() : sendTouch(touch))}
              />
              <View className="mt-2 flex-row gap-2">
                {(['m1', 'fu1', 'fu2'] as TouchType[])
                  .filter((type) => type !== touch)
                  .map((type) => (
                    <Button
                      key={type}
                      label={TOUCH_LABEL[type]}
                      variant="ghost"
                      className="flex-1"
                      onPress={() => sendTouch(type)}
                    />
                  ))}
              </View>
              <Button
                label="Respostas rápidas"
                variant="secondary"
                className="mt-2"
                onPress={() => setQuickOpen(true)}
              />
              <Text className="mt-3 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                Dica: envie à tarde, fora dos picos (11h30–13h30 e 18h30–21h30).
              </Text>
            </Card>
          )}

          <Card>
            <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">
              Atualizar status
            </Text>
            <View className="mt-3 flex-row flex-wrap gap-2">
              {ACTIONS.map((action) => (
                <Button
                  key={action.status}
                  label={action.label}
                  variant={action.tone}
                  disabled={lead.status === action.status}
                  onPress={() => changeStatus(action)}
                />
              ))}
            </View>
          </Card>

          <Card>
            <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">Observações</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Ex.: pediu para chamar depois das 18h"
              placeholderTextColor={muted}
              accessibilityLabel="Observações do lead"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              className="mt-2 min-h-[92px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
            />
            <Button
              label="Salvar observações"
              variant="secondary"
              className="mt-2"
              loading={savingNotes}
              disabled={notes === (lead.observacoes ?? '')}
              onPress={() => void persistNotes()}
            />
          </Card>

          <View>
            <Text className="mb-2 text-base font-bold text-slate-900 dark:text-slate-50">
              Histórico
            </Text>
            {interactions.length === 0 ? (
              <EmptyState
                icon="time-outline"
                title="Nenhuma interação ainda"
                description="Cada mensagem aberta e cada mudança de status aparece aqui."
              />
            ) : (
              <View className="gap-2">
                {interactions.map((item) => {
                  const baseLabel =
                    item.tipo === 'status'
                      ? 'Status'
                      : item.tipo === 'nota'
                        ? 'Nota'
                        : item.tipo === 'resposta'
                          ? 'Resposta'
                          : (TOUCH_LABEL[item.tipo as TouchType] ?? item.tipo);
                  const variantLabel =
                    item.tipo === 'resposta'
                      ? quickReplyLabel(item.variacao)
                      : messageVariantLabel(item.tipo as TouchType, item.variacao);

                  return (
                    <View
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <View className="flex-row items-center justify-between">
                        <Text className="text-xs font-bold uppercase tracking-wide text-brand-600 dark:text-brand-400">
                          {baseLabel}
                          {variantLabel ? ` · ${variantLabel}` : ''}
                        </Text>
                        <Text className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatDateTime(item.created_at)}
                        </Text>
                      </View>
                      {item.texto ? (
                        <Text className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
                          {item.texto}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {composing ? (
        <MessageComposer
          lead={lead}
          type={composing}
          onClose={() => setComposing(null)}
          onSent={async (text, variant) => {
            await registerTouch(db, lead, composing, text, variant);
            await load();
          }}
        />
      ) : null}

      {quickOpen ? (
        <QuickReplies lead={lead} onClose={() => setQuickOpen(false)} onSent={sendQuickReply} />
      ) : null}

      {editing ? (
        <Modal visible animationType="slide" onRequestClose={() => setEditing(false)}>
          <Screen edges={['top', 'left', 'right', 'bottom']}>
            <View className="flex-row items-center gap-3 px-4 pb-2 pt-2">
              <Pressable
                onPress={() => setEditing(false)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Fechar edição"
                className="h-10 w-10 items-center justify-center rounded-full bg-white dark:bg-slate-900"
              >
                <Ionicons name="close" size={20} color={icon} />
              </Pressable>
              <Text className="flex-1 text-lg font-bold text-slate-900 dark:text-slate-50">
                Editar lead
              </Text>
            </View>

            <ScrollView
              contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
              keyboardShouldPersistTaps="handled"
            >
              <LeadEditForm
                lead={lead}
                onCancel={() => setEditing(false)}
                onSaved={() => {
                  setEditing(false);
                  void load();
                }}
              />
            </ScrollView>
          </Screen>
        </Modal>
      ) : null}
    </Screen>
  );
}
