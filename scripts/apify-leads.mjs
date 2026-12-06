#!/usr/bin/env node
/**
 * Busca lanchonetes/restaurantes no Google Maps via Apify, filtra só celulares
 * (DDD + 9, os que dá para chamar no WhatsApp) e grava CSV e/ou no Supabase.
 *
 * Custo: ~US$ 1,50 por 1.000 lugares raspados no plano FREE.
 * Sempre rode com --max-per-search e --budget: o run é abortado ao bater o teto.
 * Com várias --location, use --budget-total para parar antes de estourar o saldo.
 *
 * Uso:
 *   node scripts/apify-leads.mjs --location "Campinas, São Paulo, Brazil" \
 *     --max-per-search 100 --budget 0.60 --out leads/campinas.csv
 *
 *   node scripts/apify-leads.mjs --location "Campinas, São Paulo, Brazil" \
 *     --max-per-search 100 --budget 0.60 --push
 *
 *   # Várias cidades com teto global de US$ 6,00
 *   node scripts/apify-leads.mjs --location "Campinas, SP, Brazil" \
 *     --location "Sumaré, SP, Brazil" --max-per-search 80 \
 *     --budget 1.00 --budget-total 6.00 --push
 *
 *   # Reprocessa um dataset que já existe, sem gastar crédito:
 *   node scripts/apify-leads.mjs --dataset sFj7a1GOXMMZ3ffid --out leads/x.csv
 *
 * Variáveis (em .env.local, que é gitignored):
 *   APIFY_TOKEN                  token do Apify (obrigatório para rodar o actor)
 *   SUPABASE_SERVICE_ROLE_KEY    só para --push (nunca use prefixo EXPO_PUBLIC_)
 *   SUPABASE_OWNER_ID            UUID do seu usuário em auth.users
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { normalizePhone } from '../src/lib/phone.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ACTOR = 'compass~crawler-google-places';
const PRICE_PER_PLACE_USD = 0.0015;
const DEFAULT_TERMS = [
  'lanchonete',
  'restaurante',
  'hamburgueria',
  'pizzaria',
  'pastelaria',
  'espetinho',
  'açaí',
  'hot dog',
];
const POLL_MS = 10_000;

// ---------------------------------------------------------------- utilidades

function loadEnvFile(name) {
  const path = resolve(ROOT, name);
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const value = match[2].trim().replace(/^["']|["']$/g, '');
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = {
    locations: [],
    terms: DEFAULT_TERMS,
    maxPerSearch: 100,
    budgetUsd: 2,
    totalBudgetUsd: null,
    out: null,
    dataset: null,
    push: false,
    includeLandline: false,
    language: 'pt-BR',
    countryCode: 'br',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) fail(`${arg} precisa de um valor.`);
      i += 1;
      return value;
    };

    switch (arg) {
      case '--location':
        opts.locations.push(next());
        break;
      case '--terms':
        opts.terms = next()
          .split(',')
          .map((term) => term.trim())
          .filter(Boolean);
        break;
      case '--max-per-search':
        opts.maxPerSearch = Number(next());
        break;
      case '--budget':
        opts.budgetUsd = Number(next());
        break;
      case '--budget-total':
        opts.totalBudgetUsd = Number(next());
        break;
      case '--out':
        opts.out = next();
        break;
      case '--dataset':
        opts.dataset = next();
        break;
      case '--push':
        opts.push = true;
        break;
      case '--include-landline':
        opts.includeLandline = true;
        break;
      case '--help':
      case '-h':
        console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
        process.exit(0);
        break;
      default:
        fail(`Argumento desconhecido: ${arg} (use --help).`);
    }
  }

  if (!Number.isFinite(opts.maxPerSearch) || opts.maxPerSearch <= 0) {
    fail('--max-per-search deve ser um número maior que zero.');
  }
  if (!Number.isFinite(opts.budgetUsd) || opts.budgetUsd <= 0) {
    fail('--budget deve ser um número maior que zero (em dólares).');
  }
  if (!opts.dataset && opts.locations.length === 0) {
    fail('Informe --location "Cidade, Estado, Brasil" ou --dataset <id>.');
  }
  if (opts.terms.length === 0) fail('--terms não pode ficar vazio.');

  return opts;
}

function slug(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

// ---------------------------------------------------------------------- apify

function apifyUrl(path, params = {}) {
  const url = new URL(`https://api.apify.com/v2${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  return url;
}

async function apifyRequest(path, { method = 'GET', body, params = {} } = {}) {
  const token = process.env.APIFY_TOKEN;
  if (!token) fail('APIFY_TOKEN não encontrado. Coloque em .env.local (nunca comite).');

  const response = await fetch(apifyUrl(path, { ...params, token }), {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    fail(`Apify respondeu ${response.status}: ${data?.error?.message ?? text}`);
  }
  return data;
}

async function startRun(location, opts) {
  const input = {
    searchStringsArray: opts.terms,
    locationQuery: location,
    maxCrawledPlacesPerSearch: opts.maxPerSearch,
    language: opts.language,
    countryCode: opts.countryCode,
    skipClosedPlaces: true,
    scrapePlaceDetailPage: false,
    maxReviews: 0,
    maxImages: 0,
    website: 'allPlaces',
  };

  const { data } = await apifyRequest(`/acts/${ACTOR}/runs`, {
    method: 'POST',
    body: input,
    params: { maxTotalChargeUsd: opts.budgetUsd },
  });

  console.log(`  run ${data.id} iniciado (teto US$ ${opts.budgetUsd.toFixed(2)})`);
  return data;
}

async function waitRun(runId) {
  for (;;) {
    const { data } = await apifyRequest(`/actor-runs/${runId}`);
    if (['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'].includes(data.status)) return data;
    process.stdout.write(`  ${data.status.toLowerCase()}... `);
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
}

async function fetchDatasetItems(datasetId) {
  const items = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data } = await apifyRequest(`/datasets/${datasetId}/items`, {
      params: { format: 'json', clean: true, limit: pageSize, offset },
    });
    const page = Array.isArray(data) ? data : (data.items ?? []);
    items.push(...page);
    if (page.length < pageSize) return items;
  }
}

// -------------------------------------------------------------------- leads

function isClosed(item) {
  return item.permanentlyClosed === true || item.temporarilyClosed === true;
}

function toLead(item) {
  const nome = String(item.title ?? '').trim();
  const phone = normalizePhone(item.phoneUnformatted || item.phone || '');
  if (!nome || !phone.ok) return null;

  return {
    place_id: item.placeId ?? null,
    nome,
    cidade: String(item.city ?? '').trim(),
    bairro: String(item.neighborhood ?? '').trim(),
    telefone: phone.normalized,
    fixo: phone.local.length === 10,
    email: null,
    instagram: null,
    site: item.website || null,
    endereco: item.address || null,
    maps_url: item.url || null,
    nota: typeof item.totalScore === 'number' ? item.totalScore : null,
    avaliacoes: Number.isFinite(item.reviewsCount) ? item.reviewsCount : 0,
    origem: 'google-maps',
  };
}

function selectLeads(items, opts) {
  const byPhone = new Map();
  let semTelefone = 0;
  let fixo = 0;
  let fechado = 0;

  for (const item of items) {
    if (isClosed(item)) {
      fechado += 1;
      continue;
    }
    const lead = toLead(item);
    if (!lead) {
      semTelefone += 1;
      continue;
    }
    if (lead.fixo && !opts.includeLandline) {
      fixo += 1;
      continue;
    }
    const current = byPhone.get(lead.telefone);
    if (!current || lead.avaliacoes > current.avaliacoes) byPhone.set(lead.telefone, lead);
  }

  const leads = [...byPhone.values()];
  return {
    leads,
    descartados: {
      semTelefone,
      fixo,
      fechado,
      semNome: 0,
      duplicados: items.length - leads.length - semTelefone - fixo - fechado,
    },
  };
}

function toCsv(leads) {
  const columns = [
    'nome',
    'telefone',
    'cidade',
    'bairro',
    'endereco',
    'maps_url',
    'site',
    'nota',
    'avaliacoes',
    'origem',
    'place_id',
  ];
  const escape = (value) => {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [columns.join(',')];
  for (const lead of leads) lines.push(columns.map((key) => escape(lead[key])).join(','));
  return `${lines.join('\n')}\n`;
}

// ----------------------------------------------------------------- supabase

async function pushToSupabase(leads) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const owner = process.env.SUPABASE_OWNER_ID;

  if (!url) fail('Defina EXPO_PUBLIC_SUPABASE_URL (ou SUPABASE_URL) no .env.local.');
  if (!key)
    fail('Defina SUPABASE_SERVICE_ROLE_KEY no .env.local (service_role, nunca EXPO_PUBLIC_).');
  if (!owner) fail('Defina SUPABASE_OWNER_ID no .env.local (UUID do usuário em auth.users).');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner)) {
    fail('SUPABASE_OWNER_ID inválido: use o UUID do usuário em auth.users.');
  }

  const headers = {
    apikey: key,
    authorization: `Bearer ${key}`,
    'content-type': 'application/json',
  };

  const existentes = new Set();
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const response = await fetch(
      `${url}/rest/v1/fila_leads?select=telefone&owner_id=eq.${owner}&deleted=eq.false&limit=${pageSize}&offset=${offset}`,
      { headers },
    );
    if (!response.ok)
      fail(`Falha ao ler fila_leads (${response.status}): ${await response.text()}`);
    const page = await response.json();
    for (const row of page) existentes.add(row.telefone);
    if (page.length < pageSize) break;
  }

  const novos = leads.filter((lead) => !existentes.has(lead.telefone));
  const jaExistiam = leads.length - novos.length;
  const now = new Date().toISOString();
  const batchSize = 100;
  let inseridos = 0;

  for (let i = 0; i < novos.length; i += batchSize) {
    const batch = novos.slice(i, i + batchSize).map(({ fixo, ...lead }) => ({
      ...lead,
      id: `apify-${owner.slice(0, 8)}-${lead.telefone}`,
      owner_id: owner,
      status: 'novo',
      proxima_acao_em: null,
      ultima_interacao_em: null,
      observacoes: null,
      created_at: now,
      updated_at: now,
      deleted: false,
    }));

    const response = await fetch(`${url}/rest/v1/fila_leads`, {
      method: 'POST',
      headers: { ...headers, prefer: 'return=minimal' },
      body: JSON.stringify(batch),
    });

    if (!response.ok) {
      console.error(
        `  lote ${i / batchSize + 1} falhou (${response.status}): ${await response.text()}`,
      );
      continue;
    }
    inseridos += batch.length;
    process.stdout.write(`  ${inseridos}/${novos.length} inseridos\r`);
  }

  return { inseridos, jaExistiam, total: leads.length };
}

// ---------------------------------------------------------------------- main

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.push && (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.SUPABASE_OWNER_ID)) {
    fail('Para --push defina SUPABASE_SERVICE_ROLE_KEY e SUPABASE_OWNER_ID no .env.local.');
  }

  const locations = opts.dataset ? ['dataset'] : opts.locations;
  const todasAsLeads = [];
  let gastoAcumulado = 0;

  for (const location of locations) {
    console.log(`\n▶ ${location}`);

    let items;
    if (opts.dataset) {
      console.log(`  lendo dataset ${opts.dataset} (sem custo)`);
      items = await fetchDatasetItems(opts.dataset);
    } else {
      const estimativa = opts.terms.length * opts.maxPerSearch * PRICE_PER_PLACE_USD;
      console.log(
        `  ${opts.terms.length} termos × ${opts.maxPerSearch} lugares ≈ US$ ${estimativa.toFixed(2)}`,
      );
      if (estimativa > opts.budgetUsd) {
        fail(
          `Estimativa US$ ${estimativa.toFixed(2)} acima do --budget US$ ${opts.budgetUsd.toFixed(2)}. ` +
            'Baixe --max-per-search ou suba --budget.',
        );
      }
      if (opts.totalBudgetUsd !== null && gastoAcumulado + estimativa > opts.totalBudgetUsd) {
        fail(
          `Teto global: US$ ${(gastoAcumulado + estimativa).toFixed(2)} passaria de ` +
            `--budget-total US$ ${opts.totalBudgetUsd.toFixed(2)}. ` +
            `Já foram ${gastoAcumulado.toFixed(2)}; parei em "${location}".`,
        );
      }

      const run = await startRun(location, opts);
      const final = await waitRun(run.id);
      const custo = final.usageTotalUsd ?? final.usage?.totalUsd;
      gastoAcumulado += custo === undefined ? estimativa : Number(custo);
      console.log(
        `  ${final.status} · ${final.stats?.computeUnits ?? '?'} CU` +
          (custo !== undefined ? ` · US$ ${Number(custo).toFixed(4)}` : '') +
          ` · acumulado US$ ${gastoAcumulado.toFixed(2)}`,
      );
      if (final.status !== 'SUCCEEDED') fail(`Run terminou como ${final.status}.`);
      items = await fetchDatasetItems(final.defaultDatasetId);
    }

    console.log(`  ${items.length} lugares raspados`);
    const { leads, descartados } = selectLeads(items, opts);
    console.log(
      `  ${leads.length} celulares · descartados: ${descartados.fixo} fixos, ` +
        `${descartados.semTelefone} sem telefone, ${descartados.fechado} fechados, ` +
        `${descartados.duplicados} duplicados`,
    );
    todasAsLeads.push(...leads);
  }

  const dedup = new Map();
  for (const lead of todasAsLeads) {
    const current = dedup.get(lead.telefone);
    if (!current || lead.avaliacoes > current.avaliacoes) dedup.set(lead.telefone, lead);
  }
  const leads = [...dedup.values()];

  const outPath = resolve(ROOT, opts.out ?? `leads/${slug(opts.locations[0] ?? 'apify')}.csv`);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, toCsv(leads), 'utf8');
  console.log(`\n✔ ${leads.length} leads em ${outPath.replace(`${ROOT}/`, '')}`);

  if (opts.push) {
    console.log('\n▶ Enviando para o Supabase');
    const result = await pushToSupabase(leads);
    console.log(
      `\n✔ ${result.inseridos} inseridos · ${result.jaExistiam} já existiam · ${result.total} no total`,
    );
  }
}

const isDirectRun =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) main().catch((error) => fail(error?.stack ?? String(error)));

export { selectLeads, toCsv, toLead };
