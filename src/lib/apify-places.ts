import type { ImportedLead } from './csv';
import { normalizePhone } from './phone.ts';

/**
 * Lógica pura da busca no Google Maps (Apify): sem imports de React Native,
 * para poder ser usada pelo app e pelo script `scripts/apify-leads.mjs`.
 */

const ACTOR = 'compass~crawler-google-places';
const API = 'https://api.apify.com/v2';
const POLL_MS = 5000;
const MAX_POLLS = 120; // ~10 minutos

/** Preço do actor no plano FREE: US$ 1,50 por 1.000 lugares raspados. */
export const PRICE_PER_PLACE_USD = 0.0015;

export const APIFY_TERMS = [
  'lanchonete',
  'restaurante',
  'hamburgueria',
  'pizzaria',
  'pastelaria',
  'espetinho',
  'açaí',
  'hot dog',
];

export const DEFAULT_LOCATION = 'Campinas, SP, Brazil';
export const LIMIT_OPTIONS = [20, 50, 100, 200];

export class ApifyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApifyError';
  }
}

export function estimateCostUsd(termCount: number, maxPerSearch: number): number {
  return termCount * maxPerSearch * PRICE_PER_PLACE_USD;
}

export type RawPlace = {
  title?: string | null;
  city?: string | null;
  neighborhood?: string | null;
  phone?: string | null;
  phoneUnformatted?: string | null;
  placeId?: string | null;
  url?: string | null;
  website?: string | null;
  address?: string | null;
  totalScore?: number | null;
  reviewsCount?: number | null;
  permanentlyClosed?: boolean | null;
  temporarilyClosed?: boolean | null;
};

export type SearchProgress =
  | { phase: 'starting' }
  | { phase: 'running'; status: string }
  | { phase: 'downloading' }
  | { phase: 'done' };

export type PlaceSearchResult = {
  leads: ImportedLead[];
  places: number;
  celular: number;
  fixo: number;
  semTelefone: number;
  fechados: number;
  duplicatedPhones: number;
  costUsd: number | null;
};

type RunData = {
  id: string;
  status: string;
  defaultDatasetId: string;
  usageTotalUsd?: number;
  usage?: { totalUsd?: number };
};

export function placeToLead(place: RawPlace): ImportedLead | null {
  const nome = (place.title ?? '').trim();
  const phone = normalizePhone(place.phoneUnformatted || place.phone || '');
  if (!nome || !phone.ok) return null;

  return {
    place_id: place.placeId ?? null,
    nome,
    cidade: (place.city ?? '').trim(),
    bairro: (place.neighborhood ?? '').trim(),
    telefone: phone.normalized,
    email: null,
    instagram: null,
    site: place.website || null,
    endereco: place.address || null,
    maps_url: place.url || null,
    nota: typeof place.totalScore === 'number' ? place.totalScore : null,
    avaliacoes: Number.isFinite(place.reviewsCount) ? Number(place.reviewsCount) : 0,
    origem: 'google-maps',
  };
}

/**
 * Mantém só celulares (DDD + 9) e descarta fechados, sem telefone e duplicados.
 * Com `includeLandline`, mantém também os fixos.
 */
export function selectCellphoneLeads(
  places: RawPlace[],
  options: { includeLandline?: boolean } = {},
): PlaceSearchResult {
  const byPhone = new Map<string, ImportedLead>();
  let celular = 0;
  let fixo = 0;
  let semTelefone = 0;
  let fechados = 0;
  let duplicatedPhones = 0;

  for (const place of places) {
    if (place.permanentlyClosed || place.temporarilyClosed) {
      fechados += 1;
      continue;
    }

    const phone = normalizePhone(place.phoneUnformatted || place.phone || '');
    if (!phone.ok) {
      if (place.phone || place.phoneUnformatted) fixo += 1;
      else semTelefone += 1;
      continue;
    }

    const isLandline = phone.local.length === 10;
    if (isLandline) {
      fixo += 1;
      if (!options.includeLandline) continue;
    }

    const lead = placeToLead(place);
    if (!lead) {
      semTelefone += 1;
      continue;
    }

    if (!isLandline) celular += 1;
    const current = byPhone.get(lead.telefone);
    if (current) duplicatedPhones += 1;
    if (!current || lead.avaliacoes > current.avaliacoes) byPhone.set(lead.telefone, lead);
  }

  return {
    leads: [...byPhone.values()],
    places: places.length,
    celular,
    fixo,
    semTelefone,
    fechados,
    duplicatedPhones,
    costUsd: null,
  };
}

async function apify<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const separator = path.includes('?') ? '&' : '?';
  const response = await fetch(`${API}${path}${separator}token=${encodeURIComponent(token)}`, init);
  const text = await response.text();

  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }

  if (!response.ok) {
    const message =
      (body as { error?: { message?: string } } | null)?.error?.message ??
      `HTTP ${response.status}`;
    if (response.status === 401) {
      throw new ApifyError(
        'Token do Apify inválido. Gere outro em Apify → Settings → Integrations → API tokens.',
      );
    }
    if (response.status === 402) {
      throw new ApifyError('Saldo do Apify insuficiente para este run.');
    }
    throw new ApifyError(message);
  }

  return ((body as { data?: unknown } | null)?.data ?? body) as T;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new ApifyError('Busca cancelada.'));
      },
      { once: true },
    );
  });
}

async function startRun(
  token: string,
  location: string,
  terms: string[],
  maxPerSearch: number,
  budgetUsd: number,
): Promise<RunData> {
  return apify<RunData>(`/acts/${ACTOR}/runs?maxTotalChargeUsd=${budgetUsd.toFixed(2)}`, token, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      searchStringsArray: terms,
      locationQuery: location,
      maxCrawledPlacesPerSearch: maxPerSearch,
      language: 'pt-BR',
      countryCode: 'br',
      skipClosedPlaces: true,
      scrapePlaceDetailPage: false,
      maxReviews: 0,
      maxImages: 0,
      website: 'allPlaces',
    }),
  });
}

async function waitRun(
  token: string,
  runId: string,
  onProgress?: (progress: SearchProgress) => void,
  signal?: AbortSignal,
): Promise<RunData> {
  for (let attempt = 0; attempt < MAX_POLLS; attempt += 1) {
    const run = await apify<RunData>(`/actor-runs/${runId}`, token);

    if (['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'].includes(run.status)) {
      if (run.status !== 'SUCCEEDED') {
        throw new ApifyError(
          run.status === 'ABORTED'
            ? 'O Apify abortou o run (provavelmente o teto de custo foi atingido).'
            : `O run terminou como ${run.status}.`,
        );
      }
      return run;
    }

    onProgress?.({ phase: 'running', status: run.status });
    await sleep(POLL_MS, signal);
  }

  throw new ApifyError('A busca demorou demais (mais de 10 minutos).');
}

async function fetchPlaceItems(
  token: string,
  datasetId: string,
  signal?: AbortSignal,
): Promise<RawPlace[]> {
  const items: RawPlace[] = [];
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    if (signal?.aborted) throw new ApifyError('Busca cancelada.');
    const page = await apify<RawPlace[]>(
      `/datasets/${datasetId}/items?format=json&clean=true&limit=${pageSize}&offset=${offset}`,
      token,
    );
    items.push(...page);
    if (page.length < pageSize) return items;
  }
}

export async function searchPlaces(options: {
  token: string;
  location: string;
  terms: string[];
  maxPerSearch: number;
  onProgress?: (progress: SearchProgress) => void;
  signal?: AbortSignal;
}): Promise<PlaceSearchResult> {
  const { token, location, terms, maxPerSearch, onProgress, signal } = options;

  if (terms.length === 0) throw new ApifyError('Escolha pelo menos um termo de busca.');
  if (!location.trim()) throw new ApifyError('Informe a cidade ou região.');

  const budgetUsd = Math.max(0.1, estimateCostUsd(terms.length, maxPerSearch));
  onProgress?.({ phase: 'starting' });

  const run = await startRun(token, location.trim(), terms, maxPerSearch, budgetUsd);
  const final = await waitRun(token, run.id, onProgress, signal);

  onProgress?.({ phase: 'downloading' });
  const places = await fetchPlaceItems(token, final.defaultDatasetId, signal);

  const result = selectCellphoneLeads(places);
  const cost = final.usageTotalUsd ?? final.usage?.totalUsd;
  result.costUsd = typeof cost === 'number' ? cost : null;

  onProgress?.({ phase: 'done' });
  return result;
}
