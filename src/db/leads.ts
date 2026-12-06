import type { SQLiteDatabase } from 'expo-sqlite';

import { addDaysKey, nowIso, todayKey } from '@/lib/date';
import { normalizeInstagram } from '@/lib/fields';
import { newId } from '@/lib/id';
import { normalizePhone } from '@/lib/phone';
import {
  STATUS_LABEL,
  type Interaction,
  type Lead,
  type LeadFilter,
  type LeadStatus,
  type TouchType,
} from '@/types';

const NEXT_TOUCH: Record<TouchType, { status: LeadStatus; days: number | null }> = {
  m1: { status: 'm1_enviada', days: 3 },
  fu1: { status: 'fu1_enviada', days: 4 },
  fu2: { status: 'fu2_enviada', days: null },
};

export type ListLeadsOptions = {
  filter?: LeadFilter;
  cidade?: string | null;
  q?: string;
};

export async function listQueue(db: SQLiteDatabase, limit: number): Promise<Lead[]> {
  if (limit <= 0) return [];
  return db.getAllAsync<Lead>(
    `SELECT * FROM leads
     WHERE deleted = 0 AND status = 'novo'
     ORDER BY (nota IS NULL), nota DESC, avaliacoes DESC, nome ASC
     LIMIT ?`,
    [limit],
  );
}

export async function listFollowUps(db: SQLiteDatabase): Promise<Lead[]> {
  return db.getAllAsync<Lead>(
    `SELECT * FROM leads
     WHERE deleted = 0
       AND status IN ('m1_enviada', 'fu1_enviada')
       AND proxima_acao_em IS NOT NULL
       AND proxima_acao_em <= ?
     ORDER BY proxima_acao_em ASC, (nota IS NULL), nota DESC`,
    [todayKey()],
  );
}

export async function listLeads(
  db: SQLiteDatabase,
  options: ListLeadsOptions = {},
): Promise<Lead[]> {
  const clauses = ['deleted = 0'];
  const params: (string | number)[] = [];

  switch (options.filter ?? 'todos') {
    case 'novo':
      clauses.push("status = 'novo'");
      break;
    case 'enviados':
      clauses.push("status IN ('m1_enviada', 'fu1_enviada', 'fu2_enviada')");
      break;
    case 'respondeu':
      clauses.push("status = 'respondeu'");
      break;
    case 'nao_contatar':
      clauses.push("status IN ('sem_interesse', 'nao_contatar')");
      break;
    default:
      break;
  }

  if (options.cidade) {
    clauses.push('cidade = ?');
    params.push(options.cidade);
  }

  const q = options.q?.trim();
  if (q) {
    const like = `%${q}%`;
    clauses.push('(nome LIKE ? OR bairro LIKE ? OR telefone LIKE ? OR cidade LIKE ?)');
    params.push(like, like, like, like);
  }

  return db.getAllAsync<Lead>(
    `SELECT * FROM leads
     WHERE ${clauses.join(' AND ')}
     ORDER BY
       CASE status
         WHEN 'novo' THEN 0
         WHEN 'm1_enviada' THEN 1
         WHEN 'fu1_enviada' THEN 2
         WHEN 'fu2_enviada' THEN 3
         ELSE 4
       END,
       (nota IS NULL), nota DESC, nome ASC`,
    params,
  );
}

export async function listCities(db: SQLiteDatabase): Promise<string[]> {
  const rows = await db.getAllAsync<{ cidade: string }>(
    `SELECT DISTINCT cidade FROM leads
     WHERE deleted = 0 AND TRIM(cidade) <> ''
     ORDER BY cidade COLLATE NOCASE`,
  );
  return rows.map((row) => row.cidade);
}

export type LeadEditInput = {
  nome: string;
  cidade: string;
  bairro: string;
  telefone: string;
  instagram: string | null;
};

export async function updateLead(
  db: SQLiteDatabase,
  leadId: string,
  input: LeadEditInput,
): Promise<void> {
  const nome = input.nome.trim();
  if (!nome) throw new Error('Informe o nome do lead.');

  const phone = normalizePhone(input.telefone);
  if (!phone.ok) throw new Error(phone.reason);

  const duplicate = await db.getFirstAsync<{ nome: string }>(
    'SELECT nome FROM leads WHERE deleted = 0 AND telefone = ? AND id <> ? LIMIT 1',
    [phone.normalized, leadId],
  );
  if (duplicate) {
    throw new Error(`Já existe um lead com este telefone: ${duplicate.nome}.`);
  }

  const now = nowIso();
  await db.runAsync(
    `UPDATE leads
     SET nome = ?, cidade = ?, bairro = ?, telefone = ?, instagram = ?, updated_at = ?, dirty = 1
     WHERE id = ? AND deleted = 0`,
    [
      nome,
      input.cidade.trim(),
      input.bairro.trim(),
      phone.normalized,
      normalizeInstagram(input.instagram),
      now,
      leadId,
    ],
  );
}

export async function getLead(db: SQLiteDatabase, id: string): Promise<Lead | null> {
  return db.getFirstAsync<Lead>('SELECT * FROM leads WHERE id = ? AND deleted = 0', [id]);
}

export async function listInteractions(db: SQLiteDatabase, leadId: string): Promise<Interaction[]> {
  return db.getAllAsync<Interaction>(
    `SELECT * FROM interactions
     WHERE lead_id = ? AND deleted = 0
     ORDER BY created_at DESC`,
    [leadId],
  );
}

export async function registerTouch(
  db: SQLiteDatabase,
  lead: Lead,
  tipo: TouchType,
  texto: string,
  variacao?: string | null,
): Promise<void> {
  const now = nowIso();
  const next = NEXT_TOUCH[tipo];
  const proxima = next.days == null ? null : addDaysKey(next.days);

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE leads
       SET status = ?, proxima_acao_em = ?, ultima_interacao_em = ?, updated_at = ?, dirty = 1
       WHERE id = ?`,
      [next.status, proxima, now, now, lead.id],
    );

    await db.runAsync(
      `INSERT INTO interactions
         (id, lead_id, tipo, texto, variacao, resultado, created_at, updated_at, dirty, deleted)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 1, 0)`,
      [newId(), lead.id, tipo, texto, variacao ?? null, now, now],
    );
  });
}

/**
 * Registra uma resposta enviada depois que o dono reagiu. Não altera o status
 * a menos que `status` seja informado (ex.: "Sem interesse" → não contatar).
 */
export async function registerReply(
  db: SQLiteDatabase,
  lead: Lead,
  texto: string,
  variacao?: string | null,
  status?: LeadStatus | null,
): Promise<void> {
  const now = nowIso();

  await db.withTransactionAsync(async () => {
    if (status) {
      await db.runAsync(
        `UPDATE leads
         SET status = ?, proxima_acao_em = NULL, ultima_interacao_em = ?, updated_at = ?, dirty = 1
         WHERE id = ?`,
        [status, now, now, lead.id],
      );
    } else {
      await db.runAsync(
        `UPDATE leads
         SET ultima_interacao_em = ?, updated_at = ?, dirty = 1
         WHERE id = ?`,
        [now, now, lead.id],
      );
    }

    await db.runAsync(
      `INSERT INTO interactions
         (id, lead_id, tipo, texto, variacao, resultado, created_at, updated_at, dirty, deleted)
       VALUES (?, ?, 'resposta', ?, ?, NULL, ?, ?, 1, 0)`,
      [newId(), lead.id, texto, variacao ?? null, now, now],
    );
  });
}

export async function setLeadStatus(
  db: SQLiteDatabase,
  leadId: string,
  status: LeadStatus,
  note?: string,
): Promise<void> {
  const now = nowIso();
  const texto = note?.trim() ? `${STATUS_LABEL[status]} — ${note.trim()}` : STATUS_LABEL[status];

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE leads
       SET status = ?, proxima_acao_em = NULL, ultima_interacao_em = ?, updated_at = ?, dirty = 1
       WHERE id = ?`,
      [status, now, now, leadId],
    );

    await db.runAsync(
      `INSERT INTO interactions
         (id, lead_id, tipo, texto, resultado, created_at, updated_at, dirty, deleted)
       VALUES (?, ?, 'status', ?, ?, ?, ?, 1, 0)`,
      [newId(), leadId, texto, note?.trim() || null, now, now],
    );
  });
}

export async function saveNotes(
  db: SQLiteDatabase,
  leadId: string,
  observacoes: string,
): Promise<void> {
  const now = nowIso();
  await db.runAsync('UPDATE leads SET observacoes = ?, updated_at = ?, dirty = 1 WHERE id = ?', [
    observacoes.trim() || null,
    now,
    leadId,
  ]);
}
