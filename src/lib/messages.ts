import type { Lead, TouchType } from '@/types';
import { waPhone } from '@/lib/phone';

type MessageLead = Pick<Lead, 'nome' | 'bairro' | 'cidade'>;

function place(lead: MessageLead): string {
  return lead.bairro?.trim() || lead.cidade || 'seu bairro';
}

/**
 * Mensagens do kit do Order Flow.
 * Fatos permitidos: R$ 29,90/mês, 14 dias grátis sem cartão,
 * sem fidelidade e sem taxa por pedido. Nada além disso.
 */
export function buildMessage(lead: MessageLead, type: TouchType): string {
  const nome = lead.nome?.trim() || 'pessoal';
  const where = place(lead);

  if (type === 'fu1') {
    return `Oi, ${nome}! Passando para te mostrar uma prévia de como o cardápio digital do Order Flow ficaria para vocês. São R$ 29,90/mês, 14 dias grátis sem cartão, sem fidelidade e sem taxa por pedido. Quer que eu te envie a prévia?`;
  }

  if (type === 'fu2') {
    return `Oi, ${nome}! Último lembrete: o Order Flow tem 14 dias grátis, sem cartão, sem fidelidade e sem taxa por pedido. Depois, R$ 29,90/mês. Quer testar com o cardápio de vocês?`;
  }

  return `Oi, ${nome}! Tudo bem? Aqui é o Fabrício, do Order Flow. Vi que vocês atendem no ${where}. O Order Flow é um cardápio digital para lanchonetes e restaurantes: R$ 29,90/mês, 14 dias grátis sem cartão, sem fidelidade e sem taxa por pedido. Posso te mostrar como ficaria o cardápio de vocês?`;
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}`;
}

export function whatsappChatUrl(phone: string): string {
  return `https://wa.me/${waPhone(phone)}`;
}
