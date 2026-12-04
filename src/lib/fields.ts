function clean(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

/** Aceita "@loja", "loja" ou a URL completa e devolve sempre a URL do Instagram. */
export function normalizeInstagram(value: string | null | undefined): string | null {
  const text = clean(value);
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) return text;

  const handle = text
    .replace(/^@/, '')
    .replace(/^instagram\.com\//i, '')
    .replace(/\/+$/, '');
  return handle ? `https://www.instagram.com/${handle}` : null;
}

/** Completa links sem protocolo com https://. */
export function normalizeUrl(value: string | null | undefined): string | null {
  const text = clean(value);
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(text)) return `https://${text}`;
  return text;
}
