import { TOUCH_LABEL, type Lead, type TouchType } from '@/types';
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

/**
 * Prompt enviado à Meta AI dentro do WhatsApp. Inclui os dados públicos do lead,
 * as regras do kit e o telefone validado para reduzir o risco de link inventado.
 */
export function buildMetaAiPrompt(lead: Lead, type: TouchType): string {
  const phone = waPhone(lead.telefone);
  const rating = ratingLine(lead);

  const data = [
    `- Nome: ${lead.nome || 'não informado'}`,
    `- Cidade: ${lead.cidade?.trim() || 'não informada'}`,
    `- Bairro: ${lead.bairro?.trim() || 'não informado'}`,
    `- Telefone para o link (use exatamente este): ${phone}`,
    rating ? `- Google: ${rating}` : null,
  ].filter((line): line is string => line !== null);

  return [
    'Preciso de uma mensagem de prospecção do Order Flow para o lead abaixo.',
    '',
    'DADOS DO LEAD:',
    ...data,
    '',
    `ETAPA: ${TOUCH_LABEL[type]}`,
    '',
    'REGRAS:',
    '- Escreva em português do Brasil, com tom natural e direto.',
    '- Use no máximo 4 frases curtas.',
    '- Fatos permitidos: R$ 29,90/mês, 14 dias grátis sem cartão, sem fidelidade e sem taxa por pedido.',
    '- Não invente preço, prazo, desconto, número de clientes ou funcionalidade.',
    '- Não invente outro telefone. O link deve usar exatamente o telefone informado.',
    '- Para FU1 e FU2, retome a conversa sem parecer cobrança.',
    '',
    'RESPONDA EXATAMENTE NESTE FORMATO:',
    'MENSAGEM:',
    '<mensagem pronta>',
    'LINK:',
    `https://wa.me/${phone}?text=<a mesma mensagem codificada para URL>`,
  ].join('\n');
}

/**
 * Extrai a mensagem da resposta da Meta AI. Prefere a seção MENSAGEM;
 * se ela não existir, tenta o parâmetro text= do link wa.me.
 */
export function extractMetaAiMessage(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  const messageBlock = value.match(/MENSAGEM:\s*([\s\S]*?)(?:\n\s*LINK:|$)/i);
  if (messageBlock?.[1]?.trim()) {
    return cleanAiMessage(messageBlock[1]);
  }

  const linkMatch = value.match(/https?:\/\/wa\.me\/\d+\?text=([^\s]+)/i);
  if (linkMatch?.[1]) {
    try {
      const decoded = decodeURIComponent(linkMatch[1].replace(/&amp;/g, '&'));
      if (decoded.trim()) return cleanAiMessage(decoded);
    } catch {
      // Se a URL estiver quebrada, tenta o restante do texto abaixo.
    }
  }

  const withoutLabels = value
    .replace(/^MENSAGEM:\s*/i, '')
    .replace(/\n?\s*LINK:[\s\S]*$/i, '')
    .replace(/https?:\/\/\S+/gi, '');

  return cleanAiMessage(withoutLabels) || null;
}

function cleanAiMessage(value: string): string {
  return value
    .trim()
    .replace(/^["“']+|["”']+$/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}`;
}

export function whatsappChatUrl(phone: string): string {
  return `https://wa.me/${waPhone(phone)}`;
}
