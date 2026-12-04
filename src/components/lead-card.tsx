import { Text, View } from 'react-native';

import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatPhone } from '@/lib/phone';
import type { Lead } from '@/types';

type LeadCardProps = {
  lead: Lead;
  actionLabel: string;
  actionHint?: string;
  onAction: () => void;
  onOpen: () => void;
  hint?: string;
};

export function LeadCard({ lead, actionLabel, actionHint, onAction, onOpen, hint }: LeadCardProps) {
  return (
    <View className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <Text
            className="text-base font-bold leading-5 text-slate-900 dark:text-slate-50"
            numberOfLines={2}
          >
            {lead.nome}
          </Text>
          <Text className="mt-1 text-xs text-slate-500 dark:text-slate-400" numberOfLines={1}>
            {[lead.bairro, lead.cidade].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <StatusBadge status={lead.status} />
      </View>

      <View className="mt-3 flex-row flex-wrap items-center gap-x-3 gap-y-1">
        <Text className="text-sm font-medium text-slate-700 dark:text-slate-200">
          {formatPhone(lead.telefone)}
        </Text>
        {lead.nota != null ? (
          <Text className="text-xs text-amber-600 dark:text-amber-400">
            ★ {lead.nota.toFixed(1)} · {lead.avaliacoes} avaliações
          </Text>
        ) : null}
        {hint ? (
          <Text className="text-xs font-semibold text-rose-600 dark:text-rose-400">{hint}</Text>
        ) : null}
      </View>

      <View className="mt-3 flex-row gap-2">
        <Button
          label={actionLabel}
          accessibilityHint={actionHint}
          onPress={onAction}
          className="flex-1"
        />
        <Button
          label="Detalhes"
          accessibilityHint={`Abre o histórico e os dados de ${lead.nome}`}
          variant="secondary"
          onPress={onOpen}
        />
      </View>
    </View>
  );
}
