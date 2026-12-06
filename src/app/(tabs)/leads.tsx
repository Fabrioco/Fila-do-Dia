import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, useColorScheme, View } from 'react-native';

import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { listCities, listLeads } from '@/db/leads';
import { useDatabase } from '@/db/provider';
import { errorMessage } from '@/lib/errors';
import { formatPhone } from '@/lib/phone';
import type { Lead, LeadFilter } from '@/types';

const FILTERS: { key: LeadFilter; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'novo', label: 'Novos' },
  { key: 'enviados', label: 'Enviados' },
  { key: 'respondeu', label: 'Respondeu' },
  { key: 'nao_contatar', label: 'Não contatar' },
];

export default function LeadsScreen() {
  const db = useDatabase();
  const router = useRouter();
  const dark = useColorScheme() === 'dark';

  const [filter, setFilter] = useState<LeadFilter>('todos');
  const [city, setCity] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [found, cityNames] = await Promise.all([
        listLeads(db, { filter, cidade: city, q: query }),
        listCities(db),
      ]);
      setLeads(found);
      setCities(cityNames);
      setCity((current) => (current && !cityNames.includes(current) ? null : current));
      setError(null);
    } catch (cause) {
      setLeads([]);
      setError(errorMessage(cause, 'Não foi possível carregar os leads. Tente novamente.'));
    }
  }, [db, filter, city, query]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 180);
    return () => clearTimeout(timer);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const openLead = useCallback(
    (lead: Lead) => {
      router.push({ pathname: '/lead/[id]', params: { id: lead.id } });
    },
    [router],
  );

  const muted = dark ? '#64748b' : '#94a3b8';
  const icon = dark ? '#cbd5e1' : '#475569';

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View className="gap-4">
          <View>
            <Text className="text-xs font-semibold uppercase tracking-wide text-brand-600 dark:text-brand-400">
              Base
            </Text>
            <Text className="mt-1 text-2xl font-black text-slate-900 dark:text-slate-50">
              Leads
            </Text>
            <Text className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {leads.length} lead(s) neste filtro. Toque para abrir o detalhe.
            </Text>
            <Button
              label="Buscar no Google Maps"
              className="mt-3 self-start"
              icon={<Ionicons name="map" size={16} color="#ffffff" />}
              accessibilityHint="Abre a tela de busca de lanchonetes e restaurantes com celular"
              onPress={() => router.push('/buscar')}
            />
            <Button
              label="Importar CSV"
              variant="secondary"
              className="mt-2 self-start"
              icon={<Ionicons name="add" size={16} color={icon} />}
              accessibilityHint="Abre a tela para colar ou escolher uma planilha CSV"
              onPress={() => router.push('/import')}
            />
          </View>

          <View className="flex-row items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-900">
            <Ionicons name="search" size={18} color={muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar por nome, bairro ou telefone"
              placeholderTextColor={muted}
              accessibilityLabel="Buscar leads"
              className="flex-1 py-3 text-sm text-slate-900 dark:text-slate-50"
              autoCorrect={false}
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <Pressable
                onPress={() => setQuery('')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Limpar busca"
              >
                <Ionicons name="close-circle" size={18} color={muted} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {FILTERS.map((item) => {
              const selected = filter === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setFilter(item.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`Filtrar por ${item.label}`}
                  accessibilityState={{ selected }}
                  className={`rounded-full px-3.5 py-2 ${
                    selected
                      ? 'bg-brand-600'
                      : 'border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      selected ? 'text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            <Pressable
              onPress={() => setCity(null)}
              accessibilityRole="button"
              accessibilityLabel="Mostrar todas as cidades"
              accessibilityState={{ selected: city === null }}
              className={`rounded-full px-3.5 py-2 ${
                city === null
                  ? 'bg-slate-900 dark:bg-slate-100'
                  : 'border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  city === null
                    ? 'text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Todas as cidades
              </Text>
            </Pressable>
            {cities.map((name) => {
              const selected = city === name;
              return (
                <Pressable
                  key={name}
                  onPress={() => setCity(selected ? null : name)}
                  accessibilityRole="button"
                  accessibilityLabel={`Filtrar por ${name}`}
                  accessibilityState={{ selected }}
                  className={`rounded-full px-3.5 py-2 ${
                    selected
                      ? 'bg-slate-900 dark:bg-slate-100'
                      : 'border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      selected
                        ? 'text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {error ? (
            <ErrorState
              title="Não foi possível carregar os leads"
              description={error}
              onRetry={() => void load()}
            />
          ) : leads.length === 0 ? (
            <EmptyState
              icon="file-tray-outline"
              title="Nenhum lead encontrado"
              description="Ajuste a busca ou os filtros para ver outros contatos."
            />
          ) : (
            leads.map((lead) => (
              <Pressable
                key={lead.id}
                onPress={() => openLead(lead)}
                accessibilityRole="button"
                accessibilityLabel={`Abrir ${lead.nome}`}
                accessibilityHint="Mostra contato, histórico e status do lead"
                className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                style={({ pressed }) => (pressed ? { opacity: 0.85 } : undefined)}
              >
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-1">
                    <Text
                      className="text-base font-bold text-slate-900 dark:text-slate-50"
                      numberOfLines={1}
                    >
                      {lead.nome}
                    </Text>
                    <Text
                      className="mt-0.5 text-xs text-slate-500 dark:text-slate-400"
                      numberOfLines={1}
                    >
                      {[lead.bairro, lead.cidade].filter(Boolean).join(' · ')}
                    </Text>
                    <Text className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                      {formatPhone(lead.telefone)}
                    </Text>
                  </View>
                  <View className="items-end gap-2">
                    <StatusBadge status={lead.status} />
                    <Ionicons name="chevron-forward" size={18} color={icon} />
                  </View>
                </View>
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
