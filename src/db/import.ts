import type { SQLiteDatabase } from 'expo-sqlite';

import { nowIso } from '@/lib/date';
import type { CsvLeadCandidate, ImportedLead } from '@/lib/csv';
import { newId } from '@/lib/id';
import { onlyDigits } from '@/lib/phone';

export type ImportRowStatus = 'ok' | 'duplicado' | 'invalido';

export type ImportPreviewRow = {
  line: number;
  lead: ImportedLead | null;
  status: ImportRowStatus;
  reason: string | null;
  raw: CsvLeadCandidate['raw'];
};

export type ImportResult = {
  inserted: number;
  skipped: number;
};

type ExistingLead = {
  nome: string;
  telefone: string;
  place_id: string | null;
};

async function loadExisting(
  db: SQLiteDatabase,
): Promise<{ phones: Map<string, string>; places: Map<string, string> }> {
  const leads = await db.getAllAsync<ExistingLead>(
    'SELECT nome, telefone, place_id FROM leads WHERE deleted = 0',
  );

  const phones = new Map<string, string>();
  const places = new Map<string, string>();

  for (const lead of leads) {
    const phone = onlyDigits(lead.telefone);
    if (phone) phones.set(phone, lead.nome);
    if (lead.place_id) places.set(lead.place_id, lead.nome);
  }

  return { phones, places };
}

export async function previewLeadImport(
  db: SQLiteDatabase,
  candidates: CsvLeadCandidate[],
): Promise<ImportPreviewRow[]> {
  const existing = await loadExisting(db);
  const seenPhones = new Map<string, number>();
  const seenPlaces = new Map<string, number>();
  const preview: ImportPreviewRow[] = [];

  for (const candidate of candidates) {
    const lead = candidate.lead;

    if (!lead) {
      preview.push({
        line: candidate.line,
        lead: null,
        status: 'invalido',
        reason: candidate.error ?? 'Dados incompletos.',
        raw: candidate.raw,
      });
      continue;
    }

    const phone = onlyDigits(lead.telefone);
    const place = lead.place_id;
    let reason: string | null = null;

    if (place) {
      const existingName = existing.places.get(place);
      if (existingName) {
        reason = `Já existe no app: ${existingName}.`;
      } else if (seenPlaces.has(place)) {
        reason = `Duplicado nesta planilha (linha ${seenPlaces.get(place)}).`;
      }
    }

    if (!reason) {
      const existingName = existing.phones.get(phone);
      if (existingName) {
        reason = `Já existe no app: ${existingName}.`;
      } else if (seenPhones.has(phone)) {
        reason = `Duplicado nesta planilha (linha ${seenPhones.get(phone)}).`;
      }
    }

    if (place && !seenPlaces.has(place)) seenPlaces.set(place, candidate.line);
    if (!seenPhones.has(phone)) seenPhones.set(phone, candidate.line);

    preview.push({
      line: candidate.line,
      lead,
      status: reason ? 'duplicado' : 'ok',
      reason,
      raw: candidate.raw,
    });
  }

  return preview;
}

const INSERT_LEAD = `
INSERT OR IGNORE INTO leads (
  id, place_id, nome, cidade, bairro, telefone, email, instagram, site, endereco, maps_url,
  nota, avaliacoes, origem, status, proxima_acao_em, ultima_interacao_em, observacoes,
  created_at, updated_at, dirty, deleted
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'novo', NULL, NULL, NULL, ?, ?, 1, 0)
`;

export async function importLeadRows(
  db: SQLiteDatabase,
  rows: ImportedLead[],
): Promise<ImportResult> {
  if (rows.length === 0) return { inserted: 0, skipped: 0 };

  const existing = await loadExisting(db);
  const now = nowIso();
  let inserted = 0;
  let skipped = 0;

  await db.withTransactionAsync(async () => {
    for (const lead of rows) {
      const phone = onlyDigits(lead.telefone);
      const place = lead.place_id;

      if (existing.phones.has(phone) || (place && existing.places.has(place))) {
        skipped += 1;
        continue;
      }

      const result = await db.runAsync(INSERT_LEAD, [
        newId(),
        place,
        lead.nome,
        lead.cidade,
        lead.bairro,
        lead.telefone,
        lead.email,
        lead.instagram,
        lead.site,
        lead.endereco,
        lead.maps_url,
        lead.nota,
        lead.avaliacoes,
        lead.origem,
        now,
        now,
      ]);

      if (result.changes > 0) {
        inserted += 1;
        if (phone) existing.phones.set(phone, lead.nome);
        if (place) existing.places.set(place, lead.nome);
      } else {
        skipped += 1;
      }
    }
  });

  return { inserted, skipped };
}
