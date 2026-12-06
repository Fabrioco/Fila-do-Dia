import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { importLeadRows, previewLeadImport, type ImportPreviewRow } from '@/db/import';
import { useDatabase } from '@/db/provider';
import {
  APIFY_TERMS,
  DEFAULT_LOCATION,
  LIMIT_OPTIONS,
  estimateCostUsd,
  searchPlaces,
  type PlaceSearchResult,
  type SearchProgress,
} from '@/lib/apify-places';
import { clearApifyToken, getApifyToken, saveApifyToken } from '@/lib/apify-token';
import type { CsvLeadCandidate } from '@/lib/csv';
import { errorMessage } from '@/lib/errors';
import { formatPhone } from '@/lib/phone';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { syncNow } from '@/lib/sync';

function progressLabel(progress: SearchProgress): string {
  switch (progress.phase) {
    case 'starting':
      return 'Iniciando o run no Apify…';
    case 'running':
      return 'Raspando o Google Maps…';
    case 'downloading':
      return 'Baixando e filtrando os lugares…';
    default:
      return 'Pronto.';
  }
}

export default function SearchScreen() {
  const db = useDatabase();
  const router = useRouter();
  const dark = useColorScheme() === 'dark';

  const muted = dark ? '#64748b' : '#94a3b8';
  const icon = dark ? '#cbd5e1' : '#475569';
  const inputClass =
    'rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50';

  const [token, setToken] = useState<string | null>(null);
  const [tokenReady, setTokenReady] = useState(false);
  const [tokenDraft, setTokenDraft] = useState('');
  const [savingToken, setSavingToken] = useState(false);

  const [location, setLocation] = useState(DEFAULT_LOCATION);
  const [terms, setTerms] = useState<string[]>(['lanchonete', 'restaurante', 'hamburgueria']);
  const [maxPerSearch, setMaxPerSearch] = useState(50);

  const [searching, setSearching] = useState(false);
  const [progress, setProgress] = useState<SearchProgress>({ phase: 'starting' });
  const [result, setResult] = useState<PlaceSearchResult | null>(null);
  const [rows, setRows] = useState<ImportPreviewRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    let alive = true;
    void getApifyToken().then((value) => {
      if (!alive) return;
      setToken(value);
      setTokenReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      controller.current?.abort();
    };
  }, []);

  const estimate = estimateCostUsd(terms.length, maxPerSearch);
  const newRows = rows.filter((row) => row.status === 'ok' && row.lead);
  const duplicateRows = rows.filter((row) => row.status === 'duplicado');

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/leads');
  };

  const toggleTerm = (term: string) => {
    setTerms((current) =>
      current.includes(term) ? current.filter((item) => item !== term) : [...current, term],
    );
  };

  const handleSaveToken = async () => {
    setSavingToken(true);
    try {
      await saveApifyToken(tokenDraft);
      const saved = await getApifyToken();
      setToken(saved);
      setTokenDraft('');
      setError(null);
    } catch (cause) {
      setError(errorMessage(cause, 'Não foi possível salvar o token.'));
    } finally {
      setSavingToken(false);
    }
  };

  const handleRemoveToken = () => {
    Alert.alert('Remover token?', 'Sem token o app não consegue buscar novos leads.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: () => {
          void clearApifyToken().then(() => setToken(null));
        },
      },
    ]);
  };

  const handleSearch = async () => {
    if (!token) return;

    const abort = new AbortController();
    controller.current = abort;
    setSearching(true);
    setError(null);
    setResult(null);
    setRows([]);
    setProgress({ phase: 'starting' });

    try {
      const found = await searchPlaces({
        token,
        location,
        terms,
        maxPerSearch,
        onProgress: setProgress,
        signal: abort.signal,
      });

      const candidates: CsvLeadCandidate[] = found.leads.map((lead, index) => ({
        line: index + 1,
        lead,
        error: null,
        raw: { nome: lead.nome, telefone: lead.telefone, cidade: lead.cidade },
      }));

      setResult(found);
      setRows(await previewLeadImport(db, candidates));
    } catch (cause) {
      setError(errorMessage(cause, 'Não foi possível buscar os leads.'));
    } finally {
      setSearching(false);
      controller.current = null;
    }
  };

  const handleCancel = () => {
    controller.current?.abort();
  };

  const handleImport = async () => {
    const leads = newRows.flatMap((row) => (row.lead ? [row.lead] : []));
    if (leads.length === 0) return;

    setImporting(true);
    try {
      const imported = await importLeadRows(db, leads);

      // Se já houver sessão, sobe na hora para o Supabase (mesmo caminho do sync).
      let syncNote = '\n\nEntre no Supabase em Ajustes para enviar à nuvem.';
      if (isSupabaseConfigured) {
        const supabase = getSupabase();
        const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
        if (data.session) {
          try {
            const sync = await syncNow(db);
            syncNote = `\n\nSincronizado com o Supabase: ${sync.pushed} enviado(s).`;
          } catch (cause) {
            syncNote = `\n\nMas a sincronização falhou: ${errorMessage(
              cause,
              'tente sincronizar em Ajustes.',
            )}`;
          }
        }
      }

      Alert.alert(
        'Leads importados',
        `${imported.inserted} lead(s) adicionado(s) à fila.${
          imported.skipped > 0 ? ` ${imported.skipped} ignorado(s) por duplicidade.` : ''
        }${syncNote}`,
        [
          { text: 'Ficar aqui', style: 'cancel' },
          { text: 'Ver leads', onPress: () => router.replace('/leads') },
        ],
      );
      setResult(null);
      setRows([]);
    } catch (cause) {
      Alert.alert('Erro ao importar', errorMessage(cause, 'Não foi possível importar os leads.'));
    } finally {
      setImporting(false);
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
        <View className="flex-1">
          <Text className="text-lg font-bold text-slate-900 dark:text-slate-50">
            Buscar no Google Maps
          </Text>
          <Text className="text-xs text-slate-500 dark:text-slate-400">
            Só celulares (DDD + 9), prontos para o WhatsApp
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-4">
          {!tokenReady ? (
            <Card>
              <View className="flex-row items-center gap-2">
                <ActivityIndicator size="small" color="#208aef" />
                <Text className="text-sm text-slate-500 dark:text-slate-400">
                  Lendo a configuração…
                </Text>
              </View>
            </Card>
          ) : token ? (
            <Card>
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    Token do Apify
                  </Text>
                  <Text className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Guardado no armazenamento seguro do aparelho, fora do código do app.
                  </Text>
                </View>
                <Button label="Remover" variant="ghost" onPress={handleRemoveToken} />
              </View>
            </Card>
          ) : (
            <Card>
              <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">
                Conectar o Apify
              </Text>
              <Text className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Cole o token da sua conta (Apify → Settings → Integrations → API tokens). Ele fica
                guardado só neste aparelho.
              </Text>
              <TextInput
                value={tokenDraft}
                onChangeText={setTokenDraft}
                placeholder="apify_api_…"
                placeholderTextColor={muted}
                accessibilityLabel="Token do Apify"
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                className={`mt-3 ${inputClass}`}
              />
              <Button
                label="Salvar token"
                className="mt-3"
                loading={savingToken}
                disabled={!tokenDraft.trim()}
                onPress={() => void handleSaveToken()}
              />
            </Card>
          )}

          <Card>
            <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">
              Cidade ou região
            </Text>
            <TextInput
              value={location}
              onChangeText={setLocation}
              placeholder="Campinas, SP, Brazil"
              placeholderTextColor={muted}
              accessibilityLabel="Cidade ou região da busca"
              autoCapitalize="words"
              className={`mt-2 ${inputClass}`}
            />

            <Text className="mt-4 text-sm font-bold text-slate-900 dark:text-slate-50">
              O que buscar
            </Text>
            <View className="mt-2 flex-row flex-wrap gap-2">
              {APIFY_TERMS.map((term) => {
                const selected = terms.includes(term);
                return (
                  <Pressable
                    key={term}
                    onPress={() => toggleTerm(term)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    className={`rounded-full px-3 py-1.5 ${
                      selected
                        ? 'bg-brand-600'
                        : 'border border-slate-200 bg-transparent dark:border-slate-700'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        selected ? 'text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {term}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text className="mt-4 text-sm font-bold text-slate-900 dark:text-slate-50">
              Lugares por termo
            </Text>
            <View className="mt-2 flex-row gap-2">
              {LIMIT_OPTIONS.map((option) => {
                const selected = maxPerSearch === option;
                return (
                  <Pressable
                    key={option}
                    onPress={() => setMaxPerSearch(option)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    className={`flex-1 items-center rounded-xl px-2 py-2 ${
                      selected
                        ? 'bg-brand-600'
                        : 'border border-slate-200 bg-transparent dark:border-slate-700'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        selected ? 'text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {option}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Até {terms.length * maxPerSearch} lugares · estimativa US$ {estimate.toFixed(2)} · o
              Apify para no teto se passar disso.
            </Text>

            {searching ? (
              <View className="mt-3 flex-row items-center gap-2">
                <ActivityIndicator size="small" color="#208aef" />
                <Text className="flex-1 text-sm text-slate-500 dark:text-slate-400">
                  {progressLabel(progress)}
                </Text>
                <Button label="Cancelar" variant="ghost" onPress={handleCancel} />
              </View>
            ) : (
              <Button
                label="Buscar no Google Maps"
                className="mt-3"
                disabled={!token || !location.trim() || terms.length === 0}
                onPress={() => void handleSearch()}
              />
            )}
          </Card>

          {error ? (
            <View className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950">
              <Text
                accessibilityRole="alert"
                className="text-sm font-semibold text-rose-700 dark:text-rose-200"
              >
                {error}
              </Text>
            </View>
          ) : null}

          {result ? (
            <Card>
              <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">Resultado</Text>
              <View className="mt-2 flex-row flex-wrap gap-x-4 gap-y-1">
                <Text className="text-xs text-slate-500 dark:text-slate-400">
                  {result.places} lugares
                </Text>
                <Text className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {result.celular} celulares
                </Text>
                <Text className="text-xs text-slate-500 dark:text-slate-400">
                  {result.fixo} fixos
                </Text>
                <Text className="text-xs text-slate-500 dark:text-slate-400">
                  {result.semTelefone} sem telefone
                </Text>
                {result.fechados > 0 ? (
                  <Text className="text-xs text-slate-500 dark:text-slate-400">
                    {result.fechados} fechados
                  </Text>
                ) : null}
              </View>
              {result.costUsd !== null ? (
                <Text className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Custo do run: US$ {result.costUsd.toFixed(4)}
                </Text>
              ) : null}

              <Text className="mt-2 text-xs font-semibold text-brand-700 dark:text-brand-300">
                {newRows.length} novo(s) · {duplicateRows.length} já existe(m) no app
              </Text>

              <Button
                label={`Importar ${newRows.length} lead(s)`}
                className="mt-3"
                disabled={newRows.length === 0}
                loading={importing}
                onPress={() => void handleImport()}
              />
            </Card>
          ) : null}

          {rows.length > 0 ? (
            <>
              {rows.slice(0, 30).map((row) => (
                <View
                  key={`${row.line}-${row.lead?.telefone ?? row.raw.telefone}`}
                  className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                >
                  <View className="flex-row items-start justify-between gap-2">
                    <Text
                      className="flex-1 text-sm font-bold text-slate-900 dark:text-slate-50"
                      numberOfLines={1}
                    >
                      {row.raw.nome || 'Sem nome'}
                    </Text>
                    <Text
                      className={`text-[11px] font-bold uppercase tracking-wide ${
                        row.status === 'ok'
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {row.status === 'ok' ? 'Novo' : 'Já existe'}
                    </Text>
                  </View>
                  <Text className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {[formatPhone(row.raw.telefone), row.raw.cidade || 'sem cidade'].join(' · ')}
                  </Text>
                  {row.lead ? (
                    <Text className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                      {[row.lead.bairro, row.lead.nota ? `${row.lead.nota.toFixed(1)}★` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  ) : null}
                </View>
              ))}
              {rows.length > 30 ? (
                <Text className="text-center text-xs text-slate-500 dark:text-slate-400">
                  Mostrando os primeiros 30 de {rows.length}.
                </Text>
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}
