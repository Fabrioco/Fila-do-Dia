import type { Lead, LeadStatus } from '../types/index.ts';

export type QuickReply = {
  id: string;
  label: string;
  text: string;
  /** Status sugerido ao confirmar o envio. */
  status?: LeadStatus;
};

type ReplyLead = Pick<Lead, 'nome'>;

const BASE_REPLIES = [
  {
    id: 'preco',
    label: 'Quanto custa?',
    text: () =>
      'R$ 29,90 por mês, sem taxa por pedido e sem fidelidade. Os primeiros 14 dias são grátis e sem cartão.',
  },
  {
    id: 'ifood',
    label: 'Já uso iFood',
    text: (nome: string) =>
      `Muita gente usa os dois. O OrderFlow é o link próprio da ${nome} (Instagram, WhatsApp, balcão), sem comissão por pedido. O iFood continua trazendo cliente novo.`,
  },
  {
    id: 'mais-info',
    label: 'Manda mais informações',
    text: () =>
      'Claro! Posso te mandar um print de como o pedido chega na cozinha e uma prévia do cardápio de vocês?',
  },
  {
    id: 'sem-interesse',
    label: 'Sem interesse',
    text: () => 'Tranquilo, obrigado pela atenção! Não vou mais te incomodar.',
    status: 'nao_contatar' as LeadStatus,
  },
];

export function quickReplyLabel(id: string | null | undefined): string | null {
  if (!id) return null;
  return BASE_REPLIES.find((reply) => reply.id === id)?.label ?? id;
}

export function buildQuickReplies(lead: ReplyLead): QuickReply[] {
  const nome = lead.nome?.trim() || 'seu negócio';
  return BASE_REPLIES.map((reply) => ({
    id: reply.id,
    label: reply.label,
    text: reply.text(nome),
    status: reply.status,
  }));
}
