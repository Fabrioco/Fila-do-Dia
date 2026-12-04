import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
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
import { parseLeadCsv } from '@/lib/csv';
import { errorMessage } from '@/lib/errors';

const EXAMPLE_CSV = `nome;telefone;cidade;bairro;instagram
Padaria Pão Quente;19 99999-0001;Campinas;Centro;@paoquente
Pizza do Zé;19 99999-0002;Sumaré;Jardim Amanda;`;

function statusLabel(status: ImportPreviewRow['status']): string {
  if (status === 'ok') return 'Pronto';
  if (status === 'duplicado') return 'Duplicado';
  return 'Inválido';
}

export default function ImportScreen() {
  const db = useDatabase();
  const router = useRouter();
  const dark = useColorScheme() === 'dark';

  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreviewRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);

  const muted = dark ? '#64748b' : '#94a3b8';
  const icon = dark ? '#cbd5e1' : '#475569';

  useEffect(() => {
    const source = csvText.trim();

    if (!source) return;

    let alive = true;
    const timer = setTimeout(() => {
      const parsed = parseLeadCsv(source);

      if (!parsed.ok) {
        if (alive) {
          setPreview([]);
          setParseError(parsed.error);
          setChecking(false);
        }
        return;
      }

      setChecking(true);
      previewLeadImport(db, parsed.rows)
        .then((rows) => {
          if (!alive) return;
          setPreview(rows);
          setParseError(null);
        })
        .catch((cause: unknown) => {
          if (!alive) return;
          setPreview([]);
          setParseError(errorMessage(cause, 'Não foi possível conferir os leads duplicados.'));
        })
        .finally(() => {
          if (alive) setChecking(false);
        });
    }, 250);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [csvText, db]);

  const validRows = preview.flatMap((row) => (row.status === 'ok' && row.lead ? [row.lead] : []));
  const duplicateCount = preview.filter((row) => row.status === 'duplicado').length;
  const invalidCount = preview.filter((row) => row.status === 'invalido').length;

  const handleCsvChange = (value: string) => {
    setCsvText(value);
    setParseError(null);
    if (!value.trim()) {
      setPreview([]);
      setChecking(false);
    } else {
      setChecking(true);
    }
  };

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/leads');
    }
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text.trim()) {
        setParseError('A área de transferência está vazia.');
        return;
      }
      setFileName(null);
      handleCsvChange(text);
    } catch (cause) {
      Alert.alert('Não foi possível colar', errorMessage(cause));
    }
  };

  const pickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        multiple: false,
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;

      const text = asset.file ? await asset.file.text() : await new File(asset.uri).text();
      setFileName(asset.name);
      handleCsvChange(text);
    } catch (cause) {
      Alert.alert('Não foi possível ler o arquivo', errorMessage(cause));
    }
  };

  const handleImport = async () => {
    if (validRows.length === 0) return;

    setImporting(true);
    try {
      const result = await importLeadRows(db, validRows);
      handleCsvChange('');
      setFileName(null);
      setPreview([]);
      Alert.alert(
        'Importação concluída',
        `${result.inserted} lead(s) importado(s).${
          result.skipped > 0 ? ` ${result.skipped} ignorado(s) por duplicidade.` : ''
        }`,
        [{ text: 'Ver leads', onPress: () => router.replace('/leads') }],
      );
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
            Importar leads
          </Text>
          <Text className="text-xs text-slate-500 dark:text-slate-400">
            CSV colado ou arquivo, com prévia antes de salvar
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
              Como funciona
            </Text>
            <Text className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
              A primeira linha é o cabeçalho. Obrigatórias: nome e telefone. Opcionais: cidade,
              bairro, email, instagram, site, endereco, maps_url, nota, avaliacoes, origem e
              place_id.
            </Text>
            <Text className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
              Duplicados são detectados por telefone e place_id. Nada é salvo antes de você conferir
              a prévia.
            </Text>
            <View className="mt-3 flex-row gap-2">
              <Button
                label="Colar"
                variant="secondary"
                className="flex-1"
                icon={<Ionicons name="clipboard-outline" size={16} color={icon} />}
                onPress={() => void pasteFromClipboard()}
              />
              <Button
                label="Escolher arquivo"
                variant="secondary"
                className="flex-1"
                icon={<Ionicons name="document-outline" size={16} color={icon} />}
                onPress={() => void pickFile()}
              />
            </View>
            <Button
              label="Preencher com exemplo"
              variant="ghost"
              className="mt-2"
              onPress={() => {
                setFileName(null);
                handleCsvChange(EXAMPLE_CSV);
              }}
            />
          </Card>

          <Card>
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">CSV</Text>
              {fileName ? (
                <Text
                  className="flex-1 text-right text-xs text-slate-500 dark:text-slate-400"
                  numberOfLines={1}
                >
                  {fileName}
                </Text>
              ) : null}
            </View>
            <TextInput
              value={csvText}
              onChangeText={handleCsvChange}
              placeholder={'nome;telefone;cidade\nPadaria Pão Quente;19 99999-0001;Campinas'}
              placeholderTextColor={muted}
              accessibilityLabel="Conteúdo do CSV"
              multiline
              textAlignVertical="top"
              autoCapitalize="none"
              autoCorrect={false}
              className="mt-2 min-h-[160px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50"
            />
            {csvText.length > 0 ? (
              <Button
                label="Limpar"
                variant="ghost"
                className="mt-2"
                onPress={() => {
                  handleCsvChange('');
                  setFileName(null);
                }}
              />
            ) : null}
          </Card>

          {checking ? (
            <View className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-6 dark:border-slate-800 dark:bg-slate-900">
              <ActivityIndicator size="small" color="#208aef" />
              <Text className="text-sm text-slate-500 dark:text-slate-400">
                Conferindo a planilha…
              </Text>
            </View>
          ) : parseError ? (
            <View className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950">
              <Text
                accessibilityRole="alert"
                className="text-sm font-semibold text-rose-700 dark:text-rose-200"
              >
                {parseError}
              </Text>
            </View>
          ) : preview.length > 0 ? (
            <>
              <Card>
                <Text className="text-sm font-bold text-slate-900 dark:text-slate-50">Prévia</Text>
                <View className="mt-2 flex-row flex-wrap gap-x-4 gap-y-1">
                  <Text className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {validRows.length} pronto(s)
                  </Text>
                  <Text className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    {duplicateCount} duplicado(s)
                  </Text>
                  <Text className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {invalidCount} inválido(s)
                  </Text>
                </View>
                <Button
                  label={`Importar ${validRows.length} lead(s)`}
                  className="mt-3"
                  disabled={validRows.length === 0}
                  loading={importing}
                  onPress={() => void handleImport()}
                />
              </Card>

              {preview.slice(0, 100).map((row) => (
                <View
                  key={`${row.line}-${row.raw.telefone}`}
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
                          : row.status === 'duplicado'
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {statusLabel(row.status)}
                    </Text>
                  </View>
                  <Text className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {[row.raw.telefone || 'sem telefone', row.raw.cidade || 'sem cidade'].join(
                      ' · ',
                    )}
                  </Text>
                  {row.reason ? (
                    <Text className="mt-1 text-xs leading-4 text-slate-500 dark:text-slate-400">
                      {row.reason}
                    </Text>
                  ) : null}
                </View>
              ))}

              {preview.length > 100 ? (
                <Text className="text-center text-xs text-slate-500 dark:text-slate-400">
                  Mostrando os primeiros 100 de {preview.length} registros.
                </Text>
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}
