import * as SQLite from 'expo-sqlite';

import { SCHEMA_SQL, SCHEMA_VERSION } from '@/db/schema';
import { seedIfEmpty } from '@/db/seed';

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

/** Migrações incrementais para bancos que já existem no aparelho. */
const MIGRATIONS: Record<number, string> = {
  2: 'ALTER TABLE interactions ADD COLUMN variacao TEXT;',
};

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = openAndPrepare().catch((error: unknown) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

async function openAndPrepare(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('fila-do-dia.db');

  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;

  if (version === 0) {
    await db.execAsync(SCHEMA_SQL);
  } else if (version < SCHEMA_VERSION) {
    for (let target = version + 1; target <= SCHEMA_VERSION; target += 1) {
      const sql = MIGRATIONS[target];
      if (sql) await db.execAsync(sql);
    }
  }

  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);

  await seedIfEmpty(db);
  return db;
}
