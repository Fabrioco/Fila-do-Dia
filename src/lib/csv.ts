import { normalizeInstagram, normalizeUrl } from './fields';
import { normalizePhone } from './phone';

export type ImportedLead = {
  place_id: string | null;
  nome: string;
  cidade: string;
  bairro: string;
  telefone: string;
  email: string | null;
  instagram: string | null;
  site: string | null;
  endereco: string | null;
  maps_url: string | null;
  nota: number | null;
  avaliacoes: number;
  origem: string;
};

export type CsvLeadCandidate = {
  line: number;
  lead: ImportedLead | null;
  error: string | null;
  raw: {
    nome: string;
    telefone: string;
    cidade: string;
  };
};

export type CsvParseResult =
  | { ok: true; delimiter: string; rows: CsvLeadCandidate[] }
  | { ok: false; error: string };

type Field =
  | 'nome'
  | 'telefone'
  | 'cidade'
  | 'bairro'
  | 'email'
  | 'instagram'
  | 'site'
  | 'endereco'
  | 'maps_url'
  | 'nota'
  | 'avaliacoes'
  | 'origem'
  | 'place_id';

const FIELD_ALIASES: Record<Field, string[]> = {
  nome: ['nome', 'name', 'empresa', 'estabelecimento', 'titulo', 'title'],
  telefone: [
    'telefone',
    'telefone_1',
    'telefone1',
    'phone',
    'phone_1',
    'whatsapp',
    'celular',
    'fone',
  ],
  cidade: ['cidade', 'city', 'municipio'],
  bairro: ['bairro', 'neighborhood', 'district', 'regiao'],
  email: ['email', 'e_mail', 'mail'],
  instagram: ['instagram', 'insta', 'ig'],
  site: ['site', 'website', 'url', 'link'],
  endereco: ['endereco', 'address', 'localizacao'],
  maps_url: ['maps_url', 'maps', 'google_maps', 'link_maps', 'url_maps', 'maps_link'],
  nota: ['nota', 'rating', 'nota_media', 'estrelas', 'avaliacao'],
  avaliacoes: [
    'avaliacoes',
    'numero_avaliacoes',
    'total_avaliacoes',
    'reviews',
    'review_count',
    'qtd_avaliacoes',
  ],
  origem: ['origem', 'source'],
  place_id: ['place_id', 'placeid', 'google_place_id', 'place'],
};

const ALIAS_TO_FIELD = new Map<string, Field>();
for (const [field, aliases] of Object.entries(FIELD_ALIASES) as [Field, string[]][]) {
  for (const alias of aliases) {
    ALIAS_TO_FIELD.set(alias, field);
  }
}

type CsvRecord = {
  cells: string[];
  line: number;
};

function canonical(value: string): string {
  return value
    .replace(/^\uFEFF/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function countOutsideQuotes(line: string, delimiter: string): number {
  let count = 0;
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === delimiter) count += 1;
  }

  return count;
}

function detectDelimiter(headerLine: string): string {
  let best = ',';
  let bestCount = -1;

  for (const delimiter of [',', ';', '\t']) {
    const count = countOutsideQuotes(headerLine, delimiter);
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }

  return best;
}

function splitCsv(text: string, delimiter: string): CsvRecord[] {
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let rowStart = 1;

  const pushField = () => {
    cells.push(field);
    field = '';
  };

  const pushRow = () => {
    pushField();
    if (cells.some((cell) => cell.trim() !== '')) {
      records.push({ cells, line: rowStart });
    }
    cells = [];
  };

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        if (char === '\n') line += 1;
        field += char;
      }
      continue;
    }

    if (char === '"' && field === '') {
      quoted = true;
    } else if (char === delimiter) {
      pushField();
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      pushRow();
      line += 1;
      rowStart = line;
    } else {
      field += char;
    }
  }

  if (field !== '' || cells.length > 0) {
    pushRow();
  }

  return records;
}

function firstNumber(value: string): number | null {
  const match = value.match(/-?\d+(?:[.,]\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0].replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function parseRating(value: string): number | null {
  const rating = firstNumber(value);
  if (rating == null || rating < 0 || rating > 5) return null;
  return rating;
}

function parseReviews(value: string): number {
  const match = value.replace(/\./g, '').match(/\d+/);
  if (!match) return 0;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 0;
}

function clean(value: string): string {
  return value.trim();
}

function optional(value: string): string | null {
  const text = clean(value);
  return text ? text : null;
}

export function parseLeadCsv(text: string): CsvParseResult {
  const source = text.replace(/^\uFEFF/, '').trim();
  if (!source) {
    return { ok: false, error: 'Cole um CSV ou escolha um arquivo para importar.' };
  }

  const firstBreak = source.search(/\r?\n/);
  const headerLine = firstBreak === -1 ? source : source.slice(0, firstBreak);
  const delimiter = detectDelimiter(headerLine);
  const records = splitCsv(source, delimiter);

  if (records.length < 2) {
    return {
      ok: false,
      error: 'O CSV precisa de uma linha de cabeçalho e pelo menos um lead.',
    };
  }

  const header = records[0].cells.map(canonical);
  const indexByField = new Map<Field, number>();

  header.forEach((column, index) => {
    const field = ALIAS_TO_FIELD.get(column);
    if (field && !indexByField.has(field)) {
      indexByField.set(field, index);
    }
  });

  if (!indexByField.has('nome') || !indexByField.has('telefone')) {
    return {
      ok: false,
      error: 'A primeira linha precisa ter as colunas obrigatórias "nome" e "telefone".',
    };
  }

  const rows = records.slice(1).map<CsvLeadCandidate>((record) => {
    const value = (field: Field): string => {
      const index = indexByField.get(field);
      return index == null ? '' : clean(record.cells[index] ?? '');
    };

    const nome = value('nome');
    const telefoneRaw = value('telefone');
    const cidade = value('cidade');
    const raw = { nome, telefone: telefoneRaw, cidade };

    if (!nome) {
      return { line: record.line, lead: null, error: 'Nome vazio.', raw };
    }

    const phone = normalizePhone(telefoneRaw);
    if (!phone.ok) {
      return {
        line: record.line,
        lead: null,
        error: phone.reason,
        raw,
      };
    }

    return {
      line: record.line,
      error: null,
      raw,
      lead: {
        place_id: optional(value('place_id')),
        nome,
        cidade,
        bairro: value('bairro'),
        telefone: phone.normalized,
        email: optional(value('email')),
        instagram: normalizeInstagram(value('instagram')),
        site: normalizeUrl(value('site')),
        endereco: optional(value('endereco')),
        maps_url: normalizeUrl(value('maps_url')),
        nota: parseRating(value('nota')),
        avaliacoes: parseReviews(value('avaliacoes')),
        origem: value('origem') || 'Importação CSV',
      },
    };
  });

  return { ok: true, delimiter, rows };
}
