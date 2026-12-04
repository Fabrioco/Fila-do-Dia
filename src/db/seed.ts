import type { SQLiteDatabase } from 'expo-sqlite';

import { SEED_LEADS } from '@/data/seed-leads';
import { nowIso } from '@/lib/date';

const INSERT_SEED = `
INSERT OR IGNORE INTO leads (
  id, place_id, nome, cidade, bairro, telefone, email, instagram, site, endereco, maps_url,
  nota, avaliacoes, origem, status, proxima_acao_em, ultima_interacao_em, observacoes,
  created_at, updated_at, dirty, deleted
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'novo', NULL, NULL, NULL, ?, ?, 1, 0)
`;

export async function seedIfEmpty(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM leads');
  if ((row?.count ?? 0) > 0) return 0;
  return insertSeedLeads(db);
}

export async function insertSeedLeads(db: SQLiteDatabase): Promise<number> {
  const now = nowIso();
  let inserted = 0;

  await db.withTransactionAsync(async () => {
    for (const lead of SEED_LEADS) {
      const result = await db.runAsync(INSERT_SEED, [
        lead.id,
        lead.placeId,
        lead.nome,
        lead.cidade,
        lead.bairro,
        lead.telefone,
        lead.email,
        lead.instagram,
        lead.site,
        lead.endereco,
        lead.mapsUrl,
        lead.nota,
        lead.avaliacoes,
        lead.origem,
        now,
        now,
      ]);
      inserted += result.changes;
    }

    await db.runAsync("INSERT OR IGNORE INTO settings (key, value) VALUES ('daily_goal', '20')");
  });

  return inserted;
}
