export function onlyDigits(value: string): string {
  return (value ?? '').replace(/\D/g, '');
}

export function formatPhone(value: string): string {
  const digits = onlyDigits(value);
  if (digits.length === 13 && digits.startsWith('55')) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 12 && digits.startsWith('55')) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 8)}-${digits.slice(8)}`;
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return value;
}

export type PhoneValidation =
  | { ok: true; normalized: string; local: string }
  | { ok: false; reason: string };

/**
 * Valida um telefone brasileiro e devolve no formato do WhatsApp: 55 + DDD + número.
 * Aceita máscara, DDD com/sem 55 e o 0 antigo de operadora.
 */
export function normalizePhone(value: string): PhoneValidation {
  let digits = onlyDigits(value).replace(/^0+/, '');

  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  }

  if (digits.length !== 10 && digits.length !== 11) {
    return { ok: false, reason: 'Telefone deve ter DDD + 8 ou 9 dígitos.' };
  }

  const ddd = Number(digits.slice(0, 2));
  if (!(ddd >= 11 && ddd <= 99)) {
    return { ok: false, reason: 'DDD inválido.' };
  }

  const local = digits.slice(2);
  if (digits.length === 11 && local[0] !== '9') {
    return { ok: false, reason: 'Celular deve começar com 9 após o DDD.' };
  }
  if (digits.length === 10 && !(local[0] >= '2' && local[0] <= '5')) {
    return { ok: false, reason: 'Fixo deve começar com 2 a 5 após o DDD.' };
  }

  return { ok: true, normalized: `55${digits}`, local: digits };
}

/** Versão tolerante usada para montar o link do WhatsApp com dados já salvos. */
export function waPhone(value: string): string {
  const digits = onlyDigits(value);
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}
