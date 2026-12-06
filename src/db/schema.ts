export const SCHEMA_VERSION = 2;

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY NOT NULL,
  place_id TEXT,
  nome TEXT NOT NULL,
  cidade TEXT NOT NULL DEFAULT '',
  bairro TEXT NOT NULL DEFAULT '',
  telefone TEXT NOT NULL,
  email TEXT,
  instagram TEXT,
  site TEXT,
  endereco TEXT,
  maps_url TEXT,
  nota REAL,
  avaliacoes INTEGER NOT NULL DEFAULT 0,
  origem TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'novo',
  proxima_acao_em TEXT,
  ultima_interacao_em TEXT,
  observacoes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  dirty INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_leads_status ON leads (status);
CREATE INDEX IF NOT EXISTS idx_leads_proxima ON leads (proxima_acao_em);
CREATE INDEX IF NOT EXISTS idx_leads_cidade ON leads (cidade);

CREATE TABLE IF NOT EXISTS interactions (
  id TEXT PRIMARY KEY NOT NULL,
  lead_id TEXT NOT NULL,
  tipo TEXT NOT NULL,
  texto TEXT,
  variacao TEXT,
  resultado TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  dirty INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_interactions_lead ON interactions (lead_id);
CREATE INDEX IF NOT EXISTS idx_interactions_tipo ON interactions (tipo);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`;
