import type { SQLiteDatabase } from 'expo-sqlite';

import { nowIso } from '@/lib/date';
import { getSupabase } from '@/lib/supabase';
import type { Lead, SyncResult } from '@/types';

const LAST_PULL_KEY = 'last_pull_at';
const LAST_SYNC_KEY = 'last_sync_at';

async function getState(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM sync_state WHERE key = ?',
    [key],
  );
  return row?.value ?? null;
}

async function setState(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

export async function getLastSyncAt(db: SQLiteDatabase): Promise<string | null> {
  return getState(db, LAST_SYNC_KEY);
}

async function upsertLocalLead(db: SQLiteDatabase, row: Record<string, unknown>): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO leads (
      id, place_id, nome, cidade, bairro, telefone, email, instagram, site, endereco, maps_url,
      nota, avaliacoes, origem, status, proxima_acao_em, ultima_interacao_em, observacoes,
      created_at, updated_at, dirty, deleted
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT(id) DO UPDATE SET
      place_id = excluded.place_id,
      nome = excluded.nome,
      cidade = excluded.cidade,
      bairro = excluded.bairro,
      telefone = excluded.telefone,
      email = excluded.email,
      instagram = excluded.instagram,
      site = excluded.site,
      endereco = excluded.endereco,
      maps_url = excluded.maps_url,
      nota = excluded.nota,
      avaliacoes = excluded.avaliacoes,
      origem = excluded.origem,
      status = excluded.status,
      proxima_acao_em = excluded.proxima_acao_em,
      ultima_interacao_em = excluded.ultima_interacao_em,
      observacoes = excluded.observacoes,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      deleted = excluded.deleted`,
    [
      String(row.id ?? ''),
      (row.place_id as string | null) ?? null,
      String(row.nome ?? ''),
      String(row.cidade ?? ''),
      String(row.bairro ?? ''),
      String(row.telefone ?? ''),
      (row.email as string | null) ?? null,
      (row.instagram as string | null) ?? null,
      (row.site as string | null) ?? null,
      (row.endereco as string | null) ?? null,
      (row.maps_url as string | null) ?? null,
      (row.nota as number | null) ?? null,
      Number(row.avaliacoes ?? 0),
      String(row.origem ?? ''),
      String(row.status ?? 'novo'),
      (row.proxima_acao_em as string | null) ?? null,
      (row.ultima_interacao_em as string | null) ?? null,
      (row.observacoes as string | null) ?? null,
      String(row.created_at ?? now),
      String(row.updated_at ?? now),
      row.deleted ? 1 : 0,
    ],
  );
}

async function upsertLocalInteraction(
  db: SQLiteDatabase,
  row: Record<string, unknown>,
): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO interactions (
      id, lead_id, tipo, texto, resultado, created_at, updated_at, dirty, deleted
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT(id) DO UPDATE SET
      lead_id = excluded.lead_id,
      tipo = excluded.tipo,
      texto = excluded.texto,
      resultado = excluded.resultado,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      deleted = excluded.deleted`,
    [
      String(row.id ?? ''),
      String(row.lead_id ?? ''),
      String(row.tipo ?? 'nota'),
      (row.texto as string | null) ?? null,
      (row.resultado as string | null) ?? null,
      String(row.created_at ?? now),
      String(row.updated_at ?? now),
      row.deleted ? 1 : 0,
    ],
  );
}

export async function syncNow(db: SQLiteDatabase): Promise<SyncResult> {
  const supabase = getSupabase();
  if (!supabase) {
    throw new Error('Supabase não configurado. Preencha o .env e reinicie o app.');
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    throw new Error('Entre com e-mail e senha para sincronizar.');
  }

  const ownerId = session.user.id;

  const dirtyLeads = await db.getAllAsync<Lead>('SELECT * FROM leads WHERE dirty = 1');
  if (dirtyLeads.length > 0) {
    const rows = dirtyLeads.map((lead) => ({
      id: lead.id,
      owner_id: ownerId,
      place_id: lead.place_id,
      nome: lead.nome,
      cidade: lead.cidade,
      bairro: lead.bairro,
      telefone: lead.telefone,
      email: lead.email,
      instagram: lead.instagram,
      site: lead.site,
      endereco: lead.endereco,
      maps_url: lead.maps_url,
      nota: lead.nota,
      avaliacoes: lead.avaliacoes,
      origem: lead.origem,
      status: lead.status,
      proxima_acao_em: lead.proxima_acao_em,
      ultima_interacao_em: lead.ultima_interacao_em,
      observacoes: lead.observacoes,
      created_at: lead.created_at,
      updated_at: lead.updated_at,
      deleted: Boolean(lead.deleted),
    }));

    const { error } = await supabase.from('fila_leads').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`Falha ao enviar leads: ${error.message}`);

    for (const lead of dirtyLeads) {
      await db.runAsync('UPDATE leads SET dirty = 0 WHERE id = ? AND updated_at = ?', [
        lead.id,
        lead.updated_at,
      ]);
    }
  }

  const dirtyInteractions = await db.getAllAsync<{
    id: string;
    lead_id: string;
    tipo: string;
    texto: string | null;
    resultado: string | null;
    created_at: string;
    updated_at: string;
    deleted: number;
  }>('SELECT * FROM interactions WHERE dirty = 1');

  if (dirtyInteractions.length > 0) {
    const rows = dirtyInteractions.map((item) => ({
      id: item.id,
      owner_id: ownerId,
      lead_id: item.lead_id,
      tipo: item.tipo,
      texto: item.texto,
      resultado: item.resultado,
      created_at: item.created_at,
      updated_at: item.updated_at,
      deleted: Boolean(item.deleted),
    }));

    const { error } = await supabase.from('fila_interactions').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`Falha ao enviar interações: ${error.message}`);

    for (const item of dirtyInteractions) {
      await db.runAsync('UPDATE interactions SET dirty = 0 WHERE id = ? AND updated_at = ?', [
        item.id,
        item.updated_at,
      ]);
    }
  }

  const lastPull = (await getState(db, LAST_PULL_KEY)) ?? '1970-01-01T00:00:00.000Z';
  let maxUpdated = lastPull;

  const { data: remoteLeads, error: leadsError } = await supabase
    .from('fila_leads')
    .select('*')
    .eq('owner_id', ownerId)
    .gt('updated_at', lastPull)
    .order('updated_at', { ascending: true });

  if (leadsError) throw new Error(`Falha ao buscar leads: ${leadsError.message}`);

  let pulled = 0;
  for (const row of remoteLeads ?? []) {
    const local = await db.getFirstAsync<{ updated_at: string }>(
      'SELECT updated_at FROM leads WHERE id = ?',
      [row.id],
    );
    const remoteUpdated = String(row.updated_at ?? '');
    if (!local || new Date(remoteUpdated).getTime() > new Date(local.updated_at).getTime()) {
      await upsertLocalLead(db, row);
      pulled += 1;
    }
    if (remoteUpdated > maxUpdated) maxUpdated = remoteUpdated;
  }

  const { data: remoteInteractions, error: interactionsError } = await supabase
    .from('fila_interactions')
    .select('*')
    .eq('owner_id', ownerId)
    .gt('updated_at', lastPull)
    .order('updated_at', { ascending: true });

  if (interactionsError)
    throw new Error(`Falha ao buscar interações: ${interactionsError.message}`);

  for (const row of remoteInteractions ?? []) {
    const local = await db.getFirstAsync<{ updated_at: string }>(
      'SELECT updated_at FROM interactions WHERE id = ?',
      [row.id],
    );
    const remoteUpdated = String(row.updated_at ?? '');
    if (!local || new Date(remoteUpdated).getTime() > new Date(local.updated_at).getTime()) {
      await upsertLocalInteraction(db, row);
      pulled += 1;
    }
    if (remoteUpdated > maxUpdated) maxUpdated = remoteUpdated;
  }

  const at = nowIso();
  await setState(db, LAST_PULL_KEY, maxUpdated);
  await setState(db, LAST_SYNC_KEY, at);

  return {
    pushed: dirtyLeads.length + dirtyInteractions.length,
    pulled,
    at,
  };
}
