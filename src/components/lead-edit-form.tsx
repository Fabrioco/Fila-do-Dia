import { useState } from 'react';
import { Text, TextInput, useColorScheme, View, type TextInputProps } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { updateLead } from '@/db/leads';
import { useDatabase } from '@/db/provider';
import { errorMessage } from '@/lib/errors';
import type { Lead } from '@/types';

type Props = {
  lead: Lead;
  onCancel: () => void;
  onSaved: () => void;
};

type FieldProps = {
  label: string;
} & TextInputProps;

export function LeadEditForm({ lead, onCancel, onSaved }: Props) {
  const db = useDatabase();
  const dark = useColorScheme() === 'dark';

  const [nome, setNome] = useState(lead.nome);
  const [cidade, setCidade] = useState(lead.cidade);
  const [bairro, setBairro] = useState(lead.bairro);
  const [telefone, setTelefone] = useState(lead.telefone);
  const [instagram, setInstagram] = useState(lead.instagram ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const muted = dark ? '#64748b' : '#94a3b8';

  const save = async () => {
    if (!nome.trim()) {
      setError('Informe o nome do lead.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await updateLead(db, lead.id, { nome, cidade, bairro, telefone, instagram });
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause, 'Não foi possível salvar as alterações.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">Dados do lead</Text>
      <Text className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
        Telefone e Instagram são normalizados ao salvar.
      </Text>

      <View className="mt-3 gap-3">
        <Field
          label="Nome"
          value={nome}
          onChangeText={setNome}
          placeholderTextColor={muted}
          autoCapitalize="words"
          accessibilityLabel="Nome do lead"
        />
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field
              label="Cidade"
              value={cidade}
              onChangeText={setCidade}
              placeholderTextColor={muted}
              autoCapitalize="words"
              accessibilityLabel="Cidade do lead"
            />
          </View>
          <View className="flex-1">
            <Field
              label="Bairro"
              value={bairro}
              onChangeText={setBairro}
              placeholderTextColor={muted}
              autoCapitalize="words"
              accessibilityLabel="Bairro do lead"
            />
          </View>
        </View>
        <Field
          label="Telefone"
          value={telefone}
          onChangeText={setTelefone}
          placeholderTextColor={muted}
          keyboardType="phone-pad"
          inputMode="tel"
          autoComplete="tel"
          textContentType="telephoneNumber"
          accessibilityLabel="Telefone do lead"
        />
        <Field
          label="Instagram"
          value={instagram}
          onChangeText={setInstagram}
          placeholderTextColor={muted}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="@loja ou link completo"
          accessibilityLabel="Instagram do lead"
        />
      </View>

      {error ? (
        <Text
          accessibilityRole="alert"
          className="mt-3 text-xs font-medium text-rose-700 dark:text-rose-300"
        >
          {error}
        </Text>
      ) : null}

      <View className="mt-4 flex-row gap-2">
        <Button
          label="Cancelar"
          variant="secondary"
          className="flex-1"
          disabled={saving}
          onPress={onCancel}
        />
        <Button
          label="Salvar alterações"
          className="flex-1"
          loading={saving}
          onPress={() => void save()}
        />
      </View>
    </Card>
  );
}

function Field({ label, ...input }: FieldProps) {
  return (
    <View>
      <Text className="text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</Text>
      <TextInput
        className="mt-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
        {...input}
      />
    </View>
  );
}
