import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { errorMessage } from '@/lib/errors';
import { buildMessageVariants } from '@/lib/messages';
import { openWhatsApp } from '@/lib/whatsapp';
import { TOUCH_LABEL, type Lead, type TouchType } from '@/types';

type Props = {
  lead: Lead;
  type: TouchType;
  onClose: () => void;
  onSent: (text: string) => Promise<void> | void;
};

export function MessageComposer({ lead, type, onClose, onSent }: Props) {
  const dark = useColorScheme() === 'dark';
  const variants = buildMessageVariants(lead, type);

  const [selected, setSelected] = useState(variants[0].id);
  const [text, setText] = useState(variants[0].text);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const icon = dark ? '#cbd5e1' : '#475569';
  const context = [
    lead.bairro || lead.cidade,
    lead.nota != null ? `★ ${lead.nota.toFixed(1).replace('.', ',')}` : null,
    lead.avaliacoes > 0 ? `${lead.avaliacoes} avaliações` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const chooseVariant = (id: string, value: string) => {
    if (id === selected) return;
    setSelected(id);
    setText(value);
    setCopied(false);
    setError(null);
  };

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(text.trim());
      setCopied(true);
      setError(null);
    } catch (cause) {
      setError(errorMessage(cause, 'Não foi possível copiar a mensagem.'));
    }
  };

  const open = async () => {
    const message = text.trim();
    if (!message) {
      setError('A mensagem está vazia.');
      return;
    }

    setError(null);
    try {
      await openWhatsApp(lead.telefone, message);
    } catch {
      Alert.alert(
        'Não consegui abrir o WhatsApp',
        'Confira se o WhatsApp está instalado neste aparelho.',
      );
      return;
    }

    Alert.alert(`${TOUCH_LABEL[type]} pronta`, 'Você enviou a mensagem no WhatsApp?', [
      { text: 'Ainda não', style: 'cancel' },
      {
        text: 'Sim, enviei',
        onPress: () => {
          void (async () => {
            setSaving(true);
            try {
              await onSent(message);
              onClose();
            } catch (cause) {
              Alert.alert('Erro ao salvar', errorMessage(cause));
            } finally {
              setSaving(false);
            }
          })();
        },
      },
    ]);
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        <View className="flex-row items-center gap-3 px-4 pb-2 pt-2">
          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Fechar mensagem"
            className="h-10 w-10 items-center justify-center rounded-full bg-white dark:bg-slate-900"
          >
            <Ionicons name="close" size={20} color={icon} />
          </Pressable>
          <View className="flex-1">
            <Text className="text-lg font-bold text-slate-900 dark:text-slate-50">
              {TOUCH_LABEL[type]} personalizada
            </Text>
            <Text className="text-xs text-slate-500 dark:text-slate-400">
              Revise e edite antes de abrir o WhatsApp.
            </Text>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-4">
            <Card>
              <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">
                {lead.nome}
              </Text>
              {context ? (
                <Text className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{context}</Text>
              ) : null}

              <Text className="mt-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Variações
              </Text>
              <View className="mt-2 flex-row flex-wrap gap-2">
                {variants.map((variant) => {
                  const active = variant.id === selected;
                  return (
                    <Pressable
                      key={variant.id}
                      onPress={() => chooseVariant(variant.id, variant.text)}
                      accessibilityRole="button"
                      accessibilityLabel={`Usar variação ${variant.label}`}
                      accessibilityState={{ selected: active }}
                      className={`rounded-full px-3 py-2 ${
                        active
                          ? 'bg-brand-600'
                          : 'border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                      }`}
                    >
                      <Text
                        className={`text-xs font-bold ${
                          active ? 'text-white' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {variant.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={text}
                onChangeText={(value) => {
                  setText(value);
                  setCopied(false);
                  setError(null);
                }}
                accessibilityLabel={`Texto da ${TOUCH_LABEL[type]}`}
                multiline
                textAlignVertical="top"
                className="mt-3 min-h-[190px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm leading-5 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
              />

              <Text className="mt-2 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                Gerada localmente com os dados do lead. O app não envia sozinho: você abre o
                WhatsApp e confirma o envio.
              </Text>
            </Card>

            {error ? (
              <Text
                accessibilityRole="alert"
                className="text-sm font-medium text-rose-700 dark:text-rose-300"
              >
                {error}
              </Text>
            ) : null}

            <Button
              label="Abrir WhatsApp"
              loading={saving}
              icon={<Ionicons name="logo-whatsapp" size={18} color="#ffffff" />}
              onPress={() => void open()}
            />
            <View className="flex-row gap-2">
              <Button
                label={copied ? 'Mensagem copiada' : 'Copiar mensagem'}
                variant="secondary"
                className="flex-1"
                onPress={() => void copy()}
              />
              <Button label="Fechar" variant="ghost" className="flex-1" onPress={onClose} />
            </View>
          </View>
        </ScrollView>
      </Screen>
    </Modal>
  );
}
