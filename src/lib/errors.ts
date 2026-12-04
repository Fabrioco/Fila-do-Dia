const FALLBACK = 'Não foi possível concluir a ação. Tente novamente.';

/**
 * Converte qualquer erro capturado em uma mensagem legível para o usuário.
 * Evita mostrar "undefined", "[object Object]" ou stack traces na tela.
 */
export function errorMessage(error: unknown, fallback: string = FALLBACK): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  if (typeof error === 'string' && error.trim()) return error.trim();
  return fallback;
}
