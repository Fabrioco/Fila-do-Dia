import type { Lead, TouchType } from '@/types';
import { waPhone } from '@/lib/phone';

type MessageLead = Pick<Lead, 'nome' | 'bairro' | 'cidade' | 'nota' | 'avaliacoes'>;

export type MessageVariant = {
  id: string;
  label: string;
  text: string;
};

const KIT_FACTS = 'R$ 29,90/mês, 14 dias grátis sem cartão, sem fidelidade e sem taxa por pedido.';

function place(lead: MessageLead): string {
  return lead.bairro?.trim() || lead.cidade?.trim() || 'sua região';
}

function formatCount(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function ratingLine(lead: MessageLead): string | null {
  if (lead.nota == null) return null;

  const nota = lead.nota.toFixed(1).replace('.', ',');
  if (lead.avaliacoes > 0) {
    const label = lead.avaliacoes === 1 ? 'avaliação' : 'avaliações';
    return `${nota} no Google com ${formatCount(lead.avaliacoes)} ${label}`;
  }

  return `${nota} no Google`;
}

function firstName(lead: MessageLead): string {
  return lead.nome?.trim() || 'pessoal';
}

/**
 * Mensagens geradas localmente a partir dos dados públicos do lead.
 * Fatos permitidos: R$ 29,90/mês, 14 dias grátis sem cartão,
 * sem fidelidade e sem taxa por pedido. Nada além disso.
 */
export function buildMessageVariants(lead: MessageLead, type: TouchType): MessageVariant[] {
  const nome = firstName(lead);
  const where = place(lead);
  const rating = ratingLine(lead);

  if (type === 'm1') {
    return [
      {
        id: 'prova-social',
        label: 'Prova social',
        text: `Oi, ${nome}! Tudo bem? Sou do Order Flow. Vi que vocês atendem em ${where}${
          rating ? ` e têm ${rating}` : ''
        }. O Order Flow é um cardápio digital para lanchonetes e restaurantes: ${KIT_FACTS} Posso te mostrar como ficaria o cardápio de vocês?`,
      },
      {
        id: 'direto',
        label: 'Direto ao ponto',
        text: `Oi, ${nome}! Sou do Order Flow. Vou direto ao ponto: o Order Flow é um cardápio digital para lanchonetes e restaurantes. ${KIT_FACTS} Se fizer sentido para vocês, posso te mostrar uma prévia do cardápio.`,
      },
      {
        id: 'previa',
        label: 'Prévia',
        text: `Oi, ${nome}! Tudo bem? Sou do Order Flow. Montei uma ideia de como o cardápio digital de vocês poderia ficar: ${KIT_FACTS} Quer que eu te envie a prévia?`,
      },
    ];
  }

  if (type === 'fu1') {
    return [
      {
        id: 'retomada',
        label: 'Retomada',
        text: `Oi, ${nome}! Passando para retomar: conseguiu ver minha mensagem sobre o cardápio digital do Order Flow? ${KIT_FACTS} Quer que eu te envie uma prévia de como ficaria para vocês?`,
      },
      {
        id: 'direto',
        label: 'Direto',
        text: `Oi, ${nome}! Só passando para lembrar: o Order Flow deixa o cardápio digital pronto para os clientes de ${where}. ${KIT_FACTS} Quer testar?`,
      },
      {
        id: 'prova-social',
        label: 'Prova social',
        text: `Oi, ${nome}! Voltei aqui por causa do cardápio digital do Order Flow.${
          rating
            ? ` Vocês têm ${rating}, e um cardápio digital ajudaria a manter esse atendimento bom.`
            : ''
        } ${KIT_FACTS} Posso te mostrar a prévia?`,
      },
    ];
  }

  return [
    {
      id: 'ultimo-lembrete',
      label: 'Último lembrete',
      text: `Oi, ${nome}! Último lembrete: o Order Flow tem 14 dias grátis, sem cartão, sem fidelidade e sem taxa por pedido. Depois, R$ 29,90/mês. Quer testar com o cardápio de vocês?`,
    },
    {
      id: 'sem-pressao',
      label: 'Sem pressão',
      text: `Oi, ${nome}! Vou encerrar por aqui para não incomodar. Se quiser testar o cardápio digital do Order Flow, são 14 dias grátis, sem cartão, sem fidelidade e sem taxa por pedido. Depois, R$ 29,90/mês. Fica à vontade para me chamar.`,
    },
    {
      id: 'direto',
      label: 'Direto',
      text: `Oi, ${nome}! Passando uma última vez: o Order Flow tem 14 dias grátis, sem cartão, sem fidelidade e sem taxa por pedido. Depois, R$ 29,90/mês. Se fizer sentido, me chama que eu te mostro a prévia.`,
    },
  ];
}

/** Mantém a compatibilidade com os fluxos que só precisam de uma mensagem pronta. */
export function buildMessage(lead: MessageLead, type: TouchType): string {
  return buildMessageVariants(lead, type)[0].text;
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}`;
}

export function whatsappChatUrl(phone: string): string {
  return `https://wa.me/${waPhone(phone)}`;
}
